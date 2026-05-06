# 可接入图书资源源清单

版本：v0.1  
日期：2026-05-07  
用途：BookView 搜书与抓取 provider 规划

## 1. 分级标准

### A 级：可直接做全文抓取

特点：

- 有公开 API、feed、OAI-PMH、OPDS 或明确机器访问入口。
- 可拿到正文、EPUB、TXT、HTML 或结构化页面。
- 适合做全文级 AI 分析。

### B 级：可做元数据搜索，部分可跳转全文

特点：

- 可搜索图书元数据、封面、作者、主题、简介。
- 不一定能直接拿全文。
- 适合做图书馆发现和 AI 预分析。

### C 级：只能做用户侧导入或外部入口

特点：

- 没有公开 API。
- 搜索页反爬或 robots 禁止。
- 可以让用户复制当前可见结果导入。

### D 级：不内置接入

特点：

- 以未授权版权书分发为主要用途。
- 需要绕过 Cloudflare、验证码、登录、下载限制或 DRM。
- 不适合内置进开源项目。

## 2. A 级：优先接入

### 2.1 中文维基文库

状态：已接入搜索 provider  
类型：公开文本，MediaWiki API  
适合：中文古籍、法律文献、历史文本、公开文献

可用接口：

- 搜索：`https://zh.wikisource.org/w/api.php?action=query&list=search&srsearch=红楼梦&format=json`
- 页面解析：`action=parse&page=...&prop=text`
- 源码：`action=query&prop=revisions&rvprop=content`

建议下一步：

- 增加全文拉取。
- 解析章节目录。
- 将繁简转换作为可选处理。

### 2.2 Wikisource 多语言版本

状态：待接入  
类型：公开文本，MediaWiki API  
适合：英文、法文、德文、日文等公开文本

候选站点：

- `https://en.wikisource.org`
- `https://fr.wikisource.org`
- `https://de.wikisource.org`
- `https://ja.wikisource.org`

实现方式与中文维基文库一致。

### 2.3 Project Gutenberg / Gutendex

状态：已接入搜索 provider  
类型：公版书元数据与下载格式  
适合：英文公版书，部分多语种公版书

可用接口：

- Gutendex 搜索：`https://gutendex.com/books/?search=pride%20and%20prejudice`
- Gutendex 单书：`https://gutendex.com/books/<id>`
- Project Gutenberg harvest：`https://www.gutenberg.org/robot/harvest?filetypes[]=txt`

注意：

- Project Gutenberg 普通网页面向人类访问。
- 批量文件获取应使用官方 `robot/harvest` 或镜像方式。

建议下一步：

- 根据 Gutendex `formats` 字段抓 TXT/EPUB。
- 对 `text/plain` 做编码检测。
- 对 EPUB 做章节抽取。

### 2.4 Internet Archive Texts

状态：已接入搜索 provider  
类型：公开馆藏、扫描书、文本文件、元数据  
适合：公版书、扫描书、机构上传资料

可用接口：

- 搜索：`https://archive.org/advancedsearch.php?q=mediatype:texts&output=json`
- 元数据：`https://archive.org/metadata/<identifier>`
- 文件：通过 metadata 里的 `files` 选择 EPUB、PDF、TXT、DjVu XML 等格式。

建议下一步：

- 获取 metadata 后挑选 `_text.pdf`、`.epub`、`.txt`、`_djvu.xml`。
- 标注访问状态：public、borrow、metadata-only。
- 优先处理 public / downloadable 文件。

### 2.5 Standard Ebooks

状态：待接入  
类型：高质量公版 EPUB  
适合：英文文学公版书

可用入口：

- GitHub 组织：`https://github.com/standardebooks`
- 网站书籍页面和下载链接

建议实现：

- 优先抓 GitHub repo 列表或站点索引。
- 解析每本书的 EPUB 下载链接和作者信息。

### 2.6 Chinese Text Project / 中国哲学书电子化计划

状态：待接入  
类型：中国古籍、先秦两汉、哲学文献  
适合：中文古籍全文分析

可用接口：

- CTP API：`https://ctext.org/tools/api`

建议实现：

- 先接搜索或 URN 解析。
- 再接正文节点读取。
- 输出为章节树。

## 3. B 级：图书馆发现和元数据预分析

### 3.1 Open Library

状态：已接入搜索 provider  
类型：图书元数据、封面、作者、主题、部分可借阅/全文链接  
适合：图书发现、补全元数据、跳转 Internet Archive

可用接口：

- 搜索：`https://openlibrary.org/search.json?q=...`
- 作品：`https://openlibrary.org/works/<id>.json`
- 封面：`https://covers.openlibrary.org/b/id/<cover_id>-M.jpg`

建议下一步：

- 拉 work details。
- 合并 edition、ISBN、subjects。
- 如果有 IA identifier，跳转 Internet Archive provider。

### 3.2 Google Books

状态：已接入搜索 provider  
类型：图书元数据、简介、封面、评分、预览链接  
适合：发现和预分析

可用接口：

- Volumes：`https://www.googleapis.com/books/v1/volumes?q=...`

限制：

- 不适合作为全文抓取源。
- 部分接口可能限流。

### 3.3 Library of Congress

状态：待接入  
类型：馆藏元数据、数字馆藏、部分公开数字资源  
适合：英文/美国公共馆藏发现

可用接口：

- loc.gov JSON API。
- Z39.50 / SRU 等。

建议实现：

- 先接 JSON 搜索。
- 过滤 `online_format`、`digitized` 等字段。

### 3.4 DOAB / OAPEN

状态：待接入  
类型：开放获取学术图书  
适合：学术书、开放授权图书

可用接口：

- DOAB REST API。
- OAI-PMH。

建议实现：

- 搜索元数据。
- 提取 DOI、license、landing page、PDF 链接。

### 3.5 National Diet Library Search

状态：待接入  
类型：日本国立国会图书馆元数据、部分数字馆藏  
适合：日文图书发现

可用接口：

- SRU
- OpenSearch
- OpenURL
- OAI-PMH

建议实现：

- 先接 OpenSearch/SRU。
- 后续接 IIIF 或数字馆藏跳转。

## 4. C 级：用户侧导入或外部入口

### 4.1 知海图书馆

状态：已接入 provider 状态和用户可见结果导入  
类型：外部搜书入口  
原因：

- `robots.txt` 禁止 `/search/`。
- 搜索页有 Cloudflare challenge。

当前实现：

- 搜索结果置顶显示知海 provider。
- 用户可点击站内搜索。
- 用户可复制当前页面可见结果，粘贴到 BookView 解析为资源卡片。

后续可做：

- 浏览器插件读取用户当前页面可见结果。
- 如果有授权/API，再改为自动 provider。

### 4.2 微信读书

状态：外部入口 / 用户导入  
原因：

- 没有稳定公开正文 API。
- 正文和阅读数据受平台限制。

可做：

- 用户手动导入笔记、划线、目录、片段。
- 本地个人工具模式可做 Cookie 实验，但不作为开源默认 provider。

### 4.3 豆瓣读书

状态：谨慎，仅外部入口或手动导入  
适合：

- 书名、作者、评分、短评等发现信号。

建议：

- 不默认爬页面。
- 如果做，优先用户侧导入或第三方合法 API。

## 5. D 级：不内置接入

以下来源不内置为 provider：

- Z-Library。
- Anna's Archive。
- 其他以未授权版权书下载为主要用途的站点。
- 需要绕过 Cloudflare、验证码、登录、下载限制、DRM 的站点。

开源项目可以提供 provider 插件机制，但默认仓库不包含这些站点的绕过或下载逻辑。

## 6. 推荐接入顺序

### 第一批

- 中文维基文库全文拉取。
- Project Gutenberg/Gutendex 全文拉取。
- Internet Archive metadata + 文件选择。

### 第二批

- Open Library work/edition 详情补全。
- Standard Ebooks。
- Chinese Text Project。

### 第三批

- Library of Congress。
- DOAB/OAPEN。
- National Diet Library Search。

### 插件能力

- Provider 注册表。
- Provider 健康检查。
- Provider 速率限制。
- Provider 缓存。
- 用户侧导入器。
- 浏览器插件导入当前页面可见结果。

