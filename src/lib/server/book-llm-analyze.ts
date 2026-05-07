import { type BookAnalysis, type BookSource } from "@/lib/book-analysis";
import { callChatJson } from "@/lib/server/llm";

const MAX_INPUT_CHARS = 14_000;

type LlmAnalysis = {
  oneSentenceSummary?: string;
  executiveSummary?: string;
  coreThesis?: string;
  coreIdeas?: Array<{
    title?: string;
    explanation?: string;
    importance?: number;
    sourceSection?: string;
  }>;
  keyConcepts?: Array<{
    term?: string;
    explanation?: string;
    sourceSection?: string;
  }>;
  chapterSummaries?: Array<{
    sectionTitle?: string;
    summary?: string;
    keyPoints?: string[];
    relationToBook?: string;
    readingPriority?: "精读" | "略读" | "可跳过";
  }>;
  casesAndExamples?: Array<{
    title?: string;
    summary?: string;
    sourceSection?: string;
  }>;
  methodsAndFrameworks?: Array<{
    name?: string;
    steps?: string[];
    sourceSection?: string;
  }>;
  quoteCandidates?: Array<{
    text?: string;
    sourceSection?: string;
    whyItMatters?: string;
  }>;
  readingAdvice?: {
    conclusion?: string;
    strategy?: string;
    focusSections?: string[];
    skipSections?: string[];
  };
  score?: {
    total?: number;
    confidence?: number;
    breakdown?: {
      informationDensity?: number;
      ideaQuality?: number;
      structureClarity?: number;
      evidenceStrength?: number;
      practicalValue?: number;
      readingExperience?: number;
      fit?: number;
    };
    rationale?: string;
  };
  actionItems?: Array<{ title?: string; detail?: string }>;
  reviewCards?: Array<{ question?: string; answer?: string }>;
  limitations?: string[];
};

const SYSTEM_PROMPT = `你是一名严谨的图书分析师。基于给定的图书内容，输出一份结构化的中文分析报告。
要求：
- 全部使用简体中文。
- 严格遵守 JSON 结构，每个字段都必须有内容，不能省略。
- 任何引用、观点、章节摘要必须来自给定的图书原文，不要编造。
- 评分使用 0-10 分小数，置信度使用 0-1，breakdown 各维度也是 0-10 分。
- 保持判断诚实：如果原文不充分，在 limitations 里写明。
- 不要复述原文整段；提炼为读者能直接使用的判断。

输出严格 JSON，结构如下：
{
  "oneSentenceSummary": string,
  "executiveSummary": string,
  "coreThesis": string,
  "coreIdeas": [{"title": string, "explanation": string, "importance": number, "sourceSection": string}],
  "keyConcepts": [{"term": string, "explanation": string, "sourceSection": string}],
  "chapterSummaries": [{"sectionTitle": string, "summary": string, "keyPoints": [string], "relationToBook": string, "readingPriority": "精读"|"略读"|"可跳过"}],
  "casesAndExamples": [{"title": string, "summary": string, "sourceSection": string}],
  "methodsAndFrameworks": [{"name": string, "steps": [string], "sourceSection": string}],
  "quoteCandidates": [{"text": string, "sourceSection": string, "whyItMatters": string}],
  "readingAdvice": {"conclusion": string, "strategy": string, "focusSections": [string], "skipSections": [string]},
  "score": {"total": number, "confidence": number, "breakdown": {"informationDensity": number, "ideaQuality": number, "structureClarity": number, "evidenceStrength": number, "practicalValue": number, "readingExperience": number, "fit": number}, "rationale": string},
  "actionItems": [{"title": string, "detail": string}],
  "reviewCards": [{"question": string, "answer": string}],
  "limitations": [string]
}

数量提示（仅供参考，不是硬性约束）：coreIdeas 4-6 条；keyConcepts 4-8 条；chapterSummaries 跟随原文章节；casesAndExamples 0-5 条（无则空数组）；methodsAndFrameworks 0-3 条；quoteCandidates 3-6 条；actionItems 3-5 条；reviewCards 4-8 条；limitations 2-4 条。`;

export async function analyzeBookWithLlm(source: BookSource): Promise<BookAnalysis> {
  const sectionTitles = source.sections.map((section) => section.title);
  const sectionMap = new Map(source.sections.map((section) => [section.title, section]));
  const userPrompt = buildUserPrompt(source);

  const llmResult = await callChatJson<LlmAnalysis>({
    system: SYSTEM_PROMPT,
    user: userPrompt,
    temperature: 0.3,
    maxTokens: 16000,
    timeoutMs: 240_000,
  });

  return materialize(llmResult, source, sectionTitles, sectionMap);
}

function buildUserPrompt(source: BookSource): string {
  const sectionList = source.sections.map((section, index) => `${index + 1}. ${section.title}`).join("\n");
  const truncatedContent = truncateContent(source.content, MAX_INPUT_CHARS);
  const truncationNote =
    source.content.length > truncatedContent.length
      ? `\n\n（原文超出输入上限，已截取约 ${truncatedContent.length.toLocaleString("zh-CN")} 字符；请在 limitations 中说明这一点。）`
      : "";

  return `书名：${source.title}
作者：${source.author}
读者目标：${source.goal}
来源格式：${source.format}
分析范围：${source.analysisScope === "metadata" ? "仅元数据" : "全文"}

章节目录：
${sectionList || "（无明确章节）"}

图书原文如下（章节之间已用空行分隔）：
---
${truncatedContent}
---${truncationNote}

请基于以上内容输出 JSON 报告。chapterSummaries 中的 sectionTitle 必须使用上方"章节目录"里的同名标题；若原文章节缺失，则按内容自行命名并标注。`;
}

function truncateContent(content: string, max: number): string {
  if (content.length <= max) {
    return content;
  }

  const headBudget = Math.floor(max * 0.7);
  const tailBudget = max - headBudget - 200;
  return `${content.slice(0, headBudget)}\n\n[……中段省略……]\n\n${content.slice(content.length - tailBudget)}`;
}

function materialize(
  raw: LlmAnalysis,
  source: BookSource,
  sectionTitles: string[],
  sectionMap: Map<string, { id: string; title: string }>,
): BookAnalysis {
  const breakdown = {
    informationDensity: clamp(raw.score?.breakdown?.informationDensity ?? 7, 0, 10),
    ideaQuality: clamp(raw.score?.breakdown?.ideaQuality ?? 7, 0, 10),
    structureClarity: clamp(raw.score?.breakdown?.structureClarity ?? 7, 0, 10),
    evidenceStrength: clamp(raw.score?.breakdown?.evidenceStrength ?? 7, 0, 10),
    practicalValue: clamp(raw.score?.breakdown?.practicalValue ?? 7, 0, 10),
    readingExperience: clamp(raw.score?.breakdown?.readingExperience ?? 7, 0, 10),
    fit: clamp(raw.score?.breakdown?.fit ?? 7, 0, 10),
  };

  const total = clamp(raw.score?.total ?? avg(Object.values(breakdown)), 0, 10);
  const confidence = clamp(raw.score?.confidence ?? 0.7, 0, 1);

  const chapterSummaries = (raw.chapterSummaries ?? []).map((entry, index) => {
    const fallback = source.sections[index];
    const sectionTitle = entry.sectionTitle?.trim() || fallback?.title || `章节 ${index + 1}`;
    const matchedSection = sectionMap.get(sectionTitle) ?? fallback;
    return {
      sectionId: matchedSection?.id ?? `llm_${index}`,
      title: sectionTitle,
      summary: entry.summary?.trim() || "（模型未返回章节摘要）",
      keyPoints:
        (entry.keyPoints ?? []).map((point) => point?.trim()).filter((point): point is string => Boolean(point)) || [],
      relationToBook: entry.relationToBook?.trim() || "（未提供与全书的关联说明）",
      readingPriority: normalizePriority(entry.readingPriority),
    };
  });

  const coreIdeas = (raw.coreIdeas ?? []).map((entry, index) => ({
    title: entry.title?.trim() || `核心观点 ${index + 1}`,
    explanation: entry.explanation?.trim() || "（无）",
    source: entry.sourceSection?.trim() || "全书",
    importance: clamp(entry.importance ?? 8, 0, 10),
  }));

  const keyConcepts = (raw.keyConcepts ?? []).map((entry, index) => ({
    term: entry.term?.trim() || `概念 ${index + 1}`,
    explanation: entry.explanation?.trim() || "（无）",
    source: entry.sourceSection?.trim() || "全书",
  }));

  const casesAndExamples = (raw.casesAndExamples ?? []).map((entry, index) => ({
    title: entry.title?.trim() || `案例 ${index + 1}`,
    summary: entry.summary?.trim() || "（无）",
    source: entry.sourceSection?.trim() || "全书",
  }));

  const methodsAndFrameworks = (raw.methodsAndFrameworks ?? []).map((entry, index) => ({
    name: entry.name?.trim() || `框架 ${index + 1}`,
    steps: (entry.steps ?? []).map((step) => step?.trim()).filter((step): step is string => Boolean(step)),
    source: entry.sourceSection?.trim() || "全书",
  }));

  const quoteCandidates = (raw.quoteCandidates ?? []).map((entry) => ({
    text: entry.text?.trim() || "",
    source: entry.sourceSection?.trim() || "全书",
    whyItMatters: entry.whyItMatters?.trim() || "（无）",
  })).filter((entry) => entry.text);

  const focusSections = (raw.readingAdvice?.focusSections ?? [])
    .map((title) => title?.trim())
    .filter((title): title is string => Boolean(title));
  const skipSections = (raw.readingAdvice?.skipSections ?? [])
    .map((title) => title?.trim())
    .filter((title): title is string => Boolean(title));

  return {
    createdAt: new Date().toISOString(),
    engine: "llm",
    oneSentenceSummary: raw.oneSentenceSummary?.trim() || `${source.title} 的核心要点。`,
    executiveSummary: raw.executiveSummary?.trim() || "（模型未返回全书概览）",
    bookMap: {
      totalSections: source.sections.length,
      totalCharacters: source.content.length,
      sections: chapterSummaries.slice(0, 12).map((entry) => ({
        title: entry.title,
        signal: entry.summary,
      })),
    },
    coreThesis: raw.coreThesis?.trim() || "（模型未返回核心论点）",
    coreIdeas,
    chapterSummaries,
    keyConcepts,
    casesAndExamples,
    methodsAndFrameworks,
    quoteCandidates,
    readingAdvice: {
      conclusion: raw.readingAdvice?.conclusion?.trim() || "建议选读",
      strategy: raw.readingAdvice?.strategy?.trim() || "（无）",
      focusSections: focusSections.length ? focusSections : sectionTitles.slice(0, 3),
      skipSections,
    },
    score: {
      total: round(total, 1),
      confidence: round(confidence, 2),
      breakdown,
      rationale: raw.score?.rationale?.trim() || `基于 GPT 全文分析得出的综合判断。`,
    },
    actionItems: (raw.actionItems ?? []).map((entry, index) => ({
      title: entry.title?.trim() || `行动 ${index + 1}`,
      detail: entry.detail?.trim() || "（无）",
    })),
    reviewCards: (raw.reviewCards ?? []).map((entry) => ({
      question: entry.question?.trim() || "（无）",
      answer: entry.answer?.trim() || "（无）",
    })).filter((card) => card.question !== "（无）"),
    limitations: (raw.limitations ?? [])
      .map((entry) => entry?.trim())
      .filter((entry): entry is string => Boolean(entry)),
  };
}

function normalizePriority(value: unknown): "精读" | "略读" | "可跳过" {
  if (value === "精读" || value === "略读" || value === "可跳过") {
    return value;
  }
  return "略读";
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) {
    return (min + max) / 2;
  }
  return Math.max(min, Math.min(max, value));
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
