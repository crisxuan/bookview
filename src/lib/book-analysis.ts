import JSZip from "jszip";

export type SourceFormat = "plain_text" | "markdown" | "txt" | "epub";

export type BookSection = {
  id: string;
  title: string;
  content: string;
  level: number;
  orderIndex: number;
  location: string;
};

export type BookSource = {
  id: string;
  title: string;
  author: string;
  goal: string;
  format: SourceFormat;
  analysisScope: "full_text" | "metadata";
  content: string;
  sections: BookSection[];
  importedAt: string;
};

export type ScoreBreakdown = {
  informationDensity: number;
  ideaQuality: number;
  structureClarity: number;
  evidenceStrength: number;
  practicalValue: number;
  readingExperience: number;
  fit: number;
};

export type ChapterSummary = {
  sectionId: string;
  title: string;
  summary: string;
  keyPoints: string[];
  relationToBook: string;
  readingPriority: "精读" | "略读" | "可跳过";
};

export type CoreIdea = {
  title: string;
  explanation: string;
  source: string;
  importance: number;
};

export type KeyConcept = {
  term: string;
  explanation: string;
  source: string;
};

export type QuoteCandidate = {
  text: string;
  source: string;
  whyItMatters: string;
};

export type ReadingAdvice = {
  conclusion: string;
  strategy: string;
  focusSections: string[];
  skipSections: string[];
};

export type AnalysisEngine = "llm" | "heuristic";

export type BookAnalysis = {
  createdAt: string;
  engine?: AnalysisEngine;
  oneSentenceSummary: string;
  executiveSummary: string;
  bookMap: {
    totalSections: number;
    totalCharacters: number;
    sections: Array<{
      title: string;
      signal: string;
    }>;
  };
  coreThesis: string;
  coreIdeas: CoreIdea[];
  chapterSummaries: ChapterSummary[];
  keyConcepts: KeyConcept[];
  casesAndExamples: Array<{
    title: string;
    summary: string;
    source: string;
  }>;
  methodsAndFrameworks: Array<{
    name: string;
    steps: string[];
    source: string;
  }>;
  quoteCandidates: QuoteCandidate[];
  readingAdvice: ReadingAdvice;
  score: {
    total: number;
    confidence: number;
    breakdown: ScoreBreakdown;
    rationale: string;
  };
  actionItems: Array<{
    title: string;
    detail: string;
  }>;
  reviewCards: Array<{
    question: string;
    answer: string;
  }>;
  limitations: string[];
};

const HEADING_PATTERNS = [
  /^#{1,4}\s+.+/,
  /^第[一二三四五六七八九十百千万零〇\d]+[章节篇部卷讲]\s*.+/,
  /^第[一二三四五六七八九十百千万零〇\d]+[章节篇部卷讲]$/,
  /^(chapter|part|section)\s+\d+[:.\s-].+/i,
  /^\d{1,2}[.、]\s*[^\d\s].{1,50}$/,
];

const STOP_WORDS = new Set([
  "the",
  "and",
  "that",
  "with",
  "this",
  "from",
  "were",
  "have",
  "has",
  "为",
  "是",
  "了",
  "和",
  "与",
  "在",
  "对",
  "中",
  "的",
  "一个",
  "我们",
  "他们",
  "自己",
  "可以",
  "因为",
  "所以",
  "但是",
  "如果",
  "不是",
  "什么",
  "这个",
  "那个",
  "当前",
]);

export const SAMPLE_BOOK_TEXT = `# 小型团队的长期主义

## 第一章 选择真正重要的问题

很多团队并不是因为不努力而失败，而是因为他们把大量精力放在了不值得解决的问题上。真正重要的问题通常有三个特征：它会反复出现，它会影响关键结果，它被解决后会让后续行动明显变简单。

一个团队在启动项目前，应该先问自己：如果这个问题被解决，用户的行为会发生什么变化？如果答案只是“体验可能更好”，那还不够。好的问题会直接改变用户的决策、成本或频率。

## 第二章 用结构抵抗忙乱

忙乱会让团队误以为自己正在前进。结构的价值，是让每个人知道当前最重要的判断是什么，接下来要验证什么，以及什么时候应该停止投入。

好的结构不是复杂流程，而是清晰的优先级、可见的事实和稳定的复盘节奏。没有结构时，聪明人会不断制造新想法；有结构时，聪明人会把想法变成可验证的行动。

## 第三章 建立可复利的资产

小团队最应该积累的不是一次性成果，而是可复利的资产。一个稳定的组件、一份可靠的研究、一套清楚的命名规则，都能让未来的工作成本下降。

复利资产有两个信号：它会被重复使用，它会让后来的人更快进入状态。凡是只能展示一次、不能降低未来成本的东西，都应该谨慎投入。

## 第四章 保持判断力

长期主义不是把所有事情都拖长，而是在短期诱惑和长期价值之间保持判断力。团队需要定期区分三类事情：必须现在做的事、可以等待的事、看起来紧急但其实没有价值的事。

判断力来自持续接触真实反馈。离用户越远，判断越容易变成自我说服。离事实越近，取舍才会变得清楚。`;

export function buildBookSource(input: {
  title?: string;
  author?: string;
  goal?: string;
  content: string;
  format?: SourceFormat;
  analysisScope?: "full_text" | "metadata";
}): BookSource {
  const content = normalizeText(input.content);
  const sections = detectSections(content);
  const inferredTitle = inferTitle(content, sections);

  return {
    id: createId("book"),
    title: input.title?.trim() || inferredTitle || "未命名图书",
    author: input.author?.trim() || "未知作者",
    goal: input.goal?.trim() || "快速理解这本书的主要内容和阅读价值",
    format: input.format ?? "plain_text",
    analysisScope: input.analysisScope ?? "full_text",
    content,
    sections,
    importedAt: new Date().toISOString(),
  };
}

export async function readBookFile(file: File): Promise<{
  content: string;
  title: string;
  format: SourceFormat;
}> {
  const fileName = file.name;
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith(".epub")) {
    return readEpubFile(file);
  }

  if (lowerName.endsWith(".md") || lowerName.endsWith(".markdown")) {
    return {
      content: await file.text(),
      title: trimExtension(fileName),
      format: "markdown",
    };
  }

  if (lowerName.endsWith(".txt")) {
    return {
      content: await file.text(),
      title: trimExtension(fileName),
      format: "txt",
    };
  }

  throw new Error("当前版本支持 EPUB、TXT 和 Markdown。PDF 解析会放到下一版。");
}

export async function readEpubFile(file: File): Promise<{
  content: string;
  title: string;
  format: SourceFormat;
}> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const textFiles = Object.values(zip.files)
    .filter((entry) => !entry.dir)
    .filter((entry) => /\.(xhtml|html|htm)$/i.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (textFiles.length === 0) {
    throw new Error("没有在 EPUB 中找到可解析的章节文本。");
  }

  const parts: string[] = [];

  for (const entry of textFiles) {
    const html = await entry.async("text");
    const parsed = htmlToReadableText(html);
    if (parsed.trim().length > 80) {
      parts.push(parsed);
    }
  }

  return {
    content: parts.join("\n\n"),
    title: trimExtension(file.name),
    format: "epub",
  };
}

export function analyzeBook(source: BookSource): BookAnalysis {
  const sentences = splitSentences(source.content);
  const keywords = extractKeywords(source.content, 16);
  const rankedSentences = rankSentences(sentences, keywords);
  const coreSentences = uniqueByText(rankedSentences, 8);
  const quoteSentences = uniqueByText(
    rankedSentences.filter((item) => item.text.length >= 18 && item.text.length <= 120),
    6,
  );
  const chapterSummaries = source.sections.slice(0, 24).map((section) => summarizeSection(section, keywords));
  const score = scoreBook(source, sentences, keywords);
  const topSectionTitles = chapterSummaries
    .filter((section) => section.readingPriority === "精读")
    .slice(0, 5)
    .map((section) => section.title);
  const lowSignalSections = chapterSummaries
    .filter((section) => section.readingPriority === "可跳过")
    .slice(0, 4)
    .map((section) => section.title);
  const firstIdea = coreSentences[0]?.text ?? source.sections[0]?.content.slice(0, 80) ?? source.content.slice(0, 80);
  const coreIdeas = coreSentences.slice(0, 6).map((item, index) => ({
    title: createIdeaTitle(item.text, index),
    explanation: item.text,
    source: locateSentence(item.text, source.sections),
    importance: clamp(10 - index * 0.7, 6.5, 9.8),
  }));

  return {
    createdAt: new Date().toISOString(),
    engine: "heuristic",
    oneSentenceSummary: `${source.title} 主要围绕“${keywords.slice(0, 3).join("、") || "核心问题"}”展开，重点是：${cleanSentence(firstIdea)}`,
    executiveSummary: buildExecutiveSummary(source, coreIdeas, chapterSummaries),
    bookMap: {
      totalSections: source.sections.length,
      totalCharacters: source.content.length,
      sections: chapterSummaries.slice(0, 12).map((section) => ({
        title: section.title,
        signal: section.summary,
      })),
    },
    coreThesis: `这本书的核心论点可以概括为：围绕“${keywords.slice(0, 4).join("、") || "关键主题"}”建立判断，并用章节中的观点、案例和方法持续推进这个判断。`,
    coreIdeas,
    chapterSummaries,
    keyConcepts: keywords.slice(0, 8).map((keyword) => ({
      term: keyword,
      explanation: `“${keyword}”是文本中反复出现的高频主题，建议结合相关章节判断它在全书论证中的作用。`,
      source: locateKeyword(keyword, source.sections),
    })),
    casesAndExamples: extractEvidence(sentences, source.sections),
    methodsAndFrameworks: buildFrameworks(coreIdeas, source),
    quoteCandidates: quoteSentences.map((item) => ({
      text: cleanSentence(item.text),
      source: locateSentence(item.text, source.sections),
      whyItMatters: "这句话凝缩了章节中的关键判断，适合作为回顾或引用入口。",
    })),
    readingAdvice: {
      conclusion: score.total >= 8 ? "值得精读" : score.total >= 6.5 ? "建议选读" : "先快速浏览",
      strategy: buildReadingStrategy(source, score),
      focusSections: topSectionTitles.length ? topSectionTitles : chapterSummaries.slice(0, 3).map((section) => section.title),
      skipSections: lowSignalSections,
    },
    score,
    actionItems: coreIdeas.slice(0, 5).map((idea) => ({
      title: `围绕“${idea.title}”做一次判断`,
      detail: `回到 ${idea.source}，写下它和你当前问题的关系，再决定是否需要精读相关章节。`,
    })),
    reviewCards: coreIdeas.slice(0, 6).map((idea) => ({
      question: `${idea.title} 的核心意思是什么？`,
      answer: idea.explanation,
    })),
    limitations: buildLimitations(source),
  };
}

export function answerFromBook(question: string, source: BookSource): {
  answer: string;
  sources: string[];
} {
  const normalizedQuestion = normalizeText(question);
  const questionTerms = extractKeywords(normalizedQuestion, 8);
  const sentences = splitSentences(source.content);
  const ranked = rankSentences(sentences, questionTerms).slice(0, 5);

  if (!normalizedQuestion || ranked.length === 0) {
    return {
      answer: "先输入一个具体问题，我会从当前图书内容里找相关段落。",
      sources: [],
    };
  }

  const sources = ranked.map((item) => locateSentence(item.text, source.sections));
  return {
    answer: ranked
      .map((item) => cleanSentence(item.text))
      .join(" "),
    sources: Array.from(new Set(sources)).slice(0, 4),
  };
}

export function exportReportMarkdown(source: BookSource, report: BookAnalysis): string {
  const lines = [
    `# ${source.title}`,
    "",
    `作者：${source.author}`,
    `生成时间：${formatDate(report.createdAt)}`,
    "",
    "## 一句话总结",
    "",
    report.oneSentenceSummary,
    "",
    "## 全书概览",
    "",
    report.executiveSummary,
    "",
    "## 核心论点",
    "",
    report.coreThesis,
    "",
    "## 评分",
    "",
    `总分：${report.score.total.toFixed(1)} / 10`,
    `置信度：${Math.round(report.score.confidence * 100)}%`,
    "",
    report.score.rationale,
    "",
    "## 核心观点",
    "",
    ...report.coreIdeas.flatMap((idea, index) => [
      `${index + 1}. **${idea.title}**`,
      `   ${idea.explanation}`,
      `   来源：${idea.source}`,
      "",
    ]),
    "## 章节摘要",
    "",
    ...report.chapterSummaries.flatMap((chapter) => [
      `### ${chapter.title}`,
      "",
      chapter.summary,
      "",
      `阅读优先级：${chapter.readingPriority}`,
      "",
    ]),
    "## 金句候选",
    "",
    ...report.quoteCandidates.flatMap((quote) => [
      `> ${quote.text}`,
      "",
      `来源：${quote.source}`,
      "",
    ]),
    "## 阅读建议",
    "",
    `结论：${report.readingAdvice.conclusion}`,
    "",
    report.readingAdvice.strategy,
    "",
    "## 行动清单",
    "",
    ...report.actionItems.flatMap((item, index) => [`${index + 1}. ${item.title}：${item.detail}`]),
  ];

  return lines.join("\n");
}

function detectSections(content: string): BookSection[] {
  const lines = content.split("\n");
  const headingIndexes: Array<{
    index: number;
    title: string;
    level: number;
  }> = [];

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (isHeading(trimmed)) {
      headingIndexes.push({
        index,
        title: cleanupHeading(trimmed),
        level: getHeadingLevel(trimmed),
      });
    }
  });

  if (headingIndexes.length >= 2) {
    const sections = headingIndexes.map((heading, orderIndex) => {
      const next = headingIndexes[orderIndex + 1];
      const contentLines = lines.slice(heading.index + 1, next?.index ?? lines.length);
      return makeSection({
        title: heading.title,
        content: contentLines.join("\n").trim(),
        level: heading.level,
        orderIndex,
      });
    });

    return sections.filter((section) => section.content.length > 20);
  }

  return splitLongContent(content);
}

function splitLongContent(content: string): BookSection[] {
  const paragraphs = content
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    if ((current + "\n\n" + paragraph).length > 2800 && current.length > 500) {
      chunks.push(current.trim());
      current = paragraph;
    } else {
      current = `${current}\n\n${paragraph}`.trim();
    }
  }

  if (current) {
    chunks.push(current.trim());
  }

  if (chunks.length === 0 && content.trim()) {
    chunks.push(content.trim());
  }

  return chunks.map((chunk, index) =>
    makeSection({
      title: `片段 ${index + 1}`,
      content: chunk,
      level: 2,
      orderIndex: index,
    }),
  );
}

function makeSection(input: {
  title: string;
  content: string;
  level: number;
  orderIndex: number;
}): BookSection {
  return {
    id: createId("section"),
    title: input.title || `章节 ${input.orderIndex + 1}`,
    content: input.content,
    level: input.level,
    orderIndex: input.orderIndex,
    location: `第 ${input.orderIndex + 1} 节`,
  };
}

function summarizeSection(section: BookSection, keywords: string[]): ChapterSummary {
  const sentences = splitSentences(section.content);
  const ranked = rankSentences(sentences, keywords);
  const best = ranked[0]?.text ?? sentences[0] ?? section.content.slice(0, 120);
  const keyPoints = uniqueByText(ranked, 3).map((item) => cleanSentence(item.text));
  const score = ranked[0]?.score ?? 0;

  return {
    sectionId: section.id,
    title: section.title,
    summary: cleanSentence(best),
    keyPoints: keyPoints.length ? keyPoints : [cleanSentence(best)],
    relationToBook: `这一节主要为全书的“${keywords.slice(0, 3).join("、") || "核心主题"}”提供内容支撑。`,
    readingPriority: score > 7 ? "精读" : score > 4 ? "略读" : "可跳过",
  };
}

function scoreBook(source: BookSource, sentences: string[], keywords: string[]): BookAnalysis["score"] {
  const charCount = source.content.length;
  const sectionCount = source.sections.length;
  const avgSentenceLength =
    sentences.reduce((total, sentence) => total + sentence.length, 0) / Math.max(sentences.length, 1);
  const informationDensity = clamp(5.6 + keywords.length * 0.18 + sentences.length / 180, 4.5, 9.4);
  const ideaQuality = clamp(5.4 + uniqueByText(rankSentences(sentences, keywords), 10).length * 0.28, 4.8, 9.2);
  const structureClarity = clamp(sectionCount >= 4 ? 7.8 : sectionCount >= 2 ? 6.8 : 5.2, 4.5, 9.2);
  const evidenceStrength = clamp(5.8 + extractEvidence(sentences, source.sections).length * 0.45, 4.8, 8.8);
  const practicalValue = clamp(6 + countMatches(source.content, /方法|步骤|建议|应该|需要|实践|行动|原则|策略/g) * 0.07, 4.8, 9.2);
  const readingExperience = clamp(8.5 - Math.abs(avgSentenceLength - 46) / 22, 5.2, 9.1);
  const fit = source.goal.length > 6 ? 7.8 : 6.8;

  const breakdown = {
    informationDensity,
    ideaQuality,
    structureClarity,
    evidenceStrength,
    practicalValue,
    readingExperience,
    fit,
  };

  const total =
    informationDensity * 0.2 +
    ideaQuality * 0.2 +
    structureClarity * 0.15 +
    evidenceStrength * 0.15 +
    practicalValue * 0.15 +
    readingExperience * 0.1 +
    fit * 0.05;
  const confidence = clamp(
    0.34 + Math.min(charCount / 50000, 0.35) + Math.min(sectionCount / 24, 0.18) + (source.format === "epub" ? 0.08 : 0),
    0.28,
    0.92,
  );

  return {
    total: Number(total.toFixed(1)),
    confidence: Number(confidence.toFixed(2)),
    breakdown,
    rationale: `评分基于当前导入的 ${sectionCount} 个章节/片段、${charCount.toLocaleString("zh-CN")} 个字符和 ${keywords.length} 个高频主题计算。当前版本为本地结构化分析，后续可接入大模型提高语义判断质量。`,
  };
}

function buildExecutiveSummary(
  source: BookSource,
  ideas: CoreIdea[],
  chapterSummaries: ChapterSummary[],
): string {
  const opening = source.sections[0]?.title ? `全书从“${source.sections[0].title}”展开，` : "";
  const ideaText = ideas
    .slice(0, 3)
    .map((idea) => idea.explanation)
    .join(" ");
  const sectionText = chapterSummaries
    .slice(0, 3)
    .map((section) => `“${section.title}”强调${section.summary}`)
    .join(" ");

  return `${opening}围绕用户目标“${source.goal}”可以看到几个主要线索：${ideaText || sectionText} 这些内容共同构成了这本书的阅读主线。`;
}

function buildReadingStrategy(source: BookSource, score: BookAnalysis["score"]): string {
  if (source.content.length < 3000) {
    return "当前内容较短，建议先把完整章节导入后再判断是否精读。";
  }

  if (score.confidence < 0.55) {
    return "当前结构识别置信度偏低，建议先看章节摘要，再回到原文确认重点段落。";
  }

  if (score.total >= 8) {
    return "建议按章节顺序精读，并在每章结束后用复习卡片检查核心概念。";
  }

  return "建议先读全书概览和精读章节，再根据问题选择性回到原文。";
}

function buildFrameworks(ideas: CoreIdea[], source: BookSource): BookAnalysis["methodsAndFrameworks"] {
  const methodSignals = splitSentences(source.content).filter((sentence) =>
    /步骤|方法|框架|原则|策略|建议|应该|需要|首先|其次|最后/.test(sentence),
  );

  if (methodSignals.length > 0) {
    return [
      {
        name: "文本中的行动框架",
        steps: methodSignals.slice(0, 5).map((sentence) => cleanSentence(sentence)),
        source: locateSentence(methodSignals[0], source.sections),
      },
    ];
  }

  return [
    {
      name: "三步阅读转化框架",
      steps: ideas.slice(0, 3).map((idea) => `围绕“${idea.title}”写出一个自己的判断。`),
      source: "基于核心观点生成",
    },
  ];
}

function extractEvidence(sentences: string[], sections: BookSection[]): BookAnalysis["casesAndExamples"] {
  return sentences
    .filter((sentence) => /例如|比如|案例|研究|数据显示|故事|实验|调查|因为|证明/.test(sentence))
    .slice(0, 5)
    .map((sentence, index) => ({
      title: `证据线索 ${index + 1}`,
      summary: cleanSentence(sentence),
      source: locateSentence(sentence, sections),
    }));
}

function buildLimitations(source: BookSource): string[] {
  const limitations: string[] = [];

  if (source.content.length < 8000) {
    limitations.push("当前导入内容偏短，报告可能只代表部分章节。");
  }

  if (source.analysisScope === "metadata") {
    limitations.push("当前报告基于在线图书元数据和简介生成，不代表已经完成整本书全文分析。");
  }

  if (source.sections.length <= 2) {
    limitations.push("目录和章节结构识别不足，章节级判断的置信度较低。");
  }

  if (source.format !== "epub") {
    limitations.push("当前来源未提供稳定页码，引用只能回溯到章节或片段。");
  }

  limitations.push("当前版本使用本地结构化算法生成，尚未接入大模型语义分析。");
  return limitations;
}

function rankSentences(sentences: string[], keywords: string[]): Array<{
  text: string;
  score: number;
}> {
  return sentences
    .map((sentence, index) => {
      const keywordScore = keywords.reduce((score, keyword) => score + (sentence.includes(keyword) ? 1.2 : 0), 0);
      const lengthScore = sentence.length > 28 && sentence.length < 160 ? 2.2 : 0.8;
      const signalScore = /重要|关键|核心|应该|需要|不是|而是|因为|所以|方法|原则|价值/.test(sentence) ? 2 : 0;
      const positionScore = index < 8 ? 0.8 : 0;

      return {
        text: sentence,
        score: keywordScore + lengthScore + signalScore + positionScore,
      };
    })
    .sort((a, b) => b.score - a.score);
}

function extractKeywords(content: string, limit: number): string[] {
  const chineseTerms = extractChineseTerms(content);
  const englishTerms = content.match(/[A-Za-z][A-Za-z-]{2,}/g) ?? [];
  const counts = new Map<string, number>();

  for (const term of [...chineseTerms, ...englishTerms]) {
    const cleanTerm = term.toLowerCase();
    if (STOP_WORDS.has(cleanTerm) || cleanTerm.length < 2) {
      continue;
    }

    counts.set(term, (counts.get(term) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .filter(([term]) => !/^[一二三四五六七八九十]+$/.test(term))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term]) => term);
}

function splitSentences(content: string): string[] {
  return normalizeText(content)
    .replace(/^#{1,4}\s+.+$/gm, "")
    .replace(/\n+/g, " ")
    .split(/(?<=[。！？!?；;])\s*|(?<=\.)\s+(?=[A-Z])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 12 && sentence.length <= 260);
}

function extractChineseTerms(content: string): string[] {
  const phrases = content.match(/[\u4e00-\u9fa5]{2,}/g) ?? [];
  const terms: string[] = [];
  const splitPattern = /[的是了和与在对中而把被将从为以也都就很又及或并一个我们他们自己可以因为所以但是如果不是]+/;

  for (const phrase of phrases) {
    const parts = phrase
      .split(splitPattern)
      .map((part) => part.trim())
      .filter((part) => part.length >= 2);

    for (const part of parts) {
      if (part.length <= 6) {
        terms.push(part);
        continue;
      }

      for (let size = 2; size <= 4; size += 1) {
        for (let index = 0; index <= part.length - size; index += 1) {
          const term = part.slice(index, index + size);
          if (!/^[一二三四五六七八九十百千万零〇\d]+$/.test(term)) {
            terms.push(term);
          }
        }
      }
    }
  }

  return terms;
}

function uniqueByText(
  items: Array<{
    text: string;
    score: number;
  }>,
  limit: number,
): Array<{
  text: string;
  score: number;
}> {
  const seen = new Set<string>();
  const result: Array<{
    text: string;
    score: number;
  }> = [];

  for (const item of items) {
    const key = item.text.slice(0, 36);
    if (!seen.has(key)) {
      result.push(item);
      seen.add(key);
    }

    if (result.length >= limit) {
      break;
    }
  }

  return result;
}

function locateSentence(sentence: string, sections: BookSection[]): string {
  const hit = sections.find((section) => section.content.includes(sentence.slice(0, 24)));
  return hit ? hit.title : "当前导入内容";
}

function locateKeyword(keyword: string, sections: BookSection[]): string {
  const hit = sections.find((section) => section.content.includes(keyword));
  return hit ? hit.title : "当前导入内容";
}

function createIdeaTitle(sentence: string, index: number): string {
  const clean = cleanSentence(sentence)
    .replace(/[，,。.!！？?；;：:].*$/, "")
    .slice(0, 22);

  return clean || `核心观点 ${index + 1}`;
}

function htmlToReadableText(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, nav, header, footer").forEach((node) => node.remove());

  const headings = Array.from(doc.querySelectorAll("h1, h2, h3"))
    .map((node) => `\n\n## ${node.textContent?.trim() ?? ""}\n\n`)
    .join("");
  const paragraphs = Array.from(doc.querySelectorAll("p, li, blockquote"))
    .map((node) => node.textContent?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n");

  return normalizeText(`${headings}\n\n${paragraphs}`);
}

function normalizeText(content: string): string {
  return content
    .replace(/\r\n/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[ \u00a0]{2,}/g, " ")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

function isHeading(line: string): boolean {
  if (!line || line.length > 90) {
    return false;
  }

  return HEADING_PATTERNS.some((pattern) => pattern.test(line));
}

function cleanupHeading(line: string): string {
  return line.replace(/^#{1,4}\s+/, "").trim();
}

function getHeadingLevel(line: string): number {
  const markdown = line.match(/^(#{1,4})\s+/);
  return markdown ? markdown[1].length : 2;
}

function inferTitle(content: string, sections: BookSection[]): string {
  const firstHeading = sections.find((section) => section.title && !/^片段 \d+$/.test(section.title));
  if (firstHeading) {
    return firstHeading.title;
  }

  const firstLine = content
    .split("\n")
    .map((line) => cleanupHeading(line.trim()))
    .find((line) => line.length >= 2 && line.length <= 40);

  return firstLine ?? "";
}

function cleanSentence(sentence: string): string {
  return sentence.replace(/\s+/g, " ").trim();
}

function trimExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "");
}

function countMatches(content: string, pattern: RegExp): number {
  return content.match(pattern)?.length ?? 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
