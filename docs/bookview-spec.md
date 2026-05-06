# BookView 项目规格说明书

版本：v0.3  
日期：2026-05-06  
状态：草案  
核心定位：图书馆优先的 AI 智能图书分析系统

## 1. 关键修正

上一版已经把产品从“阅读笔记整理器”修正为“内容优先的图书解读系统”。现在继续修正：只让用户上传图书，产品入口仍然太窄。

真实产品应该是：

> 用户先进入一个可搜索、可发现、可分析的 AI 图书馆。用户找到一本书后，系统根据可用资源生成不同层级的分析：元数据级预分析、预览级分析、全文级深度分析。

因此，本项目的核心入口应该是“图书馆搜索和发现”，核心能力是“AI 分析”。图书全文仍然是深度分析的关键输入，但不是用户使用产品的唯一入口。

## 2. 项目概述

BookView 是一个面向读者的 AI 智能图书分析系统。用户可以在图书馆中搜索图书资源，系统先基于公开元数据、简介、主题、评分、目录或预览信息生成预分析；当用户拥有公版、授权或自己上传的全文时，系统再升级为全文级深度分析。

系统需要回答几个核心问题：

- 这本书主要讲什么？
- 作者的核心论点是什么？
- 全书结构是如何展开的？
- 每一章的重点是什么？
- 哪些概念、案例、方法最重要？
- 这本书值不值得读？
- 应该精读、略读，还是只读部分章节？
- 读完后应该记住什么、行动什么？
- 有没有公开全文、预览、借阅或购买入口？

## 3. 产品目标

### 3.1 核心目标

- 基于图书内容生成高质量的结构化解读。
- 建立可搜索的在线图书馆入口。
- 基于公开图书元数据生成快速预分析。
- 帮助用户在正式阅读前快速判断一本书是否值得读。
- 帮助用户在阅读中理解章节脉络和核心观点。
- 帮助用户在阅读后复习和沉淀整本书。
- 支持笔记、划线和用户问题作为个性化增强输入。

### 3.2 非目标

第一阶段不做以下能力：

- 不绕过 DRM 或付费墙抓取书籍正文。
- 不托管用户的微信读书账号密码。
- 不提供盗版书库。
- 不做未授权版权书全文检索服务。
- 不做社区排行榜或公开分享站。
- 不把生成内容伪装成原书正文。

## 4. 目标用户

### 4.1 主要用户

- 拿到一本书后，想先知道主要内容的普通读者。
- 买书前或读书前，想判断是否值得投入时间的人。
- 阅读时想快速理解章节和概念的人。
- 读完后想复盘整本书的人。
- 学生、研究者、创作者，需要从书中提取观点、案例和素材。

### 4.2 典型场景

- 用户搜索一本书，先查看 AI 预分析，再决定是否阅读。
- 用户看到一本书有公版全文，直接生成全文级深度分析。
- 用户上传一本 EPUB/PDF/TXT/Markdown，系统生成完整图书解读。
- 用户只想看一本书的核心观点和章节大纲。
- 用户读到某一章前，先看本章导读。
- 用户读完一本书后，生成复习卡片和行动清单。
- 用户问：“这本书和我现在的问题有什么关系？”

## 5. 内容来源策略

图书内容是项目核心，但内容来源必须清晰区分。

### 5.1 第一阶段支持的内容来源

- Open Library 图书元数据、封面、主题、可访问状态。
- Google Books 图书元数据、简介、分类、评分、预览链接。
- 中文维基文库公开文本。
- Project Gutenberg / Gutendex 公版书资源。
- Internet Archive 公开文本资源。
- 知海图书馆 provider 状态和站内入口。
- 用户上传自己拥有使用权的 EPUB、PDF、TXT、Markdown。
- 用户粘贴图书片段、章节内容或目录。
- 公版书内容。
- 用户自己整理的读书材料。
- 用户划线、笔记、书评，作为辅助输入。

### 5.2 分析层级

系统必须区分分析来源和可信度。

```text
元数据级分析：
  输入：书名、作者、简介、主题、评分、出版信息、预览状态
  用途：判断是否值得进一步阅读或获取全文
  限制：不能声称已经分析整本书

预览级分析：
  输入：公开预览、目录、部分章节、用户粘贴片段
  用途：理解局部内容和大致结构
  限制：不能代表完整图书质量

全文级分析：
  输入：公版全文、授权全文、用户上传全文
  用途：生成完整图书解读、章节摘要、问书和引用回溯
  限制：受文本提取质量影响
```

### 5.3 后续可支持的内容来源

- 出版社或内容平台授权接口。
- 企业内部知识库中的合法图书资料。
- 用户本地电子书目录。
- Kindle 笔记和导出文件。
- Obsidian、Notion 中的读书资料。

### 5.4 微信读书接入边界

当前不应把“自动获取微信读书整本书内容”作为 MVP 前提。

原因：

- 微信读书没有稳定公开的第三方图书正文 API。
- 书籍正文通常涉及版权和平台授权。
- 私有接口和 Cookie 自动化不稳定，也不适合公开产品依赖。

第一阶段可以支持：

- 手动粘贴微信读书中的内容片段。
- 导入用户自己的划线、笔记、书评。
- 记录书名、作者、阅读进度等元数据。

后续如果探索微信读书接入，只能作为个人自动化或官方授权能力处理，不能绕过平台限制批量获取版权正文。

### 5.5 知海图书馆接入边界

知海图书馆当前可以作为外部搜书入口接入，但不应直接爬取其搜索页。

原因：

- `robots.txt` 明确 `Disallow: /search/`。
- 站点存在 Cloudflare challenge，不适合作为无授权自动抓取源。
- 产品不应绕过站点防护或自动下载图书文件。

第一阶段支持：

- 在统一搜索中置顶展示知海图书馆 provider 状态。
- 用户点击后进入知海站内搜索。
- 用户可复制知海页面中自己可见的搜索结果，粘贴到 BookView 解析为资源卡片。
- 用户可将自己合法获取的图书信息或文本导回 BookView 分析。

后续升级条件：

- 获得知海图书馆授权 API。
- 或站方提供允许程序访问的公开搜索接口。
- 或用户手动导出/复制结果后导入。

### 5.6 禁止接入的来源

以下来源不作为自动抓取 provider：

- 以未授权版权书分发为主要用途的网站。
- 需要绕过 Cloudflare、登录限制、验证码或反爬机制才能访问的网站。
- `robots.txt` 明确禁止抓取目标路径的网站。
- 需要规避 DRM、付费墙或下载权限的网站。

Z-Library 这类站点不接入自动抓取。BookView 的抓取层只接入公版、授权、开放索引、可程序化 API 或用户主动导入的资源。

## 6. MVP 范围

### 6.1 必须支持

- 在线搜索图书资源。
- 展示图书封面、作者、年份、主题、来源和可访问状态。
- 置顶展示知海图书馆外部搜索入口。
- 基于在线图书元数据生成 AI 预分析。
- 创建图书。
- 上传或粘贴图书内容。
- 从 EPUB/PDF/TXT/Markdown 中提取文本。
- 识别目录、章节和正文结构。
- 对长文本进行分块、摘要和全书综合。
- 生成完整图书解读报告。
- 生成章节摘要。
- 生成核心观点、概念、案例、方法和金句候选。
- 生成图书评分、适合人群和阅读建议。
- 支持报告中的内容回溯到原文位置。
- 在报告中明确标注“元数据级”“预览级”或“全文级”。
- 支持 Markdown 导出。

### 6.2 可选支持

- 用户添加笔记和划线。
- 用户提问并基于本书内容回答。
- 根据用户目标生成阅读路线。
- 对一本书生成不同深度的解读版本。
- 将搜索结果加入个人分析库。

### 6.3 暂缓支持

- 微信读书自动同步整本书。
- 公开书籍内容库。
- 多用户协作。
- 跨书知识图谱。
- Notion 自动发布。
- 浏览器插件。

## 7. 输入数据

### 7.1 图书元数据

```ts
BookInput {
  title?: string
  author?: string
  isbn?: string
  coverUrl?: string
  description?: string
  language?: string
  sourceType: "upload" | "paste" | "public_domain" | "licensed" | "manual"
}
```

### 7.2 图书内容

```ts
BookContentInput {
  bookId: string
  format: "epub" | "pdf" | "txt" | "markdown" | "plain_text"
  content?: string
  fileUrl?: string
  rightsScope: "user_provided" | "public_domain" | "licensed" | "unknown"
}
```

### 7.3 辅助输入

```ts
UserReadingSignal {
  type: "highlight" | "note" | "review" | "question" | "reading_goal"
  content: string
  chapter?: string
  location?: string
  createdAt?: string
}
```

## 8. 输出内容

每本书生成一份 Book Analysis Report。

### 8.1 报告结构

```ts
BookAnalysisReport {
  title: string
  oneSentenceSummary: string
  executiveSummary: string
  bookMap: BookMap
  coreThesis: string
  coreIdeas: CoreIdea[]
  chapterSummaries: ChapterSummary[]
  keyConcepts: Concept[]
  casesAndExamples: CaseExample[]
  methodsAndFrameworks: MethodFramework[]
  quoteCandidates: QuoteCandidate[]
  readingAdvice: ReadingAdvice
  score: BookScore
  actionItems: ActionItem[]
  reviewCards: ReviewCard[]
  limitations: string[]
}
```

### 8.2 核心模块

#### 一句话总结

用一句话说明这本书的主题和价值。

#### 全书概览

用 500-1000 字说明：

- 这本书讨论的问题。
- 作者的核心观点。
- 全书如何展开。
- 读者读完能获得什么。

#### 图书结构地图

展示全书结构：

- 部分。
- 章节。
- 主题。
- 观点递进关系。
- 章节之间的逻辑联系。

#### 核心论点

回答：

- 作者真正想证明什么？
- 这本书最重要的判断是什么？
- 这个判断基于哪些理由？

#### 核心观点

输出 5-15 条核心观点，每条包含：

- 观点标题。
- 观点解释。
- 原文依据或章节位置。
- 重要性评分。

#### 章节摘要

每章生成：

- 章节主题。
- 关键观点。
- 重要案例。
- 与全书主题的关系。
- 是否建议精读。

#### 关键概念

解释书中反复出现或理解门槛较高的概念。

#### 案例和证据

提取作者用来支撑观点的案例、研究、故事或数据。

#### 方法和框架

如果书中有方法论，提取为可执行框架。

#### 金句候选

从原文中筛选值得引用的句子，并保留来源位置。

#### 阅读建议

根据书的内容和用户目标，建议：

- 是否值得读。
- 应该通读还是选读。
- 哪些章节最重要。
- 哪些章节可以跳过。
- 适合什么阶段阅读。

#### 图书评分

给出 0-10 分评分，并解释：

- 信息密度。
- 观点质量。
- 结构清晰度。
- 实用价值。
- 阅读成本。
- 适合人群。

#### 行动清单

把书中可实践的内容转为 3-10 个行动项。

#### 复习卡片

生成问答式复习卡片，帮助用户记住核心内容。

## 9. 评分机制

### 9.1 评分维度

```text
总分 = 信息密度 * 20%
     + 观点质量 * 20%
     + 结构清晰度 * 15%
     + 论证可信度 * 15%
     + 实践价值 * 15%
     + 阅读体验 * 10%
     + 适读匹配度 * 5%
```

### 9.2 分项说明

- 信息密度：有效信息和关键观点是否充足。
- 观点质量：观点是否清晰、有洞察、有辨识度。
- 结构清晰度：章节组织和论证路线是否清楚。
- 论证可信度：案例、证据和推理是否支撑观点。
- 实践价值：是否能转化为行动、方法或决策。
- 阅读体验：语言、节奏、重复度和可读性。
- 适读匹配度：是否符合用户当前目标。

### 9.3 置信度

系统必须输出评分置信度。

置信度取决于：

- 是否拥有完整正文。
- 是否成功识别目录和章节。
- 文本提取质量。
- 内容是否缺页或乱码。
- 用户是否提供阅读目标。

如果只输入片段，必须提示：

```text
当前报告仅基于部分内容生成，不能代表整本书完整质量。
```

## 10. AI 处理流程

### 10.1 Pipeline

```text
Book Source
  -> Text Extraction
  -> Content Cleaning
  -> Structure Detection
  -> Sectioning
  -> Chunking
  -> Local Summaries
  -> Theme Clustering
  -> Global Synthesis
  -> Citation Validation
  -> Report Generation
  -> Persist
```

### 10.2 Text Extraction

目标：

- 从 EPUB 中提取章节、标题、正文。
- 从 PDF 中提取文本，尽量保留页码。
- 从 TXT/Markdown 中识别标题层级。
- 检测乱码、重复页眉页脚、目录噪声。

### 10.3 Structure Detection

目标：

- 识别书名、作者、目录。
- 识别部分、章节、小节。
- 将正文映射到章节结构。
- 记录章节位置和页码范围。

### 10.4 Chunking

目标：

- 按章节优先切分。
- 超长章节按语义段落切分。
- 每个 chunk 保留来源信息。
- 避免跨章节混合导致摘要失真。

### 10.5 Local Summaries

目标：

- 为每个 chunk 生成局部摘要。
- 提取局部观点、案例、概念、引用候选。
- 保留证据来源。

### 10.6 Theme Clustering

目标：

- 把多个章节中重复出现的主题聚合。
- 识别作者真正反复强调的核心观点。
- 区分主线观点和辅助材料。

### 10.7 Global Synthesis

目标：

- 生成全书层面的总结。
- 生成结构地图。
- 生成核心论点。
- 生成评分和阅读建议。

### 10.8 Citation Validation

目标：

- 金句必须能回溯到原文。
- 核心观点要能关联到章节或片段。
- 不确定的推断要标注。
- 不允许把模型常识伪装成书中内容。

## 11. 数据模型

### 11.1 Book

```ts
Book {
  id: string
  title: string
  author?: string
  isbn?: string
  language?: string
  coverUrl?: string
  description?: string
  status: "importing" | "ready" | "analyzing" | "completed" | "failed"
  sourceType: "upload" | "paste" | "public_domain" | "licensed" | "manual"
  rightsScope: "user_provided" | "public_domain" | "licensed" | "unknown"
  createdAt: Date
  updatedAt: Date
}
```

### 11.2 BookSource

```ts
BookSource {
  id: string
  bookId: string
  format: "epub" | "pdf" | "txt" | "markdown" | "plain_text"
  fileUrl?: string
  contentHash: string
  textExtractionStatus: "pending" | "completed" | "failed"
  pageCount?: number
  charCount?: number
  createdAt: Date
}
```

### 11.3 BookSection

```ts
BookSection {
  id: string
  bookId: string
  parentId?: string
  title: string
  level: number
  orderIndex: number
  startLocation?: string
  endLocation?: string
  summary?: string
  createdAt: Date
  updatedAt: Date
}
```

### 11.4 BookChunk

```ts
BookChunk {
  id: string
  bookId: string
  sectionId?: string
  content: string
  contentHash: string
  orderIndex: number
  location?: string
  tokenCount?: number
  localSummary?: string
  createdAt: Date
}
```

### 11.5 BookReport

```ts
BookReport {
  id: string
  bookId: string
  version: number
  oneSentenceSummary: string
  executiveSummary: string
  bookMap: Json
  coreThesis: string
  coreIdeas: Json
  chapterSummaries: Json
  keyConcepts: Json
  casesAndExamples: Json
  methodsAndFrameworks: Json
  quoteCandidates: Json
  readingAdvice: Json
  score: Json
  actionItems: Json
  reviewCards: Json
  limitations: Json
  model: string
  promptVersion: string
  createdAt: Date
  updatedAt: Date
}
```

### 11.6 UserReadingSignal

```ts
UserReadingSignal {
  id: string
  bookId: string
  type: "highlight" | "note" | "review" | "question" | "reading_goal"
  content: string
  sectionId?: string
  location?: string
  createdAt: Date
}
```

## 12. API 设计

### 12.1 创建图书

```http
POST /api/books
```

```json
{
  "title": "示例图书",
  "author": "作者名",
  "sourceType": "upload",
  "rightsScope": "user_provided"
}
```

### 12.2 上传图书文件

```http
POST /api/books/:bookId/source
```

支持格式：

- EPUB
- PDF
- TXT
- Markdown

响应：

```json
{
  "sourceId": "src_123",
  "status": "pending"
}
```

### 12.3 解析图书内容

```http
POST /api/books/:bookId/parse
```

响应：

```json
{
  "jobId": "job_123",
  "status": "processing"
}
```

### 12.4 获取目录结构

```http
GET /api/books/:bookId/sections
```

### 12.5 生成图书解读

```http
POST /api/books/:bookId/report/generate
```

请求：

```json
{
  "depth": "standard",
  "userGoal": "我想判断这本书是否值得精读"
}
```

响应：

```json
{
  "jobId": "job_456",
  "status": "processing"
}
```

### 12.6 获取图书解读

```http
GET /api/books/:bookId/report
```

### 12.7 基于图书问答

```http
POST /api/books/:bookId/ask
```

请求：

```json
{
  "question": "这本书最重要的三个观点是什么？"
}
```

响应需要包含答案和引用来源。

### 12.8 导出 Markdown

```http
GET /api/books/:bookId/export/markdown
```

## 13. 页面设计

### 13.1 页面列表

- `/library`：我的书库。
- `/books/new`：导入图书。
- `/books/:id`：图书工作台。
- `/books/:id/report`：图书解读报告。
- `/books/:id/reader`：原文与章节摘要。
- `/settings`：模型、导出和隐私设置。

### 13.2 导入页

核心区域：

- 文件上传。
- 文本粘贴。
- 内容来源声明。
- 图书元数据编辑。

用户必须选择内容来源：

- 我拥有该文件的使用权。
- 公版书。
- 授权内容。
- 仅用于个人阅读分析。

### 13.3 图书工作台

桌面端布局：

```text
左侧：目录和章节
中间：图书解读报告
右侧：原文片段、引用来源、用户笔记
```

移动端布局：

```text
Tabs:
- 解读
- 目录
- 原文
- 问书
```

### 13.4 报告页

报告页优先展示：

- 一句话总结。
- 推荐阅读结论。
- 全书概览。
- 核心论点。
- 图书结构地图。
- 章节摘要。
- 核心观点。
- 评分。

用户可以切换深度：

- 快速版：3 分钟理解。
- 标准版：10 分钟理解。
- 深度版：完整结构分析。

## 14. 合规与安全

### 14.1 内容版权

- 系统不提供盗版书源。
- 系统不绕过 DRM。
- 用户上传内容必须由用户声明来源。
- 公共产品不应存储或分发未授权书籍全文。
- 报告用于个人阅读理解，不应替代原书大规模传播。

### 14.2 原文展示

- 原文内容只对上传该内容的用户可见。
- 导出报告默认不导出大量原文。
- 金句和引用应控制长度，并保留来源位置。
- 对版权书，公开分享时应限制原文摘录比例。

### 14.3 用户数据

- 用户可以删除图书、源文件、解析文本和报告。
- 用户可以导出自己的数据。
- 用户上传内容默认私有。
- AI 处理前需要提示数据用途。
- 不将用户上传图书用于训练，除非用户明确授权。

## 15. 技术架构

### 15.1 推荐技术栈

- Frontend：Next.js / React
- Backend：Next.js Route Handlers 或 FastAPI
- Database：PostgreSQL
- ORM：Prisma
- File Storage：S3 / Cloudflare R2 / 本地存储
- Queue：BullMQ / Inngest / Trigger.dev
- AI：OpenAI API
- Vector Store：PostgreSQL pgvector 或独立向量数据库
- Text Extraction：EPUB parser、PDF parser、OCR 后续支持

### 15.2 服务模块

```text
Web App
  -> API Server
    -> Book Service
    -> Source Upload Service
    -> Text Extraction Service
    -> Structure Detection Service
    -> AI Analysis Service
    -> Question Answering Service
    -> Export Service
    -> Database
    -> Object Storage
    -> Vector Store
```

### 15.3 异步任务

需要异步处理：

- 文件解析。
- 长文本分块。
- 局部摘要生成。
- 全书报告生成。
- 向量索引构建。

## 16. Prompt 约束

### 16.1 总体原则

- 输出必须结构化。
- 所有重要观点尽量关联章节或原文位置。
- 不得把模型知识伪装成书中内容。
- 如果内容缺失或解析质量差，必须说明。
- 金句候选必须来自原文。
- 评分必须解释依据。

### 16.2 章节摘要 Prompt 要求

每章摘要必须输出：

- 本章解决的问题。
- 本章核心观点。
- 本章使用的案例或证据。
- 本章和全书主线的关系。
- 本章是否值得精读。

### 16.3 全书综合 Prompt 要求

全书综合必须输出：

- 核心论点。
- 观点结构。
- 章节递进关系。
- 关键概念。
- 适合人群。
- 阅读建议。
- 评分。
- 限制和不确定性。

## 17. 验收标准

### 17.1 功能验收

MVP 完成后，用户应该可以：

- 上传一本 EPUB、PDF、TXT 或 Markdown 图书内容。
- 成功解析目录和章节。
- 查看章节列表。
- 生成全书解读报告。
- 查看每章摘要。
- 查看核心观点和原文来源。
- 查看图书评分和阅读建议。
- 基于本书内容提问。
- 导出 Markdown 报告。

### 17.2 质量验收

- 10 万字以内图书，标准报告生成时间控制在 3 分钟内。
- 章节摘要不得明显张冠李戴。
- 金句候选必须来自原文。
- 核心观点需要能追溯到章节。
- 如果 PDF 解析乱码，系统应提示用户。
- 如果只输入部分内容，系统不得声称已经分析整本书。

### 17.3 测试用例

至少准备以下测试数据：

- 一本结构清晰的 EPUB。
- 一本扫描质量一般的 PDF。
- 一本纯 TXT 公版书。
- 一本只有部分章节的样本。
- 一本没有目录的长文本。
- 一本中英文混合图书。
- 一本重复页眉页脚明显的 PDF。

## 18. 版本规划

### 18.1 V0.1

- 本地上传 EPUB/TXT/Markdown。
- 解析章节。
- 生成全书解读。
- 生成章节摘要。
- Markdown 导出。

### 18.2 V0.2

- PDF 解析。
- 基于本书内容问答。
- 报告深度切换。
- 原文引用回溯。

### 18.3 V0.3

- 用户笔记和划线增强。
- Kindle 笔记导入。
- 用户阅读目标定制。
- 评分模型优化。

### 18.4 V1.0

- 微信读书个人资料导入实验能力。
- Notion / Obsidian 导出。
- 跨书主题搜索。
- 个人阅读知识库。

## 19. 待确认问题

- 第一版是否只做本地单用户版本？
- 第一版是否必须支持 PDF，还是先从 EPUB/TXT 开始？
- 是否需要保留上传的完整原文，还是解析后只保存分块文本？
- 报告是否允许导出引用原文，引用长度如何限制？
- 是否要优先做“3 分钟看懂一本书”的轻量报告？
- 是否要做“问书”作为 MVP 必备能力？

## 20. 推荐下一步

建议下一步直接进入工程拆解：

- 初始化项目。
- 实现图书导入。
- 实现 EPUB/TXT/Markdown 解析。
- 设计 Book、BookSection、BookChunk、BookReport 数据表。
- 实现章节切分和分块。
- 实现章节摘要生成。
- 实现全书解读生成。
- 实现报告页面和 Markdown 导出。
