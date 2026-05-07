import { setDefaultResultOrder } from "node:dns";

import JSZip from "jszip";

import { type SourceFormat } from "@/lib/book-analysis";
import { type BookResource } from "@/lib/book-resources";

try {
  setDefaultResultOrder("ipv4first");
} catch {}

export type FetchedBook = {
  title: string;
  author: string;
  content: string;
  format: SourceFormat;
  sourceLabel: string;
  sourceUrl?: string;
  notice?: string;
};

const MAX_CONTENT_CHARS = 800_000;
const FETCH_TIMEOUT_MS = 25_000;
const USER_AGENT = "BookView/0.1 (+https://github.com/anthropic-quickstarts) educational-analysis";

export async function fetchBookFullText(resource: BookResource): Promise<FetchedBook | null> {
  if (resource.id.startsWith("gutendex:")) {
    const id = resource.id.slice("gutendex:".length);
    return fetchFromGutendex(id, resource);
  }

  if (resource.id.startsWith("zhwikisource:")) {
    return fetchFromWikisource("zh", resource);
  }

  if (resource.id.startsWith("internetarchive:")) {
    const identifier = resource.id.slice("internetarchive:".length);
    return fetchFromInternetArchive(identifier, resource);
  }

  if (resource.id.startsWith("openlibrary:")) {
    const iaIdentifier = inferInternetArchiveIdFromOpenLibrary(resource);
    if (iaIdentifier) {
      return fetchFromInternetArchive(iaIdentifier, resource);
    }
  }

  return null;
}

async function fetchFromGutendex(id: string, resource: BookResource): Promise<FetchedBook | null> {
  type GutendexResponse = {
    title?: string;
    authors?: Array<{ name?: string }>;
    formats?: Record<string, string>;
  };

  const detail = await fetchJson<GutendexResponse>(
    `https://gutendex.com/books/${encodeURIComponent(id)}`,
  );

  const formats = detail.formats ?? {};
  const txtUrl = pickFormat(formats, "text/plain");
  const epubUrl = pickFormat(formats, "application/epub+zip");
  const htmlUrl = pickFormat(formats, "text/html");

  const author =
    detail.authors?.map((entry) => entry.name).filter(Boolean).join("、") ||
    resource.authors.join("、") ||
    "未知作者";
  const title = detail.title ?? resource.title;

  if (txtUrl) {
    const text = await fetchText(txtUrl);
    return finalize({
      title,
      author,
      content: stripGutenbergBoilerplate(text),
      format: "txt",
      sourceLabel: "Project Gutenberg 全文 (TXT)",
      sourceUrl: txtUrl,
    });
  }

  if (epubUrl) {
    const text = await fetchEpubText(epubUrl);
    if (text) {
      return finalize({
        title,
        author,
        content: text,
        format: "epub",
        sourceLabel: "Project Gutenberg 全文 (EPUB)",
        sourceUrl: epubUrl,
      });
    }
  }

  if (htmlUrl) {
    const html = await fetchText(htmlUrl);
    return finalize({
      title,
      author,
      content: htmlToReadableText(html),
      format: "plain_text",
      sourceLabel: "Project Gutenberg 网页 (HTML)",
      sourceUrl: htmlUrl,
    });
  }

  return null;
}

async function fetchFromWikisource(
  lang: "zh",
  resource: BookResource,
): Promise<FetchedBook | null> {
  const pageTitle = extractWikisourcePageTitle(resource.sourceUrl) ?? resource.title;
  if (!pageTitle) {
    return null;
  }

  const html = await fetchWikisourcePageHtml(lang, pageTitle);
  if (!html) {
    return null;
  }

  const cleaned = cleanWikisourceHtml(html);
  let content = stripWikisourceBoilerplate(htmlToReadableText(cleaned));
  let notice: string | undefined;

  if (content.length < 600) {
    const subpages = extractWikisourceSubpageTitles(html, pageTitle);
    if (subpages.length > 0) {
      const aggregated = await fetchWikisourceAggregate(lang, subpages);
      if (aggregated.length > content.length) {
        content = aggregated;
        notice = `当前页面像是目录，已自动合并 ${subpages.length} 个子章节的正文。`;
      }
    }
  }

  if (content.trim().length < 200) {
    return null;
  }

  const simplified = await simplifyChinese(content);
  const titleSimplified = (await simplifyChinese(resource.title)).trim() || resource.title;

  return finalize({
    title: titleSimplified,
    author: resource.authors.join("、") || "中文维基文库",
    content: simplified,
    format: "plain_text",
    sourceLabel: "中文维基文库",
    sourceUrl: resource.sourceUrl,
    notice,
  });
}

async function fetchFromInternetArchive(
  identifier: string,
  resource: BookResource,
): Promise<FetchedBook | null> {
  type IAFile = {
    name?: string;
    format?: string;
    source?: string;
    size?: string;
  };
  type IAResponse = {
    files?: IAFile[];
    metadata?: {
      title?: string | string[];
      creator?: string | string[];
      access_restricted_item?: string | boolean;
    };
  };

  const meta = await fetchJson<IAResponse>(
    `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
  );

  const restricted =
    meta.metadata?.access_restricted_item === true ||
    meta.metadata?.access_restricted_item === "true";

  if (restricted) {
    return null;
  }

  const files = meta.files ?? [];
  const findByExt = (ext: string) =>
    files.find((file) => file.name?.toLowerCase().endsWith(ext) && file.source !== "derivative_unavailable") ??
    files.find((file) => file.name?.toLowerCase().endsWith(ext));
  const downloadUrl = (name: string) =>
    `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURI(name)}`;

  const title = arrayFirst(meta.metadata?.title) ?? resource.title;
  const author = arrayFirst(meta.metadata?.creator) ?? resource.authors.join("、") ?? "未知作者";

  const djvuTxt = files.find((file) => file.name?.toLowerCase().endsWith("_djvu.txt"));
  if (djvuTxt?.name) {
    const text = await fetchText(downloadUrl(djvuTxt.name));
    if (text.trim().length > 200) {
      return finalize({
        title,
        author,
        content: text,
        format: "txt",
        sourceLabel: "Internet Archive (OCR 文本)",
        sourceUrl: downloadUrl(djvuTxt.name),
        notice: "来源是扫描书的 OCR 提取文本，可能含识别噪声。",
      });
    }
  }

  const txt = findByExt(".txt");
  if (txt?.name) {
    const text = await fetchText(downloadUrl(txt.name));
    if (text.trim().length > 200) {
      return finalize({
        title,
        author,
        content: text,
        format: "txt",
        sourceLabel: "Internet Archive 全文 (TXT)",
        sourceUrl: downloadUrl(txt.name),
      });
    }
  }

  const epub = findByExt(".epub");
  if (epub?.name) {
    const text = await fetchEpubText(downloadUrl(epub.name));
    if (text) {
      return finalize({
        title,
        author,
        content: text,
        format: "epub",
        sourceLabel: "Internet Archive 全文 (EPUB)",
        sourceUrl: downloadUrl(epub.name),
      });
    }
  }

  return null;
}

function inferInternetArchiveIdFromOpenLibrary(resource: BookResource): string | null {
  if (resource.previewUrl?.includes("archive.org/details/")) {
    const match = resource.previewUrl.match(/archive\.org\/details\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  }

  return null;
}

async function fetchWikisourcePageHtml(lang: "zh", title: string): Promise<string | null> {
  const params = new URLSearchParams({
    action: "parse",
    page: title,
    prop: "text",
    format: "json",
    formatversion: "2",
    redirects: "1",
    variant: "zh-cn",
    uselang: "zh-cn",
  });

  const payload = await fetchJson<{ parse?: { text?: string } }>(
    `https://${lang}.wikisource.org/w/api.php?${params.toString()}`,
  );

  return payload.parse?.text ?? null;
}

function extractWikisourcePageTitle(sourceUrl: string | undefined): string | null {
  if (!sourceUrl) {
    return null;
  }

  const match = sourceUrl.match(/wikisource\.org\/wiki\/(.+)$/);
  if (!match) {
    return null;
  }

  try {
    return decodeURIComponent(match[1]).replaceAll("_", " ");
  } catch {
    return match[1].replaceAll("_", " ");
  }
}

function cleanWikisourceHtml(html: string): string {
  let working = html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "");

  // Drop balanced div blocks for known boilerplate classes (license / audio / spoken).
  for (const className of ["licenseContainer", "licensetpl", "spoken", "headertemplate", "header_notes"]) {
    working = removeBalancedDiv(working, className);
  }

  return working
    .replace(/<table[\s\S]*?<\/table>/gi, "")
    .replace(/<div class="(?:noprint|reference|navigation)[\s\S]*?<\/div>/gi, "")
    .replace(/<sup class="reference"[\s\S]*?<\/sup>/gi, "");
}

function removeBalancedDiv(html: string, className: string): string {
  const opener = new RegExp(`<div\\b[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`, "i");
  let result = html;
  let safety = 0;

  while (safety++ < 10) {
    const match = opener.exec(result);
    if (!match) break;
    const start = match.index;
    let depth = 1;
    let i = start + match[0].length;
    const len = result.length;

    while (i < len && depth > 0) {
      if (result.startsWith("<div", i)) {
        const closeBracket = result.indexOf(">", i);
        if (closeBracket < 0) break;
        depth += 1;
        i = closeBracket + 1;
      } else if (result.startsWith("</div>", i)) {
        depth -= 1;
        i += 6;
      } else {
        i += 1;
      }
    }

    if (depth !== 0) break;
    result = result.slice(0, start) + result.slice(i);
  }

  return result;
}

const WIKISOURCE_BOILERPLATE_PATTERNS: RegExp[] = [
  /此(?:先秦)?作品(?:在全世界)?[^。\n]*?公有领域[^。\n]*[。\.]?/g,
  /作者逝世(?:已经)?超过\s*\d+\s*年[^。\n]*[。\.]?/g,
  /作品于\s*\d{4}\s*年\s*\d+\s*月\s*\d+\s*日之前出版[。\.]?/g,
  /[（(]\s*收听帮助\s*[)）]/g,
  /更多有声文献/g,
  /此录音(?:根据)?[^。\n]*录制[^。\n]*[。\.]?/g,
];

function stripWikisourceBoilerplate(text: string): string {
  let result = text;
  for (const pattern of WIKISOURCE_BOILERPLATE_PATTERNS) {
    result = result.replace(pattern, "");
  }

  return result
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (trimmed === "[编辑]" || trimmed === "[edit]") return false;
      if (/^\s*\[\d+\]\s*$/.test(trimmed)) return false;
      return true;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractWikisourceSubpageTitles(html: string, parentTitle: string): string[] {
  const re = /<a\s+href="\/wiki\/([^"#?]+)"/gi;
  const titles: string[] = [];
  const seen = new Set<string>();
  const prefix = `${parentTitle.replaceAll("_", " ")}/`;
  let match: RegExpExecArray | null;

  while ((match = re.exec(html)) !== null) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(match[1]).replaceAll("_", " ");
    } catch {
      decoded = match[1].replaceAll("_", " ");
    }

    if (!decoded.startsWith(prefix)) {
      continue;
    }

    if (decoded.includes(":")) {
      continue;
    }

    if (!seen.has(decoded)) {
      seen.add(decoded);
      titles.push(decoded);
    }

    if (titles.length >= 60) {
      break;
    }
  }

  return titles;
}

async function fetchWikisourceAggregate(lang: "zh", titles: string[]): Promise<string> {
  const parts: string[] = [];
  let total = 0;

  for (const title of titles) {
    if (total > MAX_CONTENT_CHARS) {
      break;
    }

    try {
      const html = await fetchWikisourcePageHtml(lang, title);
      if (!html) {
        continue;
      }

      const text = stripWikisourceBoilerplate(htmlToReadableText(cleanWikisourceHtml(html)));
      if (text.trim().length < 80) {
        continue;
      }

      parts.push(`\n\n## ${title.split("/").pop() ?? title}\n\n${text}`);
      total += text.length;
    } catch {
      // Skip pages that fail; aggregation is best-effort.
    }
  }

  return parts.join("\n");
}

async function fetchEpubText(url: string): Promise<string | null> {
  try {
    const buffer = await fetchArrayBuffer(url);
    const zip = await JSZip.loadAsync(buffer);
    const entries = Object.values(zip.files)
      .filter((entry) => !entry.dir)
      .filter((entry) => /\.(xhtml|html|htm)$/i.test(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (entries.length === 0) {
      return null;
    }

    const parts: string[] = [];
    let total = 0;

    for (const entry of entries) {
      if (total > MAX_CONTENT_CHARS) {
        break;
      }

      const html = await entry.async("text");
      const text = htmlToReadableText(html);
      if (text.trim().length < 80) {
        continue;
      }

      parts.push(text);
      total += text.length;
    }

    return parts.join("\n\n");
  } catch {
    return null;
  }
}

function htmlToReadableText(html: string): string {
  let working = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<header[\s\S]*?<\/header>/gi, "")
    .replace(/<footer[\s\S]*?<\/footer>/gi, "");

  working = working.replace(/<\s*(h[1-3])[^>]*>([\s\S]*?)<\/\s*\1\s*>/gi, (_, _tag, inner) => {
    const text = stripTags(inner).trim();
    return text ? `\n\n## ${text}\n\n` : "\n\n";
  });

  working = working.replace(/<\s*(p|li|blockquote|div)[^>]*>([\s\S]*?)<\/\s*\1\s*>/gi, (_, _tag, inner) => {
    const text = stripTags(inner).trim();
    return text ? `${text}\n\n` : "";
  });

  working = working.replace(/<br\s*\/?>(?=\s*)/gi, "\n");
  working = stripTags(working);
  working = decodeHtmlEntities(working);

  return working
    .replace(/\r\n/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stripTags(value: string): string {
  return value.replace(/<[^>]+>/g, "");
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&hellip;/g, "…")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function stripGutenbergBoilerplate(text: string): string {
  const startMatch = text.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG[^*]+\*\*\*/i);
  const endMatch = text.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG[^*]+\*\*\*/i);

  let result = text;
  if (startMatch?.index !== undefined) {
    result = result.slice(startMatch.index + startMatch[0].length);
  }
  if (endMatch) {
    const endIndex = result.indexOf(endMatch[0]);
    if (endIndex >= 0) {
      result = result.slice(0, endIndex);
    }
  }

  return result.trim();
}

function pickFormat(formats: Record<string, string>, prefix: string): string | undefined {
  const entry = Object.entries(formats).find(([mime, url]) => mime.startsWith(prefix) && !url.endsWith(".zip"));
  return entry?.[1];
}

function arrayFirst(value: string | string[] | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  return Array.isArray(value) ? value[0] : value;
}

function finalize(input: FetchedBook): FetchedBook {
  const trimmed = input.content.trim();
  const truncated =
    trimmed.length > MAX_CONTENT_CHARS
      ? `${trimmed.slice(0, MAX_CONTENT_CHARS)}\n\n[内容已截断：仅保留前 ${MAX_CONTENT_CHARS.toLocaleString("zh-CN")} 个字符。]`
      : trimmed;

  return {
    ...input,
    content: truncated,
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await timedFetch(url, {
    headers: { accept: "application/json", "user-agent": USER_AGENT },
  });
  if (!response.ok) {
    throw new Error(`Fetch failed: ${response.status} ${url}`);
  }
  return response.json() as Promise<T>;
}

async function fetchText(url: string): Promise<string> {
  const response = await timedFetch(url, {
    headers: { "user-agent": USER_AGENT },
  });
  if (!response.ok) {
    throw new Error(`Fetch failed: ${response.status} ${url}`);
  }
  return response.text();
}

async function fetchArrayBuffer(url: string): Promise<ArrayBuffer> {
  const response = await timedFetch(url, {
    headers: { "user-agent": USER_AGENT },
  });
  if (!response.ok) {
    throw new Error(`Fetch failed: ${response.status} ${url}`);
  }
  return response.arrayBuffer();
}

const SIMPLIFY_ENDPOINT = "https://zh.wikibooks.org/w/api.php";
const SIMPLIFY_CHUNK_CHARS = 40_000;

export async function simplifyChinese(text: string): Promise<string> {
  if (!text || !/[一-鿿]/.test(text)) {
    return text;
  }

  if (text.length <= SIMPLIFY_CHUNK_CHARS) {
    return convertChunk(text);
  }

  const chunks = chunkAtParagraphBoundary(text, SIMPLIFY_CHUNK_CHARS);
  const converted = await Promise.all(chunks.map((chunk) => convertChunk(chunk)));
  return converted.join("\n\n");
}

async function convertChunk(text: string): Promise<string> {
  const ZWSP = "​";
  const wrapped = text
    .split("\n")
    .map((line) => (line ? ZWSP + line : line))
    .join("\n");

  const params = new URLSearchParams({
    action: "parse",
    text: wrapped,
    prop: "text",
    format: "json",
    formatversion: "2",
    disablelimitreport: "1",
    disabletoc: "1",
    disableeditsection: "1",
    variant: "zh-cn",
    uselang: "zh-cn",
    contentmodel: "wikitext",
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    const response = await fetch(SIMPLIFY_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "user-agent": USER_AGENT,
      },
      body: params.toString(),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!response.ok) {
      return text;
    }

    const data = (await response.json()) as { parse?: { text?: string } };
    let html = data.parse?.text ?? "";

    if (!html) {
      return text;
    }

    html = html
      .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
      .replace(/<p[^>]*>/gi, "")
      .replace(/<\/p>/gi, "");

    const stripped = stripTags(html);
    const decoded = decodeHtmlEntities(stripped);
    return decoded.replace(/​/g, "").trim();
  } catch {
    return text;
  }
}

function chunkAtParagraphBoundary(text: string, target: number): string[] {
  const paragraphs = text.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    if (current.length + paragraph.length + 2 > target && current.length > 0) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = current ? `${current}\n\n${paragraph}` : paragraph;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

async function timedFetch(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      next: { revalidate: 60 * 60 * 6 },
    });
  } finally {
    clearTimeout(timer);
  }
}
