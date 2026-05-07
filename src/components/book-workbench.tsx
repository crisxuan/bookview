"use client";

import {
  BookOpen,
  CheckCircle2,
  Clipboard,
  Download,
  ExternalLink,
  FileText,
  Globe2,
  Layers3,
  Library,
  MessageSquareText,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from "lucide-react";
import { type ChangeEvent, type ReactNode, useEffect, useMemo, useState } from "react";
import {
  analyzeBook,
  answerFromBook,
  buildBookSource,
  exportReportMarkdown,
  readBookFile,
  SAMPLE_BOOK_TEXT,
  type BookAnalysis,
  type BookSource,
  type SourceFormat,
} from "@/lib/book-analysis";
import {
  analyzeBookWithLlmApi,
  fetchBookFullText,
  fetchedBookToAnalysisInput,
  formatAccess,
  parseZhihaiPastedResults,
  resourceToAnalysisInput,
  searchBookResources,
  type BookResource,
} from "@/lib/book-resources";

type BookRecord = {
  source: BookSource;
  report: BookAnalysis;
};

type InputMode = "paste" | "upload";
type ReportView = "report" | "chapters" | "ask" | "source";

const STORAGE_KEY = "bookview.records.v1";

const breakdownLabels: Record<keyof BookAnalysis["score"]["breakdown"], string> = {
  informationDensity: "信息密度",
  ideaQuality: "观点质量",
  structureClarity: "结构清晰度",
  evidenceStrength: "论证可信度",
  practicalValue: "实践价值",
  readingExperience: "阅读体验",
  fit: "目标匹配",
};

export function BookWorkbench() {
  const [records, setRecords] = useState<BookRecord[]>([]);
  const [activeId, setActiveId] = useState("");
  const [mode, setMode] = useState<InputMode>("paste");
  const [view, setView] = useState<ReportView>("report");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [goal, setGoal] = useState("我想快速判断这本书是否值得精读");
  const [content, setContent] = useState("");
  const [sourceFormat, setSourceFormat] = useState<SourceFormat>("plain_text");
  const [fileName, setFileName] = useState("");
  const [query, setQuery] = useState("");
  const [resourceQuery, setResourceQuery] = useState("原则");
  const [resources, setResources] = useState<BookResource[]>([]);
  const [zhihaiPaste, setZhihaiPaste] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{
    answer: string;
    sources: string[];
  } | null>(null);
  const [error, setError] = useState("");
  const [resourceError, setResourceError] = useState("");
  const [resourceNotice, setResourceNotice] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [fetchingResourceId, setFetchingResourceId] = useState("");
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as BookRecord[];
          setRecords(parsed);
          setActiveId(parsed[0]?.source.id ?? "");
        }
      } catch {
        setError("本地数据读取失败，可以继续导入新书。");
      } finally {
        setIsHydrated(true);
      }
    }, 0);
  }, []);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }, [isHydrated, records]);

  const activeRecord = useMemo(
    () => records.find((record) => record.source.id === activeId) ?? records[0],
    [activeId, records],
  );

  const filteredRecords = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      return records;
    }

    return records.filter((record) =>
      `${record.source.title} ${record.source.author}`.toLowerCase().includes(term),
    );
  }, [query, records]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setError("");
    setFileName(file.name);

    try {
      const imported = await readBookFile(file);
      setContent(imported.content);
      setTitle((current) => current || imported.title);
      setSourceFormat(imported.format);
      setMode("upload");
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : "文件解析失败。");
    }
  }

  async function handleAnalyze() {
    setError("");

    if (content.trim().length < 200) {
      setError("内容太短，至少粘贴或上传一段完整章节。");
      return;
    }

    setIsAnalyzing(true);
    setAnswer(null);

    const source = buildBookSource({
      title,
      author,
      goal,
      content,
      format: sourceFormat,
      analysisScope: "full_text",
    });

    try {
      const llmResult = await analyzeBookWithLlmApi({ source });
      if (llmResult.status === "ok") {
        setRecords((current) => [{ source: llmResult.source, report: llmResult.report }, ...current]);
        setActiveId(llmResult.source.id);
        setView("report");
        return;
      }

      const reason =
        llmResult.status === "error"
          ? llmResult.error
          : llmResult.status === "no_content"
            ? "图书内容为空。"
            : "未知。";
      setError(`GPT 分析未完成（${reason}），已用本地启发式分析回退。`);
      const report = analyzeBook(source);
      setRecords((current) => [{ source, report }, ...current]);
      setActiveId(source.id);
      setView("report");
    } catch (analyzeError) {
      setError(analyzeError instanceof Error ? analyzeError.message : "分析失败。");
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleLoadSample() {
    setTitle("小型团队的长期主义");
    setAuthor("BookView 示例");
    setGoal("我想看清这本书的结构、核心观点和阅读价值");
    setContent(SAMPLE_BOOK_TEXT);
    setSourceFormat("markdown");
    setFileName("");
    setError("");
    setMode("paste");
  }

  async function handleResourceSearch() {
    setResourceError("");

    if (!resourceQuery.trim()) {
      setResourceError("先输入书名、作者或主题。");
      return;
    }

    setIsSearching(true);

    try {
      const nextResources = await searchBookResources(resourceQuery);
      setResources(nextResources);

      if (nextResources.length === 0) {
        setResourceError("没有找到结果，换个书名或作者试试。");
      }
    } catch (searchError) {
      setResourceError(searchError instanceof Error ? searchError.message : "在线搜索失败。");
    } finally {
      setIsSearching(false);
    }
  }

  async function handleFetchAndAnalyze(resource: BookResource) {
    setError("");
    setResourceError("");
    setResourceNotice("");
    setAnswer(null);
    setFetchingResourceId(resource.id);
    setIsAnalyzing(true);

    try {
      const llmResult = await analyzeBookWithLlmApi({ resource });

      if (llmResult.status === "ok") {
        const fetchPart = llmResult.fetchNotice ? `${llmResult.fetchNotice} ` : "";
        const scopeLabel = llmResult.scope === "full_text" ? "全文" : "元数据";
        setRecords((current) => [{ source: llmResult.source, report: llmResult.report }, ...current]);
        setActiveId(llmResult.source.id);
        setView("report");
        setResourceNotice(`${fetchPart}已用 GPT 完成${scopeLabel}级分析。`);
        return;
      }

      const fallbackReason =
        llmResult.status === "error"
          ? llmResult.error
          : llmResult.status === "no_content"
            ? "图书内容为空。"
            : "未知。";

      const fetchResult = resource.hasFullText
        ? await fetchBookFullText(resource)
        : ({ status: "unavailable" } as const);

      let input: ReturnType<typeof resourceToAnalysisInput> | ReturnType<typeof fetchedBookToAnalysisInput>;
      let notice = `GPT 分析未完成（${fallbackReason}），已切换到本地启发式分析。`;

      if (fetchResult.status === "ok") {
        input = fetchedBookToAnalysisInput(resource, fetchResult.book);
        notice = `${notice} 拉到 ${fetchResult.book.sourceLabel} 全文（约 ${fetchResult.book.content.length.toLocaleString("zh-CN")} 字符）。`;
      } else {
        input = resourceToAnalysisInput(resource);
        if (fetchResult.status === "error") {
          notice = `${notice} 同时全文拉取失败（${fetchResult.error}）。`;
        }
      }

      const source = buildBookSource(input);
      const report = analyzeBook(source);
      setRecords((current) => [{ source, report }, ...current]);
      setActiveId(source.id);
      setView("report");
      setResourceNotice(notice);
    } catch (analyzeError) {
      setResourceError(analyzeError instanceof Error ? analyzeError.message : "资源分析失败。");
    } finally {
      setFetchingResourceId("");
      setIsAnalyzing(false);
    }
  }

  function handleUseResource(resource: BookResource) {
    const input = resourceToAnalysisInput(resource);
    setTitle(input.title);
    setAuthor(input.author);
    setGoal(input.goal);
    setContent(input.content);
    setSourceFormat(input.format);
    setMode("paste");
  }

  function handleImportZhihaiPaste() {
    setResourceError("");
    const imported = parseZhihaiPastedResults(zhihaiPaste);

    if (imported.length === 0) {
      setResourceError("没有解析到可用结果。可以复制知海搜索结果区域的文字或页面 HTML 再试。");
      return;
    }

    setResources((current) => [...imported, ...current]);
    setZhihaiPaste("");
  }

  function handleDelete(id: string) {
    setRecords((current) => {
      const next = current.filter((record) => record.source.id !== id);
      setActiveId(next[0]?.source.id ?? "");
      return next;
    });
  }

  function handleAsk() {
    if (!activeRecord) {
      return;
    }

    setAnswer(answerFromBook(question, activeRecord.source));
  }

  function handleExport() {
    if (!activeRecord) {
      return;
    }

    const markdown = exportReportMarkdown(activeRecord.source, activeRecord.report);
    const blob = new Blob([markdown], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${activeRecord.source.title}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-[#f5f6f1] text-[#171915]">
      <header className="border-b border-[#d9ded4] bg-[#fbfcf8]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-4 md:flex-row md:items-center md:justify-between lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-[#234237] text-white shadow-sm">
              <BookOpen aria-hidden="true" size={22} />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-normal">BookView</h1>
              <p className="text-sm text-[#687064]">内容优先的图书智能解读工作台</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-sm md:min-w-[420px]">
            <Metric label="书籍" value={records.length.toString()} />
            <Metric
              label="章节"
              value={(activeRecord?.source.sections.length ?? 0).toString()}
            />
            <Metric
              label="置信度"
              value={
                activeRecord ? `${Math.round(activeRecord.report.score.confidence * 100)}%` : "-"
              }
            />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1500px] gap-0 lg:grid-cols-[360px_1fr]">
        <aside className="border-b border-[#d9ded4] bg-[#eef1ea] lg:min-h-[calc(100vh-81px)] lg:border-r lg:border-b-0">
          <div className="space-y-5 p-4 lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto lg:p-5">
            <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-4 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <Globe2 className="text-[#2d7c68]" aria-hidden="true" size={18} />
                <h2 className="font-semibold">在线图书馆</h2>
              </div>
              <div className="grid gap-3">
                <label className="flex h-10 items-center gap-2 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm">
                  <Search className="text-[#687064]" aria-hidden="true" size={16} />
                  <input
                    value={resourceQuery}
                    onChange={(event) => setResourceQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        void handleResourceSearch();
                      }
                    }}
                    placeholder="搜索书名、作者或主题"
                    className="min-w-0 flex-1 bg-transparent outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleResourceSearch}
                  disabled={isSearching}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#234237] px-3 text-sm font-semibold text-white transition hover:bg-[#2d5748] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSearching ? (
                    <RefreshCw aria-hidden="true" size={16} className="animate-spin" />
                  ) : (
                    <Search aria-hidden="true" size={16} />
                  )}
                  {isSearching ? "搜索中" : "搜索图书资源"}
                </button>

                <details className="rounded-lg border border-[#d9ded4] bg-[#f8faf5] p-3">
                  <summary className="text-sm font-semibold text-[#234237]">
                    导入知海可见结果
                  </summary>
                  <div className="mt-3 grid gap-2">
                    <textarea
                      value={zhihaiPaste}
                      onChange={(event) => setZhihaiPaste(event.target.value)}
                      className="min-h-28 resize-y rounded-md border border-[#cfd7c9] bg-white px-3 py-2 text-sm leading-6 outline-none transition focus:border-[#2d7c68] focus:ring-2 focus:ring-[#2d7c68]/15"
                      placeholder="在知海正常搜索后，复制页面中可见的搜索结果文字或 HTML，粘贴到这里"
                    />
                    <button
                      type="button"
                      onClick={handleImportZhihaiPaste}
                      className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm font-semibold text-[#234237] transition hover:bg-[#edf4ed]"
                    >
                      <Clipboard aria-hidden="true" size={15} />
                      解析并加入结果
                    </button>
                  </div>
                </details>

                {resourceError ? (
                  <div className="rounded-md border border-[#e5b4a4] bg-[#fff6f2] px-3 py-2 text-sm text-[#9a3e1f]">
                    {resourceError}
                  </div>
                ) : null}

                {resourceNotice ? (
                  <div className="rounded-md border border-[#cfd7c9] bg-[#f3f8ef] px-3 py-2 text-sm leading-6 text-[#3d4a3a]">
                    {resourceNotice}
                  </div>
                ) : null}

                <div className="max-h-[480px] space-y-3 overflow-y-auto pr-1">
                  {resources.map((resource) => (
                    <ResourceCard
                      key={resource.id}
                      resource={resource}
                      isFetching={fetchingResourceId === resource.id}
                      onAnalyze={() => void handleFetchAndAnalyze(resource)}
                      onUse={() => handleUseResource(resource)}
                    />
                  ))}
                  {resources.length === 0 ? (
                    <p className="rounded-md border border-dashed border-[#cfd7c9] px-3 py-4 text-sm leading-6 text-[#687064]">
                      先搜一本书，或导入知海页面中可见的搜索结果。
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-4 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="text-[#d0643b]" aria-hidden="true" size={18} />
                  <h2 className="font-semibold">全文分析</h2>
                </div>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex h-9 items-center gap-2 rounded-md border border-[#cfd7c9] px-3 text-sm font-medium text-[#234237] transition hover:bg-[#edf4ed]"
                >
                  <RefreshCw aria-hidden="true" size={15} />
                  示例
                </button>
              </div>

              <div className="mb-4 grid grid-cols-2 rounded-lg border border-[#cfd7c9] bg-[#f3f5ef] p-1">
                <SegmentButton active={mode === "paste"} onClick={() => setMode("paste")}>
                  <Clipboard aria-hidden="true" size={15} />
                  粘贴
                </SegmentButton>
                <SegmentButton active={mode === "upload"} onClick={() => setMode("upload")}>
                  <Upload aria-hidden="true" size={15} />
                  上传
                </SegmentButton>
              </div>

              <div className="grid gap-3">
                <label className="grid gap-1.5 text-sm font-medium">
                  书名
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className="h-10 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm outline-none transition focus:border-[#2d7c68] focus:ring-2 focus:ring-[#2d7c68]/15"
                    placeholder="未填写时会自动推断"
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  作者
                  <input
                    value={author}
                    onChange={(event) => setAuthor(event.target.value)}
                    className="h-10 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm outline-none transition focus:border-[#2d7c68] focus:ring-2 focus:ring-[#2d7c68]/15"
                    placeholder="可选"
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  阅读目标
                  <input
                    value={goal}
                    onChange={(event) => setGoal(event.target.value)}
                    className="h-10 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm outline-none transition focus:border-[#2d7c68] focus:ring-2 focus:ring-[#2d7c68]/15"
                  />
                </label>

                {mode === "upload" ? (
                  <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[#aebbaa] bg-[#f8faf5] px-4 text-center transition hover:border-[#2d7c68]">
                    <Upload className="text-[#2d7c68]" aria-hidden="true" size={24} />
                    <span className="text-sm font-medium">
                      {fileName || "选择 EPUB、TXT 或 Markdown"}
                    </span>
                    <span className="text-xs text-[#6a7166]">PDF 解析将在下一版接入</span>
                    <input
                      type="file"
                      accept=".epub,.txt,.md,.markdown"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                ) : (
                  <label className="grid gap-1.5 text-sm font-medium">
                    图书内容或资源素材
                    <textarea
                      value={content}
                      onChange={(event) => {
                        setContent(event.target.value);
                        setSourceFormat("plain_text");
                      }}
                      className="min-h-56 resize-y rounded-md border border-[#cfd7c9] bg-white px-3 py-3 text-sm leading-6 outline-none transition focus:border-[#2d7c68] focus:ring-2 focus:ring-[#2d7c68]/15"
                      placeholder="粘贴目录、章节、整本书文本，或先从在线图书馆载入资源素材"
                    />
                  </label>
                )}

                {error ? (
                  <div className="rounded-md border border-[#e5b4a4] bg-[#fff6f2] px-3 py-2 text-sm text-[#9a3e1f]">
                    {error}
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={isAnalyzing}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#234237] px-4 text-sm font-semibold text-white transition hover:bg-[#2d5748] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isAnalyzing ? (
                    <RefreshCw aria-hidden="true" size={17} className="animate-spin" />
                  ) : (
                    <Sparkles aria-hidden="true" size={17} />
                  )}
                  {isAnalyzing ? "GPT 思考中（约 1-3 分钟）" : "生成图书解读"}
                </button>
              </div>
            </section>

            <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-4 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <Library className="text-[#6e59b4]" aria-hidden="true" size={18} />
              <h2 className="font-semibold">我的分析</h2>
              </div>
              <label className="mb-3 flex h-10 items-center gap-2 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm">
                <Search className="text-[#687064]" aria-hidden="true" size={16} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索书名或作者"
                  className="min-w-0 flex-1 bg-transparent outline-none"
                />
              </label>
              <div className="space-y-2">
                {filteredRecords.length ? (
                  filteredRecords.map((record) => (
                    <button
                      type="button"
                      key={record.source.id}
                      onClick={() => {
                        setActiveId(record.source.id);
                        setView("report");
                      }}
                      className={`w-full rounded-lg border px-3 py-3 text-left transition ${
                        activeRecord?.source.id === record.source.id
                          ? "border-[#2d7c68] bg-[#edf7ef]"
                          : "border-[#d9ded4] bg-white hover:border-[#aebbaa]"
                      }`}
                    >
                      <span className="block truncate text-sm font-semibold">
                        {record.source.title}
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2 text-xs text-[#687064]">
                        <span className="truncate">{record.source.author}</span>
                        <span className="flex items-center gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              record.report.engine === "llm"
                                ? "bg-[#e7f1ff] text-[#1d4f8a]"
                                : "bg-[#fdecd1] text-[#8a5a14]"
                            }`}
                          >
                            {record.report.engine === "llm" ? "GPT" : "本地"}
                          </span>
                          <span>
                            {record.source.analysisScope === "metadata" ? "元数据" : record.report.score.total.toFixed(1)}
                          </span>
                        </span>
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="rounded-md border border-dashed border-[#cfd7c9] px-3 py-4 text-sm text-[#687064]">
                    暂无图书
                  </p>
                )}
              </div>
            </section>
          </div>
        </aside>

        <section className="min-w-0 p-4 lg:p-6">
          {activeRecord ? (
            <BookReportView
              record={activeRecord}
              view={view}
              setView={setView}
              onExport={handleExport}
              onDelete={() => handleDelete(activeRecord.source.id)}
              question={question}
              setQuestion={setQuestion}
              onAsk={handleAsk}
              answer={answer}
            />
          ) : (
            <EmptyState onLoadSample={handleLoadSample} />
          )}
        </section>
      </main>
    </div>
  );
}

function ResourceCard({
  resource,
  isFetching,
  onAnalyze,
  onUse,
}: {
  resource: BookResource;
  isFetching: boolean;
  onAnalyze: () => void;
  onUse: () => void;
}) {
  const fullTextCapable = resource.hasFullText && resource.kind !== "blocked_source";
  const primaryLabel = isFetching
    ? "GPT 分析中…"
    : fullTextCapable
      ? "分析这本书"
      : "AI 预分析";

  return (
    <article className="rounded-lg border border-[#d9ded4] bg-white p-3">
      <div className="grid grid-cols-[54px_1fr] gap-3">
        <div
          aria-hidden="true"
          className="h-20 rounded-md border border-[#e1e5dc] bg-[#eef1ea] bg-cover bg-center"
          style={{
            backgroundImage: resource.coverUrl ? `url(${resource.coverUrl})` : undefined,
          }}
        />
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-sm font-semibold leading-5">{resource.title}</h3>
          <p className="mt-1 truncate text-xs text-[#687064]">
            {resource.authors.join("、") || "未知作者"}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="rounded-md bg-[#edf7ef] px-2 py-0.5 text-xs font-medium text-[#2d7c68]">
              {resource.kind === "blocked_source" ? "需授权抓取" : formatAccess(resource)}
            </span>
            {resource.year ? (
              <span className="rounded-md bg-[#edf1e9] px-2 py-0.5 text-xs text-[#5a6357]">
                {resource.year}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {resource.subjects.length ? (
        <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#687064]">
          {resource.subjects.slice(0, 5).join("、")}
        </p>
      ) : null}

      <div className="mt-3 grid grid-cols-[1fr_1fr_32px] gap-2">
        {resource.kind === "blocked_source" && resource.sourceUrl ? (
          <a
            href={resource.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center justify-center rounded-md bg-[#234237] px-2 text-xs font-semibold text-white transition hover:bg-[#2d5748]"
          >
            打开站点
          </a>
        ) : (
          <button
            type="button"
            onClick={onAnalyze}
            disabled={isFetching}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-md bg-[#234237] px-2 text-xs font-semibold text-white transition hover:bg-[#2d5748] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isFetching ? <RefreshCw aria-hidden="true" size={13} className="animate-spin" /> : null}
            {primaryLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onUse}
          className="inline-flex h-8 items-center justify-center rounded-md border border-[#cfd7c9] px-2 text-xs font-semibold text-[#234237] transition hover:bg-[#edf4ed]"
        >
          载入素材
        </button>
        {resource.sourceUrl ? (
          <a
            href={resource.sourceUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`打开 ${resource.title} 的来源页面`}
            className="inline-flex size-8 items-center justify-center rounded-md border border-[#cfd7c9] text-[#687064] transition hover:bg-[#edf4ed] hover:text-[#234237]"
          >
            <ExternalLink aria-hidden="true" size={15} />
          </a>
        ) : (
          <span />
        )}
      </div>
    </article>
  );
}

function BookReportView({
  record,
  view,
  setView,
  onExport,
  onDelete,
  question,
  setQuestion,
  onAsk,
  answer,
}: {
  record: BookRecord;
  view: ReportView;
  setView: (view: ReportView) => void;
  onExport: () => void;
  onDelete: () => void;
  question: string;
  setQuestion: (value: string) => void;
  onAsk: () => void;
  answer: {
    answer: string;
    sources: string[];
  } | null;
}) {
  const { source, report } = record;

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-lg border border-[#d4dacd] bg-[#fbfcf8] shadow-sm">
        <div className="grid gap-0 xl:grid-cols-[1fr_320px]">
          <div className="p-5 lg:p-6">
            <div className="mb-5 flex flex-wrap items-center gap-2 text-sm text-[#687064]">
              <span className="rounded-md bg-[#edf1e9] px-2.5 py-1">{source.format}</span>
              <span className="rounded-md bg-[#edf1e9] px-2.5 py-1">
                {source.analysisScope === "metadata" ? "元数据级" : "全文级"}
              </span>
              <span
                className={`rounded-md px-2.5 py-1 font-medium ${
                  report.engine === "llm"
                    ? "bg-[#e7f1ff] text-[#1d4f8a]"
                    : "bg-[#fdecd1] text-[#8a5a14]"
                }`}
              >
                {report.engine === "llm" ? "GPT 分析" : "本地启发式（回退）"}
              </span>
              <span>{source.sections.length} 个章节/片段</span>
              <span>{source.content.length.toLocaleString("zh-CN")} 字符</span>
            </div>
            <h2 className="max-w-4xl text-3xl font-semibold leading-tight tracking-normal text-[#151713]">
              {source.title}
            </h2>
            <p className="mt-2 text-[#687064]">{source.author}</p>
            <p className="mt-5 max-w-4xl text-lg leading-8 text-[#2f332d]">
              {report.oneSentenceSummary}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Pill icon={<Target aria-hidden="true" size={15} />} text={report.readingAdvice.conclusion} />
              <Pill
                icon={<CheckCircle2 aria-hidden="true" size={15} />}
                text={`置信度 ${Math.round(report.score.confidence * 100)}%`}
              />
            </div>
          </div>
          <div className="border-t border-[#d9ded4] bg-[#eef1ea] p-5 xl:border-t-0 xl:border-l">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm text-[#687064]">综合评分</p>
                <p className="mt-1 text-5xl font-semibold text-[#234237]">
                  {report.score.total.toFixed(1)}
                </p>
              </div>
              <BookOpen className="text-[#d0643b]" aria-hidden="true" size={42} />
            </div>
            <p className="mt-4 text-sm leading-6 text-[#4f574c]">{report.score.rationale}</p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-4 gap-1 rounded-lg border border-[#cfd7c9] bg-[#eef1ea] p-1">
          <ViewButton active={view === "report"} onClick={() => setView("report")}>
            <Sparkles aria-hidden="true" size={15} />
            报告
          </ViewButton>
          <ViewButton active={view === "chapters"} onClick={() => setView("chapters")}>
            <Layers3 aria-hidden="true" size={15} />
            章节
          </ViewButton>
          <ViewButton active={view === "ask"} onClick={() => setView("ask")}>
            <MessageSquareText aria-hidden="true" size={15} />
            问书
          </ViewButton>
          <ViewButton active={view === "source"} onClick={() => setView("source")}>
            <FileText aria-hidden="true" size={15} />
            {source.analysisScope === "metadata" ? "素材" : "原文"}
          </ViewButton>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onExport}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm font-semibold text-[#234237] transition hover:bg-[#edf4ed]"
          >
            <Download aria-hidden="true" size={16} />
            Markdown
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-[#e1b8aa] bg-white px-3 text-sm font-semibold text-[#a14424] transition hover:bg-[#fff4ef]"
          >
            <Trash2 aria-hidden="true" size={16} />
            删除
          </button>
        </div>
      </div>

      {view === "report" ? <ReportPanel report={report} /> : null}
      {view === "chapters" ? <ChaptersPanel report={report} /> : null}
      {view === "ask" ? (
        <AskPanel
          question={question}
          setQuestion={setQuestion}
          onAsk={onAsk}
          answer={answer}
        />
      ) : null}
      {view === "source" ? <SourcePanel source={source} /> : null}
    </div>
  );
}

function ReportPanel({ report }: { report: BookAnalysis }) {
  return (
    <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
      <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm">
        <SectionHeading icon={<Sparkles aria-hidden="true" size={18} />} title="全书概览" />
        <p className="mt-4 text-base leading-8 text-[#30362f]">{report.executiveSummary}</p>
        <div className="mt-5 rounded-lg border border-[#d9ded4] bg-[#f6f8f3] p-4">
          <h3 className="text-sm font-semibold text-[#234237]">核心论点</h3>
          <p className="mt-2 leading-7 text-[#30362f]">{report.coreThesis}</p>
        </div>
      </section>

      <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm">
        <SectionHeading icon={<Target aria-hidden="true" size={18} />} title="评分拆解" />
        <div className="mt-4 space-y-3">
          {Object.entries(report.score.breakdown).map(([key, value]) => (
            <div key={key}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span>{breakdownLabels[key as keyof BookAnalysis["score"]["breakdown"]]}</span>
                <span className="font-mono">{value.toFixed(1)}</span>
              </div>
              <div className="h-2 rounded-full bg-[#e5e9df]">
                <div
                  className="h-2 rounded-full bg-[#2d7c68]"
                  style={{
                    width: `${Math.min(value * 10, 100)}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm xl:col-span-2">
        <SectionHeading icon={<CheckCircle2 aria-hidden="true" size={18} />} title="核心观点" />
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {report.coreIdeas.map((idea) => (
            <article key={`${idea.title}-${idea.source}`} className="rounded-lg border border-[#d9ded4] bg-white p-4">
              <div className="mb-2 flex items-start justify-between gap-3">
                <h3 className="font-semibold leading-6">{idea.title}</h3>
                <span className="rounded-md bg-[#edf7ef] px-2 py-1 text-xs font-semibold text-[#2d7c68]">
                  {idea.importance.toFixed(1)}
                </span>
              </div>
              <p className="text-sm leading-7 text-[#434a40]">{idea.explanation}</p>
              <p className="mt-3 text-xs text-[#687064]">来源：{idea.source}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm">
        <SectionHeading icon={<BookOpen aria-hidden="true" size={18} />} title="金句候选" />
        <div className="mt-4 space-y-3">
          {report.quoteCandidates.map((quote) => (
            <figure key={quote.text} className="border-l-4 border-[#d0643b] bg-[#fffaf6] px-4 py-3">
              <blockquote className="text-sm leading-7 text-[#30362f]">{quote.text}</blockquote>
              <figcaption className="mt-2 text-xs text-[#687064]">{quote.source}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm">
        <SectionHeading icon={<Target aria-hidden="true" size={18} />} title="阅读建议" />
        <div className="mt-4 space-y-4">
          <p className="text-lg font-semibold text-[#234237]">{report.readingAdvice.conclusion}</p>
          <p className="leading-7 text-[#30362f]">{report.readingAdvice.strategy}</p>
          <TagList title="重点章节" items={report.readingAdvice.focusSections} />
          <TagList title="低优先级" items={report.readingAdvice.skipSections} />
        </div>
      </section>

      <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm xl:col-span-2">
        <SectionHeading icon={<Clipboard aria-hidden="true" size={18} />} title="行动清单" />
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {report.actionItems.map((item) => (
            <article key={item.title} className="rounded-lg border border-[#d9ded4] bg-white p-4">
              <h3 className="font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm leading-7 text-[#434a40]">{item.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm xl:col-span-2">
        <SectionHeading icon={<FileText aria-hidden="true" size={18} />} title="分析边界" />
        <ul className="mt-4 grid gap-2 text-sm leading-6 text-[#4b5548]">
          {report.limitations.map((limitation) => (
            <li key={limitation} className="flex gap-2">
              <CheckCircle2 className="mt-0.5 shrink-0 text-[#d0643b]" aria-hidden="true" size={15} />
              <span>{limitation}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ChaptersPanel({ report }: { report: BookAnalysis }) {
  return (
    <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm">
      <SectionHeading icon={<Layers3 aria-hidden="true" size={18} />} title="章节摘要" />
      <div className="mt-4 divide-y divide-[#d9ded4]">
        {report.chapterSummaries.map((chapter) => (
          <article key={chapter.sectionId} className="grid gap-3 py-4 lg:grid-cols-[220px_1fr_96px]">
            <h3 className="font-semibold leading-6">{chapter.title}</h3>
            <div>
              <p className="leading-7 text-[#30362f]">{chapter.summary}</p>
              <ul className="mt-3 grid gap-2 text-sm text-[#4b5548]">
                {chapter.keyPoints.map((point) => (
                  <li key={point} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 shrink-0 text-[#2d7c68]" aria-hidden="true" size={15} />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
            <span className="h-8 rounded-md bg-[#edf1e9] px-2 py-1 text-center text-sm font-semibold text-[#234237]">
              {chapter.readingPriority}
            </span>
          </article>
        ))}
      </div>
    </section>
  );
}

function AskPanel({
  question,
  setQuestion,
  onAsk,
  answer,
}: {
  question: string;
  setQuestion: (value: string) => void;
  onAsk: () => void;
  answer: {
    answer: string;
    sources: string[];
  } | null;
}) {
  return (
    <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm">
      <SectionHeading icon={<MessageSquareText aria-hidden="true" size={18} />} title="基于本书提问" />
      <div className="mt-4 flex flex-col gap-3 md:flex-row">
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              onAsk();
            }
          }}
          className="h-11 min-w-0 flex-1 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm outline-none transition focus:border-[#2d7c68] focus:ring-2 focus:ring-[#2d7c68]/15"
          placeholder="这本书最重要的三个观点是什么？"
        />
        <button
          type="button"
          onClick={onAsk}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#234237] px-4 text-sm font-semibold text-white transition hover:bg-[#2d5748]"
        >
          <Send aria-hidden="true" size={16} />
          提问
        </button>
      </div>
      {answer ? (
        <div className="mt-5 rounded-lg border border-[#d9ded4] bg-white p-4">
          <p className="leading-8 text-[#30362f]">{answer.answer}</p>
          {answer.sources.length ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {answer.sources.map((source) => (
                <span key={source} className="rounded-md bg-[#edf1e9] px-2.5 py-1 text-xs text-[#4b5548]">
                  {source}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function SourcePanel({ source }: { source: BookSource }) {
  return (
    <section className="rounded-lg border border-[#d4dacd] bg-[#fbfcf8] p-5 shadow-sm">
      <SectionHeading
        icon={<FileText aria-hidden="true" size={18} />}
        title={source.analysisScope === "metadata" ? "资源素材" : "原文片段"}
      />
      <div className="mt-4 grid gap-3">
        {source.sections.slice(0, 14).map((section) => (
          <details key={section.id} className="rounded-lg border border-[#d9ded4] bg-white p-4">
            <summary className="cursor-pointer font-semibold">{section.title}</summary>
            <p className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap text-sm leading-7 text-[#434a40]">
              {section.content.slice(0, 2400)}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

function EmptyState({ onLoadSample }: { onLoadSample: () => void }) {
  return (
    <section className="grid min-h-[calc(100vh-130px)] place-items-center">
      <div className="w-full max-w-3xl overflow-hidden rounded-lg border border-[#d4dacd] bg-[#fbfcf8] shadow-sm">
        <div
          aria-hidden="true"
          className="h-56 w-full bg-cover bg-center"
          style={{
            backgroundImage:
              "url(https://images.unsplash.com/photo-1519682337058-a94d519337bc?auto=format&fit=crop&w=1200&q=80)",
          }}
        />
        <div className="p-6">
          <h2 className="text-2xl font-semibold">导入一本书开始分析</h2>
          <p className="mt-3 leading-7 text-[#4f574c]">
            第一版支持粘贴文本、TXT、Markdown 和 EPUB，并会在浏览器本地生成结构化图书报告。
          </p>
          <button
            type="button"
            onClick={onLoadSample}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-md bg-[#234237] px-4 text-sm font-semibold text-white transition hover:bg-[#2d5748]"
          >
            <Sparkles aria-hidden="true" size={16} />
            载入示例
          </button>
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#d4dacd] bg-white px-3 py-2">
      <p className="text-xs text-[#687064]">{label}</p>
      <p className="mt-1 font-mono text-lg font-semibold">{value}</p>
    </div>
  );
}

function SegmentButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 items-center justify-center gap-2 rounded-md text-sm font-semibold transition ${
        active ? "bg-white text-[#234237] shadow-sm" : "text-[#687064] hover:text-[#234237]"
      }`}
    >
      {children}
    </button>
  );
}

function ViewButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-md px-2 text-sm font-semibold transition ${
        active ? "bg-white text-[#234237] shadow-sm" : "text-[#687064] hover:text-[#234237]"
      }`}
    >
      {children}
    </button>
  );
}

function SectionHeading({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[#2d7c68]">{icon}</span>
      <h2 className="text-lg font-semibold">{title}</h2>
    </div>
  );
}

function Pill({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <span className="inline-flex h-8 items-center gap-2 rounded-md border border-[#cfd7c9] bg-white px-3 text-sm font-semibold text-[#234237]">
      {icon}
      {text}
    </span>
  );
}

function TagList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-[#687064]">{title}</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {items.map((item) => (
          <span key={item} className="rounded-md bg-[#edf1e9] px-2.5 py-1 text-sm text-[#354035]">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

