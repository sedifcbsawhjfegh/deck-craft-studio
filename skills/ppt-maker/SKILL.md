---
name: deck-craft-studio
description: 精演工坊 DeckCraft Studio：只要任务涉及 PPT、PowerPoint、PPTX、幻灯片、演示文稿、答辩、路演、汇报、课件的制作、设计、排版、美化、重构、编辑、审查或演示，就优先加载本技能。插件自带完整 PPTX/PDF 引擎、PPTD 工程、20 个 ppt_*/deck_* 工具与右侧栏工作台，不依赖其他 PPT 插件。默认追求精美、去模板感/AI味、内容驱动版式、视觉层级、可读性与可编辑性；制作或美化时默认尝试连续场景动效（Morph / Shared Element Transition）、页内 build 与实际放映验证。纯内容提取或格式转换不强行添加动画。
---

# DeckCraft · 精演工坊

把 PPT 当作“有叙事、有视觉主角、能实际播放”的演示作品，而不是把文本填进卡片。最终成品必须兼顾：精美、清楚、可编辑、能打开、动画可验证。

## 〇、DeckCraft 设计与连续性契约

这一节优先于后文的通用工具说明。完整细节按需读取：

- [reference/deckcraft/typography.md](reference/deckcraft/typography.md)：按用途选择中英文字体，一套最多 2 个主要中文字族 + 1 个 Latin 主字族。
- [reference/deckcraft/continuity-playbook.md](reference/deckcraft/continuity-playbook.md)：Morph / Shared Element Transition 分镜表与时间参数。
- [reference/deckcraft/spatial-composition.md](reference/deckcraft/spatial-composition.md)：空间构图流程。先诊断"平"的 6 种病，再选 6 种空间策略（贯穿背景/形状取景/曲线跨层/伪立体/视差推进/异形遮罩），落到参数；附引擎能力边界与三个静默失败陷阱。**版式"平淡"时必读**。
- [reference/deckcraft/visual-quality-playbook.md](reference/deckcraft/visual-quality-playbook.md)：视觉质量手册（12 章）。图文关系/信息层级/网格对齐/色彩/数据可视化/版式节奏/中文排版/失败模式/动效原则，每条五要素（问题·场景·时机·参数·失败表现）+ 能力边界表。**做任何页面前按需查**。
- [reference/deckcraft/motion-effects-playbook.md](reference/deckcraft/motion-effects-playbook.md)：高级动效手册（v2 复刻级）——开门/体积光锥/曲线跨层/视差推进/页内 build 五种场景动效的视觉目标、适用场景、实测配方、验收判据与失败表现，附 Morph 只插值 xfrm、withPrevious 组内绝对 delay、目标页共用元素禁入场、HEX8 静默丢弃四条引擎语义与交付前六步验收清单。参考实现脚本见 [scripts/motion/](scripts/motion/README.md)。**要页内/页间高级动效时读**。
- [reference/deckcraft/radial-chapter-wheel.md](reference/deckcraft/radial-chapter-wheel.md)：章节导航环的用途/定位、几何参数、图片扇段实现、检查与降级。
- [reference/deckcraft/arc-window-wheel.md](reference/deckcraft/arc-window-wheel.md)：弧形亮窗（4 扇叶 `useBgFill` 折射窗 + 背景出血 + 跨页旋转）。层栈、5 个尺寸预设、文字安全判据、旋转读法、10 条失败表现与能力边界；机器可读资产 [arc-window-wheel.json](reference/deckcraft/arc-window-wheel.json)。**整册共用 1–3 张图、要做页间连续感时读**。
- [reference/deckcraft/media-playback.md](reference/deckcraft/media-playback.md)：视频/音频播放（`elementType: media`）。触发方式、裁剪、循环、跨页背景音乐、音量与淡入淡出的字段与陷阱；`trimEnd` 是**从尾部删去的时长**不是结束时刻。**页面上要放视频或音频时读**。
- [reference/deckcraft/storyboard-guide.md](reference/deckcraft/storyboard-guide.md)：连续性分镜助手（在写页之前决定哪些 elementId 跨页复用、哪些断开），含判定规则、风险与落地 patch 形状。**要页间连续又还没动笔时读**。
- [reference/deckcraft/wheel-mechanisms.md](reference/deckcraft/wheel-mechanisms.md)：轮盘两套机制内化——折射窗（useBgFill）vs 内容盘（图片扇段）的同几何换填充量化矩阵、通透感配方、主题→填充决策规则、Morph 内容取向实测。**选机制、被问"通透感"时读**。
- [reference/deckcraft/quality-gate.md](reference/deckcraft/quality-gate.md)：静态、PPTX 结构、实际放映三重验收。

**按任务查文档**（不必通读，按信号直取）：

| 手上的信号 | 先读 | 常用工具 / 手段 |
|---|---|---|
| 版式平、像卡片海、没有纵深 | [spatial-composition.md](reference/deckcraft/spatial-composition.md) | 贯穿背景 / 形状取景 / 曲线跨层 / 伪立体 / 视差推进 / 异形遮罩 |
| 要页内或页间的高级动效 | [motion-effects-playbook.md](reference/deckcraft/motion-effects-playbook.md) + [scripts/motion](scripts/motion/README.md) | Morph + 同 `elementId`；位图素材由参考渲染器生成 |
| 要章节导航 / 进度感 | [compass-wheel.md](reference/deckcraft/compass-wheel.md)、[radial-chapter-wheel.md](reference/deckcraft/radial-chapter-wheel.md) | `ppt_compass_wheel_recipe` / `ppt_wheel_recipe` |
| 整册共用 1–3 张照片、要页间连续 | [arc-window-wheel.md](reference/deckcraft/arc-window-wheel.md) | `ppt_arc_window_recipe` |
| 想选「折射窗」还是「内容盘」 | [wheel-mechanisms.md](reference/deckcraft/wheel-mechanisms.md) | 机制决策表 + 填充矩阵 |
| 做数据页 / 图表 | [visual-quality-playbook.md](reference/deckcraft/visual-quality-playbook.md) 数据可视化章 + 本文 §四 | 原生图表、图案填充、逐点标签；chartex 用 SVG 页 |
| 中文排版 / 选字体 | [typography.md](reference/deckcraft/typography.md)、`reference/fonts.md`、`reference/local-fonts.md` | ≤2 中文字族 + 1 Latin 主字族 |
| 交付前验收 | [quality-gate.md](reference/deckcraft/quality-gate.md) | `ppt_check` + `deck_motion_audit pptx=` + `deck_visual_balance` + `deck_font_contract` |
| 改别人做好的 PPT | 本文 §六、§八 | `ppt_import` 全量逆向 / `ppt_patch` 轻改 |

**版式硬约束**：每页一个视觉主角；禁止三列等宽圆角卡片海；主标题、正文、注释有明显层级；版式服务内容（比较用对照、流程用路径、数据用真实比例图表）；可编辑优先，不整页贴图；不堆无意义渐变、玻璃拟态、英文装饰词。

**空间纵深硬约束**（防"平淡"，详见 [spatial-composition.md](reference/deckcraft/spatial-composition.md)）：
- **留白不卡数字**：不要用"留白率 ≥25%/30%"这类面积指标判断版面。留白是视觉概念，不是几何概念——同样 25% 的空白，散在四角仍乱，集中成呼吸带才叫留白。只判三件可确定的事：文字块不互相压叠、单页 ≤6 行、全篇信息量有落差。面积占比只作参考，不作门槛。留白的真实形态有三种：呼吸带（文页）、托底（满幅图页靠渐变压暗腾位）、分组间距（组内 ≤0.5cm / 组间 ≥2×）。
- 禁止"全矩形边界"：图文页至少一处边界用曲线/弧/斜切/撕纸（`cropShape custom`）。
- 禁止"同层"：元素要写清属于 Z0 背景 / Z1 结构 / Z2 主体 / Z3 前景哪一层；写不清就是同层病没治。
- 投影**最后加**（第 6 步），且同页同角度；透明度写进 `color` 的 HEX8 末两位。
- 跨页要有视差时，各层缩放比必须不同：三层结构用 Z1≈1.18 / Z2≈1.40 / Z3≈1.75；六层实拍分层用 1.05→2.55 递增且相邻差 ≥0.18（见 [motion-effects-playbook.md §4](reference/deckcraft/motion-effects-playbook.md)），**满幅 Z0 不参与视差**（放大会触发 `out-of-canvas` 阻断）。
- 两条引擎红线不可承诺：**动作路径 `animMotion` 不支持**，**三维旋转 `scene3d` 只能读不能写**。需要时用 Morph 视差 / 多层错位叠层替代。
- 渐变透明度、色标位置、投影透明度这三个字段写错会**静默丢字段且质检照过**：色标用 `position`（不是 `offset`，取值 **0–1** 不是 0–100）、透明度用 8 位 HEX（不是 `opacity`）。检查顺序：`manifest.exportReport.buildWarnings` → 解压看 XML → 渲染图，三步缺一漏。
- **背景的任务是被忽略**：背景对比度必须低于内容；渐变**全篇方向一致**；图片底必须加蒙版（深图暗蒙版、浅图亮蒙版，3–5 成）；图片按比例裁切**不得拉伸**。交付前跑 `deck_visual_balance` 会直接报 `background` / `gradient` / `image-distort`。

**连续动效硬规则**：
- 相邻页连续对象使用相同 `elementId`，目标页连续对象禁止再设入场动画。
- 新增内容才做 build，优先 `fadeIn / riseUpIn / wipeIn / zoomIn`；每页 build 总计 ≤3 秒，单项 250–500ms，错峰 60–150ms。
- Morph 默认 1200–1800ms（引擎缺省 2000ms，可用 `export.transitionMs` 调整）。
- 每次导出后必须跑 `deck_motion_audit pptx="<成品路径>"`；`pass:false` 时先改再交付。静态 PNG 不能证明动画完成。

**三种轮盘怎么选**（选错就一定返工，先对号再动手）：

| 你要的效果 | 用哪个 | 工具 | 判别信号 | 什么时候别用 |
|---|---|---|---|---|
| 章节导航：首屏完整环，章节页左视窗露当前节 + 相邻节，切节整环转 | 章节导航环（图片扇段 + hub + 固定指针 + 进度 N/M） | `ppt_wheel_recipe` | 3–6 个清晰章节、每节 ≥2 页、观众需要「我在第几节」 | 2 节（用进度条）、>6 节（用侧边目录）、无章节语义的装饰 |
| 章节姿态：扇叶=章节，三态明暗推进，章界步进、章内可微转；要色彩主题 | 章节罗盘（`mechanical` 四色扇面 / `compass` 单色 / `dial` 细刻度） | `ppt_compass_wheel_recipe` | 学术/汇报，要「转了多少 = 走到哪章」；`dial` 适合严肃克制题材 | 没有章节结构的单页、只有 1–2 节的短稿 |
| 整册共用 1–3 张照片，窗在照片上扫过，页间连续感 | 弧形亮窗（4 扇叶 `useBgFill` 折射窗） | `ppt_arc_window_recipe` | 有强视觉主图、封面/章节页文字少、要「同一张图一直在」 | 数据密集页、纯色背景（`useBgFill` 只透背景色）、文字必须铺满环带 |
| 只想判断「通透还是实心」 | 机制选型，不新建形态 | 读 [wheel-mechanisms.md](reference/deckcraft/wheel-mechanisms.md) | 需要折射/玻璃感 → 折射窗；需要强图形/图标承载 → 内容盘 | — |

**轮盘不是装饰**：任何轮盘都必须有导航或进度语义；纯装饰转动会被 `deck_motion_audit` 的 motion-design 规则拦住。

**章节轮盘定位**：只有“全册 3–6 个清晰章节、需要持续导航”时才用**章节导航环**；首屏完整环，章节页左视窗露当前节 + 相邻节各一部分，切节整环转（`rot_i=-360×i/N`），同节多页轮盘不动。它不是决策/抽奖轮盘，也不是数据比例图；2 节用进度条，>6 节用侧边目录。四个扇段用 `elementType: image` + `cropShape`（不要用 `shape.fill.image`，否则 rot 丢失），指针固定竖线，进度 N/M 同源。**章节页三条硬规矩**：hub 与 hub 字必须排在 `wheel-mask` 之下（排在遮罩上的元素永远不会被视窗裁掉，配图一贴边就压住轮毂）；正文从配方返回的 `contentX` 起排，视窗里只放 `wheel-*` 元素；章节配图不与扇段同源、用 `fit: "cover"` 不拉伸。违反时页面不报错、只是静默变丑，`deck_visual_balance` 的 `wheel-nav` 类别会拦（压轮毂/进视窗 = blocker）。需要右锚点就传 `panel`。完整范式、参数、检查清单与已知鬼影限制见 [reference/deckcraft/radial-chapter-wheel.md](reference/deckcraft/radial-chapter-wheel.md)。

**弧形亮窗定位**（详见 [arc-window-wheel.md](reference/deckcraft/arc-window-wheel.md)）：整册共用 1–3 张图、要页间连续感时用**弧形亮窗**——`shapeName: custom` + `viewBox: [1000, 998.9333]` + 4 扇叶 `path`，`fill: { type: slideBackground }` 透出**页面背景层**，背景写 `fillRect: [0, -0.09, 0, -0.09]` 出血让两层取景不同。层栈固定为 背景 → 顶层图 → 压暗 → 轮盘 → 文字，压暗必须在轮盘下层。**硬约束：文本栏任一点须满足 `r < innerR - 4` 或 `r > outerR + 4`**，落进环带就是白字压亮扇叶、导出后看不见；巨轮预设（内洞覆盖画布中部）要把文本栏右移到 x ≥ 84。轮盘 4 重对称，`rot mod 90` 相同则外观一致——相邻页差 90 的倍数读成持续旋转，差 15–30° 读成姿态变化。目标页的共用元素不能带入场动画（否则 `duplicate-entrance` blocker）。它与章节导航环无关：那个是图片扇段 + 中心 hub 的导航件。

**动效层级**：轮盘是载体，连续性不是它自带的。层 0 先定“哪个对象跨页延续”，层 1 用同 `elementId` + Morph + 目标页无入场实现强衔接，层 2 才是页内 build/`spin`。章节导航环必须走层 1；决策轮盘的页内 `spin` 只属于层 2，不能冒充章节转场；同一对象一次只做一个主运动。判断口径见 [radial-chapter-wheel.md](reference/deckcraft/radial-chapter-wheel.md#11-与连续动效--强衔接的关系)。

**能力边界总表**（承诺前先查，别对客户许引擎做不到的事）：

| 能力 | 真实状态 | 替代做法 |
|---|---|---|
| 动作路径 `animMotion` | **不支持** | Morph 位移、多层错位叠层、预渲染帧序列 |
| 三维旋转 `scene3d` | **只读不写** | 预渲染透视帧，逐帧 `appear` 接力 |
| 模糊 / 柔化 / 发光 / 图片重新着色 | 库有 `setShapeSoftEdge` / `setShapeGlow` / `setShapeImageRecolor`，走 `softEdge`、`glow` 字段；导出后必须 PowerPoint 复核（LibreOffice 会失真） | 需要绝对保真时预渲染位图 |
| 3D 图表、曲面、瀑布、热力、树图、旭日、桑基 | 无写入接口，落占位 | SVG 页轨（`ppt_svg`） |
| 图表图案填充、逐点标签框 | 支持（保存后 chart XML 后处理） | 跑 `tests/chart-pattern-labels.test.ts` 同类验证 |
| CFF/OTTO 轮廓字体嵌入 | **支持**：CFF → TrueType `glyf` → 现有 EOT 链，真机 PowerPoint 验证 subset/full 均生效；百科见 [cff-embedding.md](reference/deckcraft/cff-embedding.md) | 转换有损（三次曲线固定拆 4 段二次、无原生 hinting）；full 模式 EOT 可约原字体 4×，优先 subset；可变 CFF 拒绝转换 |
| SVG 页 | CSS px（9525 EMU），未适配时只占画布 75% | 导入前 `setSlideSize(..., { content: 'fit' })` |
| WPS | 使用者本机复核可用（2026-12-13）；仓库无自动化测试 | 仍需在目标机器人工开一次；逐特性覆盖未记录，不承诺全特性一致 |
| MP4（`CreateVideo`） | 无音轨；导出器会在动画间插间隔，时长被拉伸 | 编排真值看 `p:timing`；MP4 只证明「动画确实发生」 |
| `useBgFill` 折射窗 | 背景按**形状自身 bbox** 重铺，不按画布取样 | 纯色背景只会透纯色；要对齐须同源图 + 同 bounds + `cover` |
| 图片 `fit` | `cover` 是**真裁切**：引擎按原图尺寸算 srcRect 再拉伸填满框，比例不变；`contain` 等比留白；缺省或 `fill` 为拉伸。显式 `crop` 优先于 `fit` | 读不到原图尺寸（非 PNG/JPEG 头）时退回拉伸，页面会出现变形图——换 PNG/JPEG |
| 中日韩段落排版属性 | 引擎检测到中日韩文字自动写 `lang` + `eaLnBrk` + `hangingPunct`（纯拉丁文本不动），中文标点不再落到行首 | 需要特殊断行时在页面上手工覆盖段落属性 |
| custGeom 多子路径挖洞 | 非零填充取并集，子路径方向不可控 | 单扇叶 `cropShape`，或大圆 + 弧形洞 |
| 元素超出画布 | 默认阻断导出 | 显式 `allowOverflow: true`（降为 warning） |
| `add_page` 直接带 `background` / `pageType` | **静默丢弃** | 改用 `update_page` + `patch: { background }` |
| solid 填充写 8 位 HEX | **静默丢弃元素** | 6 位色 + 元素级 `opacity` |
| 预览渲染 | LibreOffice 对 pattern 填充、image `cropShape`、softEdge、文字渐变、`lineHeight` 有实测失真 | `ppt_render engine: "auto"`（风险页升级 PowerPoint 实渲）或 `"compare"` 对拍 |
| 视频 / 音频播放 | **支持**：`elementType: media`，库原生 `addSlideMedia` / `setShapeMediaPlayback`，零 zip 后处理。click/auto 触发、`trimStart`/`trimEnd`、`loop`、`onEnd`、跨页 BGM（`numSld`）、音量/静音/淡入淡出、视频全屏。配方见 [media-playback.md](reference/deckcraft/media-playback.md) | 「播到第 N 秒暂停」无 bookmark 通道，用 trim 表达只播某段；逆向导入媒体仍落占位（原件从源包拷回，不丢） |

**字体选择**：商务科技 Noto Sans SC + Bahnschrift；编辑/咨询/法律/学术 Noto Serif SC 标题 + Noto Sans SC 正文；人文宋体标题 + 黑体正文，KaiTi 只做短引语；国风 LiSu 只做 4–8 字题字；消费 MiSans + Noto Sans SC；粗犷力量型方正粗黑宋简体 + Impact/Arial Black 仅短标题。英文/数字按 display、editorial、body、data、mono 五层。不上传字体二进制，公开分发前核对授权与嵌入权限。

## 一、工具

二十个工具全部由本插件注册（15 个 `ppt_*` + `deck_motion_audit`、`deck_storyboard`、`deck_font_contract`、`deck_visual_balance`、`deck_image_generate`），参数里的 `dir` 是工程目录（相对会话工作目录）。做 PPT 一律走工具，不要自己写脚本调库；只有 `scripts/motion/` 里的参考渲染器用于**生成位图素材**，不是工具。

| 工具 | 用途 | 关键返回 |
|---|---|---|
| `ppt_themes` | 列出内置设计系统 | `themes[]`，`executable: true` 的主题能直接写入主题表 |
| `ppt_create` | 新建工程 | `manifest.revision`（=0，之后所有写操作的基准） |
| `ppt_wheel_recipe` | 生成章节导航环元素配方（只读；N=2–8、图片扇段、遮罩、hub、指针、渐变、视窗线、可选右侧章节面板） | `elements[]`、`ops[]`、`rotation`、`viewport`、`contentX`、`contentZone`、`warnings[]` |
| `ppt_arc_window_recipe` | 生成弧形亮窗（折射窗轮盘）配方（只读；背景出血 + 顶层图 + 压暗 + 4 扇叶 useBgFill、5 档预设、填充变体、文本环带安全校验） | `background`、`elements[]`、`ops[]`、`textZones[]`、`warnings[]` |
| `ppt_compass_wheel_recipe` | 生成章节罗盘轮盘配方（只读；扇叶=章节、三态明暗、指针恒指当前章、进入新章轮缘脉冲、正文安全区与贴轮盘告警；给 plan 可整册排程并直接产出逐页 ops）。三种 style：`mechanical`（默认，四色扇面+实心表圈，一直转）、`compass`（单色轻量）、`dial`（36 根细刻度仪表，章界退一格、章内静，适合学术严肃题材） | `elements[]`、`textZone`、`textWarnings[]`、`schedule[]`、`ops[]`、`warnings[]`；详见 [compass-wheel.md](reference/deckcraft/compass-wheel.md) |
| `ppt_edit` | 批量原子编辑（一次一串 ops，任一失败整批不落盘） | `revision`、`warnings` |
| `ppt_undo` / `ppt_redo` | 撤销 / 重做 | `revision` |
| `ppt_svg` | SVG 页面轨：写 SVG 源并挂页，或立即编译早检 | `put` 返回 `ref`、`revision`；`compile` 返回 `compiled` |
| `ppt_render` | 构建最终 pptx 并光栅化成每页 PNG；`engine` 选 auto（默认，风险页自动升级 PowerPoint 实渲）/ libreoffice / powerpoint / compare | `images[].absolutePath`、`images[].renderer`、`fidelity` |
| `ppt_check` | 规则质检（`ai: true` 追加 AI 视觉建议） | `pass`、`issues[]` |
| `ppt_export` | 导出 .pptx，可同时出 PDF（质检门禁 + 字体嵌入 + 回读校验） | `path`、`pdf`、`sha256` |
| `ppt_import` | 把既有 .pptx 全量逆向成 PPTD 工程 | `dir`、`report` |
| `ppt_patch` | 对 .pptx 做外科手术式轻改（改字 / 换图 / 调页序） | `path`、`lostParts` |
| `ppt_open` | 在右侧栏「DeckCraft 工作台」打开工程，用户可在里面直接看、点、改 | `requested` |
| `deck_motion_audit` | 只读审计同名对象、Morph byObject、目标页重复入场、p:timing；`dir` 查 PPTD，`pptx` 查成品 | `pass`、`pairs[]`、`issues[]` |
| `deck_storyboard` | 只读分镜规划：逐对相邻页给出 elementId 复用/断开/已共享/改名建议，每条带理由、收益、风险与 patch 提示；`dir` 查 PPTD | `pageCount`、`threadIds[]`、`pairs[].decisions[]`、`summary` |
| `deck_font_contract` | 只读字体契约：逐字面（family × slot）报用量页码、来源、fsType 许可、CFF 与字重闸、缺失替代 | `contract.faces[]`、`summary`、`decisions[]` |
| `deck_visual_balance` | 只读视觉平衡：从 PPTD 模型算字号阶梯、色系聚类、字体族数、文字占位（网格并集）、三卡同构、版式节奏 | `pages[]`、`issues[]`、`summary`、`limitations[]` |
| `deck_image_generate` | 配图生成/获取：auto 按优先级选择豆包 CLI → 硅基流动 Kolors → 商汤 sensenova-u1.5-lite；Iconify 仅显式指定或 `allowIconFallback:true` 时使用。图存进 `<dir>/media/`，默认不覆盖同名文件；传 `configure` 只写配置 | `provider`、`path`、`bytes`、`quality`、`degraded`、`license`、`warnings[]`；失败时 `needConfig` 或 `error`+`manual` |

**0.2 起可直接用的表达手段**（不必绕 SVG 页）：

- **公式**：正文里写 `\(...\)` 包住的 LaTeX（如 `\(\\frac{a}{b}\\ge\\sqrt{ab}\)`），导出是 PowerPoint 原生可编辑公式；独立成段自动 display，与文字混排是行内公式。含 `<br>` 的元素暂不转换公式。
- **图标**：用 `icon` 元素 + `iconName`（如 `fas:chart-line`），内置 151 个 Font Awesome 图标，按 contain 等比居中；子集外落占位，需要时改 `scripts/build-icon-pack.mjs` 扩充。
- **曲线/折线**：`line.points` 写 2 个以上点，`curve: "sharp" | "round" | "smooth"`；多点线导出成一个自由形状，仍保住单个 `elementId` 供 Morph 复用。
- **裁剪形状**：`image.cropShape: { shapeName: "custom", viewBox, path }` 导出为图片自定义轮廓（等价「裁剪为形状」）。
- **径向渐变**：`fill.gradientType: "radial"` 按同心圆落盘，形状、边框与页面背景都支持。

视觉改动照旧用 `ppt_render` 出图自查；公式与图标要在导出后的 PPTX 里复核（LibreOffice 预览会把公式显示为线性兜底文本）。

**预览保真（0.2 起）**：`ppt_render` 默认 `engine:"auto"`——先用保真扫描挑出 LibreOffice 会失真的特性（**pattern 图案填充 13.5%、image cropShape 5.7%、softEdge 5.3%、文字渐变 3.0%、边框渐变 2.9%、lineHeight 3.4%、GIF 1.0%**，均为两条渲染链实测差异），这些页若本机装了 PowerPoint 就改用其 COM 实渲，其余页继续走快速的 libreoffice-kit。返回值里 `images[].renderer` 标明每页实际用了哪条链，`fidelity.summary` 一句话说明哪些页不可信。无 PowerPoint 的环境会整体降级并**如实告警**，不会假装保真——此时这些页的预览只作布局参考。用 `engine:"compare"` 可两条链都跑、返回 `externalImages` 对拍。

**乐观锁**：`ppt_edit`、`ppt_undo`、`ppt_redo`、每次 `ppt_svg action: put` 都必须带 `baseRevision`，值取**上一次写操作返回的 `revision`**（`ppt_create` 之后是 0）。成功变更后 `manifest.revision` 递增；用返回值，不要从历史组推算。`historyCursor` 单独标识当前撤销组，同组编辑可以一起撤销。打开 2.0.4 工程时只读，首次成功变更时记录游标。返回 409 说明工程在你之后被改过（多半是用户在工作台里动了手），409 的 `error.detail.expected` 就是当前修订号；先弄清对方改了什么再改，不要盲目重试。

## 二、工作流

### 1. 弄清楚这份 PPT 要做什么

动手前先回答四个问题：**给谁看、看完希望他知道或做什么、只能记住一句话的话是哪句、以什么方式被看到**（投屏、发送阅读、打印、展陈、存档……）。答案会影响信息密度、页数与阅读路径的取舍。

- 先读完用户给的全部文件与链接。材料撑不起页数时先检索补充（用户说不扩展除外）。
- 页数、风格、受众有冲突或说不清时，用 `ask_user_question` 一次问一件事，把推荐项放第一位并标 `(Recommended)`。不要替用户脑补关键取舍。

### 2. 建工程

为 `ppt_create` 或全量 `ppt_import` 选新目录或空目录。遇到 `409 ProjectAlreadyExists` 就换目录，保留原有文件。用 `ppt_create` 建工程（`dir`、`title`，选了设计系统就带 `designSystem` / `theme`）；改已有的 PPT 见第六节。

### 3. 定视觉方向，再建页

先定一套贯穿全篇的视觉系统，再逐页落地（见第三节）。然后：

- `ppt_edit` 用 `add_page` / `add_element` / `update_element` / `update_page` 批量建页。页面参数写文件相对路径，如 `page: "pages/01.page"`。
- `page_duplicate` 的副本默认插在**源页下一位**（不是末尾）；复制中间页会把后续页往后挤，页序在 `appliedOps` 里有回执（`现列第 N 位`），复制完用 `ppt_render` 核对页序。要放末尾带 `index`（0 起）。
- 选了 `executable` 主题时，`deck.theme` 里已有 colors / textStyles / tableStyles，页内用 `$key` 引用（如 `style: "$title"`、`color: "$primary"`），全篇改色只需改主题表。
- 共享装饰（品牌色条、页脚、角标）写进 `deck.masters` 母版与版式（规格 §3.4），页用 `layoutRef` 挂接，不要每页复制一遍。

页数多时，先做 3 页动态样张（封面、总览、关键内容），`ppt_render` 出图自查并检查连续性；方向拿不准就给用户看一眼再铺开。用户明确要求直接做全稿时可跳过确认，但仍须完成静态与结构验收。

### 4. 看图，改到满意

`ppt_render` 渲染的是**最终 pptx 的真实光栅化结果**，不是示意图。对返回的每个 `absolutePath` 调 `read_image` 逐页看，像设计师审稿一样挑毛病：

- 重点是不是一眼就能看到？视线从哪里进、到哪里结束？
- 对齐：同一列元素的左边缘是否真的在一条线上？小图标与旁边文字是否垂直居中？
- 间距是否有节奏（同级间距相等、组间大于组内）？有没有挤在角落或大片无意义的空？
- 文字有没有被裁、压住画面、和背景对比不足？
- 换一页看，配色、字号层级、页边距是否一致？

可疑处放大渲染（`dpi: 288`）再判断。改完重渲，直到你自己愿意把它署上名交出去。

### 5. 质检

`ppt_check` 默认全页规则质检：文字溢出按工程实际字体的真实字形量宽，对比度逐段判定，另查出界、重叠、结构、缺字体。

- **blocker**（溢出 / 出界 / 结构损坏）必须修，否则不能导出。
- **warning** 逐条过目。有意的叠放（文字压在色块上、斜线穿过圆）会报重叠，确认是设计意图即可。
- `ai: true` 追加多模态视觉建议，只出建议不阻断；当前模型路由不支持图像时会降级成 PNG 路径清单，由你自己 `read_image` 复核。
- 只检部分页（带 `pages`）的结果不能放行整份导出。

### 6. 导出与交付

`ppt_export` 先比对质检指纹：质检之后工程有任何改动都会判过期并拒绝，重新跑一遍 `ppt_check` 即可。随后构建、嵌入字体、回读校验（成品 ZIP 重新解析，有错误就拒绝落盘），成功后返回 SHA-256 并写入 `manifest.exportReport`。`skipCheck: true` 只跳过质检门禁，回读校验照跑。用户要 PDF 时传 `pdf: "<路径>.pdf"`，同一次导出会把成品转成 PDF。

导出前可先跑 `deck_font_contract`：它逐字面给出解析来源、fsType 许可与可嵌入性。`missing`（本机缺失）或 `blocked`（许可/CFF/缺字重）不为 0 时，先换字体或把字体文件放进工程 `assets/fonts/`，不要让导出时静默跳过字重。

导出后必须调用 `deck_motion_audit pptx="<成品路径>"`：`pass:false` 时按 `issues[]` 修复并重新导出；`pass:true` 也要看 `limitations`，Morph 的真实运动仍需 PowerPoint 播片抽帧确认，不能用静态 PNG 冒充放映验收。

用户在工作台里点「导出 .pptx」时，插件会就地补跑全页规则质检，有 blocker 才拦下并列出问题。

交付时给出可点击的绝对路径：工程目录与最终 `.pptx`。需要让用户继续手改时，用 `ppt_open` 把工程打开到右侧栏。

会话里如果还有通用的 Office 工具，可以配合使用：用它们读取或预览用户给的旧格式 `.ppt`、`.odp`，或把导出的 `.pptx` 转成其他格式。读一份现成 PPT 的内容时，先用它们看一遍原稿，再决定用 `ppt_patch` 轻改还是用 `ppt_import` 重做。这些工具是否存在、叫什么名字，以当前会话实际提供的为准。

## 三、怎样做出好看的页

这一节是审稿时可以拿来自问的几个角度，不是规则。用户给了风格、品牌或参考稿，以它们为准；内容本身需要时，任何一条都可以被打破。

**焦点**。这页最想让人看到的是什么？它在画面上是否足够突出，其余元素是在衬托它还是在和它抢？

**形式与信息**。这页的信息更像数量、比例、顺序、对比、层级，还是一段叙述、一种氛围？选中的版式是在表达它，还是只是先有了版式再往里填字？同一个内容往往有好几种表达，值得多试一种再定。

**一致与变化**。翻页时它像不像同一份作品——色彩、字体、边距、页眉页脚是否有一套贯穿的逻辑？与此同时，连续几页是不是在重复同一种排法？

**对齐、间距与层级**。元素的边缘与中线是否有意落在一起，间距是否有节奏，字号、字重、颜色是否让人一眼分出主次？这些毛病很少有人说得出来，但会让人觉得「不舒服」，放大渲染最容易看出来。

**留白与密度**。空白是在托住内容，还是让画面显得没做完？元素是在传达信息，还是在填空？密度和它被看到的方式是否相称？

**语言**。标题和正文是否说的是具体的事实、数字与判断？能更短的地方，是否已经更短？
**参考资料**（按需读，不必全读）：

- 场景规范：`reference/slides_categories.md` 及 `reference/slides_categories/` 下的学术、商业计划、管理汇报、技术工程、教育培训、品牌创意、分析决策七类。
- 设计系统：`reference/design_system/<族>/<主题>/design.md`。用户指定了就以那一套为准；没指定时预设只是起点之一，也可以完全自定风格。
- 海报与信息图：`reference/general-poster.md`，单页强视觉交付按它的画布比例与质量基线做。
- 形状：`reference/shapes.md`（177 个预设形状及调整参数）；字体：`reference/fonts.md`、`reference/local-fonts.md`；动画词表：`reference/animation-tokens.md`。

## 四、一次写对的要点

这些是最常让页面「写了却不显示」或被质检拦下的地方：

- **文本样式写在 `content` 里**：`content: {text, fontSize, color, bold, fontFamily, align, lineHeight, letterSpacing, padding, outline, shadow}`；元素顶层只放 `elementId`、`elementType`、`bounds`、`rotation`、`opacity` 等几何属性。
- **文本框高度给足**：单行高度约为 `fontSize × 1.3`，再留几像素余量；多行按行数乘。框太矮会报溢出 blocker。大字号标题尤其要留够高度。
- **形状不能内嵌文字**：带字的色块 = 一个 `shape` + 一个叠在上面的 `text`。
- **填充写成对象**：`fill: {type: "solid", color: "#d0021b"}`；渐变要 ≥2 个停靠点。写成字符串会被拒。
- **自定义形状**：`shapeName: "custom"` 必须同时给 `viewBox` 与 `path`（支持 `M L H V C S Q A Z`），且 `viewBox` 宽高比等于 `bounds` 宽高比，否则会被拉伸变形。
- **出血效果**：形状超出画布会被判出界。想要「圆被页边裁掉一角」「斜带贯穿到边」的效果，用 `custom` 路径把形状直接画成裁切后的轮廓，`bounds` 保持在画布内。
- **线条**：`line` 必须给 `viewBox` 与 `points`（至少两点）；粗斜线用细长的 `custom` 平行四边形更可控。
- **横向条形图**：`yAxis.type: "category"`，系列的 `encode.x` 指向数值列、`encode.y` 指向类目列。要每个类目一种颜色：每个类目建一个系列、同设 `stack: "value"`，数据行里其他系列的格子留 
ull`。关图例用 `legend.show: false`，标数值用 `dataLabels.show: true`。
- **图表填充与逐点标签**：柱、面积、饼的系列填充可写图案；饼图的 `dataLabels.points` 能给单个切片换位置、字号与颜色——把一个点的标签用 `offset` 挪到环中心、其余点 `show: false`，就成了环中央的大字；数字长又离切片远时补 `size: {w, h}` 给足标签框，否则会逐字折行。图表的绘图区位置写 `plotLayout`。
- **散点 / 气泡 / 雷达 / K 线**：散点、气泡每个系列各有 `encode.x`、`encode.y`（气泡再加 `size`），一张长表可用 `dataFilter: {col, value}` 按列值分成多个系列；`marker: {shape, size, fill}` 控制标记。雷达用 `encode.category` 放辐条、每个系列一列数值，`areaColor: false` 只画轮廓，数值范围写 `spokeAxis: {min, max}`。K 线用一个 `type: candlestick` 系列，`encode: {x, open?, high, low, close}`，省略 `open` 画高低收，`upBars` / `downBars` 的 `fill` 定涨跌色。这四类只能与自己同类的系列同图，混排会落成占位。雷达里后一个系列盖在前一个上面，要让只描边的系列不被填充色块挡住，把它排在填充系列之后。瀑布、热力、树图、旭日、桑基与曲面、三维图表没有原生写法，近期也没有支持计划，需要时画成 SVG 页。
- **表格**：`rows` 是二维数组，`columnWidths`、`rowHeights` 是比例且各自加起来为 1，`rowHeights` 的项数等于行数。只要底部细横线：`border: [null, null, {style: solid, width: 1, color: "#c4bcab"}, null]`（顺序为上、右、下、左）。表格不能旋转。
- **图片**：先把素材保存到工程内的 `media/`，再用相对路径引用。渲染、导出遇到网址、工程外文件或缺件时，先补齐工程内素材并修正引用；保持原始宽高比，**严禁拉伸变形**。配图优先级：用户材料 → 官方来源 → 检索到的真实图片 → 生成图；不放与页面结论无关的凑数图。

### 更多可用的表达手段

- **组合 `group`**：同一个 `group` 路径的元素导出后在 PowerPoint 里是一个组合，可整体拖动、缩放。写法 `group: ["g-step-1"]`；可嵌套，外层在前：`["g-flow", "g-step-1"]`。适合把总是一起改的元素（图标与标签、色块与上面的数字、流程节点的底框与说明）绑在一起。
- **文本内边距 `content.padding`**：`[上, 右, 下, 左]`（px），默认 `[3.6, 7.2, 3.6, 7.2]`。需要文字与色块边缘、线条或另一列文字严格对齐时设成 `[0, 0, 0, 0]`，再用 `bounds` 精确定位。
- **字间距 `content.letterSpacing` 与分散对齐 `align: "distributed"`**：字间距单位为 pt，可为负；`distributed` 让每行文字撑满框宽。
- **形状调整值 `adjustments`**：控制预设形状的圆角大小、箭杆粗细、弧形起止角度、星形内径等，参数顺序与默认值见 `reference/shapes.md`。成品里用户还能拖黄色手柄继续调。
- **渐变描边 `border.gradient`**：线条与形状轮廓按渐变绘制，停靠点颜色可写 `#RRGGBBAA` 带透明度（如实色渐隐到 `#RRGGBB00`）。
- **图案填充 `fill: {type: "pattern", preset, foreground, background}`**：OOXML 预设图案（斜线、网格、点阵、砖纹等，预设名见规格 §5）。
- **文字渐变、描边与阴影**：`content.gradient`（整段文字共用一个渐变）、`content.outline: {width, color}`、`content.shadow: {blur, color, offset}`。形状、线条与图片的投影写在元素顶层 `shadow`。

## 五、SVG 页面轨

整页的视觉复杂到 PPTD 元素难以表达时（精细渐变、自由曲线、多层叠加的封面或章节页），把这一页画成一份 SVG：

1. 先用 `ppt_edit` 建一页 `pageType: svg`、`svgSource.ref` 指向源文件的空页。
2. `ppt_svg action: put` 带最新 `baseRevision`，把 SVG 写到 `media/svg/<名称>.svg`。要挂页就同时传入 SVG 页的 `page`；写源与挂页一起提交，返回的 `revision` 是下一次写入的基准。
3. `ppt_svg action: compile` 立即编译早检。

SVG 画布用 deck 尺寸（同比例的 `viewBox`），字体用 deck 里声明过的字体。导出时整页编译成 DrawingML 原生形状，成品里的文字和形状依然可选中、可编辑。SVG 页不支持元素级 `update_element`，要改就改源后重新 `put`。编译失败会直接报错，不会悄悄换成占位页。首次使用报 `SvgCompilerMissing` 时，按报错给出的绝对路径运行 `node <插件包根目录>/scripts/prepare-vendor-env.mjs` 建 Python 环境：**需 Python 3.11+**（钉版轮子的要求；脚本会自动挑达标解释器，也可用 `PYTHON` 指定绝对路径），约 50MB；默认源是 `https://pypi.org/simple`，需要镜像时用 `PIP_INDEX` 显式指定。没装 Python 或版本过低时 SVG 页不可用，其余 17 个工具不受影响。

## 六、改已有的 PPT

- **只改几个字、换张图、调页序**：用 `ppt_patch`。它以原文件为基础另存改稿，未编辑的部分直接沿用，SmartArt、嵌入表格等库不建模的部件原样保留。看返回的 `lostParts`，不为 0 时要告诉用户。
- **要大改或重新设计**：用 `ppt_import` 全量逆向成 PPTD 工程，改完再 `ppt_export`。常见的原生图表会变成可编辑的 `chart`，有可用绘图缓存的 SmartArt 展开成一组可编辑形状，组合关系记在 `group` 里。导入后先读 `import.report.yml`：`dropped` 是没能转换、原位放了占位的对象（无可用绘图缓存的 SmartArt、OLE、媒体、三维、少见图表类型等），`degraded` 是转换时有损失的属性（如自动缩字、带字形状被拆成形状加文字、SmartArt 展开后不再自动排版）。把这些如实告诉用户。导出以原文件为骨架：没改的页原样沿用；改过的页按 PPTD 重建，页上的占位会从原文件拷回原件。占位只是原件的替身，不要去编辑它的内容，要改就整个换成你自己画的元素。只改几个字、换张图时，`ppt_patch` 仍然更轻更稳。
- **复刻图片或 PDF**：尽量 1:1。看不清处放大观察；照片、头像等无法用图形近似的内容裁出来存 `media/` 作为图片插入。

### 工作台意图（deck-intent/v1）

用户在右侧栏工作台点选元素、填「想怎么改」，一键直发进对话的消息里会带一个 fenced JSON 块：

```json
{ "v": "deck-intent/v1", "project": "<工程 key>", "size": [960, 540],
  "intents": [ { "kind": "reference", "page": 3, "elementId": "title",
    "snapshot": { "bounds": [100, 200, 760, 80], "fontSize": 28 }, "note": "改竖排" } ] }
```

坐标与 PPTD 同系（pt，`size` 为 deck 尺寸）；`page` 是 1-based 页号；`snapshot` 是发送时的现状（bounds/字号/颜色/文本摘录/现有动画），帮你核对元素，不是要写回的目标值。`kind` 三种：`reference`（改这个元素，按 note 办）、`move`（from/to bounds，把元素挪过去）、`motion-path`（points 途经点，想要的运动路线）。

处理规矩（逐条执行，硬步骤）：

1. **先校验**：`ppt_open` 确认 project 是当前工程；按 page/elementId 读页核对元素存在。snapshot 与现状不一致（用户发送后工程又改过）时以现状为准，并在回执里说明。
2. **用 `ppt_edit` 执行**：reference 按 note 改（note 为空的纯引用＝用户只让你确认收到，回执确认并等下一条指令，不要自作主张改）；move 写 update_element 的 bounds；motion-path（实验性）按下方「motion-path 的 Morph 铺链配方」办（逐页 Morph 近似，不要承诺真路径动画；页数会膨胀，先按配方说明代价）。
3. **动效类跑 `deck_motion_audit`**：必须零 duplicate-entrance、零 blocker。
4. **`ppt_render` 回读核对**：质检通过不等于写进去了，导出/渲染后逐条对照意图确认生效。
5. **逐条回执**：每个意图报 applied / skipped 及原因（元素不存在、note 无法落地、与现状冲突等），不许合并成一句「都改好了」。

#### motion-path 的 Morph 铺链配方（实验性）

> **实验性能力，不是路径动画。** 本引擎的 PPTD `Animation` 接口没有 `points` / `motionPath` 字段，`applyAnimations` 不写路径数据，库层 `setShapeAnimation` 也没有路径插值入口——PowerPoint 的 `animMotion` 动作路径**不支持**。本配方只是用逐页 Morph 近似：**N 个途经点 = 插 N 页**，每页只有这一个元素、其余全是背景，页数会膨胀，放映时是连续换页而非连续运动。不适合把 motion-path 当核心卖点；用户没明确要时就别主动推荐。

`points` 是**元素中心应经过的途经点**（pt，画布坐标，N ≥ 2，客户端已封顶 12 个）。这是逐页 Morph 近似，不是真路径动画。

1. 读 `snapshot.bounds` 拿到元素宽高 `w`/`h`（不改尺寸，只挪位置）。
2. 在意图所在页**之后**插入 N 页（`ppt_edit` 的 `add_page` 带 `index`，页序以 `appliedOps` 回执为准），每页**只放这一个元素**：同名 `elementId`、bounds = `[px - w/2, py - h/2, w, h]`（`px`/`py` 为对应途经点），背景沿用原页 `background`。不要用 `page_duplicate`（会把整页其他元素一起带过去）。
3. 原页不改；原页 → 第 1 个途经页这一步位移也由 Morph 完成。
4. **全部插入页里该元素禁止入场动画**；deck 的 `export.transition: morph`，`export.transitionMs` 每段取 800–1200，途经点多时取小值。
5. 铺完必须 `deck_motion_audit`：零 duplicate-entrance、零 blocker；再 `ppt_render` 逐页出图，核对元素中心落在途经点上。
6. 回执里必须写：铺了几页、这是逐页 Morph 近似、段落感随页数变化。**不要承诺「沿路径连续动画」**——真路径动画（`animMotion`）本引擎不支持，要做需另行拍板。

## 七、字体嵌入

导出时自动把实际用到的字体嵌入 .pptx，对方电脑没装字体也能正常显示。`deck.pptd` 的 `export.fontEmbed` 有三档：`subset`（默认，只嵌用到的字符；对方新增文字可能缺字）、`full`（整字体嵌入，可自由编辑，体积大）、`off`（不嵌入）。字体文件放在工程的 `assets/fonts/` 下。

嵌入受字体许可约束：禁止嵌入的字体会被跳过并给出警告，`ppt_check` 会提前列出每款字体的判定和替代建议。嵌入意味着随文件分发字体，授权责任在用户；内置设计系统推荐的免费商用字体（思源系、MiSans、阿里妈妈系、站酷、LXGW 等）一般可嵌，以运行时实测结果为准。

## 八、动画与备注

默认不加，用户要求或用于现场演示时再加；动画用来安排信息出现的顺序。页面转场由 `export.transition` 控制（默认 `morph` 平滑：相邻页保留同名元素时做位移缩放，名字不同则整体淡入；可选 `fade`、`auto`、
one`）。Morph 优先用 1200–1800ms；`export.transitionMs` 可调，平滑想看清位移取 1500–2500。想让 Morph 生效，相邻两页必须复用同一 `elementId`，且目标页该元素不得再设入场动画。动画词表 95 个、转场 42 个见 `reference/animation-tokens.md`，完整规则见规格附录 A/B。演讲备注写在页的 
otes` 字段，同样按需添加。

## 九、Python 逃生舱

`scripts/` 下的 `pptd_to_pptx.py`、`pptd_to_png.py`、`check_fonts.py` 只用于引擎拒收的破损文件，或工具确实覆盖不了的边角场景。它们对表格、图表、动画只支持一个子集，常规创建、编辑、导出不要走这条路。依赖 `PyYAML`、`Pillow`、`python-pptx`，缺包时先装齐。

## 十、配图生成与配置向导（deck_image_generate）

**什么时候调**：页面需要配图（轮盘扇段、章节页背景、插图位）而工程 `media/` 里没有合适素材时。不要为了填满版面硬加图；纯文字/图表页不需要配图。调用：`deck_image_generate { dir, prompt, saveAs?, size?, provider?, overwrite?, allowIconFallback?, textureStyle? }`。

**渠道与产物等级**：`provider` 缺省 `auto`，顺序为 **豆包 CLI → 硅基流动（`Kwai-Kolors/Kolors`，可用范围以官方页面为准）→ 商汤（`sensenova-u1.5-lite`，政策可能调整）→ local-texture 本地纹理底图**；显式指定 `provider` 时不回退。`local-texture` 是插件离线生成、确定性、无需联网和 Key 的抽象底纹（柔和渐变 / 几何构成 / 纸纹颗粒 / 水墨晕染），只适合背景、轮盘 hub、扇段底纹，**不是 AI 插画**，返回 `quality: "texture"`、`degraded: true`、`license.kind: "plugin-generated"`。工具 render 首行会写“已使用本地纹理底图（非 AI 插画）”，回执必须照实转述，不能包装成 AI 生成成功。**Iconify 不会在 auto 下静默兜底**：只有用户明确只要图标、显式传 `provider: "iconify"`，或你说明后用户接受并传 `allowIconFallback: true` 时才使用；它是需核验许可的第三方图标，不是插画。

**文件安全**：默认不覆盖已有素材；同名时工具自动改成 `name-2.png` 这类新文件名，返回的 `path` 才是实际路径。只有用户明确要求替换时才传 `overwrite: true`。`local-texture` 宽高上限 2048、总像素 ≤ 4,194,304，超限会失败并给出说明。

**怎么写 prompt**：主体 + 风格 + 构图 + 配色，配色与 deck 的设计系统一致；轮盘扇段要写「主体居中、四周留白」，因为它会被 `cropPath` 裁成扇形；要的尺寸用 `size` 传（缺省 `1024x1024`）。Iconify 只认英文关键词，会取 prompt 里的英文词搜索。

**生图慢**：豆包 CLI 一次约 **1–3 分钟**（工具最多等 300 秒），调用前先告诉用户「正在生成配图，约需 1–3 分钟」，不要静默干等，也不要反复重试。

**配置引导固定顺序（不要自己发明流程）**：

1. 先调 `deck_image_generate { dir, action: "doctor" }`：只读体检，不安装、不启动服务、不登录、不生图。展示每项状态与 `recommendedAction`，key 只会有脱敏值。
2. 需要配置时调 `deck_image_generate { dir, action: "setup" }`：按返回的最小步骤展示，只走推荐的那一个渠道；如用户明确要某家，传 `provider: "doubao-cli" | "siliconflow" | "sensenova"`。用户想自己操作就原样给步骤，不强迫代跑。
3. 对带 `operation` 且标了“需确认”的步骤，先说明 `commandPreview` 与 `impact`，**得到用户明确同意后**再调 `deck_image_generate { dir, action: "run", operation, confirm: true }`；没有 `confirm: true` 只会返回预览、不会执行。`install_doubao_cli` 与 `start_doubao_service` 必须确认；`check_doubao_login` 只读，通常优先 doctor。用户只要求生图时，不要无缘无故进入全局安装流程。
4. 登录步骤必须交还用户本人：在终端执行 `doubao login` 并完成扫码/账号登录，工具不代跑交互式登录、不接触凭据；等用户回来说完成后，再 `action: "doctor"` 复查。
5. 硅基流动/商汤：用户把 API Key 交给当前会话后，调 `deck_image_generate { dir, configure: { provider: "siliconflow" | "sensenova", apiKey: "<key>" } }`。写入前做格式校验，原子保存；硅基流动会按官方只读接口验证并返回 `saved/verified/formatOnly/verificationStatus`，商汤若没有可核对接口会明确 `verified: false, formatOnly: true`，都不能伪称已验证。**不要在回复里复述完整 key**。
6. configure 后再调一次 `action: "doctor"` 确认状态，然后才开始生图。
7. 若 doctor/setup/生图返回带豆包 CLI 版本 warning（例如低于 2.0.0、高于已实测 2.38.4 或版本读取失败），必须原样转告用户“仍会尝试使用”，不能自行当成不可用或阻断；只有实际探测/生图报错时才给升级命令。

**拿到路径后怎么用**（工具只往 `media/` 写文件，不改页面；插进页面由你用 `ppt_edit` 做，记得带 `baseRevision`）：

- 普通配图：`ppt_edit` 加 `elementType: "image"`、`position`/`bounds`、`src: "media/xxx.png"`。
- 轮盘扇段：照 [radial-chapter-wheel.md](reference/deckcraft/radial-chapter-wheel.md) 的 image 元素 + `cropPath` 配方，把 `src` 换成返回的 `path`。
- 中心 hub：`fill: { type: "image", src: "media/xxx.png" }`。

**降级、许可与署名**：返回 `degraded: true` 时，必须先告诉用户实际产物等级：`quality: "texture"` 是本地纹理底图（非 AI 插画），`quality: "icon"` 是单色 SVG 图标；Iconify 只能当小图标/占位，别当照片或主题插画塞进大版面，也不要照搬位图用法。`license.requiresAttribution === true` 时，按 `license.name/spdx/url` 保留作者、版权与许可声明（写入 PPT 备注或合适的来源页）；`license.requiresAttribution === null` 表示许可未确认，要提示用户自行核对，不能声称可自由商用。

**失败与回执**：返回 `needConfig` 时，把 `missing[]` 的 `reason/fix` 和 `steps[]` 告诉用户（需要代跑的动作先询问确认，登录交还用户）；返回 `manual` 说明全部渠道都失败，转告用户手动放图到 `media/`。回执必须写明**实际渠道、实际 `path`、文件大小/尺寸、是否降级和许可要求**；有 `warnings`（商汤政策、豆包慢、AI 失败顺延、纹理/图标降级等）要明说，不要把纹理、图标或失败包装成 AI 插画。
