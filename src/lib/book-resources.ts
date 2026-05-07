import { type BookAnalysis, type BookSource, type SourceFormat } from "@/lib/book-analysis";

export type FetchedBook = {
  title: string;
  author: string;
  content: string;
  format: SourceFormat;
  sourceLabel: string;
  sourceUrl?: string;
  notice?: string;
};

export type FetchBookResult =
  | { status: "ok"; book: FetchedBook }
  | { status: "unavailable" }
  | { status: "error"; error: string };

export type AnalyzeBookResult =
  | {
      status: "ok";
      source: BookSource;
      report: BookAnalysis;
      fetchNotice?: string;
      fetchedSourceLabel?: string;
      scope: "full_text" | "metadata";
    }
  | { status: "error"; error: string }
  | { status: "no_content"; error?: string };

export type BookResource = {
  id: string;
  title: string;
  authors: string[];
  year?: number;
  coverUrl?: string;
  description?: string;
  subjects: string[];
  isbn?: string;
  sourceNames: string[];
  sourceUrl?: string;
  previewUrl?: string;
  access: "metadata" | "preview" | "public_domain" | "borrow" | "unknown";
  hasFullText: boolean;
  rating?: number;
  ratingsCount?: number;
  kind?: "book" | "external_search" | "blocked_source";
  note?: string;
};

export async function searchBookResources(query: string): Promise<BookResource[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const params = new URLSearchParams({
    q: trimmed,
  });
  const response = await fetch(`/api/book-search?${params.toString()}`);

  if (!response.ok) {
    throw new Error("搜书服务暂时不可用。");
  }

  const payload = (await response.json()) as {
    resources?: BookResource[];
  };

  return payload.resources ?? [];
}

export async function analyzeBookWithLlmApi(input: {
  resource?: BookResource;
  source?: BookSource;
}): Promise<AnalyzeBookResult> {
  const response = await fetch("/api/book-analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    return { status: "error", error: `分析服务失败：${response.status}` };
  }

  const payload = (await response.json()) as AnalyzeBookResult;
  return payload;
}

export async function fetchBookFullText(resource: BookResource): Promise<FetchBookResult> {
  const response = await fetch("/api/book-fetch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ resource }),
  });

  if (!response.ok) {
    return {
      status: "error",
      error: `全文抓取服务失败：${response.status}`,
    };
  }

  const payload = (await response.json()) as FetchBookResult;
  return payload;
}

export function fetchedBookToAnalysisInput(
  resource: BookResource,
  fetched: FetchedBook,
): {
  title: string;
  author: string;
  goal: string;
  content: string;
  format: SourceFormat;
  analysisScope: "full_text";
} {
  const noticeBlock = fetched.notice
    ? `\n\n> 来源说明：${fetched.notice}`
    : "";

  return {
    title: fetched.title || resource.title,
    author: fetched.author || resource.authors.join("、") || "未知作者",
    goal: "我希望基于全文判断这本书的结构、核心论点和阅读价值",
    format: fetched.format,
    analysisScope: "full_text",
    content: `${fetched.content}${noticeBlock}`,
  };
}

export function resourceToAnalysisInput(resource: BookResource): {
  title: string;
  author: string;
  goal: string;
  content: string;
  format: SourceFormat;
  analysisScope: "metadata";
} {
  const authors = resource.authors.join("、") || "未知作者";
  const subjects = resource.subjects.slice(0, 16).join("、") || "暂无主题标签";
  const accessText = formatAccess(resource);
  const note = resource.note ? `\n\n## 来源说明\n\n${resource.note}` : "";
  const description =
    resource.description ||
    "当前资源没有提供完整简介，只能基于书名、作者、主题标签、出版信息和可访问状态生成预分析。";

  return {
    title: resource.title,
    author: authors,
    goal: "我想先判断这本书是否值得进一步阅读或获取全文",
    format: "plain_text",
    analysisScope: "metadata",
    content: `# ${resource.title}

## 图书身份

书名：${resource.title}
作者：${authors}
出版年份：${resource.year ?? "未知"}
ISBN：${resource.isbn ?? "未知"}
资源来源：${resource.sourceNames.join("、")}
访问状态：${accessText}

## 图书简介

${stripHtml(description)}
${note}

## 主题标签

${subjects}

## 资源判断

这条记录来自图书资源搜索。系统可以先根据简介、主题、作者、出版信息和可访问状态生成元数据级分析。如果后续拿到公版全文、授权全文或用户上传内容，才应该升级为全文深度分析。

## 分析目标

先回答这本书大概讨论什么、可能适合谁、是否值得进一步寻找全文或加入阅读计划。`,
  };
}

export function formatAccess(resource: BookResource): string {
  switch (resource.access) {
    case "public_domain":
      return "公版或公开全文";
    case "preview":
      return "可预览";
    case "borrow":
      return "可借阅";
    case "metadata":
      return "仅元数据";
    default:
      return "未知";
  }
}

export function parseZhihaiPastedResults(input: string): BookResource[] {
  const text = input.trim();
  if (!text) {
    return [];
  }

  if (looksLikeHtml(text)) {
    return parseZhihaiHtml(text);
  }

  return parseZhihaiPlainText(text);
}

function parseZhihaiHtml(html: string): BookResource[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const links = Array.from(doc.querySelectorAll("a"))
    .map((anchor) => ({
      title: cleanTitle(anchor.textContent ?? ""),
      href: anchor.getAttribute("href") ?? "",
    }))
    .filter((link) => link.title.length >= 2)
    .filter((link) => !/登录|注册|首页|分类|搜索|下载|更多/.test(link.title));

  return dedupeResources(
    links.slice(0, 30).map((link) =>
      createZhihaiImportedResource({
        title: link.title,
        sourceUrl: absolutizeZhihaiUrl(link.href),
        description: "从用户复制的知海图书馆页面 HTML 中解析出的可见结果。",
      }),
    ),
  );
}

function parseZhihaiPlainText(text: string): BookResource[] {
  const lines = text
    .split("\n")
    .map((line) => cleanTitle(line))
    .filter(Boolean);
  const resources: BookResource[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (line.length < 2 || line.length > 120) {
      continue;
    }

    if (/登录|注册|首页|分类|搜索|上一页|下一页|Copyright|©/.test(line)) {
      continue;
    }

    const next = lines[index + 1] ?? "";
    const author = extractAuthor(next);

    resources.push(
      createZhihaiImportedResource({
        title: line,
        authors: author ? [author] : [],
        description: "从用户复制的知海图书馆页面文本中解析出的可见结果。",
      }),
    );

    if (resources.length >= 24) {
      break;
    }
  }

  return dedupeResources(resources);
}

function createZhihaiImportedResource(input: {
  title: string;
  authors?: string[];
  sourceUrl?: string;
  description: string;
}): BookResource {
  return {
    id: `zhihai-import:${input.title}:${input.sourceUrl ?? ""}`,
    title: input.title,
    authors: input.authors?.length ? input.authors : ["知海图书馆导入"],
    description: input.description,
    subjects: ["知海图书馆", "用户导入结果"],
    sourceNames: ["知海图书馆"],
    sourceUrl: input.sourceUrl,
    previewUrl: input.sourceUrl,
    access: "unknown",
    hasFullText: false,
    kind: "book",
    note:
      "这条结果来自用户在知海图书馆页面中手动复制的可见内容。BookView 未绕过站点防护，未自动爬取搜索页，也未下载图书文件。",
  };
}

function dedupeResources(resources: BookResource[]): BookResource[] {
  const seen = new Set<string>();
  const result: BookResource[] = [];

  for (const resource of resources) {
    const key = resource.title.toLowerCase();
    if (!seen.has(key)) {
      result.push(resource);
      seen.add(key);
    }
  }

  return result;
}

function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function cleanTitle(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/^[-•·*#\d.、\s]+/, "")
    .trim();
}

function extractAuthor(value: string): string {
  const hit = value.match(/(?:作者|Author)[:：]?\s*([^｜|/，,]+)/i);
  return hit?.[1]?.trim() ?? "";
}

function absolutizeZhihaiUrl(value: string): string | undefined {
  if (!value) {
    return undefined;
  }

  if (value.startsWith("http")) {
    return value;
  }

  if (value.startsWith("/")) {
    return `https://www.zhihailib.com${value}`;
  }

  return undefined;
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}
