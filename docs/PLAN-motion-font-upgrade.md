# DeckCraft Studio 动效与字体升级方案（2026-12-07 修订版）

> 版本：2026-12-07 · 范围：DeckCraft Studio 插件（`D:\Projects\deck-craft-studio`）
> 本文是**插件改造方案**，不修改、不重新导出当前答辩稿（`deckcraft-elderly-roadshow/deck-v2` 与 `export/` 保持原样）。
> 文中“已具备/未实现/待验证”均来自本机代码与运行结果核对；未验证的能力不写成已完成。

## 2026-12-08 最终覆盖（以本节为准）

> 本节是最终实现口径；后文的历史段落保留为演进记录，冲突处以本节为准。

- **环形扇段**：外 R=240 / 内 r=130 / gap=8°，中心 (240,270)，480×480；视窗 `x=0–280, y=60–520`。首屏 W0=300、外 R=150 / 内 r=80、中心 (480,300)。
- **遮罩共享**：`wheel-mask` 在首屏是**第一个元素**（cream，位于文字与环之下，不可见），在 A/B 页位于环之上；同一 id、同一 fill，Morph 通过 z-order 变化而不是新对象淡入。帧 4.4/4.8/5.2 仍有约 0.6s 鬼影（遮罩路径的 Morph 仍在交叉淡化），**未完全解决**；A→B 与静态页无此问题。
- **扇段必须是 image 元素**：`elementType: image` + `src: media/ring-*.png` + `cropShape: {shapeName: custom, viewBox, path}`。**不能用** `elementType: shape` + `fill.type=image`：后者导出为 `p:sp`，`a:xfrm rot` 会丢失（实测导出的名字变成 `rect 2` 且无 rot）；`p:pic` 才保留 `a:xfrm rot` 与 `custGeom`。
- **中心 hub**：`wheel-hub` 为 image 填充的圆（180×180），`wheel-hub-mark` 为静态 A/B；hub 位于遮罩之上、主体文字右侧（body 起点 x=340），不遮挡正文。
- **指针**：`wheel-pointer` 改为 2×48px 竖线（x=334），不再是三角；MP4 六帧 bbox 恒为 [445,328,447,391]（1280×720 帧坐标）。
- **视窗柔化**：`wheel-fade-top` / `wheel-fade-bottom` 各 280×48，cream→`#F6F4EF00` 渐变，angle 90；PDF/静态可见。
- **N=2–6**：公式 `rot_i = normalize360(-360×i/N)`；变体样板 `deckcraft-wheel-nav-variants` 8 页（N=2/3/5/6 各两节），`verify-variants.cjs` 8/8 通过；N=2 的相邻扇段在对面，视窗只能看到当前段（这是几何结果，不是实现缺失）。
- **转场**：四页 `p14:dur="1700"` + `p159:morph byObject`，MP4 帧已验；deck 级入口仍是 `deck.pptd export.transitionMs`，工具无 deck 级 op（P0 补 `update_deck`）。
- **字体**：4 族 / 7 面，华文中宋只用 Regular（去掉 bold 请求）；逐字符 1104 字符缺字 0、planned→actual 0；PDF 实际只用 STZhongsong / MicrosoftYaHei / TimesNewRoman / Georgia-Italic。
- **证据目录**：`D:\Projects\deckcraft-wheel-nav-final`、`deckcraft-wheel-nav-variants`；最终 PPTX `SHA-256 809e0ed2d63be4eb9ea95874a815706d25823f1f92d2d9e9fb5833fb4f4fd96a`，MP4 3,267,454B。
- **范式固化**：skills/ppt-maker/reference/deckcraft/radial-chapter-wheel.md 定义章节导航环 vs 决策轮盘 vs 环形进度 vs 装饰旋转的用途边界，并固化几何、N 公式、image+cropShape 实现、检查与降级；SKILL.md 已加入入口与定位规则。
- **代码级配方**：src/core/deckcraft/wheel-nav-recipe.ts（buildWheelNavRecipe / wheelNavRotation / annularSectorPath）+ 第 15 个工具 ppt_wheel_recipe 已落地；tests/wheel-nav-recipe.test.ts 9/9，全量 502 passed / 7 skipped；commit 817ce01。
- **动效层级**：层 0 叙事合同 → 层 1 转场（同 elementId + Morph + 目标页无入场）→ 层 2 页内 build/spin。轮盘是载体；章节导航环必须走层 1；决策轮盘的页内 spin 属层 2，不能冒充章节转场；同一对象一次只做一个主运动。详见 reference/deckcraft/radial-chapter-wheel.md §1.1。
## 本版修订记录（2026-12-07）

| 改动 | 原方案 | 修订后 | 标记 |
| --- | --- | --- | --- |
| 轮盘定位 | 决策页转一次指针的“抽签式”轮盘 | **轮盘即章节导航**：首屏完整轮盘；进入 A 节放大左移、露出 A 及相邻 B/D 的一部分，A 详情页轮盘不动；切 B 时整体转动到 B | 【修订 1】 |
| 旋转轴心 | 未写清轴心，指针可能绕自身轴转 | 明确两种合法方式：**指针固定、轮盘绕自身几何中心转**（本方案默认）；或指针绕轮盘中心转。扇区形状必须共享同一 bounds，`a:xfrm` 的 off/ext 相同，rot 相同 | 【修订 1】 |
| 跨页旋转实现 | 主要用页内 `spin` | **章节切换用 Morph 插值旋转**（静态页即目标角度，PDF 正确）；页内 `animRot` 只作备用/非叙事场景 | 【修订 1】 |
| 进度条数据 | 标签与宽度分别写 | **单一数据源**：阶段 `N` 与总阶段 `M` 同时决定标签、百分比、填充宽度（`fill = trackW × N/M`），禁止各自写死；新增一致性校验 | 【修订 2】 |
| 字体规则 | 角色表只有“首选/备选/限制” | 逐角色规定**字族、字重、字号、字距、颜色**；规定章节级差异与“每页至少四角色”的落实规则 | 【修订 3】 |
| 验收 | 未含轴心/角度、标签比例一致性 | 增加 OOXML 轴心与角度核对、进度标签/比例一致性、逐页字体角色检查 | 【修订 4】 |
| 转场时长落地 | 默认 2000ms，方案写 1500–1800ms | **1700ms 写入 `p14:dur`**：入口是 `deck.pptd` 的 `export.transitionMs`；`ppt_edit` 无 deck 级 op 且禁止 `Page.transition`，样板直改 YAML，插件补 `update_deck` | 【修订 5】 |
| 动画验证 | 只验 `p159:morph byObject` 与静态角度 | **MP4 + 10fps 抽帧**：t=11.3/11.5/11.8/11.9/12.8s；指针 bbox 恒为 [348,349,376,370]；轮盘中心 240,270，rot 0→270 | 【修订 5】 |
| 字体逐字符 | 只有族级“缺失 0” | **样板级脚本**：1138 字符，缺字 0、替换 0；PDF BaseFont 四族精确；负向对照检出 U+1F600 | 【修订 6】 |
| WPS | 停在待验证 | 本机未安装 WPS（仅 `wpscloudsvr.exe`，无 `wpp.exe`），**不可验证**；降级为静态目标角度 + 页面注明 | 【修订 6】 |
| 视窗口径 | 只露当前扇区（A 楔形孔） | **左侧竖向视窗**露出当前节 + 相邻节各一部分（不是只露一格）；任意 N=2–6 | 【修订 7】 |

修订后的优先级、验收标准见第四、五节；【修订】标记出现在对应小节。

---

## 一、现状诊断

### 1.1 已核对的能力（有代码或运行证据）

#### A. 动效生成

| 能力 | 位置 | 核对到的事实 |
| --- | --- | --- |
| 动画词表 | `src/core/pptd/schema.ts`（`ANIMATION_ENTRANCE` / `ANIMATION_EMPHASIS` / `ANIMATION_EXIT`） | 35 个入场 + 24 个强调 + 36 个退场，共 95 个 token；含 `wheelIn`（轮盘式入场，`spokes` 1/2/3/4/8）、`spin`（旋转强调，支持 `spinDirection` 与 `spinDegrees`）、`growShrink`、`wipeIn`（支持方向） |
| 动画参数 | 同上 `Animation` 接口 | 支持 `trigger`（onClick/withPrevious/afterPrevious）、`durationMs`、`delayMs`、`build`、方向/ spokes / spinDegrees / scalePercent 等；**没有 `repeat` / `repeatCount` / `autoReverse`** |
| 引擎写入 | `src/core/engine/officekit.ts`（约 2080 行起） | 将上述字段映射到 `setShapeAnimation`；统计 `animationsWritten` / `animationsSkipped`；**未写循环/重复**（库的 `loop` 只用于媒体播放） |
| 形状旋转 | `src/core/pptd/schema.ts` `ElementBase.rotation`；`setShapeRotation` | 形状可写静态 `rotation`（度，顺时针），引擎写入 `a:xfrm rot`（度 × 60000）；旋转轴心 = 形状包围盒中心 |
| 转场 | `officekit.ts` `applyTransition` / `setSlideTransition` | 支持 42 个转场 token；默认 `morph`，`transitionMs` 可调；`morphOption` 可写 `byObject` |
| 连续动效审计 | `src/core/deckcraft/motion-audit.ts`、`src/tools/deck-motion-audit.ts` | 检查相邻页共享 `elementId`、`p159:morph option="byObject"`、目标页重复入场、`p:timing`；**只证明 OOXML 结构，不证明实际播放** |
| 技能规则 | `skills/ppt-maker/SKILL.md`、`reference/deckcraft/continuity-playbook.md` | 相邻页复用 elementId、目标页连续对象禁止入场、单页 build ≤3s、单项 250–500ms、错峰 60–150ms、Morph 1200–1800ms |

#### B. 字体选择与嵌入

| 能力 | 位置 | 核对到的事实 |
| --- | --- | --- |
| 字体解析 | `src/core/fonts/resolver.ts` | 优先级：工程 `assets/fonts/` → 系统已装 → 失败给替代；支持 TTF/TTC/OTF/OTC、TTC face、slot；`ALTERNATIVES` 只有约 20 条**族名级**替代 |
| 许可判定 | `src/core/fonts/fsType.ts` | 按 OS/2 fsType 位判定 Restricted / Preview&Print / Editable / NoSubset / BitmapOnly |
| 字体嵌入 | `src/core/fonts/embed-pipeline.ts`、`embed.ts`、`eot.ts`、`subset.ts` | `subset`/`full`/`off`；EOT 封装；**CFF/OTTO 跳过并告警**；幂等；subset 审计 |
| 许可预检 | `src/core/review/fontLicense.ts` | 逐 typeface 收集用量；缺字体给 `ALTERNATIVES`；CFF 降级 warning |
| 真实字形量测 | `src/core/review/measure.ts` | 实际字体注册进 fontkit；缺字重/字形进 `approximated` |
| 字体契约工具 | `src/tools/deck-font-contract.ts`、`src/core/fonts/contract.ts` | 逐字面报用量页码、来源、outline、fsType、可嵌入性、替代建议；只读 |
| 模板字体角色 | `theme.yml` | 只有 `title` / `display` / `body` / `caption` 四个 `textStyles` 角色（+ table 默认）；**没有 data/quote/emphasis，也没有章节级分配** |

#### C. 导出检查

| 检查 | 位置/工具 | 核对到的事实 |
| --- | --- | --- |
| 规则质检 | `src/core/review/index.ts`、`ppt_check` | `text-overflow` / `out-of-canvas` / `overlap` / `contrast` / `structure` / `ai-visual`；blocker 阻断导出 |
| 字体预检 | `review/fontLicense.ts` + `deck_font_contract` | 缺字体、许可、CFF、缺字重提示；逐字面决策 |
| 缺字体诊断 | `export-pipeline.ts` `checkProject` | LibreOffice `missingFonts` 转 warning；渲染失败不再静默 |
| 导出回读 | `release.ts` `postflight` | 成品 ZIP 重解析；SHA-256 落账 |
| 动效审计 | `deck_motion_audit` | 结构审计；不验证真实播放 |

#### D. 本机字体核查（`fontkit` 实测，2026-12-07）

| 字族 | 字重 | 轮廓 | fsType 标志 | 含中文 |
| --- | --- | --- | --- | --- |
| Microsoft YaHei（微软雅黑） | Regular / Bold | glyf | editable | 是 |
| DengXian（等线） | Regular / Bold | glyf | editable | 是 |
| SimSun（宋体） | Regular | glyf | editable | 是 |
| SimHei（黑体） | Regular | glyf | editable | 是 |
| STZhongsong（华文中宋） | Regular | glyf | editable | 是 |
| KaiTi（楷体） | Regular | glyf | editable | 是 |
| LiSu（隶书） | Regular | glyf | 无限制位（installable） | 是 |
| MiSans | Regular | **CFF** | editable | 是 |
| Noto Sans SC（OTF） | Regular / Bold | **CFF** | 无限制位（installable） | 是 |
| Noto Sans SC（VF）/ Noto Serif SC（VF） | Regular | glyf | 无限制位（installable） | 是 |
| Times New Roman | Regular / Bold | glyf | editable | 否 |
| Georgia / Cambria | Regular/Bold/Italic | glyf | editable | 否 |
| Bahnschrift / Segoe UI | Regular（及 Bold 等） | glyf | editable | 否 |
| Impact / Arial Black | Regular | glyf | editable | 否 |
| Consolas | Regular/Bold/Italic | glyf | editable | 否 |

`阿里巴巴普惠体`、`方正粗黑宋简体` 在本机未探测到 → **待验证**。

### 1.2 真实缺口（不要当成已实现）

| 缺口 | 现状 | 影响 |
| --- | --- | --- |
| 轮盘复合能力 | 只有 `wheelIn`（入场）与 `spin`（旋转）原子；没有章节导航轮盘配方 | 指针/轮盘轴心写错、落点不可控 |
| 旋转轴心 | 方案未规定；若指针/扇区各自 bounds，动画会绕自身中心转 | 出现“指针绕自己轴转”的错误 |
| 进度条单一数据源 | 标签与宽度分别硬编码 | 出现“阶段 2 / 3-4”对不上 |
| 循环/重复 | schema 无 repeat；引擎不写 repeatCount | 无法做循环轮盘/呼吸进度条 |
| 动画级检查 | 只查共享 ID/byObject/重复入场/timing | 不查轴心、角度、标签比例、预算 |
| 字体角色引擎 | theme 只有 4 角色；无 data/quote/emphasis；无章节分配 | 全篇同一字体，或只有某页在演示 |
| 候选字体库 | 只有文档清单 + 族名替代 | 模型选字体靠记忆，易缺字/不可嵌 |
| 替换/缺字检查 | 只报 family 级缺失；无逐字符 cmap、无 actual 映射 | 缺字/替换可能不报 |
| 真实放映 | 无自动播片抽帧 | 结构通过 ≠ 播放正确 |

### 1.3 诊断结论（一句话）

**提示词层已有规则，缺的是“可执行配方 + 可验证检查 + 结构化字体角色系统”。** 本章新增的轮盘/进度条配方与字体角色规则，必须同时落到 schema、生成器、提示词与检查上，否则只是文档。

---

## 二、动效升级方案

### 2.1 设计原则（先定叙事，再定效果）

1. **动效服务叙事**：每个动效回答“它帮观众理解了什么关系（章节/顺序/进度）”；回答不了就不加。
2. **一页一主角**：同页最多一个主运动；轮盘/进度条不同页。
3. **连续优先**：用共享元素 + Morph 表达“同一对象在推进”；页内 build 只负责新信息。
4. **可编辑优先**：轮盘扇区、进度条均为 shape/text，不用整页贴图。
5. **不循环、不抢戏**：形状动画一次性；无 repeat；同页不重复播放。
6. **诚实降级**：不支持时输出静态正确状态并写明。

### 2.2 能力 A：轮盘即章节导航（Wheel as Section Navigator）【修订 1】

> **定位**：轮盘不是“抽签/转一次指针”的决策组件，而是**章节导航组件**：观众始终知道“现在在哪一节、还有哪几节”。

#### 2.2.1 两种状态

| 状态 | 画面 | 轮盘 | 说明 |
| --- | --- | --- | --- |
| **总览（首屏）** | 轮盘完整居中；A/B/C/D 四扇区都可见、都有标签 | W0（如 300px），中心 C0（如 480,300） | 建立“整册结构” |
| **章节（A/B/C/D 节）** | 轮盘放大左移；左侧**竖向视窗**露出当前节（A）**以及上下相邻节（B、D）的一部分**；主体在右 | W1≈1.6×W0，中心移到视窗右侧（被主体遮住）；`rotation`=目标角；同节多页**不动** | 像滚轮停在某一格，不是只露一个楔形 |

#### 2.2.2 构成元素与共享命名

| 元素 | 形式 | 共享 | 作用 |
| --- | --- | --- | --- |
| `wheel-sector-a/b/c/d` | 4 个 `custom` 环形扇段（annular sector）shape，**每个 bounds 都等于整个轮盘方框** | 跨全部页共享 | 扇区本体；共享 bounds 是旋转轴心的前提 |
| `wheel-mask` | 全页同色矩形，**挖去一个竖向矩形视窗**（如 x=0–280, y=60–520）；孔外全部盖住 | 跨章节页共享 | 露出当前扇区 + 相邻扇区的一部分；不是只挖当前楔形 |
| `wheel-viewport-rule` | 视窗右缘 1px 细线 | 跨章节页共享 | 让“滚轮窗”边界可读，不靠硬裁切 |
| `wheel-pointer` | 小三角，固定在视窗右缘（如 [262,258,18,24]），指向左 | 跨章节页共享 | 指向当前格，**不参与旋转** |
| `wheel-active-letter` | 视窗内静态大字 A/B（Times Bold） | 跨章节页共享 | 当前节一眼可读；不随轮盘旋转 |
| `wheel-active` | 可选标签（本样板用 kicker 代替） | 跨章节页共享 | 文字换、位置不换 |
| `wheel-legend` / `wheel-label-a..d` | 首屏图例与扇区字母 | 仅首屏 | 首屏完整展示；章节页不出现（旋转会倒字） |

> **硬规则**：四个扇区 shape 的 `bounds` 必须完全相同（同一 `a:off` / `a:ext`），否则 `a:xfrm rot` 会绕各自包围盒中心转，出现“扇区各转各的”。

#### 2.2.3 几何与角度公式

- 首屏：`W0=300`，`C0=(480,300)`；A 左、B 上、C 右、D 下。
- 章节页：`W1=480`，`C1=(240,270)`，外半径 `R=240`、内半径 `r=130`、扇段间 gap=8°（环形扇段，不是实心楔形）；视窗 `x=0–280, y=60–520`。
  - 轮盘中心在视窗右侧、被主体面板遮住；视窗只看到**左半轮缘**：当前节 A 居中，B 在上、D 在下各露一部分，C 在背面完全遮住。
  - 切到 B：四扇区同转 270°，B 进入视窗中心；相邻的 C/A 在上下露一部分。
- 扇区中心角（屏幕坐标，0°=右，顺时针）：`center_i = 180 + 360 × i / N`（i=0 为当前节 A）。
- 露出位置固定在**左**（180°）；目标旋转：
  `rot_i = normalize360(180 - center_i) = normalize360(-360 × i / N)`
- 任意 N（2–6）都可；视窗看到的是当前扇区 + 左右相邻（视觉上在上下）：

| N | 目标 rot（i=0..N-1） | 说明 |
| --- | --- | --- |
| 2 | 0, 180 | 两个半圆，视窗上下各露一半的另一节 |
| 3 | 0, 240, 120 | 每节 120°，相邻各露一部分 |
| 4 | 0, 270, 180, 90 | 本样板；A 居中，B/D 上下 |
| 5 | 0, 288, 216, 144, 72 | 每节 72°，需略增视窗高度或减小 W1 以免相邻过少 |
| 6 | 0, 300, 240, 180, 120, 60 | 每节 60°，相邻部分更窄但可见 |

- 四个扇区**写入同一个 rot 值**；`a:xfrm rot = rot × 60000`。
- 章节内多页：`rotation` 不变、`bounds` 不变；只有主体内容变。
#### 2.2.4 跨页旋转：Morph 还是页内 animRot

**默认用 Morph 插值旋转**：

- A 节页 `rot=0`；B 节页 `rot=270`；相邻页四个扇区同名、同 bounds，只有 rot 变。
- 进入 B 页时，PowerPoint Morph 在转场中把 0° 插值到 270°，**绕共同包围盒中心**旋转；静态页（PPTX 打开/PDF）本来就是 B 的目标角度，阅读正确。
- B 页**不写**轮盘的页内入场/旋转动画；`p:timing` 里只保留主体内容的 build。
- **本版已验证**：PowerPoint 导出 MP4（18.8103s），A→B 帧 t=11.3/11.5/11.8/11.9/12.8s；四扇区 rot 0→270，中心 (240,270)；指针 bbox 六帧恒为 [348,349,376,370]。

**备用用页内 `animRot`（仅非叙事/回览场景）**：

- 若要在**同一页**里转，则对四个扇区各写 `spin`，`trigger: withPrevious`，`spinDegrees` 相同（四个 shape 同 bounds，所以轴心都是轮盘中心）。
- 由于静态页停在旋转前角度，PDF/静态截图会与最终状态不一致；因此**不作为章节切换主路径**，只用于“回到总览”等可接受静态差异的场景。

#### 2.2.5 触发与播放顺序

1. 首屏 → A 节：Morph 把轮盘放大/左移并转到 A；视窗/指针出现（共享元素，不写入场）；视窗里 A 居中，B/D 各露一部分；主体 build 可 0–2 项（fadeIn 250ms）。
2. A1 → A2（同节第二页）：轮盘完全不动；仅主体新内容 build，单页 ≤2s。
3. A2 → B 节：Morph 让整个轮盘转 0°→270°，B 进入视窗中心，相邻 C/A 在上下露一部分；转场 1500–1800ms；B 页不写轮盘入场；主体 build ≤1.5s。
4. B → C/D 同理：`rot` 从 270→180→90；每次只改 rot。
5. 轮盘不循环、不自动转；章节切换由讲解者点击翻页触发。

#### 2.2.6 时长与缓动

| 参数 | 规则 |
| --- | --- |
| 章节切换 Morph | 1500–1800ms；旋转角度越大取长（270° 取 1700–1800ms） |
| 同节翻页 Morph | 1200–1500ms（对象不动，只做内容切换） |
| 页内备用 `spin` | 900–1400ms，一圈内；不循环 |
| 缓动 | PowerPoint Morph 预设（无法自定义 cubic-bezier）；不要承诺自定义曲线 |
| 主体 build | 250–400ms/项，错峰 80–120ms；单页总 build ≤2s（含转场 ≤3s） |

#### 2.2.7 状态延续

- 轮盘扇区、视窗遮罩、视窗细线、指针、`wheel-active-letter` 跨页共享；遮罩/细线/指针**不动**，只有 rot 与静态字母变。
- A 节连续 ≥2 页必须保持同一 bounds/rotation，证明“轮盘停在这一节”。
- 进入 B 节后，A 节页不再出现；视窗里当前节与相邻节的部分始终可见（其余扇区被遮罩盖住）。

#### 2.2.8 降级阶梯（必须如实报告）

| 环境 | 行为 |
| --- | --- |
| PowerPoint 桌面/365 | **已验证**：Morph byObject + 1700ms；MP4 帧证明绕 (240,270) 旋转 0→270，指针不动 |
| WPS | **不可验证**：本机未安装 WPS（仅有 `wpscloudsvr.exe`，无 `wpp.exe`/`wps.exe`）；降级为静态目标 rot（阅读正确），交付说明写“无旋转动画” |
| LibreOffice 预览/PDF | 只呈现静态目标 rot；不播放 Morph；PDF 不承诺动画 |
| 完全不支持 | 静态轮盘 + `wheel-active-letter` + 首屏图例；导航语义仍成立；不伪造旋转 |
| 需要页内旋转但静态要正确 | 用“两页预置角度 + Morph”而非页内 spin；或静态 + 高亮 |

#### 2.2.9 使用边界（反模式）

- 不做“装饰转圈/加载中/抽奖”；
- 一册一个轮盘，章节数 3–5；两节以内不用轮盘，用进度条；
- 章节页同一节至少 2 页，否则“停住”不成立；
- 轮盘可见视窗 ≤1/3 页宽；视窗里必须同时露出当前节与相邻节的一部分，只露一格是错误；主体正文 ≥14pt；
- 不每页转；只在章节切换转；
- 扇区文字在章节页不放在旋转图形里（会倒字）；用静态 `wheel-active-letter`；
- 轮盘不是数据图表，不承担数值比较。

#### 2.2.10 落地映射

- **生成规则**：新增 `motion-recipe: "wheel-nav"`，字段 `sections[]`、`activeSection`、`exposure:"left"`；生成器按 2.2.3 计算四个环形扇段 path 与 rot；校验四 shape 同 bounds/同 rot。
- **提示词**：`SKILL.md` 增“章节导航轮盘：首屏全盘、章节左移、同节不动、切节只改 rot”；`continuity-playbook.md` 增分镜示例。
- **配置**：`ExportConfig.motionProfile` / `motionBudgetMs`；`wheelNav` 预设（尺寸、露出位置）。
- **检查**：`deck_motion_audit` 增 `wheel` 断言：四扇区同 bounds、同 rot、rot 公式、指针 rot 不变、目标页无轮盘入场、Morph byObject 存在；输出 `violations[]`。

### 2.2.11 本版实测（2026-12-08，样板 `deckcraft-wheel-nav-viewport`）

| 项 | 结果 | 证据 |
| --- | --- | --- |
| 转场时长 | 章节页 `p14:dur="1700"`（2–5 页），`p159:morph option="byObject"` | `verify-sample.cjs` 输出；`check-transition.cjs` 解包 |
| 实际旋转 | MP4 18.8103s / 3,301,392B；A→B 抽帧 t=11.3、11.5、11.8、11.9、12.8s | `animation/transition.mp4`、`animation/frames/frame-*.png` |
| 视窗效果 | A 页：A 居中，B 上/D 下各露一部分；B 页：B 居中，C 上/A 下各露一部分 | 第 2/4 页渲染；帧 6.0/12.8 |
| 轴心 | 四扇区同 bounds，中心 (240,270)；rot 0/0/270 | `wheel center=240.0,270.0px rot=0/0/270 sameBox=true sameRot=true` |
| 指针 | 六帧黑色指针 bbox 恒为 [348,349,376,370]，中心 (366,359)±1px | `verify-frames.py` |
| 工具缺口 | `ppt_edit` 禁止 `Page.transition`（生成方言），且没有 deck 级更新 op；样板直接改 `deck.pptd` 的 `export.transitionMs` | 失败原文：`Page.transition 是逆向方言专属字段，生成方言不得出现` |
| WPS | 本机未安装 WPS：`C:\Program Files (x86)\Kingsoft\office6` 只有 `wpscloudsvr.exe`，无 `wpp.exe` / `wps.exe` | `Get-ChildItem` 结果 |

**结论**：转场 1700ms 与 Morph 旋转已在 PowerPoint 生成的 MP4 帧中验证；WPS 本环境不可验证，按静态目标角度降级；插件需补 `update_deck` 才能让 `export.transitionMs` 通过工具写入。

**审美审阅（2026-12-08）**：A/B 静态页的视窗、字号与色彩层级成立；`wheel-mask` 是封面→A 的**新建对象**，Morph 期间会淡入，4.8–5.2s 帧可见轮盘短时全显（1.2s 左右），A→B 的滚轮旋转本身正常。P1 建议：把遮罩做成跨页共享的前置层，或封面→A 用两页预置，消除该淡入；当前如实列入限制。
### 2.3 能力 B：进度条动画（Progress Bar）【修订 2】

#### 2.3.1 单一数据源（硬规则）

```text
StageCursor { n: number, m: number, section: string }
约束：1 ≤ n ≤ m，m ≥ 2
派生：
  ratio     = n / m
  fillWidth = trackWidth × ratio
  label     = `阶段 ${n} / ${m} · ${section}`
  percent   = `${round(ratio × 100)}%`
```

- **所有页面共用同一个 `StageCursor`**（deck 级或页级引用）；标签、百分比、填充宽度三者**只能由它派生**。
- 页面内容不得分别写死 label 与 width；生成器必须从同一对象计算。
- 样板的单一源文件是 `stage-data.json`（见第六节），页面数值由它计算，验证脚本回读 OOXML 断言。

#### 2.3.2 构成与共享

| 元素 | 形式 | 共享 | 作用 |
| --- | --- | --- | --- |
| `progress-track` | 细长 rect（如 560×6） | 跨页共享 | 轨道 |
| `progress-fill` | rect，宽度 = trackWidth × n/m | 跨页共享 | 填充 |
| `progress-label` | “阶段 n / m · 节名” | 跨页共享 | 语义（由 cursor 派生） |
| `progress-percent` | “25%” | 跨页共享 | 百分比（由 cursor 派生） |
| `progress-ticks` | m+1 个刻度点 | 跨页共享 | 阶段刻度 |

#### 2.3.3 触发与状态延续

- 同节多页：`n` 不变，宽度/标签/百分比都不变；**不写任何进度动画**。
- 进入下一节：`n` 增 1；`progress-fill` 宽度按 `trackW × n/m` 变；跨页由 Morph 插值；目标页**不写入场**。
- 页内若需要“从上一阶段推进到本阶段”的可见动作，仅在**同一页内**用 `wipeIn(direction:right)` 揭示；本章节切换默认用 Morph，不同时用。
- 不循环；不来回扫；进度只增不减。

#### 2.3.4 参数

| 参数 | 规则 |
| --- | --- |
| 填充宽 | `trackW × n/m`，四舍五入到整 px；误差 ≤1px |
| 标签 | `阶段 n / m · section`，与 n/m 同源 |
| 百分比 | `round(n/m×100)%`，与填充同源 |
| 跨页 Morph | 1200–1500ms |
| 页内揭示 | 400–600ms，仅同页推进时用 |
| 循环 | 不支持 |

#### 2.3.5 检查（新增，P0）

- `deck_motion_audit` / `ppt_check` 增加 `progress-consistency`：
  1. 从 `progress-label` 解析 `n`、`m`；
  2. 从 `progress-fill` 的 `a:ext@cx` 与 `progress-track` 的 `a:ext@cx` 算 ratio；
  3. 断言 `|fill/track - n/m| ≤ 0.01`，且 `progress-percent` 文本 = `round(n/m×100)%`；
  4. 不一致 → blocker（或 P0 阶段 warning，落地后升 blocker）。
- 同时校验 `n` 随页单调不减，且同节多页 `n` 不变。

#### 2.3.6 降级

| 环境 | 行为 |
| --- | --- |
| PowerPoint | Morph 宽度插值；结构审计 |
| WPS | Morph 支持待验证；不支持则静态目标宽度（正确） |
| PDF/打印 | 静态目标宽度；标签/百分比正确 |
| 完全不支持 | 静态进度条 + 标签；不伪造动画 |

#### 2.3.7 边界

- 每页最多一条进度条；不与轮盘同页当主角；
- 进度必须真实（n/m 来自实际阶段），不写“假 80%”；
- 不循环、不反向；
- 进度条不能替代章节标题；它只是辅助。

#### 2.3.8 落地映射

- 生成规则：新增 `motion-recipe: "progress"`，输入 `StageCursor`，输出 track/fill/label/percent/ticks；禁止独立字面量。
- 提示词：SKILL 增“单一数据源：N/M 派生标签、百分比、宽度”。
- 检查：见 2.3.5；`deck_motion_audit` 输出 `progress[]`。

### 2.4 与连续转场、共享元素的统一规则【修订】

1. **命名**：`wheel-sector-*` / `wheel-mask` / `wheel-pointer` / `wheel-active` / `wheel-active-letter` / `progress-*` / `rail-*` / `folio`；跨页只改 `bounds` / `rotation` / 文本，不改 id。
2. **目标页禁入场**：任何上一页存在的共享元素，目标页不得写入场。
3. **旋转轴心**：轮盘四个扇区必须同 bounds、同 rot；指针固定时不得旋转；禁止“指针绕自身轴转”。
4. **预算**：单页 build 总时长 ≤3s（含转场按方案 2.2.6）；`motionBudgetMs` 可配。
5. **顺序**：先 Morph 到位，再页内 build；同一对象不同时用入场 + Morph。
6. **冲突**：同页轮盘与进度条只能二选一作为主运动。
7. **单一数据源**：进度条标签/百分比/宽度只能由 `StageCursor` 派生。
8. **可编辑**：轮盘扇区、进度条保持 shape/text；降级也保持。

### 2.5 降级矩阵（统一口径）【修订】

| 能力 | PowerPoint 桌面/365 | WPS | LibreOffice 预览/PDF | 完全不支持时 |
| --- | --- | --- | --- | --- |
| Morph / byObject | 支持 | 多数支持（待验证） | 不播放，仅静态 | 静态页 + 说明 |
| Morph 旋转（轮盘切节） | 预期支持，实际插值待验证 | 待验证 | 静态目标角度（正确） | 静态目标角度 + 标签 |
| 共享元素位移/缩放 | 支持 | 待验证 | 静态 | 静态 |
| `wipeIn` 进度揭示 | 支持 | 待验证 | 静态最终态 | 静态进度条 + 文本 |
| `spin` + `spinDegrees`（备用页内） | 支持 | 待验证 | 静态最终态 | 两页预置角度 / 静态 |
| 循环/重复 | **不支持**（无 repeat） | 不支持 | — | 不做；需要循环用视频（另立项） |
| 3D 模型 / 粒子 | 3D 原生；粒子无原生 | 待验证 | 静态 | 不做/视频素材 |

> **待验证**：WPS 对 Morph/旋转、`spinDegrees`、`wipeIn` 的实际支持；PowerPoint Morph 旋转的实际插值；LibreOffice 对形状强调的播放。落地前用真实 PPTX 在 PowerPoint/WPS 各做样张。

---

## 三、字体升级方案

### 3.1 现状

- 已有：字体解析、fsType 许可、EOT 子集嵌入、CFF 跳过、缺字体提示、字形量测、`deck_font_contract` 逐字面报告。
- 不足：
  1. 没有结构化字体目录（语言/角色/字重/许可/轮廓/可嵌入/回退）；
  2. theme 只有 title/display/body/caption 四角色，没有 data/quote/emphasis；
  3. 没有按章节/页功能的分配规则，模型容易全篇一个字体；
  4. `ALTERNATIVES` 只有族名级替代，没有角色级回退；
  5. 检查只报“缺字体”，不报逐字符缺字与实际替换。

### 3.2 候选字体库（分层，按本机实测）

> `fsType editable` = 允许可编辑嵌入；`无限制位` = fsType 0（installable，仍以最终授权为准）；`CFF` 在当前 EOT 链路会跳过嵌入。**系统已安装 ≠ 允许随文件分发。**

#### A. 中文正文/标题（CJK 覆盖已验证）

| 字族 | 可用字重 | 轮廓 | fsType | 建议角色 |
| --- | --- | --- | --- | --- |
| Microsoft YaHei（微软雅黑） | Regular / Bold | glyf | editable | 正文、界面标签、强调 |
| DengXian（等线） | Regular / Bold | glyf | editable | 正文替代、轻量标题 |
| SimHei（黑体） | Regular | glyf | editable | 强标题（单字重，配字号/字距） |
| SimSun（宋体） | Regular | glyf | editable | 阅读型正文、公文感 |
| STZhongsong（华文中宋） | Regular | glyf | editable | 封面/章节/引语（serif） |
| KaiTi（楷体） | Regular | glyf | editable | 短引语（18–24pt，1–2 行） |
| LiSu（隶书） | Regular | glyf | 无限制位 | 4–8 字国风题字（仅装饰） |

#### B. 中文候选（需处理/待验证）

| 字族 | 现状 | 处理 |
| --- | --- | --- |
| MiSans | CFF，editable | EOT 不能嵌 → `fontEmbed: off` 或转 TTF（**待验证**） |
| Noto Sans SC（OTF） | CFF，无限制位 | 嵌入跳过 → 同上 |
| Noto Sans SC（VF）/ Noto Serif SC（VF） | glyf，无限制位，可变字体 | **待验证**：实例化/子集/嵌入/渲染 |
| 阿里巴巴普惠体 | 本机未探测到 | **待验证**安装与授权 |
| 方正粗黑宋简体 | 本机未探测到 | **待验证**安装与授权 |

#### C. 拉丁/数字/代码

| 字族 | 字重 | 轮廓 | fsType | 建议角色 |
| --- | --- | --- | --- | --- |
| Times New Roman | Regular / Bold | glyf | editable | 学术/编辑数字、年份 |
| Georgia / Cambria | R/B/I | glyf | editable | 英文引语/编辑式标题（serif） |
| Bahnschrift | Regular（可变实例） | glyf | editable | 现代数据/KPI |
| Segoe UI | R/B/I | glyf | editable | 英文正文/双语注释 |
| Impact / Arial Black | Regular | glyf | editable | 英文强标题（仅短句） |
| Consolas | R/B/I | glyf | editable | 代码/参数/编号 |

### 3.3 角色规格（字族 / 字重 / 字号 / 字距 / 颜色）【修订 3】

**本方案样板使用的四族**：中文 微软雅黑（sans）+ 华文中宋（serif）；Latin Georgia（editorial）；数字 Times New Roman。以下为规则，`size` 为 960×540 等效 px。

| 角色 | 字族 | 字重 | 字号 | 字距 | 颜色 | 用法/限制 |
| --- | --- | --- | --- | --- | --- | --- |
| **标题 Title** | 华文中宋 | Regular（无 Bold） | 章节 30–32；封面 38–42 | +0.5–1.2pt（短标题 +1.2，长标题 +0.5） | `#1F2937`（深色底用 `#F8F1E3`） | 每页 1 个；≤20 字；不换行到 3 行 |
| **节号 Section No.** | Times New Roman | Bold | 16–18 | 0 | `#B45309` | 章节页左上；与标题同基线 |
| **正文 Body** | 微软雅黑 | Regular | 13–15 | 0 | `#1F2937` | 连续阅读；行高 1.6–1.7；≥13pt |
| **数据 Data** | Times New Roman | Bold | 40–56 | 0 | `#B45309`（主）/`#1F2937` | 每页最多 1 组大数字；单位用小字 |
| **数据标签 Data Label** | 微软雅黑 | Regular | 10.5–11 | 0 | `#6B7280` | 紧跟数字下方/右侧 |
| **引语 Quote（英文）** | Georgia | Italic | 16–18 | +0.2pt | `#1F2937` | 1–2 行；不与正文混排 |
| **引语注（中文）** | 华文中宋 | Regular | 10.5 | 0 | `#6B7280` | 跟在英文引语下，不引入第三中文字族 |
| **重点 Emphasis** | 微软雅黑 | Bold | 14–16 | +0.3pt | `#B45309` | 每页最多 1 处；只改字重/颜色，不加第三族 |
| **图注/来源 Caption** | 微软雅黑 | Regular | 9.5–10.5 | +0.2pt | `#6B7280` | 图表/图片下方；≤2 行；不抢主视觉 |
| **代码/参数 Mono** | Consolas | Regular | 11–12 | 0 | `#1F2937` | 仅代码/参数；不与中文正文混排 |

**颜色用法**：标题 ink；节号/强调/主数据 accent `#B45309`；正文 ink；引语 ink；引语注/图注 muted `#6B7280`；深色封面反白 `#F8F1E3`。
**字重**：只使用真实字重；华文中宋无 Bold → 用 Regular + 大字号 + 字距，不用伪粗；微软雅黑 Bold 真实存在。
**字距**：仅标题 +0.5–1.2、引语/图注 +0.2、强调 +0.3；正文/数据 0。

### 3.4 章节级差异与“每页可见”规则【修订 3】

1. **总量**：2 个中文字族（微软雅黑、华文中宋）+ 1 个 Latin 主字族（Georgia）+ 1 个数字字族（Times）；不引入第三中文字族。
2. **每页至少四角色**：标题（serif 30+）、正文（sans 13+）、数据（Times 40+）或图注（sans 9.5）、重点（sans Bold accent）；保证一页内看得出 30/13/40/9.5 的层级差。
3. **章节级差异**（不是随机换字体）：
   - 封面：标题华文中宋 40 + 节号 Times 18 + 副题微软雅黑 14 + 数据/图例 Times 12；
   - A 节（研究缘起/方法）：标题华文中宋 32、A1 数据 65.5%、A2 数据 328；A2 引语用 Georgia 16 + 华文中宋注；
   - B 节（调查设计）：标题华文中宋 32、数据 38、引语 Georgia 16、重点 accent；
   - 收束页：标题华文中宋 32、总结数据 Times 40、重点 accent；
   - **同节内标题字号/字距保持一致**；跨节只变字号档位（30/32/36）与字距（+0.5/+0.8/+1.2），不换字族。
4. **一致性**：同一角色跨页同族同字重；章节变化只允许字号/字距档位，不允许页与页随机跳族。
5. **中英配对**：中文 serif ↔ Georgia/Times；中文 sans ↔ 微软雅黑；数字用 Times；同一文本框尽量一种语言。
6. **可读性**：正文 ≥13pt；图注 ≥9.5pt；投屏对比度按 `ppt_check`。

### 3.5 可用性、授权与回退

1. **CJK 覆盖**：候选字族需 cmap 检查（fontkit `hasGlyphForCodePoint`）；覆盖不全只做局部装饰。
2. **字重**：只用真实字重；缺 bold 用同族 Medium/字号/颜色，不用伪粗。
3. **授权/嵌入**：fsType editable/installable 才可考虑嵌入；Restricted/BitmapOnly 禁止；CFF/OTTO 跳过（换 TTF 或 `fontEmbed: off`）。
4. **目标环境**：优先系统常见字体或 `assets/fonts/`；嵌入是兜底，不是许可豁免。
5. **回退链（角色级）**：标题 华文中宋→宋体→微软雅黑 Bold；正文 微软雅黑→等线→宋体；数据 Times→Bahnschrift→Segoe UI；引语 华文中宋→楷体→宋体；回退写入 `fontPlan.fallbacks[]` 并显示。
6. **禁止静默替换**：解析不到/不可嵌必须暴露 `missing` / `blocked` / `substituted`。

### 3.6 把“缺字/替换/实际渲染”纳入检查

1. **逐字符覆盖**：`deck_font_contract` 对每个文本元素抽字符集，逐字 cmap 检查；输出 `coverage: {checked, missing}`。
2. **替换映射**：渲染后从 PDF `/BaseFont` 或诊断提取实际字体，与 `fontPlan` 对比，输出 `substituted[]`；无法提取标 `unverified`。
3. **实际渲染**：postflight 增 `fontPlan` 一致性；`deck_font_contract` 提供 `renderProbe`；PowerPoint/WPS 用样张人工/COM 复核。

> **样板实测（2026-12-07）**：`verify-fonts.cjs` 扫描 5 页、126 个 shape、80 个 run、1138 个字符：**缺字 0、planned → actual 替换 0**；PDF `/BaseFont` 四族精确（STZhongsong / MicrosoftYaHei / TimesNewRoman / Georgia-Italic），无 fallback；负向对照 U+1F600 被检出。工具级（`deck_font_contract` 逐字符）仍是 P1，不得把样板脚本当插件已实现。

---

## 四、插件落地方式

### 4.1 数据/配置/模板改动

| 层 | 改动 | 说明 |
| --- | --- | --- |
| PPTD schema | `Page.motionRecipe?: 'wheel-nav' \| 'progress'` + `MotionSpec`（sections/activeSection/exposure 或 StageCursor） | 让配方可校验 |
| PPTD schema / 工具 | 新增 `update_deck` op（`export.transitionMs` / `fontPlan` / `stageCursor` 等 deck 级字段） | 当前 `ppt_edit` 无 deck 级更新入口且生成方言禁止 `Page.transition`；样板只能直改 `deck.pptd` |
| PPTD schema | `Animation.repeat?: never`；媒体 `loop` 不动 | 保持形状动画不循环 |
| PPTD schema | `theme.fontRoles`：title/body/data/quote/emphasis/caption，每项 `{ latin, ea, weight, size, spacing, color, fallback[] }` | 角色化字体 |
| PPTD schema | `deck.fontPlan`：章节→角色→字族/字重/字号/字距；`fallbacks[]` | 章节级差异 |
| PPTD schema | `deck.stageCursor?: { n, m, section }` 或页级引用 | 进度条单一源 |
| ExportConfig | `motionProfile` / `motionBudgetMs` / `wheelNav` / `progressStyle` | 预算与预设 |
| 字体目录 | 新 `src/core/fonts/catalog.ts` | 结构化候选库 |
| 模板 | theme.yml 增补 `fontRoles`（6 角色） | 现有只有 4 角色 |
| 配置 | 插件设置增加 `motionDefaultProfile`、`fontCatalogPath` | 当前 `Config.listConfigs` absent |

### 4.2 生成规则与提示词

| 能力 | 生成规则 | 提示词 |
| --- | --- | --- |
| 轮盘导航 | `buildWheelNavRecipe()`：四环形扇段同 bounds、rot 公式、遮罩孔/指针/active；校验轴心 | SKILL 增“首屏全盘/章节左移/同节不动/切节只改 rot/指针固定”；playbook 增分镜 |
| 进度条 | `buildProgressRecipe(cursor)`：label/percent/fill 同源；禁止独立字面量 | SKILL 增“N/M 派生三值；禁止各自写死” |
| 字体角色 | `resolveContent` 按 `fontRoles[role]` 选族/字重/字号/字距/色；回退 | typography 增角色规格表、章节档位、回退链 |
| 降级 | 构建前检查 `motionProfile` 与目标格式；不支持落静态并 warning | SKILL 增降级阶梯与话术 |
| 预算 | `motionBudgetMs` 统计每页 duration 总和 | SKILL 增预算规则 |

### 4.3 检查流程改动

| 检查 | 现状 | 新增 |
| --- | --- | --- |
| `deck_motion_audit` | 共享/byObject/重复入场/timing | `wheel`：四扇区同 bounds/rot、rot 公式、指针 rot 不变、目标页无轮盘入场；`progress`：标签/百分比/宽度同源；预算/循环 |
| `ppt_check` | overflow/bounds/overlap/contrast/structure | `motion`（预算/重复/假进度/一致性）；`font`（角色缺失、覆盖不足、替换未声明） |
| `deck_font_contract` | 逐字面用量/来源/许可/嵌入 | 角色覆盖、逐字符 cmap、`renderProbe`、`fallbacks[]` |
| `ppt_export` postflight | ZIP/字体槽位 | `fontPlan` 一致性、进度 cursor 一致性、recipe 清单、降级声明 |
| 真实放映 | 无 | P2：PowerPoint COM MP4/抽帧；WPS 样张（待验证） |

### 4.4 实施优先级

| 优先级 | 内容 | 依赖 | 产出/验收 |
| --- | --- | --- | --- |
| **P0** | 字体 catalog + `fontRoles`（6 角色含规格）；`deck_font_contract` 角色/覆盖/替换；**进度单一源与一致性校验**；`deck_motion_audit` 循环禁用/recipe 声明；**新增 `update_deck` op（export.transitionMs）**；SKILL/typography 更新 | resolver/contract/audit | 单测 + 样例；角色表；无未声明替换；进度不一致能报 |
| **P1** | **轮盘导航配方**（四环形扇段同 bounds/rot 公式/视窗/指针）；Morph 旋转审计（轴心/角度）；`motionProfile`/`motionBudgetMs`；降级落地 | P0 schema/审计 | 轮盘样张；OOXML 轴心/角度断言；PowerPoint MP4 已验证（样板） |
| **P2** | 章节级 `fontPlan`；`renderProbe`；WPS 兼容样张；PowerPoint 播片抽帧自动化 | P1 | 真实 PPTX + 播放证据 |
| **P3（研究）** | 3D 模型样张；粒子/片头视频；媒体动效（视频/音频播放控制） | 另行立项 | 可行性样张 |

> 本次只修订方案 + 新样板，不改当前答辩稿；P0/P1 的代码改造下一次迭代开工。

---

## 五、验收标准

### 5.1 轮盘与进度条【修订 4】

**轮盘**
- [ ] 首屏完整展示 A/B/C/D 四扇区与图例；轮盘居中。
- [ ] 章节页轮盘放大并左移；左侧视窗露出当前节**以及相邻节各一部分**；同一节连续 ≥2 页，轮盘 bounds/rotation 不变。
- [ ] 切节时四个 `wheel-sector-*` 的 `rot` 同时变（N=4：A=0、B=270、C=180、D=90；N=2–6 按 `-360×i/N` 计算）；指针 `wheel-pointer` 的 off/ext/rot 跨页不变。
- [ ] 四扇区 `a:off`/`a:ext` 完全相同 → 轴心 = 共同包围盒中心；`rot` 相同；从 OOXML 能算出中心坐标与角度（附计算）。
- [ ] 目标页无轮盘入场动画；Morph byObject 存在。
- [ ] 静态页/PDF 显示目标角度（不是旋转前状态）；不支持旋转时如实说明。
- [ ] 轮盘不是装饰/抽签；一册一次；不同页转。

**进度条**
- [ ] 页面标签 `阶段 N / M`、百分比、填充宽度三者由同一 `StageCursor` 派生；`fill/track = N/M`（误差 ≤1px）。
- [ ] 同节多页 N 不变；跨节 N+1；单调不减。
- [ ] 目标页不写进度条入场；Morph 插值；PDF 静态正确。
- [ ] 不存在“阶段 2 但 3/4”的标签/比例错位（新检查能复现并阻断）。

> **样板状态（2026-12-08）**：视窗露出当前+相邻扇区 **已验证**（第 2/4 页、帧 6.0/12.8）；A→B 整轮旋转/轴心/指针 **已验证**；封面→A 遮罩淡入导致轮盘短时全显 **未解决（P1）**；转场 1700ms `p14:dur` **已验证**；WPS **不可验证**（本机未安装），静态目标角度降级。

### 5.2 字体【修订 4】

- [ ] 每页至少四角色（标题/正文/数据或图注/重点），层级差可见（30+/13/40+/9.5）。
- [ ] 六角色均按 3.3 的字族/字重/字号/字距/颜色使用；标题、引语、图注、数据分工明确。
- [ ] 章节级差异按 3.4 档位（30/32/36、字距 +0.5/+0.8/+1.2），不是随机换字体。
- [ ] 2 中文字族 + 1 Latin + 1 数字；字重真实；无伪粗/伪斜。
- [ ] `deck_font_contract` 报字面来源/fsType/轮廓/可嵌入；缺字/替换/不可嵌有记录（逐字符/actual 映射在未实现前标 `unverified`）。
- [ ] 目视：每页翻过去能感到层级变化，而不是“只有一页在演示字体”。

> **样板状态（2026-12-07）**：4 族/7 面全可嵌 **已验证**；逐字符 1110 字符缺字 0、planned→actual 替换 0、PDF 四族精确 **已验证（样板脚本）**；工具级逐字符仍 P1。

### 5.3 检查与交付口径

- [ ] `deck_motion_audit` 输出 wheel/progress 断言与 violations；`ppt_check` 增 motion/font 检查；postflight 含 fontPlan/cursor 一致性。
- [ ] 真实 PPTX 解包能核对：四扇区同 bounds/同 rot、指针不动、进度条 cx 与标签一致。
- [ ] 不接受：只列效果名/字体清单、未验证写“已支持”、改当前答辩稿冒充本次范围。

---

## 六、本次核查方法与证据

- 代码/文档核对：`src/core/pptd/schema.ts`（95 动画 token、42 转场、`Animation`、`ElementBase.rotation`、`DEFAULT_EXPORT`）、`src/core/engine/officekit.ts`（`setShapeAnimation`/`setShapeRotation` 映射）、`src/core/deckcraft/motion-audit.ts`、`resolver.ts`/`fsType.ts`/`embed-pipeline.ts`/`fontLicense.ts`/`measure.ts`、`deck-font-contract.ts`、`SKILL.md`、`continuity-playbook.md`、`typography.md`、`theme.yml`。
- 本机字体：`node .artifacts/tmp/font-probe2.cjs`（fontkit 逐 face：family/subfamily/outline/fsType/“中”字覆盖）。
- 当前答辩稿只读检查（不修改）：`ppt_check` pass、`deck_motion_audit` pass——证明现有链路可用，复合能力仍需新增。

> **修订样例**：见 `D:\Projects\deckcraft-wheel-nav-viewport` 与 `样板说明.md`；该样板按本版 2.2/2.3/3.3/3.4 生成，并用 OOXML 解包核对轴心、角度、进度一致性、转场 1700ms 与字体角色；`animation/transition.mp4` + `animation/frames/` 提供 A→B 旋转帧。
