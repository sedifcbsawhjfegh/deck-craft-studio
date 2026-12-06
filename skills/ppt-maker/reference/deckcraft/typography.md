# DeckCraft 字体契约：什么时候用什么字体

## 1. 总原则

1. **正文看可读性，标题才谈个性**。楷体、隶书、书法体不能承担长文、密集表格或小字号注释。
2. 全套最多 **2 个主要字族**；数字/代码需要时再加 1 个专用字族。不要一页同时出现宋、黑、楷、隶、圆、等宽。
3. 字重最多 Regular / Medium / Bold 三档；不要用伪斜体、拉伸、描边来制造“设计感”。
4. 中文字体与英文/数字可以分工，但要尽量分文本元素设置，避免一个文本框里混排失控。
5. 换字体后必须重新渲染全册：字宽变化会改变换行、遮挡和 morph 的位置。

## 2. 字体用途映射

| 字体类别 | 主要表达 | 适合 | 不适合 |
|---|---|---|---|
| 黑体 / Sans | 现代、效率、理性、科技、商务 | 商务汇报、AI/科技、数据图表、流程、产品、工程 | 想强调人文/传统/书卷气的封面标题 |
| 宋体 / Serif | 权威、编辑感、书卷气、正式 | 咨询报告、战略、法律、学术、研究、正式出版感标题 | 小字号密集表格、低分辨率投屏正文 |
| 楷体 | 人文、温度、书写感、教育感 | 短引语、诗句、访谈金句、文化/教育点缀 | 正文、表格、数据、长段说明 |
| 隶书 | 传统、仪式感、历史感 | 4–8 字的国风封面、章节题字、传统文化标题 | 正文、图表、现代商务/科技主题 |
| 圆体 / 亲和黑体 | 亲和、生活、消费、儿童 | 消费品牌、生活、教育培训、轻量内容 | 法律、金融、政务、严肃技术报告 |
| 等宽/数字字体 | 代码、参数、编号、数据 | 代码、技术文档、数字、短英文 | 中文正文、长段叙述 |

## 3. 固定搭配预设

### A. 商务科技 / 数据 / AI / 工程

- 标题与正文：**Noto Sans SC**
- 大号数字/短英文：**Bahnschrift**
- 代码：**Consolas**
- 风格：干净、理性、对比明确；不使用楷体/隶书。
- 适用：AI 路线图、数字化转型、产品发布、工程汇报、经营分析。

### B. 编辑出版 / 咨询 / 法律 / 学术

- 封面、章节、关键判断：**Noto Serif SC**
- 正文、流程、表格、图表：**Noto Sans SC**
- 大号数字：Noto Sans SC 或 Bahnschrift，保持同一页风格。
- 风格：编辑式、有权威感但不老派；宋体只做标题和关键引语。
- 适用：咨询方案、法律/合规、研究汇报、战略规划、学术答辩。

### C. 政务 / 正式报告 / 制度发布

- 标题：**Noto Serif SC**（没有时退到 SimSun）
- 正文：**Noto Sans SC**；若需要更强公文感，可在阅读型材料中用 Noto Serif SC，但投屏表格仍用 Sans。
- 风格：克制、清晰、少装饰；不使用隶书制造“正式感”。

### D. 人文 / 教育 / 故事叙述

- 标题：**Noto Serif SC**
- 正文：**Noto Sans SC**
- 短引语/诗句：**KaiTi**，只用于 1–2 行、18–28pt。
- 风格：有温度但不牺牲信息可读性。

### E. 国风 / 传统 / 历史

- 封面或章节题字：**LiSu**，只用于 4–8 字。
- 正文与数据：**Noto Serif SC / Noto Sans SC**。
- 不用隶书做正文、表格、注释、流程或数字。

### F. 消费 / 生活 / 儿童 / 轻培训

- 标题：MiSans 或合法授权的圆体/亲和黑体。
- 正文：Noto Sans SC。
- 没有圆体时不要拿楷体冒充“亲和”；宁可保持黑体并增加留白。

### G. 粗犷力量型 / 竞赛海报 / 运动与发布

- 中文标题：**方正粗黑宋简体**（本机已装；正式对外需核对授权）或 Noto Sans SC 重字重；商业项目可用合法授权的粗黑/力黑。
- 英文 display：**Impact**（最压缩、最强冲击）、**Arial Black**（更稳的粗重标题）、**Franklin Gothic Medium**（偏美式编辑/纪实）、**Segoe UI Black**（更现代的数字化重标题）。
- 正文：Noto Sans SC；数字：Bahnschrift；代码：Consolas。
- 适合：竞赛封面、运动/招聘/发布、青年文化、强调“行动/冲突/冲刺”的章节页。
- 不适合：法律意见、政府公文、财务正文、长篇研究正文。
- 硬规则：粗犷中文只做 4–10 字的大标题；英文 display 只做全大写短句；Impact/Arial Black 不能承担正文和长数字表。

### H. 英文与数字：独立层级，不当中文附庸

| 角色 | 建议字体（本机） | 用途 | 配对中文 |
|---|---|---|---|
| Display / 强标题 | Impact、Arial Black、Segoe UI Black | 封面主标题、章节大标语、强视觉口号 | 方正粗黑宋简体 / Noto Sans SC Bold |
| Editorial / 英文引文 | Georgia、Cambria、Times New Roman | 引言、年份、报告刊头、编辑式小标题 | Noto Serif SC |
| Body / 英文正文 | Segoe UI、Arial、Calibri | 英文说明、双语正文、注释 | Noto Sans SC |
| Data / 数字 | Bahnschrift、Segoe UI Semibold | 大数字、KPI、百分比、坐标轴 | Noto Sans SC |
| Mono / 代码参数 | Consolas | 代码、参数、编号、命令 | 无中文或独立标签 |

规则：

1. 一套 PPT **最多再引入 1 个 Latin 主字族 + 1 个数字/代码字族**，不要同一页混用 Impact、Arial Black、Georgia、Segoe UI、Consolas 五种。
2. 英文 display 只用于短标题，最好全大写；正文不要用 Impact 这类压缩字。
3. 英文衬线体（Georgia/Cambria）只搭配中文宋体标题；英文无衬线体（Segoe UI/Arial）搭配中文黑体。
4. 数字优先 Bahnschrift 或同系列 Sans 的粗字重；不要用花体或书法体写 KPI。
5. 中英混排先分别指定字体，再检查基线、字宽和行距；不要依赖自动回退。

## 4. 本机可用与替代顺序

已在本机确认：Noto Sans SC、Noto Serif SC、Microsoft YaHei、DengXian、SimHei、SimSun、KaiTi、LiSu、MiSans、Bahnschrift、Consolas、Arial Black、Arial Narrow、Impact、Franklin Gothic Medium、Segoe UI Black、Georgia、Cambria、Calibri、Times New Roman、方正粗黑宋简体、华文琥珀。

- Sans 主字体：`Noto Sans SC → Microsoft YaHei → DengXian → SimHei`
- Serif 标题：`Noto Serif SC → SimSun`
- 粗犷中文标题：`方正粗黑宋简体 → Noto Sans SC Bold`
- 粗犷英文 display：`Impact → Arial Black`
- 英文 editorial：`Georgia → Cambria → Times New Roman`
- 英文正文：`Segoe UI → Arial → Calibri`
- 数字：`Bahnschrift → Segoe UI Semibold → Arial`
- 代码：`Consolas`

公开分发前必须再核验字体许可证与嵌入权限；系统已安装不等于允许随文件分发。**方正粗黑宋简体、华文系列、Impact/Arial Black/Georgia 等字体尤其需要核对授权和嵌入权限**。PPT Maker 导出时按 fsType 检查，嵌入失败必须如实说明。

## 5. 当前 AI 路线图的推荐用法

这套“企业生成式 AI 落地路线图”不需要楷体或隶书。

- P1 封面标题、P3 核心判断、P10 收束标题：可试 **Noto Serif SC**，增加编辑感。
- P2/P4/P5/P6/P7/P8/P9 的信息、流程、表格、架构：继续 **Noto Sans SC**。
- 大号数字（90 天、82.8 万、50.5%）：可试 **Bahnschrift**；中文标签仍用 Noto Sans SC。
- 每次替换后必须检查标题换行、矩阵标签、表格高度和 morph 锚点位置。

## 6. 验收

- 标题无断词、正文无溢出、数字不变形。
- 目标机器未装字体时，嵌入或替代显示正常。
- 静态 PNG + PowerPoint 放映都要看；不要只凭字体名称判断“高级”。
