import { type BookResource } from "@/lib/book-resources";
import { simplifyChinese } from "@/lib/server/book-fetch";

type OpenLibraryDoc = {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  subject?: string[];
  has_fulltext?: boolean;
  public_scan_b?: boolean;
  ebook_access?: string;
  ia?: string[];
  isbn?: string[];
  ratings_average?: number;
  ratings_count?: number;
};

type GoogleBookItem = {
  id: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    publishedDate?: string;
    description?: string;
    categories?: string[];
    averageRating?: number;
    ratingsCount?: number;
    imageLinks?: {
      thumbnail?: string;
    };
    industryIdentifiers?: Array<{
      type: string;
      identifier: string;
    }>;
    previewLink?: string;
    infoLink?: string;
  };
  accessInfo?: {
    viewability?: string;
    publicDomain?: boolean;
    webReaderLink?: string;
  };
};

type InternetArchiveDoc = {
  identifier?: string;
  title?: string;
  creator?: string | string[];
  year?: string;
  date?: string;
  subject?: string | string[];
  description?: string | string[];
  mediatype?: string;
  downloads?: number;
};

type GutendexBook = {
  id: number;
  title?: string;
  authors?: Array<{
    name?: string;
    birth_year?: number;
    death_year?: number;
  }>;
  subjects?: string[];
  bookshelves?: string[];
  languages?: string[];
  copyright?: boolean;
  media_type?: string;
  formats?: Record<string, string>;
  download_count?: number;
};

type MediaWikiSearchResult = {
  pageid?: number;
  title?: string;
  snippet?: string;
  timestamp?: string;
};

export async function searchProviders(query: string): Promise<BookResource[]> {
  const [zhihai, wikisource, gutendex, openLibrary, googleBooks, internetArchive] = await Promise.all([
    settleProvider("zhihai", createZhihaiBlockedResource(query)),
    settleProvider("wikisource", searchChineseWikisource(query)),
    settleProvider("gutendex", searchGutendex(query)),
    settleProvider("openlibrary", searchOpenLibrary(query)),
    settleProvider("google", searchGoogleBooks(query)),
    settleProvider("internetarchive", searchInternetArchive(query)),
  ]);

  const resources = [
    ...zhihai,
    ...wikisource,
    ...gutendex,
    ...openLibrary,
    ...googleBooks,
    ...internetArchive,
  ];

  return mergeResources(resources).slice(0, 24);
}

async function searchChineseWikisource(query: string): Promise<BookResource[]> {
  const params = new URLSearchParams({
    action: "query",
    list: "search",
    srsearch: query,
    srlimit: "10",
    srnamespace: "0",
    format: "json",
    formatversion: "2",
    variant: "zh-cn",
    uselang: "zh-cn",
  });

  const payload = await fetchJson<{
    query?: {
      search?: MediaWikiSearchResult[];
    };
  }>(`https://zh.wikisource.org/w/api.php?${params.toString()}`);

  const items = (payload.query?.search ?? []).filter((item) => item.title);
  const rawSnippets = items.map((item) => stripHtml(item.snippet ?? ""));
  const rawTitles = items.map((item) => item.title ?? "未命名文本");
  const [titles, descriptions] = await Promise.all([
    Promise.all(rawTitles.map((value) => simplifyChinese(value))),
    Promise.all(rawSnippets.map((value) => simplifyChinese(value))),
  ]);

  return items.map((item, index) => {
    const canonicalTitle = item.title ?? "未命名文本";
    const displayTitle = titles[index]?.trim() || canonicalTitle;
    const urlTitle = encodeURIComponent(canonicalTitle.replaceAll(" ", "_"));

    return {
      id: `zhwikisource:${item.pageid ?? canonicalTitle}`,
      title: displayTitle,
      authors: ["中文维基文库"],
      description: descriptions[index]?.trim() || rawSnippets[index] || "",
      subjects: ["中文维基文库", "公开文本"],
      sourceNames: ["中文维基文库"],
      sourceUrl: `https://zh.wikisource.org/wiki/${urlTitle}`,
      previewUrl: `https://zh.wikisource.org/wiki/${urlTitle}`,
      access: "public_domain",
      hasFullText: true,
      note:
        "来自中文维基文库的公开文本结果。后续可通过 MediaWiki API 拉取页面正文并进入全文级分析。",
    };
  });
}

async function searchGutendex(query: string): Promise<BookResource[]> {
  const params = new URLSearchParams({
    search: query,
  });

  const payload = await fetchJson<{
    results?: GutendexBook[];
  }>(`https://gutendex.com/books/?${params.toString()}`);

  return (payload.results ?? []).slice(0, 10).map((book) => {
    const htmlUrl = pickFormat(book.formats, "text/html");
    const textUrl = pickFormat(book.formats, "text/plain");
    const epubUrl = pickFormat(book.formats, "application/epub+zip");
    const sourceUrl = htmlUrl ?? `https://www.gutenberg.org/ebooks/${book.id}`;

    return {
      id: `gutendex:${book.id}`,
      title: book.title ?? "未命名图书",
      authors: book.authors?.map((author) => author.name).filter(Boolean).slice(0, 4) as string[] ?? [],
      subjects: [...(book.subjects ?? []), ...(book.bookshelves ?? [])].slice(0, 18),
      sourceNames: ["Project Gutenberg"],
      sourceUrl,
      previewUrl: epubUrl ?? textUrl ?? sourceUrl,
      access: book.copyright ? "metadata" : "public_domain",
      hasFullText: Boolean(textUrl || epubUrl || htmlUrl),
      ratingsCount: book.download_count,
      note: textUrl || epubUrl
        ? "Project Gutenberg 公版书资源，可作为后续全文抓取和深度分析的数据源。"
        : "Project Gutenberg 元数据结果，当前没有识别到可直接抓取的文本格式。",
    };
  });
}

async function searchOpenLibrary(query: string): Promise<BookResource[]> {
  const params = new URLSearchParams({
    q: query,
    limit: "10",
    fields:
      "key,title,author_name,first_publish_year,cover_i,subject,has_fulltext,public_scan_b,ia,ebook_access,isbn,ratings_average,ratings_count",
  });

  const payload = await fetchJson<{ docs?: OpenLibraryDoc[] }>(
    `https://openlibrary.org/search.json?${params.toString()}`,
  );

  return (payload.docs ?? [])
    .filter((doc) => doc.title)
    .map((doc) => {
      const publicDomain = Boolean(doc.public_scan_b);
      const borrowable = doc.ebook_access === "borrowable" || doc.ebook_access === "printdisabled";
      const access: BookResource["access"] = publicDomain
        ? "public_domain"
        : borrowable
          ? "borrow"
          : doc.has_fulltext
            ? "preview"
            : "metadata";

      return {
        id: `openlibrary:${doc.key ?? doc.title}`,
        title: doc.title ?? "未命名图书",
        authors: doc.author_name?.slice(0, 4) ?? [],
        year: doc.first_publish_year,
        coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : undefined,
        subjects: doc.subject?.slice(0, 18) ?? [],
        isbn: doc.isbn?.[0],
        sourceNames: ["Open Library"],
        sourceUrl: doc.key ? `https://openlibrary.org${doc.key}` : "https://openlibrary.org",
        previewUrl: doc.ia?.[0] ? `https://archive.org/details/${doc.ia[0]}` : undefined,
        access,
        hasFullText: Boolean(doc.has_fulltext),
        rating: doc.ratings_average,
        ratingsCount: doc.ratings_count,
      };
    });
}

async function searchGoogleBooks(query: string): Promise<BookResource[]> {
  const params = new URLSearchParams({
    q: query,
    maxResults: "10",
    printType: "books",
  });

  const payload = await fetchJson<{ items?: GoogleBookItem[] }>(
    `https://www.googleapis.com/books/v1/volumes?${params.toString()}`,
  );

  return (payload.items ?? [])
    .filter((item) => item.volumeInfo?.title)
    .map((item) => {
      const info = item.volumeInfo;
      const accessInfo = item.accessInfo;
      const isbn = info?.industryIdentifiers?.find((identifier) =>
        identifier.type.includes("ISBN"),
      )?.identifier;
      const year = parsePublishedYear(info?.publishedDate);
      const publicDomain = Boolean(accessInfo?.publicDomain);
      const access: BookResource["access"] = publicDomain
        ? "public_domain"
        : accessInfo?.viewability && accessInfo.viewability !== "NO_PAGES"
          ? "preview"
          : "metadata";

      return {
        id: `google:${item.id}`,
        title: info?.title ?? "未命名图书",
        authors: info?.authors?.slice(0, 4) ?? [],
        year,
        coverUrl: info?.imageLinks?.thumbnail?.replace("http://", "https://"),
        description: info?.description,
        subjects: info?.categories?.slice(0, 12) ?? [],
        isbn,
        sourceNames: ["Google Books"],
        sourceUrl: info?.infoLink,
        previewUrl: accessInfo?.webReaderLink ?? info?.previewLink,
        access,
        hasFullText: publicDomain,
        rating: info?.averageRating,
        ratingsCount: info?.ratingsCount,
      };
    });
}

async function searchInternetArchive(query: string): Promise<BookResource[]> {
  const params = new URLSearchParams({
    q: `title:(${query}) AND mediatype:texts`,
    fl: "identifier,title,creator,year,date,subject,description,mediatype,downloads",
    rows: "10",
    output: "json",
  });

  const payload = await fetchJson<{
    response?: {
      docs?: InternetArchiveDoc[];
    };
  }>(`https://archive.org/advancedsearch.php?${params.toString()}`);

  return (payload.response?.docs ?? [])
    .filter((doc) => doc.identifier && doc.title)
    .map((doc) => {
      const identifier = doc.identifier ?? "";

      return {
        id: `internetarchive:${identifier}`,
        title: doc.title ?? "未命名图书",
        authors: normalizeList(doc.creator).slice(0, 4),
        year: parsePublishedYear(doc.year ?? doc.date),
        coverUrl: `https://archive.org/services/img/${identifier}`,
        description: normalizeList(doc.description).join("\n"),
        subjects: normalizeList(doc.subject).slice(0, 16),
        sourceNames: ["Internet Archive"],
        sourceUrl: `https://archive.org/details/${identifier}`,
        previewUrl: `https://archive.org/details/${identifier}`,
        access: "preview",
        hasFullText: true,
        ratingsCount: doc.downloads,
      };
    });
}

async function createZhihaiBlockedResource(query: string): Promise<BookResource[]> {
  const searchUrl = `https://www.zhihailib.com/search?keyword=${encodeURIComponent(query)}`;

  return [{
    id: `zhihai:blocked:${query}`,
    title: `知海图书馆：${query}`,
    authors: ["知海图书馆"],
    description:
      "知海图书馆搜索页当前被 robots.txt 禁止自动抓取，并受 Cloudflare challenge 保护。BookView 不能绕过站点防护爬取搜索结果，但可以把它作为外部搜书源入口；如果你有站点授权/API，后续可把这个 provider 升级为自动结果解析。",
    subjects: ["外部搜书入口", "知海图书馆", "需授权自动抓取"],
    sourceNames: ["知海图书馆"],
    sourceUrl: searchUrl,
    previewUrl: searchUrl,
    access: "unknown",
    hasFullText: false,
    kind: "blocked_source",
    note:
      "未自动爬取知海搜索页。原因：robots.txt 禁止 /search/，且 Cloudflare challenge 表明站点不希望普通爬虫访问。可行替代：站方授权 API、用户侧浏览器插件读取当前可见结果、用户手动导入结果。",
  }];
}

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  const response = await fetch(url, {
    headers: {
      accept: "application/json",
    },
    signal: controller.signal,
    next: {
      revalidate: 60 * 60,
    },
  }).finally(() => clearTimeout(timeout));

  if (!response.ok) {
    throw new Error(`Search provider failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

async function settleProvider<T>(name: string, promise: Promise<T>): Promise<T | []> {
  try {
    return await promise;
  } catch (error) {
    console.warn(`[book-search] ${name} failed`, error);
    return [];
  }
}

function mergeResources(resources: BookResource[]): BookResource[] {
  const byKey = new Map<string, BookResource>();

  for (const resource of resources) {
    if (resource.kind === "blocked_source") {
      byKey.set(resource.id, resource);
      continue;
    }

    const key = `${normalizeKey(resource.title)}:${normalizeKey(resource.authors[0] ?? "")}`;
    const existing = byKey.get(key);

    if (!existing) {
      byKey.set(key, resource);
      continue;
    }

    byKey.set(key, {
      ...existing,
      coverUrl: existing.coverUrl ?? resource.coverUrl,
      description: existing.description ?? resource.description,
      subjects: Array.from(new Set([...existing.subjects, ...resource.subjects])).slice(0, 18),
      isbn: existing.isbn ?? resource.isbn,
      sourceNames: Array.from(new Set([...existing.sourceNames, ...resource.sourceNames])),
      sourceUrl: existing.sourceUrl ?? resource.sourceUrl,
      previewUrl: existing.previewUrl ?? resource.previewUrl,
      access: rankAccess(resource.access) > rankAccess(existing.access) ? resource.access : existing.access,
      hasFullText: existing.hasFullText || resource.hasFullText,
      rating: existing.rating ?? resource.rating,
      ratingsCount: existing.ratingsCount ?? resource.ratingsCount,
    });
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (a.kind === "blocked_source" && b.kind !== "blocked_source") {
      return -1;
    }

    if (b.kind === "blocked_source" && a.kind !== "blocked_source") {
      return 1;
    }

    const accessDiff = rankAccess(b.access) - rankAccess(a.access);
    if (accessDiff !== 0) {
      return accessDiff;
    }

    return (b.ratingsCount ?? 0) - (a.ratingsCount ?? 0);
  });
}

function rankAccess(access: BookResource["access"]): number {
  switch (access) {
    case "public_domain":
      return 4;
    case "borrow":
      return 3;
    case "preview":
      return 2;
    case "metadata":
      return 1;
    default:
      return 0;
  }
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, "");
}

function normalizeList(value?: string | string[]): string[] {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
}

function pickFormat(formats: Record<string, string> | undefined, prefix: string): string | undefined {
  if (!formats) {
    return undefined;
  }

  return Object.entries(formats).find(([mime]) => mime.startsWith(prefix))?.[1];
}

function parsePublishedYear(value?: string): number | undefined {
  if (!value) {
    return undefined;
  }

  const year = value.match(/\d{4}/)?.[0];
  return year ? Number(year) : undefined;
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}
