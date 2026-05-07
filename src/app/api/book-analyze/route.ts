import { buildBookSource, type BookAnalysis, type BookSource } from "@/lib/book-analysis";
import { type BookResource, fetchedBookToAnalysisInput, resourceToAnalysisInput } from "@/lib/book-resources";
import { fetchBookFullText } from "@/lib/server/book-fetch";
import { analyzeBookWithLlm } from "@/lib/server/book-llm-analyze";
import { readLlmConfig } from "@/lib/server/llm";

export const runtime = "nodejs";
export const maxDuration = 300;

type AnalyzeRequest = {
  resource?: BookResource;
  source?: BookSource;
};

type AnalyzeResponse = {
  status: "ok" | "error" | "no_content";
  source?: BookSource;
  report?: BookAnalysis;
  fetchNotice?: string;
  fetchedSourceLabel?: string;
  scope?: "full_text" | "metadata";
  error?: string;
};

export async function POST(request: Request) {
  if (!readLlmConfig()) {
    return Response.json(
      {
        status: "error",
        error: "服务端尚未配置 OPENAI_API_KEY。请在项目根目录的 .env.local 中设置 OPENAI_API_KEY，可选 OPENAI_BASE_URL（GPT 反代地址）和 OPENAI_MODEL。",
      } satisfies AnalyzeResponse,
      { status: 200 },
    );
  }

  let payload: AnalyzeRequest;
  try {
    payload = (await request.json()) as AnalyzeRequest;
  } catch {
    return Response.json(
      { status: "error", error: "请求体必须是 JSON。" } satisfies AnalyzeResponse,
      { status: 400 },
    );
  }

  try {
    let source: BookSource;
    let fetchNotice: string | undefined;
    let fetchedSourceLabel: string | undefined;
    let scope: "full_text" | "metadata" = "full_text";

    if (payload.source) {
      source = payload.source;
      scope = source.analysisScope;
    } else if (payload.resource) {
      const resource = payload.resource;
      const fetched = resource.hasFullText ? await fetchBookFullText(resource) : null;

      if (fetched) {
        source = buildBookSource(fetchedBookToAnalysisInput(resource, fetched));
        fetchNotice = `已从 ${fetched.sourceLabel} 拉取全文（约 ${fetched.content.length.toLocaleString("zh-CN")} 字符）。${fetched.notice ? ` ${fetched.notice}` : ""}`;
        fetchedSourceLabel = fetched.sourceLabel;
        scope = "full_text";
      } else {
        source = buildBookSource(resourceToAnalysisInput(resource));
        fetchNotice = resource.hasFullText
          ? "全文拉取失败，已切换到元数据级分析。"
          : "当前来源没有公开全文，已基于元数据生成预分析。";
        scope = "metadata";
      }
    } else {
      return Response.json(
        { status: "error", error: "缺少 resource 或 source 字段。" } satisfies AnalyzeResponse,
        { status: 400 },
      );
    }

    if (!source.content || source.content.trim().length < 60) {
      return Response.json(
        { status: "no_content", error: "图书内容为空或太短。" } satisfies AnalyzeResponse,
        { status: 200 },
      );
    }

    const report = await analyzeBookWithLlm(source);

    return Response.json({
      status: "ok",
      source,
      report,
      fetchNotice,
      fetchedSourceLabel,
      scope,
    } satisfies AnalyzeResponse);
  } catch (error) {
    console.warn("[book-analyze] failed", error);
    return Response.json(
      {
        status: "error",
        error: error instanceof Error ? error.message : "GPT 分析失败。",
      } satisfies AnalyzeResponse,
      { status: 200 },
    );
  }
}
