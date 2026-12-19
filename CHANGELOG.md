# Changelog

本项目的更改记录在此文件。

All notable changes to this project are documented in this file.

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)；
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### 变更

- **npm 安装方式写入文档**：README / README_en / INSTALL 新增「npm（推荐）」入口——对 DSH 说「把 npm 包 deck-craft-studio 安装到 DSH 上并启用」或 `dsh plugin add deck-craft-studio`；INSTALL「从 Git 获取」的过期说明（「当前仅本地骨架」）改为仓库已公开、与 npm 版本同步；迁移注意里的验证工具数 19 → 20 与当前注册面一致。

## [0.4.0] - 2026-12-19

### 变更

- **工作台面板按 DSH 原生设计语言重做**：`client/styles.ts` 整份重写，面板 token 层 `--ppt-*` 全部映射宿主 `--dsw-*`（逐个带兜底），字号收敛到 11/12/13/14 四档、圆角收敛到 4/8/12/16，结构线统一 0.5px 发丝线，焦点环直接吃宿主 `--dsw-focus-ring-*`（不在面板根上再起别名，否则会挡掉宿主 pointer 模态下的 transparent 抑制），hover 全量 `@media (hover:hover)` 门控，状态色改走 `--dsw-alias-state-*`（原先引用的 `--dsw-alias-label-status-error` 宿主并不存在），画布底与页片改用宿主的 document-preview 底色与 elevation，菜单走 MenuSurface 同款。顶栏改「标题 + 页数/修订徽标 + 图标钮 + 单一实心导出」，宿主自检收进「诊断」图标钮且默认不常驻；图标统一 16 视框 / 1.35 描边 / 圆头圆角；缩略图加页码徽标，复制 / 删除改 22px 图标钮、hover 或键盘聚焦才浮出。修掉「选中元素后右栏属性面板不渲染」（展开态改为从 selection 直接派生）；冲突 / 外部修改横幅在窄栏下按钮整块换行；瞬时消息只走页脚状态条、不再与横幅重复，错误提示在状态条内给关闭钮；版本历史行改两行。预览桩补 `#view=qa|motion|conflict|history`、`#empty=1`、`#debug=1|open`、`pick=<rev>`，hostTheme 换成逐值对齐 0.3.0 的深浅两套真实 token。
- **配图渠道 P0 商用加固**：`deck_image_generate` 的 auto 链不再静默降级到 Iconify，仅在显式指定 `provider: "iconify"` 或 `allowIconFallback: true` 时获取图标；成功结果新增 `quality`、`degraded`、`license`，Iconify 会读取并返回图标集作者/许可证，许可无法确认时不保存。图片改为临时文件校验后原子发布，默认不覆盖同名素材（自动 `-2/-3` 改名，`overwrite:true` 才替换），默认文件名加入随机段；豆包 CLI 探测改为只读，不再擅自 `--service-start`，并区分未安装/未登录/服务未开启/平台不支持。configure 增加 key 格式校验、配置文件权限收紧与错误信息脱敏；`tests/image-generate.test.ts` 扩至 37 条。后续 P1/P2/P3 见下方条目（见 `docs/PLAN-image-onboarding.md`）。
- **deck-intent 阶段 3 降级为实验性**：真机画线后确认 `animMotion` 动作路径在本引擎不支持（PPTD `Animation` 接口无 `points`/`motionPath`，`applyAnimations` 不写路径数据，库层 `setShapeAnimation` 无路径插值入口），motion-path 只能用 Morph 逐页铺链近似、N 点插 N 页会膨胀页数并切断内容流。代码不动，仅降级标注：`skills/ppt-maker/SKILL.md` 配方加「（实验性）」与代价提示，README 中英文加实验性说明，ROADMAP 标阶段 3b「未启动、需用户拍板」。已知遗留：路线回显要求「当前页 + 选中该元素」才显示，降级后不修（记在 STATUS）。

### 新增

- **轮盘章节面板 + 内容安全区契约 + `wheel-nav` 质检类别**：`ppt_wheel_recipe` 返回 `contentX`（345）与 `contentZone`（正文安全区，传 `panel` 时右界自动收到面板左侧），并支持可选 `panel`（深色竖带：渐变底 + `fit:"cover"` 等比裁切的低透明度纹理 + 金色细线 + 大号序号 + 小字），给章节页一个右锚点，结构上解决"左轮盘右文字"的左密右疏。`deck_visual_balance` 新增 `wheel-nav` 类别：正文压轮毂圆 / 进入视窗 = blocker，hub 排在遮罩之上、hub 伸出视窗、同页图片同源 = warning（低透明度纹理不计）。视窗从遮罩路径解析，不依赖配方常量。测试：`tests/wheel-nav-recipe.test.ts` 15、`tests/visual-balance-wheel.test.ts` 6、`tests/engine-image-fit.test.ts` 9。
- **配图渠道 P1/P2：离线纹理、只读体检与配置向导**：`deck_image_generate` 的 auto 链扩展为 `doubao-cli → siliconflow → sensenova → local-texture`；`local-texture` 用纯 Node + `node:zlib` 离线生成确定性 PNG 底纹（渐变/几何/纸纹颗粒/水墨晕染，单边 ≤2048、总像素 ≤4,194,304），返回 `quality: "texture"`、`degraded: true`、`license.kind: "plugin-generated"`，render 首行明示“已使用本地纹理底图（非 AI 插画）”。新增 `action: "doctor"` 只读体检（8 项，key 仅脱敏，单家超时不拖垮报告）、`action: "setup"` 最小待办步骤、`action: "run"` 白名单动作（`install_doubao_cli`/`start_doubao_service` 必须 `confirm: true`，`check_doubao_login` 只读；不执行交互式 `doubao login`，argv 由代码固定生成）；探活缓存 TTL 60 秒并合并并发请求。`configure` 写入后按官方只读接口验证：硅基流动 `GET /v1/models` 区分 200/401/403/429/5xx/超时/网络错误，商汤暂无已核对只读接口仅返回 `verified: false, formatOnly: true`；失败仍保留配置。`tests/image-p1.test.ts` 9 条、`tests/image-p2.test.ts` 16 条。P3 见下条（见 `docs/PLAN-image-onboarding.md`）。
- **配图渠道 P3 稳态运营：版本兼容提示、opt-in 诊断日志、配置 schemaVersion**：`deck_image_generate` 探测豆包 CLI 时读取版本并按已知兼容范围 `2.0.0–2.38.4` 分类（2.x 范围外、3.x、读不到或解析失败）——范围外只给 warning，不阻断探测、setup 或生图，warning 会出现在 doctor/setup/生成结果中。新增环境开关 `DECK_CRAFT_IMAGE_DEBUG=1`（也接受 `true/yes/on`）：仅开启时向 `$DSH_HOME/deck-craft-studio/image-debug.log` 追加 JSONL，记录 stage（generate/doctor/configure/key.verify/run）、渠道、耗时、状态/错误类型与平台，不记录完整 key、Bearer、签名 URL、完整提示词或子进程输出；关闭时零写入。配图配置增加顶层 `schemaVersion: 1`：无版本旧配置按版本 0 读取、补齐默认值，下次写入升级为 1；未来/非法版本与损坏文件不炸工具。`tests/image-p3.test.ts` 8 条。本轮不再新增免费图库/免 key 渠道（评估见 ROADMAP）。
- **`deck_image_generate`（第 20 个工具）：配图生成渠道接入**。按优先级自动选渠道并写入 `<dir>/media/`：豆包 CLI（免费，需本机安装并登录 `doubao` CLI，约 1–3 分钟，300 秒超时）→ 硅基流动 `Kwai-Kolors/Kolors`（免费模型，要 API Key）→ 商汤 `sensenova-u1.5-lite`（公测期免费额度，要 API Key）→ Iconify（免费免 key 的 SVG 图标兜底，`warnings` 明示「已降级为图标，非生成图」）；`auto` 第一个就绪即用、执行失败顺延，显式 `provider` 不回退，全部失败返回 `AllProvidersFailed` + `manual` 手动放图指引而不抛异常。`configure: { provider, apiKey }` 只写本机配置（`$DSH_HOME/deck-craft-studio/config.json`，原子写、损坏按默认，返回只显前 4 位 + `***`）不生图；`needConfig` 给出每个缺失渠道的原因与修复步骤。只写 media 文件，不改页面与 revision。接口按官方文档核对：硅基流动返回 `images[0].url`（兼容 `data[0].url`），商汤端点为 `token.sensenova.cn/v1/images/generations`、`watermark:false`、`size` 自动规整为 32 的倍数/512–4096/比例 ≤3:1。核心 `src/core/image/*`（`generate`/`doubao-cli`/`siliconflow`/`sensenova`/`iconify`/`config`/`png`/`save`/`run`/`types`）+ `src/tools/deck-image-generate.ts`；单测 31 条（`tests/image-generate.test.ts`，不打真实网络与进程）；SKILL 新增「配图生成」章节；工具数 19 → 20 全名单同步（AGENTS/INSTALL/DETAIL/STATUS/README/README_en/locale/package.json/SKILL/fixture 与预览图）。硅基流动与商汤无 key 未真调、全部渠道的真机验收待做（见 STATUS）。
- **deck-intent 阶段 3：画路线（motion-path 意图）+ Morph 铺链配方**：选中元素角上新增「画路线」按钮，盖一层全画布透明 SVG（viewBox 与画布同 pt 系、随缩放）；按住拖动画出实时虚线折线，松手经 `rdp()` 简化并按弧长等距抽稀封顶 12 个途经点，记一条 `motion-path` 意图（元素中心应经过的途经点，pt；越界点采样时 clamp；全重合或不足 2 点不记）。同一元素同一页只留一条路线（重画替换）；已记路线以折线 + 首尾圆点回显（从意图列表派生，删芯片即消失）；Esc 取消。画路线全程只记意图，不写工程、revision 不动。`skills/ppt-maker/SKILL.md` 新增「motion-path 的 Morph 铺链配方」：N 个途经点插 N 页、每页只放该元素、同名 elementId、禁入场、morph 800–1200ms、铺完审计 + 渲染回读，回执写明页数且不承诺真路径动画。新增单测 16 条（`client-intent` 11、`client-store` 5）；真实画笔手感与 Morph 放映效果待真机验收（见 STATUS）。
- **deck-intent 阶段 2：画布拖拽记 move 意图 + 意图按会话/工程持久化**：选中元素后可直接在画布上拖动（3px 阈值区分点击与拖拽，拖动中只走 DOM ghost、不发任何编辑请求），松手把屏幕位移按画布缩放换算成 pt，生成 `move` 意图（from/to bounds，越界或尺寸异常返回 null）；拖拽后的补位 click 被吞掉，不误开文本编辑。意图列表经新增的 `GET/POST /api/intents` 落到宿主 `state.json` 的 `sessions.<sid>.intents.<projectKey>` 分桶，300ms 防抖保存、切工程前立即落盘、切回自动恢复（本地 id 不入库），空列表清除该工程字段；旧 `state.json`（无 `intents`）前向兼容，工程登记的 `saveSession` 不覆盖意图。意图芯片文案统一走 `intentLabel`（引用 / 移动 / 路径）。测试：`client-intent`（move 换算与文案）、`client-store`（防抖落盘、切工程 flush/恢复、关闭不覆盖）、`host`（/intents 往返、400/404、旧档兼容）、`persist-state` 共 91 条相关用例通过；真实画布拖拽的端到端验收待补（见 STATUS）。
- **deck-intent 阶段 1：元素引用 + 意图条 + 一键直发**：点选元素后画布下方出现意图条——「想怎么改」输入框 + 「发给 AI」（元素现状快照 + 意图句经直发适配层一键进当前会话对话）+ 「记一条」攒意图列表（逐条删除 / 全部发送合成一条消息）；选中元素角上另有「记意图」快捷入口。意图格式 deck-intent/v1（fenced JSON，坐标与 PPTD 同系 pt、载荷带 deck 尺寸，1-based 页号），只记录不写工程；`skills/ppt-maker/SKILL.md` 新增「工作台意图」章节（校验 → ppt_edit 执行 → 动效审计 → 渲染回读 → 逐条回执）。不新增工具（19 个不变）。纯逻辑与 store 决策单测（`tests/client-intent.test.ts`、client-store 意图用例）；真会话端到端验收待补（见 STATUS）。
- **deck-intent 阶段 0：直发适配层与「宿主自检」面板**：`client/host-bridge.ts` 把工作台意图送进当前会话对话的三条路线——槽位动作面（insertText+insertQuote+submit）→ 会话输入门面（insertQuote+submit）→ `conversation.send` 整条直发，末级剪贴板降级且 `ok=false` 明示「请手动粘贴」，不冒充成功；全部特征检测、缺席不抛、发送只走会话作用域（不回落根作用域，防串会话）。工具栏下方新增「宿主自检」面板：一键探测通道能力（含槽位 props 键名证据）并跑三条往返实测（引用直发 / 文本追加 / 引用芯片，发前确认）。选择逻辑单测（`tests/client-host-bridge.test.ts`）；逐项实测证据见 `docs/STATUS.md`。

### 修复

- **配方工具在 DSH 会话里"只回摘要"、轮盘越界与 z 序三处缺陷（DSH 真机生成暴露）**：`ppt_wheel_recipe` / `ppt_arc_window_recipe` / `ppt_compass_wheel_recipe` 的 host render 改为「一行摘要 + 完整 JSON 载荷」两块，模型能直接拿到 `elements` / `ops` / `contentX`，不再因只看到摘要而卡住或转读源码；`ppt_wheel_recipe` 的 `ops` 每条补 `index`（从 0 起），轮盘整叠插到正文下层，避免 `add_element` 默认追加到页尾后整页纸色的 `wheel-mask` 盖住正文；章节页扇段（bounds 左缘 -30 伸出画布）补 `allowOverflow: true`，不再被 `ppt_check` 判为阻断级 out-of-canvas；摘要里的正文安全区改为打印 x/y 范围（原先误取 `contentZone[1]` 当右界）。`tests/wheel-nav-recipe.test.ts` 增至 17 条（含载荷、index、allowOverflow 用例），`radial-chapter-wheel.md` §9 同步。已用 DSH headless + 本插件对 10 页样板工程跑通：DSH 自主调 skill → `ppt_wheel_recipe` ×8 → `ppt_edit` → `ppt_check`（通过）→ `deck_visual_balance`（wheel-nav 0 阻断 0 告警）→ `ppt_export`。
- **轮盘章节页静止重叠与配图变形（插件级根治）**：配方章节页几何重解——轮心 (210,270)、hub 半径 80（右沿 290，距视窗线 10pt）、视窗 `x=0–300`，hub 与 hub 字改排到遮罩**之下**并完整落在视窗内（原来排在遮罩之上、右沿 330 伸出视窗，章节配图左沿 302 一贴边就压住轮毂）；配方新增自检警告（轮毂贴边、右侧扇段探进视窗露出残边）。引擎 `fit:"cover"` 由"≈fill 拉伸"改为**真裁切**：按原图尺寸算 srcRect 再铺满框，字符串与 `{mode}` 两种写法都认，显式 `crop` 优先；缺省 `fit` 仍按拉伸兼容旧工程，但宽高比偏离原图 >6% 时给构建告警。中文段落自动补 `lang` + `eaLnBrk` + `hangingPunct`（纯拉丁文本不动），标点不再落到行首。`docs/PLAN-wheel-content-guard.md` 记录根因、几何约束与决策。
- **槽位动作面读取位置**：2026-12-15 使用者在真实 DSH 会话实测取证——动作面嵌套在槽位 `props.inputActions`，不在 props 平铺键上；适配层改为优先读 `props.inputActions`（平铺形态保留防御），probe 报告新增动作键名清单。路线乙（引用块直发）与路线丙（整条直发）往返实测通过；自定义 source 的引用芯片实测为死路（宿主提交报 `slash: no serializer for reference source`），芯片返回值不再宣称「已发送」，deck-intent 主路定为引用块。逐项证据见 `docs/STATUS.md`「宿主输入门面实测」。

## [0.3.0] - 2026-12-14

### 新增

- **`deck_storyboard`（第 19 个工具）**：只读连续性分镜助手。逐对相邻页给出 `elementId` 的复用 / 断开 / 已共享 / 改名建议，每条带理由、收益、风险与可落地的 patch 提示；用于动效落地前的分镜阶段，与只检查成品的 `deck_motion_audit` 互补。核心 `src/core/deckcraft/storyboard.ts`，配方 `storyboard-guide.md`。
- **媒体元素（`elementType: media`）**：视频 / 音频播放写进 PPTX（`p:media` + rels + `p:timing`），支持 click/auto 触发、`trimStart`/`trimEnd`、循环、播完行为、跨页 BGM、音量与静音；配方 `media-playback.md`。
- **CFF/OTF 字体嵌入**：CFF → TrueType `glyf` 转换后走现有 EOT 链，真机 PowerPoint 验证 subset/full 均生效；可变 CFF 仍拒绝。配方 `cff-embedding.md`。

### 修复

- **PPTD 规格元素计数与 media 对齐**：§2.2 G4 与 §2.4 方言对照表的元素类型由七类改为八类（含 `media`），与 §6.9、元素联合类型及校验错误码表一致；逆向方言仍不产出 `media`。
- **host /export 质检测试超时预算**：该用例连跑两次真实「全页规则质检 + 导出」管线，空闲即需约 16s，全局 20s 预算在全量负载下必超时；按仓库重集成用例惯例（reverse-corpus / svg-page / fonts-e2e）显式给 120s，断言不变。
- **独立 smoke 工具名单过时**：`scripts/smoke-isolated.mjs` 的期望工具集停在 0.2.0 的 14 个，0.2.1 / 0.3.0 加工具时漏同步，导致 smoke 一启动即报「Expected 14 tools, got 19」；补齐为当前 19 个（与 tools-e2e / host-contract 硬断言一致）。
- **引擎词表版本锚过期**：规格与 `schema.ts` 声称动画/转场词表取自 `@office-kit/pptx@0.24.0`，实际依赖已升到 0.30.0。2026-12-14 用脚本把四个常量与引擎类型声明逐项对拍：动画 95 项、转场 42 项、`prstTrans` 预设 12 项全部一致，无词表漂移；锚更新为 0.30.0 并注明复核日期与「升级引擎必须重新对拍」。
- **工具数量注释过期**：`src/index.ts`、`src/lazy-tools.ts` 与 `cordis.patch.yml` 的头注释仍写「12 个 ppt_* + `deck_motion_audit` = 13」，实际为 15 个 `ppt_*` + 4 个 `deck_*` = 19；一并修正 `src/index.ts` 注册表里一处缩进错位。
- **AGENTS.md 全量测试时长说明失真**：「约 2 分钟」与实测约 640s 不符，改为约 11 分钟（重文件集中在语料逆向、字体与端到端）。

### 变更

- **定版 0.3.0**：`package.json` 与锁文件升版本；预览 fixture 品牌字与工具分布同步为 0.3.0 / 19 个工具（创作 10 / 质量 5 / 交付 4，`deck_storyboard` 计入创作），README 工作台浅/深两图重截；README_en 补「0.3.0 capabilities」节；`docs/STATUS.md` 更新到 0.3.0 与最近一次全量验收结果。

## [0.2.1] - 2026-12-12

### 新增

- **`ppt_wheel_recipe`（第 15 个工具）**：章节导航环配方——图片扇段（`elementType: image` + `cropShape`）、共享遮罩、中心 hub、固定竖线指针、上下渐变与首屏标签；`mode: cover | section`，切节整环转。
- **`deck_visual_balance`（第 16 个工具）**：只读视觉平衡检查——字号阶梯、HSL 色系聚类、文字占位（40×40 网格并集，不累加 bounds）、三卡同构（AI 味）、版式节奏、背景对比度、渐变方向一致性、图片拉伸、图表选型。留白只判可确定事实（压叠 / 行数 / 信息量落差），不按面积占比判优劣。
- **`ppt_arc_window_recipe`（第 17 个工具）**：弧形亮窗（折射窗轮盘）配方——页面背景出血 + 顶层满幅图 + 压暗 + 4 扇叶 `useBgFill`，5 档尺寸预设、5 种填充变体、文本环带安全校验与 Morph 旋转读法；常量与 `skills/ppt-maker/reference/deckcraft/arc-window-wheel.json` 逐值对拍，防漂移测试守住。
- **`ppt_compass_wheel_recipe`（第 18 个工具）**：章节罗盘——扇叶=章节、当前章强调 / 已读中调 / 未读浅调，指针固定正上方且恒指当前章，进新章轮缘脉冲 12%，自动给出正文安全区 `textZone`；给 `plan` 可整册排程并直接产出 `ppt_edit` ops。三种 style：`mechanical`（四色扇面 + 实心表圈 + 内嵌三角指针）、`compass`（单色 + 空心轮缘）、`dial`（36 刻度分弧、章界整体退一格）。增强项 `themePack`（academic / tech / civic）、`intraStepDeg`（章内微转，夹逼 ±扇面角 × 35%）、`hubMarkColor`（轮毂字色）。
- **`deck_motion_audit` 的 motion-design 设计规则**：在连续性结构检查之外，复核指针是否指向当前章、转角是否表达进度、正文是否贴/压轮盘、轮毂文字是否居中；折射窗与洞内正文按几何豁免，避免误报。
- **页面背景图出血**：`background.fillRect: [left, top, right, bottom]`（小数比例，负值向外出血）写入 `a:stretch/a:fillRect`，这是 `useBgFill` 折射窗的前提；形状图片填充误写 `fillRect` 时给 warning 而非静默。
- **技能检索面**：`skills/ppt-maker/SKILL.md` 新增三张表——「三种轮盘怎么选」（导航环 / 章节罗盘 / 弧形亮窗的判别信号与禁用场景）、「按任务查文档」路由表、「能力边界总表」（含 `animMotion` 不支持、`scene3d` 只读、WPS 未验证、MP4 无音轨且时长被拉伸等 15 条）。

### 修复

- **背景素材缺失不再被吞**：`applyBackground` 的 image 分支与元素路径一致抛 `MediaLoadError`（「工程素材不存在：<相对路径>」），不再降级成 warning 后静默产出缺图成品；同时删除同段一处不可达的重复分支。
- **dial 刻度漂移**：刻度盘改为整弧刚性旋转（章界整体退一格），修掉逐刻度沿弦线平移导致的错位。
- **注册面与文档一致**：工具数从 14 增至 18（15 个 `ppt_*` + `deck_motion_audit` + `deck_font_contract` + `deck_visual_balance`）；README、INSTALL、SKILL、AGENTS、`docs/STATUS.md` 与 `package.json` description 同步。
- **SVG 环境准备在公开分发场景可用**：`scripts/prepare-vendor-env.mjs` 默认 pip 源由第三方镜像改为 `https://pypi.org/simple`（镜像改由 `PIP_INDEX` 显式指定）；新增 Python ≥3.11 版本闸与候选解释器自动挑选（`py -3.13/-3.12/-3.11`、`python3.1x`、`python`），版本不足时给出可执行报错而不是把 pip 的 `No matching distribution found` 抛给用户；`.venv-ready.json` 记录实际解释器版本与所用源。新增 `tests/vendor-env.test.ts`（7 条）守住版本闸与默认源。文档同步为「需 Python 3.11+」。
- **工作台预览过期**：`docs/workbench-light.png` / `workbench-dark.png` 重出（此前停留在 2026-11-25 的界面），预览 fixture 与页面标题的品牌与工具数同步为 DeckCraft Studio 0.2.1 / 18 个工具；README 与 README_en 首次内嵌这两张预览图。
- **安装脚本指错技能名**：`scripts/Install-DeckCraftStudio.ps1` 结束语改为验证 `deck-craft-studio`（原写 `deck-craft`），并提示旧的同触发范围独立技能建议停用；INSTALL.md 补同一说明。
- **SVG 编译失败不再丢原因**：驱动脚本把失败原因写在 stdout 最后一行的 JSON 回执、stderr 为空字符串，旧实现 `e.stderr ?? e.message` 取到空串即短路，抛出「SVG 编译失败（…）：」后面什么都没有（实测子进程写系统 TEMP 被拒的 `PermissionError [Errno 13]` 就是这种，极易误判成超时）。改为「stderr → stdout 回执 error → message」三级回退；`SvgCompilerMissing` 的提示同步为 Python 3.11+。新增回归用例：缺 `viewBox` 触发非零退出 + 空 stderr，断言错误信息含 `viewBox is required`。
- **SVG 用例的临时根落到工作区**：`tests/svg-page.test.ts` 与 `tests/tools-svg.test.ts` 原先把工程 / 会话 cwd 建在 `os.tmpdir()`，vendored Python 子进程在 Windows 沙箱下只被放行工作区写入，写 `.cache/svg/*.pptx` 报 `PermissionError [Errno 13]`——环境一就绪就 5 条失败。两处改用 `setup-env.ts` 固定的 `DECK_CRAFT_TEMP_DIR`，并在 `AGENTS.md` 已知风险区补一行防复发。本机 SVG 环境已准备就绪，`tests/svg-page.test.ts` 6 条 + `tests/tools-svg.test.ts` 2 条全过（此前长期 skip）。

### 变更

- **分发卫生**：随包文档与脚本不再出现开发机绝对路径（安装与 TEMP 示例改为仓库相对路径 / `Join-Path $PWD`），参考配方里的样板工程只以工程名指代。
- **实测状态**：`docs/STATUS.md` 更新到 18 工具与最近一次全量结果（73 files passed / 2 skipped；594 tests passed / 9 skipped），并补七份轮盘样板的页数 / Morph byObject / 审计结论表；新增「待使用者本机复核」清单，明确 GUI、PowerPoint 放映、字体嵌入与 WPS 属未验证项。

## [0.2.0] - 2026-12-06

### 新增

- **`deck_font_contract`**：只读字体契约工具——逐字面（family × slot）报用量页码、来源（工程 `assets/fonts/` / 系统 / 缺失）、fsType 许可、CFF 与缺字重闸、缺失替代建议，导出前即可决定嵌字体还是换字体。
- **LaTeX → 原生可编辑公式**：`\(...\)` 转成 `a14:m` + OMML；独立成段为 display 公式，与文字混排为行内 equation run；线性文本作 `mc:Fallback`。新增运行期依赖 `temml`（LaTeX → MathML）与 `mathml2omml`（MathML → OMML）。
- **离线图标包**：Font Awesome Free 7.3.1 子集（151 个，`fas` 92 / `far` 29 / `fab` 30），写成 `a:custGeom` 并按 contain 等比居中；生成脚本 `scripts/build-icon-pack.mjs`，`--check` 防生成物漂移。
- **折线 / 曲线 `line`**：`sharp` / `round` / `smooth` 三档语义，多点线落成单个自由形状（保住 `elementId` 供 Morph 复用）；未写 `border` 的线按默认实线导出。
- **图片自定义轮廓**：`cropShape custom` 在保存后把 `p:pic` 的 `spPr` 换成 `a:custGeom`（等价 PowerPoint「裁剪为形状」）。
- **径向渐变**：形状、边框与页面背景写入 `a:path path="circle"` + 中心 `fillToRect`，不再静默降级为线性。
- **段前距**：`marginTop` 写入 `a:spcBef`（文字与表格单元格；逆向按 `spcBefPts` 读回）。
- **右侧栏「动效」面板**：只读连续性审计，结果常驻，与「质检」并列。

### 修复

- **渲染临时根自动回退**：LibreOffice 在受控 TEMP（`0x507 / Access`）下写不进 PDF 时，自动按 会话工作区 → 工程内 → 用户状态目录重试，并给出 `DECK_CRAFT_TEMP_DIR` 的可操作提示；`ppt_check` 的缺字体预检失败不再静默，写成 warning issue。
- **注册面**：工具数从 13 增至 14（12 个 `ppt_*` + `deck_motion_audit` + `deck_font_contract`）。

## [0.1.0] - 2026-12-06

### 新增

- 新建独立包 **DeckCraft Studio 0.1.0**，fork 自 dsh-ppt-maker 2.1.0（提交 `d247218`），自带完整引擎、12 个 `ppt_*` 工具、PPTD、字体嵌入、预览/导出和右侧栏工作台；运行时不依赖 dsh-ppt-maker。
- 内置 `deck-craft-studio` 技能与字体契约、连续场景手册、三重验收规则。
- 新增 `deck_motion_audit`：对 PPTD 或 PPTX 检查同名对象、Morph byObject、目标页重复入场与 timing；按 presentation relationships 读取真实页序。
- Host/Client 标识、HTTP 前缀 `/deck-craft-studio/api`、右侧栏 tab 与状态目录均从上游隔离。

### Fixed during initial verification

- 修正关系目标归一化：`ppt/_rels/*.rels` 的目标相对于 owning part 目录，而不是 `_rels` 自身。

## [2.1.0] - 2026-11-25

### 变更

- **工程创建与全量导入**只接受新目录或空目录。非空目标返回 `409 ProjectAlreadyExists`，已有文件保持原样。
- **协同编辑**用递增的 `manifest.revision` 检查每次内容变更，包括撤销和重做；`historyCursor` 单独标记撤销组。打开 2.0.4 工程时只读，首次成功变更时记录游标。
- **SVG 源**每次 `ppt_svg action: put` 都须传 `baseRevision`。写源与可选的挂页操作一起提交；版本冲突或页型错误时，两者都保持原样。
- **渲染与导出**从工程内的相对路径读取素材。使用外部图片时，先将图片保存到工程内，再引用本地文件。
- **导入说明**区分原生图表、保留组合关系的子元素、带可用绘图缓存的 SmartArt（展开并记为 `degraded`）和原位占位（`dropped`）。只需改字、换图或调页序时，可用 `ppt_patch` 保留未编辑部件。
- **包检查**以实际 npm 包成员核对导出与文件声明，缺件或打入本机 Python 环境标记均判失败。维护说明以 `package.json` 的 `dependencies` 为引擎版本依据。

### Changed

- **Project creation and full import** accept a new or empty directory. A non-empty target returns `409 ProjectAlreadyExists` with its contents intact.
- **Collaborative edits** use a monotonically increasing `manifest.revision` for content changes, including undo and redo. `historyCursor` tracks the undo group separately. Opening a 2.0.4 project is read-only; the first successful change records its cursor.
- **SVG sources** require `baseRevision` on every `ppt_svg action: put`. The source and optional page attachment commit together; a stale revision or an incompatible page leaves both untouched.
- **Rendering and export** read media using project-relative paths. Save external images in the project before referencing them.
- **Import guidance** distinguishes native charts, grouped child elements, SmartArt with a usable drawing cache (expanded and reported as `degraded`), and in-place placeholders (`dropped`). Use `ppt_patch` for text, image, or page-order changes when untouched parts must be preserved.
- **Package checks** compare declared exports and files with actual npm package members and fail on missing entries or an included local Python environment marker. Maintainers use `dependencies` in `package.json` as the source of engine versions.

## [2.0.4] - 2026-11-24

### 修复

- **右侧栏面板在 DSH 0.2.3-alpha.1 及之后的宿主上恢复可用。** 新宿主的 `connection` 不再提供 `requestRejection`，此前所有 `/ppt-maker/api/*` 请求被一律拒绝（403）。现在有 `requestRejection` 的宿主沿用它；没有时，路由按 handler 第三参 Peer 判定，仅 `principal.kind` 为 `owner` 的请求放行，其余 403。

### Fixed

- **The right-sidebar panel works again on DSH 0.2.3-alpha.1 and later.** The newer host's `connection` no longer provides `requestRejection`, so every `/ppt-maker/api/*` request was refused with 403. Hosts that provide `requestRejection` keep using it; otherwise the route checks the handler's third argument (Peer) and admits only `principal.kind === 'owner'`, answering 403 for everything else.
## [2.0.3] - 2026-11-24

### 修复

- **含 SVG 页的 .pptx 现在能被 PowerPoint 打开。** 导出时把 SVG 编译页并入主 deck 会复制出一套自己的母版，新母版的编号又与既有版式编号相同；PowerPoint 因此报「文件或目录损坏且无法读取」（0x80070570），而 LibreOffice、WPS 与 python-pptx 都能照常打开。现在 SVG 页挂到主 deck 既有版式上，包内只剩原有的母版。

### Fixed

- **A .pptx containing SVG pages now opens in PowerPoint.** Merging a compiled SVG page into the deck used to copy a second master whose ID collided with an existing layout ID, so PowerPoint reported a corrupt file (`0x80070570`) while LibreOffice, WPS and python-pptx opened it fine. SVG pages now attach to a layout of the existing master, leaving a single master in the package.

## [2.0.2] - 2026-11-24

### 新增

- **`export.transitionMs` 调整转场时长。** 毫秒数（1–60000），对所有 deck 级转场生效。

### 变更

- **默认转场改为平滑，平滑 2 秒、其余 0.7 秒。**

### Added

- **`export.transitionMs` sets the transition duration.** Milliseconds (1–60000), applied to every deck-level transition.

### Changed

- **The default transition is now Morph, at 2 seconds; the others run 0.7 seconds.**

## [2.0.1] - 2026-11-24

### 变更

- **默认页面转场改为平滑（`morph`）。** `export.transition` 的默认值与新建工程写入的值由 `fade` 改为 `morph`，导出写成 `<p159:morph option="byObject"/>`：相邻页保留同名元素时做位移与缩放动画，不识别平滑的软件回退为淡入淡出；`fade`、`auto`、`none` 仍可显式选用。

### 修复

- **插件安装不再被构建脚本拦截。** 依赖的 `@deepseek-ai/libreoffice-kit` 固定为 0.1.2：0.2.x 起新增的 `koffi` 带安装脚本，pnpm 默认拒绝执行，`dsh plugin add` 以 `ERR_PNPM_IGNORED_BUILDS` 失败，用户需手动放行；0.1.2 没有该依赖，安装不需要任何额外声明。

### Changed

- **The default page transition is now Morph (`morph`).** The default of `export.transition` and the value written into new projects change from `fade` to `morph`. The export writes `<p159:morph option="byObject"/>`, which animates movement and scaling between same-named objects on adjacent pages and falls back to a fade in software that does not know Morph; `fade`, `auto` and `none` stay selectable.

### Fixed

- **Installing the plugin is no longer blocked by a build script.** `@deepseek-ai/libreoffice-kit` is pinned to 0.1.2: from 0.2.x it pulls in `koffi`, which has an install script that pnpm refuses to run by default, so `dsh plugin add` failed with `ERR_PNPM_IGNORED_BUILDS` and the user had to allow the build by hand. 0.1.2 has no such dependency, so installation needs no extra declaration.
## [2.0.0] - 2026-11-23

### 更新说明

2.0.0 采用 PPTD `schema: 2`；`docs/pptd-spec.md` 提供全量自包含的工程格式与工作流规格，工具链对不支持的 schema 返回 `UnsupportedSchemaError` 及迁移指引。

### 新增

- **SVG 页面轨**：`.page` 支持 `pageType: svg`，整页 SVG 经 vendored 转换器编译为原生 DrawingML（文本框/自选图形，PowerPoint 内可逐元素编辑），与普通页统一构建、质检与导出。新增 `ppt_svg` 工具（put / compile，工具总数 12 个）与 `ppt_edit` 的 `update_svg_source` 操作；编译产物按 SVG 内容 + 转换器版本 + 主题哈希缓存；源页导入主画布时统一页面尺寸与坐标单位，无换行文本保持单行。转换器来自 ppt-master（MIT，Copyright (c) 2025-2026 Hugo He），Python 环境由 `scripts/prepare-vendor-env.mjs` 一键准备。
- **母版与版式**：`deck.masters` 声明真实 OOXML 母版/版式（共享装饰图形 + 占位框），页以 `layoutRef: {name}` 挂接；挂不存在的版式名返回 `UnknownLayoutError`（spec §3.4）。
- **图表**：`chart` 元素支持散点、气泡（每系列独立 x / y / size 列，可按列值分组成系列）、雷达（`areaColor: false` 画轮廓）与 K 线（`candlestick`，有无 `open` 分别写开高低收与高低收），图例按 `legend` 写出；支持横向条形图（`yAxis.type: "category"`）、堆叠、数值标签、坐标轴开关与空值；图表容器、系列与饼切片支持图案填充（`PatternFill`），绘图区位置写 `plotLayout`，饼 / 环形图支持 `innerRadius`、`startAngle` 与逐点标签 `dataLabels.points`。
- **逆向保真**：导入时原始 .pptx 存档至 `source/original.pptx`；导出以源存档为骨架，内容未变的页原样沿用（SmartArt、OLE 等未映射对象随之保留），改过的页按 PPTD 重建并挂回源版式，页上未映射对象按占位位置从源存档拷回原件，主题与母版来自源文件（spec §10.4）。媒体海报帧、嵌入对象替代图等预览图随占位导入，工作台据此显示。
- **逆向映射**：源文件的组合关系记入元素 `group` 并在重建页按原层级还原（spec §6.0）；原生条形、柱形、折线、面积、饼图、环形图、散点、气泡、雷达与股价图逆向为可编辑的 PPTD chart，系列色、逐点色、图案填充、绘图区位置与逐点标签按源文件解析（spec §10.5）；带绘图缓存的 SmartArt 展开为一组可编辑形状（spec §10.6）；文字渐变、文字描边、文字阴影与形状、背景的图案填充按原样导入导出（`content.gradient`、`content.outline`、`content.shadow`、`PatternFill`）。
- **PDF 导出**：`ppt_export` 传 `pdf` 时同时导出 PDF。
- **工作台**：SVG 页整页真实预览；table、chart 元素用 DOM / SVG 直渲，支持柱、折线、面积、饼 / 环形图、散点、气泡、雷达、K 线与图案填充；版本历史显示可读的编辑说明；README 预览由正式 client 组件与真实 PPTD 数据直接生成。
- **质量门**：文字溢出按工程实际字体的真实字形宽度量测（fontkit 量测器，解析失败自动回退启发式）；对比度判定细化到逐 run 文字颜色；`ppt_render` 结果列出每页预览图的绝对路径，供 `read_image` 看图；质检落账记录页面覆盖，未覆盖全页的落账不能放行整份导出（`QaCoverageIncomplete`）。
- **统一发布管线**：`src/core/release/` 收口模型导出与面板导出——QA 指纹门禁（deck + pages + media + 检查器版本 + SVG 转换器版本）→ 构建 + 字体嵌入 → postflight 回读（ZIP 重解析 + 库级校验）→ SHA-256 落账。面板导出在质检落账缺失、只覆盖部分页或已过期时就地跑全页规则质检，有阻断才以 409 `QaBlocked` 拦下并列出问题；导出文件命名为 `<工程目录名>-r<修订>.pptx`，落在工程 `export/` 下。
- **主题可执行化**：30 个设计系统主题各配机器可读 `theme.yml`（颜色/字体），`ppt_create` 选定主题后真实写入 `deck.theme`。
- **内置技能重写**：`skills/ppt-maker/SKILL.md` 按「定方向 → 建页 → 看渲染图改稿 → 质检 → 导出」组织，增加审稿自问角度与一次写对的字段要点。

### 变更

- `docs/pptd-spec.md` 重写为全量自包含规格（§0–§11 + 附录 A/B），不再承继上游快照。
- 写操作一律必带 `baseRevision`：`ppt_edit`、`ppt_undo`、`ppt_redo`、`ppt_svg` 挂页，以及面板的撤销、重做与历史恢复；基线过期返回 409 `RevisionMismatch` 并附最新 revision。
- 元素字段按规格校验：text 需 `content.text`，shape 需 `shapeName`，line 需 `viewBox` 与 `points`，`fill` 需对象，表格行列比例之和为 1，图表数据按 spec §11.6 的九个错误码校验。文本、备注、标题等字面字段按原文处理，`$` 引用只在样式字段解析。
- 面板路由：同源判定要求 Origin 与 Host 同主机（局域网地址可用）；`/ppt-maker/api/*` 的所有请求先经 `ctx.connection.requestRejection` 完成宿主统一访问检查，401/403 在路由解析、会话工作目录解析与请求体读取之前结束；内部错误统一返回 500 且不回显路径，缺失文件返回 404；SVG 媒体响应带 `nosniff` 与沙箱 CSP。
- `ppt_check` 结果标明质检覆盖页；校验阻断的错误消息直接列出前 5 条问题。字体嵌入幂等且产物字节确定，`check:build` 按内容哈希比对 `lib/` 产物。

### 移除

- `skills/ppt-maker/reference/pptd.md`（增量承继的上游快照）：全部条款已内化进 `docs/pptd-spec.md`。
- 1.x PPTD 工程格式支持：协议直接换代到 `schema: 2`，不含旧格式兼容层。
- `customFonts` 字段：字体文件放工程 `assets/fonts/`，写了 `customFonts` 返回 `SchemaError`。
- 逆向导入写入的 `page.title`。

### 修复

- `ppt_render` 与面板的 PPTX 预览统一经 PDF 渲染，按请求 DPI 输出完整画布，Windows 显示缩放（如 125%）下不再放大裁切。
- `ppt_import` 对缺失或空白 `source` 返回可序列化的 `InvalidArgument`；同页重复 `shapeId` 生成唯一元素 ID 并保持占位、报告与动画引用一致；`transition.effect` 为 `none` 时省略页面转场，点击动画映射为 `onClick`（[#13](https://github.com/OMSociety/dsh-ppt-maker/issues/13)）。
- 逆向导入：非文本框形状内的文字拆为形状加叠放文本并记入降级报告；`normAutofit` 缩放计入字号与行距；连接线按实际端点、翻转与箭头导入；合并单元格的覆盖格省略；图片按真实格式保存扩展名；组合内的形状只导入一次。
- 导出：元素 `opacity` 写入实色与渐变填充、实色描边、图片和文字透明度，无法写入时给出警告；表格跳过旋转并警告；文本元素 `content.align` 的水平对齐写入 PPTX；自定义形状路径支持 `S`、`Q`、`A` 指令。
- 原生表格挂「无样式、无网格」表格样式，单元格边框逐边显式写出（未写的边按规格默认黑色 1px，`null` 为无线），WPS 与 PowerPoint 不再叠加内置样式的白色网格线；单元格未写 `align` 时按规格默认 `[center, middle]` 写入垂直居中；表格末行未单独设置样式时继续应用 `bodyStyles`。
- 质检：对比度在元素无填充时回落到页面背景；`fontEmbed: off` 时许可证检查不误报；字形量测按实际字重注册字体。
- 工作台：外部改动与冲突横幅按当前工程重新加载；导出不推进编辑基线；重做后刷新撤销状态；请求超时给出提示；带属性的富文本往返保真，超链接安全渲染，脚本类标签连同内容剔除；版本历史只显示最后一次请求的预览；抽屉支持焦点管理与 Esc；画布元素可键盘操作并带无障碍标签；最后一页不可删且删除前确认；越界元素给出提示；缩略图文字对齐与画布一致；表格按逐边边框渲染；工程读取失败时显示错误；画布缩放与位置对齐到设备像素，贴边色块边缘不再透出底色细线。
- `ppt_open` 与 `ppt_import` 在面板桥晚于工具就绪时仍能发出打开请求；`ppt_open` 无面板桥时如实说明未发出请求；`ppt_patch` 报告保留与丢失的部件数。

### Added

- **SVG page track**: `.page` supports `pageType: svg`; the vendored converter compiles each full-page SVG into native DrawingML (text boxes and shapes, editable element by element in PowerPoint), with the same build, quality-check, and export pipeline as native pages. The `ppt_svg` tool (put / compile; 12 tools in total) and the `update_svg_source` operation in `ppt_edit` are new; compiled artifacts are cached by SVG content + converter version + theme hash; source pages imported into the main canvas share its page size and coordinate units, and non-wrapping text stays on one line. The converter comes from ppt-master (MIT, Copyright (c) 2025-2026 Hugo He), and `scripts/prepare-vendor-env.mjs` prepares its Python environment.
- **Masters and layouts**: `deck.masters` declares real OOXML masters/layouts (shared decorative shapes + placeholder frames), and pages attach through `layoutRef: {name}`; unknown layout names return `UnknownLayoutError` (spec §3.4).
- **Charts**: `chart` elements support scatter and bubble (per-series x / y / size columns, groupable by a column value), radar (`areaColor: false` draws an outline) and candlestick (with or without `open`, written as open-high-low-close or high-low-close), with legends following `legend`; horizontal bars (`yAxis.type: "category"`), stacking, value labels, axis switches, and null values; pattern fills (`PatternFill`) on chart containers, series, and pie slices; `plotLayout` for plot-area placement; and `innerRadius`, `startAngle`, and per-point labels (`dataLabels.points`) on pie and doughnut charts.
- **Import fidelity**: the original .pptx is archived at `source/original.pptx` during import; export uses that archive as the skeleton, keeping unchanged pages as-is (unmapped objects such as SmartArt and OLE stay intact) and rebuilding edited pages from PPTD on their source layouts while copying unmapped objects back from the archive at their placeholder positions, with theme and masters taken from the source file (spec §10.4). Preview images such as media poster frames and OLE fallback pictures import with the placeholder and show in the workbench.
- **Import mapping**: source groups are recorded in each element's `group` path and rebuilt pages restore the original nesting (spec §6.0); native bar, column, line, area, pie, doughnut, scatter, bubble, radar, and stock charts import as editable PPTD charts, with series colors, per-point colors, pattern fills, plot-area placement, and per-point labels resolved from the source file (spec §10.5); SmartArt graphics with a drawing cache expand into a group of editable shapes (spec §10.6); gradient text, text outlines, text shadows, and pattern fills on shapes and backgrounds round-trip as authored (`content.gradient`, `content.outline`, `content.shadow`, `PatternFill`).
- **PDF export**: `ppt_export` accepts `pdf` to write a PDF alongside the .pptx.
- **Workbench**: full-page SVG previews; direct DOM/SVG rendering for table and chart elements, covering bar, line, area, pie, doughnut, scatter, bubble, radar and candlestick charts with pattern fills; readable edit descriptions in the version history; README previews generated directly from the production client components and real PPTD data.
- **Quality gates**: text overflow is measured with real glyph widths from the project's fonts (fontkit measurer, with heuristic fallback when parsing fails); contrast checks use per-run text colors; `ppt_render` lists the absolute path of every preview image for `read_image`; quality-check records include page coverage, and partial-page checks cannot authorize full-deck export (`QaCoverageIncomplete`).
- **Unified release pipeline**: `src/core/release/` handles both model-driven and panel exports—QA fingerprint gate (deck + pages + media + checker version + SVG converter version) → build + font embedding → postflight readback (ZIP reparse + library validation) → SHA-256 record. Panel export runs a full-deck rule check on the spot when the QA record is missing, partial, or stale, and only a blocker stops it with 409 `QaBlocked` listing the issues; exported files are named `<project folder>-r<revision>.pptx` under the project's `export/`.
- **Executable themes**: each of the 30 design-system themes has a machine-readable `theme.yml` (colors/fonts), and `ppt_create` writes the selected theme into `deck.theme`.
- **Rewritten built-in skill**: `skills/ppt-maker/SKILL.md` follows direction → building pages → reviewing rendered images → quality check → export, with self-review questions for design and field-level guidance for getting pages right the first time.

### Changed

- `docs/pptd-spec.md` is now a complete, self-contained specification (§0–§11 + appendices A/B) rather than an extension of an upstream snapshot.
- Every write requires `baseRevision`: `ppt_edit`, `ppt_undo`, `ppt_redo`, `ppt_svg` page attachment, and the panel's undo, redo, and history restore; a stale baseline returns 409 `RevisionMismatch` with the latest revision.
- Element fields are validated against the spec: text needs `content.text`, shape needs `shapeName`, line needs `viewBox` and `points`, `fill` must be an object, table row/column ratios sum to 1, and chart data is checked with the nine error codes in spec §11.6. Literal fields such as text, notes, and titles are taken verbatim; `$` references resolve only in style fields.
- Panel routes: same-origin checks require Origin and Host to name the same host (LAN addresses work); every `/ppt-maker/api/*` request first passes through `ctx.connection.requestRejection` for unified host access checks, with 401/403 responses ending before route parsing, session working-directory resolution, and request-body reading; internal errors return 500 without echoing paths, missing files return 404, and SVG media responses carry `nosniff` and a sandbox CSP.
- `ppt_check` results state which pages were checked; validation-blocker messages list the first five issues. Font embedding is idempotent with byte-deterministic output, and `check:build` compares `lib/` artifacts by content hash.

### Removed

- `skills/ppt-maker/reference/pptd.md` (the incremental upstream snapshot): all clauses are incorporated into `docs/pptd-spec.md`.
- Support for the 1.x PPTD project format: the protocol moves directly to `schema: 2` without a legacy compatibility layer.
- The `customFonts` field: font files go in the project's `assets/fonts/`, and `customFonts` returns `SchemaError`.
- `page.title` written by import.

### Fixed

- `ppt_render` and the panel render PPTX previews through PDF at the requested DPI with the full canvas preserved, so Windows display scaling (for example 125%) no longer enlarges and crops them.
- `ppt_import` returns a serializable `InvalidArgument` for a missing or blank `source`; duplicate `shapeId` values on one page produce unique element IDs while preserving placeholder, report, and animation references; `transition.effect` set to `none` omits the page transition, and click animations map to `onClick` ([#13](https://github.com/OMSociety/dsh-ppt-maker/issues/13)).
- Import: text inside non-text-box shapes is split into a shape plus an overlaid text element and recorded as degraded; `normAutofit` scaling is applied to font size and line spacing; connectors import with their real endpoints, flips, and arrows; covered cells of merged ranges are omitted; images keep an extension matching their real format; shapes inside groups are imported once.
- Export: element `opacity` is written to solid and gradient fills, solid strokes, images, and text, with a warning where it cannot be written; tables skip rotation with a warning; horizontal alignment from a text element's `content.align` is written to PPTX; custom shape paths support the `S`, `Q`, and `A` commands.
- Native tables use the "No Style, No Grid" table style and write every cell border side explicitly (unwritten sides take the spec default of 1px black, `null` means no line), so WPS and PowerPoint no longer add the built-in style's white grid lines; cells without `align` take the spec default `[center, middle]`, including vertical centering; the last table row continues to use `bodyStyles` when it has no dedicated style.
- Quality checks: contrast falls back to the page background when an element has no fill; license checks no longer misfire with `fontEmbed: off`; glyph measurement registers fonts by actual weight.
- Workbench: external-change and conflict banners reload the current project; export leaves the edit baseline unchanged; redo refreshes undo state; request timeouts show a message; rich text with attributes round-trips intact, links render safely, and script-like tags are dropped with their content; version history shows only the latest requested preview; drawers manage focus and close on Esc; canvas elements are keyboard-operable with accessible labels; the last page cannot be deleted and deletion asks for confirmation; out-of-canvas elements show a notice; thumbnail text alignment matches the canvas; tables render per-edge borders; project read failures show an error; the canvas scale and position snap to device pixels, so edge-to-edge blocks no longer show a thin line of the background color.
- `ppt_open` and `ppt_import` send open requests even when the panel bridge becomes ready after the tools; without a panel bridge `ppt_open` states that no request was sent; `ppt_patch` reports kept and lost part counts.

## [1.0.1] - 2026-11-02

### 新增

- `tests/corpus/` 随仓库分发 20 份脱敏 pptx；干净克隆可直接运行 25 个语料用例。
- `scripts/desensitize-corpus.mjs`：语料脱敏（地点、日期、届次换成占位），带 `--check` 复查模式。
- `THIRD_PARTY_NOTICES.md`：列出内联进 `lib/index.js` 的第三方代码及其许可。
- `.github/workflows/ci.yml`：安装、类型检查、挂载核对、构建漂移核对与轻量单测。

### 变更

- `package-lock.json` 的解析地址统一到 `registry.npmjs.org`（原混有 38 条镜像地址，npm 12 默认拒绝从非 registry 主机取包，`npm ci` 直接失败）。
- `allowScripts` 按包名放行 `esbuild`，不再钉死已被上游抬走的 `0.27.7`。
- `dsh.manifestVersion` 补为 `1`。

### 修复

- 干净克隆上 `npm ci` 因镜像地址失败的问题。

### Added

- `tests/corpus/` ships 20 desensitized pptx files with the repository; a clean clone can run all 25 corpus cases directly.
- `scripts/desensitize-corpus.mjs` desensitizes the corpus (locations, dates, and edition numbers replaced with placeholders) and provides a `--check` verification mode.
- `THIRD_PARTY_NOTICES.md` lists third-party code bundled into `lib/index.js` and its licenses.
- `.github/workflows/ci.yml` runs installation, type checking, mount verification, build-drift verification, and lightweight unit tests.

### Changed

- Resolution URLs in `package-lock.json` now consistently use `registry.npmjs.org` (previously mixed with 38 mirror URLs; npm 12 rejects fetching from non-registry hosts by default, causing `npm ci` to fail).
- `allowScripts` permits `esbuild` by package name instead of pinning the superseded upstream version `0.27.7`.
- `dsh.manifestVersion` is set to `1`.

### Fixed

- `npm ci` failures caused by mirror URLs in clean clones.
