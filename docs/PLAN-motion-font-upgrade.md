# DeckCraft Studio 动效与字体升级方案

> 版本：2026-12-07 · 范围：DeckCraft Studio 插件（`D:\Projects\deck-craft-studio`）
> 本文是**插件改造方案**，不修改、不重新导出当前答辩稿（`deckcraft-elderly-roadshow/deck-v2` 与 `export/` 保持原样）。
> 文中“已具备/未实现/待验证”均来自本机代码与运行结果核对；未验证的能力不写成已完成。

---

## 一、现状诊断

### 1.1 已核对的能力（有代码或运行证据）

#### A. 动效生成

| 能力 | 位置 | 核对到的事实 |
| --- | --- | --- |
| 动画词表 | `src/core/pptd/schema.ts`（`ANIMATION_ENTRANCE` / `ANIMATION_EMPHASIS` / `ANIMATION_EXIT`） | 35 个入场 + 24 个强调 + 36 个退场，共 95 个 token；含 `wheelIn`（轮盘式入场，`spokes` 1/2/3/4/8）、`spin`（旋转强调，支持 `spinDirection` 与 `spinDegrees`）、`growShrink`（支持 `scaleDirection`/`scalePercent`）、`wipeIn`（支持方向） |
| 动画参数 | 同上 `Animation` 接口 | 支持 `trigger`（onClick/withPrevious/afterPrevious）、`durationMs`、`delayMs`、`build`（asOneObject/allAtOnce/byParagraph）、方向/ spokes / spinDegrees / scalePercent 等；**没有 `repeat` / `repeatCount` / `autoReverse`** |
| 引擎写入 | `src/core/engine/officekit.ts`（约 2080 行起） | 将上述字段映射到 `setShapeAnimation`；统计 `animationsWritten` / `animationsSkipped`；**未写循环/重复**（库的 `loop` 只用于媒体播放，不用于形状动画） |
| 转场 | `officekit.ts` `applyTransition` / `setSlideTransition`；`ExportConfig.transition` | 支持 42 个转场 token；默认 `morph`，`transitionMs` 可调；`morphOption` 可写 `byObject` |
| 连续动效审计 | `src/core/deckcraft/motion-audit.ts`、`src/tools/deck-motion-audit.ts` | 检查相邻页共享 `elementId`、`p159:morph option="byObject"`、目标页重复入场、`p:timing` 是否存在；**只证明 OOXML 结构，不证明实际播放**（工具自己返回 limitations） |
| 技能规则 | `skills/ppt-maker/SKILL.md`、`reference/deckcraft/continuity-playbook.md` | 提示词层已有规则：相邻页复用 elementId、目标页连续对象禁止入场、单页 build ≤3s、单项 250–500ms、错峰 60–150ms、Morph 1200–1800ms、每页少量 build、不写自抵消序列 |

#### B. 字体选择与嵌入

| 能力 | 位置 | 核对到的事实 |
| --- | --- | --- |
| 字体解析 | `src/core/fonts/resolver.ts` | 优先级：工程 `assets/fonts/` → 系统已装 → 失败给替代；支持 TTF/TTC/OTF/OTC、TTC face、slot（regular/bold/italic/boldItalic）；`ALTERNATIVES` 只有约 20 条**族名级**替代，不含角色语义 |
| 许可判定 | `src/core/fonts/fsType.ts` | 按 OS/2 fsType 位判定 Restricted / Preview&Print / Editable / NoSubset / BitmapOnly；`licenseOf` 输出标签 |
| 字体嵌入 | `src/core/fonts/embed-pipeline.ts`、`embed.ts`、`eot.ts`、`subset.ts` | `subset` / `full` / `off` 三档；EOT 封装；**只封装 glyf 轮廓的 TTF，CFF/OTTO 跳过并告警**；已嵌槽位幂等跳过；subset 审计有 before/after 字节 |
| 许可预检 | `src/core/review/fontLicense.ts` | 逐 typeface 收集用量并给 issue；缺字体给 `ALTERNATIVES` 建议；CFF 在嵌入模式下降为 warning |
| 真实字形量测 | `src/core/review/measure.ts` | 把实际字体注册进 fontkit 量测；缺字重/缺字形进 `approximated`，作为 warning |
| 字体契约工具 | `src/tools/deck-font-contract.ts`、`src/core/fonts/contract.ts` | 逐字面（family × slot）报用量页码、来源（工程/系统/无）、outline（glyf/CFF）、fsType 标签、可嵌入性与替代建议；只读 |
| 技能/模板字体规则 | `reference/deckcraft/typography.md`、`reference/fonts.md`、各 `design_system/*/*/theme.yml` | 有“最多 2 个中文字族 + 1 个 Latin + 1 个数字/代码”的规则、场景搭配 A–H、候选字族清单；theme 的 `textStyles` 只有 `title` / `display` / `body` / `caption` 四个角色（+ table 默认），**没有 data / quote / emphasis 角色，也没有章节级字体分配** |

#### C. 导出检查

| 检查 | 位置/工具 | 核对到的事实 |
| --- | --- | --- |
| 规则质检 | `src/core/review/index.ts`、`ppt_check` | 类别：`text-overflow` / `out-of-canvas` / `overlap` / `contrast` / `structure` / `ai-visual`；`blocker` 阻断导出 |
| 字体预检 | `review/fontLicense.ts` + `deck_font_contract` | 缺字体、许可、CFF、缺字重都有提示；契约工具输出逐字面决策 |
| 缺字体诊断 | `export-pipeline.ts` `checkProject` | 渲染时把 LibreOffice `missingFonts` 转成 warning；渲染失败不再静默（0x507 自动回退并写 warning） |
| 导出回读 | `release.ts` `postflight` | 成品 ZIP 重新解析，14 页 0 错误才落盘；SHA-256 落账 |
| 动效审计 | `deck_motion_audit` | 结构审计通过/不通过；不支持真实播放验证 |

#### D. 本机字体核查（`fontkit` 实测，2026-12-07）

对 `C:\Windows\Fonts` 与用户字体目录做了逐 face 探测（family / subfamily / outline / fsType 标志 / 是否含“中”字）。摘录：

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
| Noto Sans SC（VF） | Regular | glyf | 无限制位（installable） | 是 |
| Noto Serif SC（VF） | Regular | glyf | 无限制位（installable） | 是 |
| Times New Roman | Regular / Bold | glyf | editable | 否 |
| Georgia / Cambria | Regular/Bold/Italic | glyf | editable | 否 |
| Bahnschrift / Segoe UI | Regular（及 Bold 等） | glyf | editable | 否 |
| Impact / Arial Black | Regular | glyf | editable | 否 |
| Consolas | Regular/Bold/Italic | glyf | editable | 否 |

`阿里巴巴普惠体`、`方正粗黑宋简体` 在本机字体目录**未探测到**（typography 文档提到过，但需重新核对安装与授权）→ **待验证**。

### 1.2 真实缺口（不要当成已实现）

| 缺口 | 现状 | 影响 |
| --- | --- | --- |
| **轮盘动画** | 只有 `wheelIn`（入场）与 `spin`（旋转）两个**原子**，没有“轮盘”复合能力；没有“按目标扇区停靠”的生成规则/检查 | 模型可能用 `wheelIn` 误当轮盘，或随意旋转，落点不可控 |
| **进度条动画** | 没有进度条元素/配方；可用 `wipeIn`（揭示）或跨页 Morph 宽度变化近似，但没有统一规则 | 容易做成装饰条或假进度；状态不连续 |
| **循环/重复播放** | PPTD `Animation` 无 `repeat`；引擎不写 `repeatCount`；库的 `loop` 仅媒体 | “循环轮盘/呼吸进度条”这类需求**原生做不到**，必须降级或改用视频 |
| **动画级检查** | `deck_motion_audit` 只查共享 ID / byObject / 重复入场 / timing 存在，不查参数是否合理、顺序、落点、时长预算 | 无法保证“叙事连贯”而不只是“有动画” |
| **字体角色引擎** | theme 只有 title/display/body/caption；没有 data/quote/emphasis，也没有按章节/页功能的分配 | 全篇容易同一字体；改字体靠模型自觉，不可验证 |
| **候选字体库** | 只有 `typography.md` 的文档清单 + `ALTERNATIVES` 的族名替代；没有结构化 catalog（语言、字重、许可、轮廓、可嵌入、缺字回退） | 模型选字体靠记忆，容易选到未安装/不可嵌/缺中文的字体 |
| **替换与缺字检查** | `missingFonts` 只给族名；没有“实际渲染用了哪个替代字体”的映射；没有逐字符 cmap 覆盖检查 | 字体缺字/被替换可能不报，直到现场 |
| **真实放映** | 没有 PowerPoint 播片/抽帧自动验证；`deck_motion_audit` 的 limitations 已声明 | 结构通过 ≠ 播放正确 |
| **3D/粒子** | PowerPoint 原生 3D 模型可做（glb/gltf），粒子无原生 OOXML；本插件未实现 | 不要在本期承诺；只能做样张/视频 |

### 1.3 诊断结论（一句话）

**提示词和规则层不弱，缺的是“可执行的配方 + 可验证的检查 + 结构化的字体角色系统”。** 当前能力足以做“淡入/位移/缩放/Morph”的克制动效与“按字面检查”的字体预检；但轮盘、进度条、循环、角色字体分配、替换/缺字检查都需要新增，且必须把“做不到”显式降级。

---

## 二、动效升级方案

### 2.1 设计原则（先定叙事，再定效果）

1. **动效服务叙事**：每个动效必须回答“它帮观众理解了什么关系（顺序/因果/选择/进度）”；回答不了就不加。
2. **一页一主角**：同一页最多一个“主运动”（轮盘旋转 / 进度推进 / 主图位移），其余是低幅度 build。
3. **连续优先**：优先用共享元素 + Morph 表达“同一对象在推进”；页内 build 只负责“新信息出现”。
4. **可编辑优先**：轮盘、进度条都用形状 + 文字构成，不用整页贴图；降级时也保留可编辑形状。
5. **不循环、不抢戏**：形状动画默认一次性；背景/装饰不循环；同页不重复播放同一强调。
6. **诚实降级**：目标格式/播放器不支持时，输出静态状态或两页预置状态，并在结果里写清楚。

### 2.2 能力 A：轮盘动画（Wheel / Roulette）

**用途（只在有“选择/分配/抽取”语义时使用）**

- 适用：多方案选择、资源/预算分配、评审维度权重、抽签/随机分组、优先级排序。
- 不适用：纯装饰旋转、正文页角落图标、没有“落点”的转圈。
- 一册最多 1 次；放在决策页/章节转折页，不放数据页。

**构成元素（全部可编辑）**

| 元素 | 形式 | 作用 |
| --- | --- | --- |
| `wheel-base` | 一个 group，包含 6–8 个扇区 shape（每个扇区一个 `custom` 或 `wedge` 形状，填充不同但同族色） | 轮盘本体 |
| `wheel-label-*` | 每个扇区一个文本（短词 2–4 字） | 扇区语义 |
| `wheel-pointer` | 小三角/箭形 shape，固定在顶部 | 指示落点 |
| `wheel-result` | 结果徽章（shape + text） | 落点结论 |
| `wheel-caption` | 一句解释（“本轮优先补设备试用”） | 叙事落点 |

**触发与播放顺序**

1. 进入本页前，轮盘整体作为**共享元素**从上一页的“候选集合” Morph 过来（上一页同名 `wheel-base`，只改 bounds/透明度）。
2. 本页**不再给 `wheel-base` 写入场动画**（否则会先隐藏再淡入，破坏 Morph）。
3. 讲解者点击一次：`spin` 作用在 `wheel-base`，`trigger: onClick`；`spinDirection: clockwise`；`spinDegrees = 360 × turns + targetAngle`（`turns` 取 1–2，`targetAngle` 由扇区数与目标下标算出）。
4. 旋转结束：目标扇区 `fillColor` 强调（`afterPrevious`，300–500ms），其余扇区降到 60% 透明度（`transparency` 强调，或直接静态弱化）。
5. `wheel-result` `zoomIn`（afterPrevious，250–350ms）；`wheel-caption` `fadeIn`（afterPrevious，250ms）。
6. 全部只播放一次，不循环；下一动作由讲解者点击触发。

**状态延续**

- `wheel-base`、选中扇区、`wheel-result` 在下一页继续用**同一 elementId**；下一页只把结果徽章移到结论区，不重新入场。
- 若下一页是“执行计划”，把选中扇区的标签作为共享 chip 带过去（Morph 位移），让观众看到“选择 → 落地”的连续。

**参数如何按内容确定**

| 参数 | 取值规则 |
| --- | --- |
| `spinDegrees` | 由“扇区数 N、目标下标 i、圈数 turns”计算：`targetAngle = 360 × (N - i) / N + 180 / N`（让指针落在扇区中心）；总角度 `360×turns + targetAngle`；**必须写死，不能随机** |
| `durationMs` | 900–1400ms；选项越多/越重要取长；不超过 1500ms（答辩节奏） |
| 缓动 | 使用 PowerPoint 预设（默认减速）；PPTd 不暴露自定义 cubic-bezier，**不要承诺自定义曲线** |
| 圈数 | 1–2 圈；>2 圈会显得拖沓；不允许无限旋转 |
| 循环 | **不支持**（schema 无 repeat）；不要写“循环轮盘” |
| 强调时长 | 选中扇区 300–500ms；结果徽章 250–350ms |

**与转场/共享元素的配合**

- Morph 负责“候选集合 → 轮盘 → 结论”的空间连续；轮盘页的 `wheel-base` 不写入场。
- 转场用 `morph`，`transitionMs` 1200–1800；轮盘页不要用 `auto` 轮换（会把 Morph 换掉）。
- 目标页若有 `wheel-result` 共享元素，也不写入场。

**降级阶梯（必须实现并如实报告）**

| 目标环境 | 行为 |
| --- | --- |
| PowerPoint（桌面/365） | 原生 `spin` + `spinDegrees` 可播放；`p:timing` 结构由 `deck_motion_audit` 验证 |
| WPS / 其他 OOXML 播放器 | `spin` 支持情况**待验证**；若播放器忽略 `spinDegrees` 或只转固定角度，改为“两页预置角度 + Morph”（前一页角度 A、后一页角度 B）或“静态高亮 + 结果徽章” |
| LibreOffice 预览/PDF | 不保证形状 emphasis 播放；预览只呈现最终静态状态；导出 PDF 不承诺动画 |
| 完全不支持动画 | 静态轮盘 + 目标扇区高亮 + 结果徽章；在交付说明里写“本页动画为静态高亮” |

**使用边界（反模式）**

- 不要用它做“装饰性转圈”或“加载中”；
- 不要在同一页叠两个轮盘；
- 不要让轮盘遮挡正文/表格；
- 不要在 1 分钟内重复播放；
- 落点必须与后文结论一致（不能转完停 A、正文讲 B）。

**落地映射**

- **生成规则**：新增 `motion-recipe: "wheel"`（引擎/助手侧组合函数，生成上述元素与动画序列）；`deck_motion_audit` 增加断言：每页最多一个 `spin`、`spinDegrees` 存在且目标扇区匹配、`wheel-base` 在相邻页无入场、`wheel-result` 在 spin 之后。
- **提示词**：`SKILL.md` 增加“何时用轮盘 / 何时不用 / 参数公式 / 降级说法”；`continuity-playbook.md` 增加轮盘分镜示例。
- **配置**：`ExportConfig` 增加 `motionProfile`（`strict | balanced | off`）与 `motionBudgetMs`（页内 build 上限）；默认 `balanced`。
- **检查**：`deck_motion_audit` 输出 `recipes[]`（wheel/progress）与 `violations[]`；`ppt_check` 增加 `motion` warning 类别（非阻断）。

### 2.3 能力 B：进度条动画（Progress Bar）

**用途**

- 适用：多步骤流程、章节进度、调研执行进度、项目里程碑、答辩结构导航。
- 不适用：纯装饰底线、与内容无关的“加载条”、假进度（未完成却显示 80%）。

**构成元素**

| 元素 | 形式 | 作用 |
| --- | --- | --- |
| `progress-track` | 细长 rect（可共享） | 轨道 |
| `progress-fill` | rect，宽度 = 当前进度 | 实际进度 |
| `progress-label` | 当前步骤文字（“2 / 5 · 现场观察”） | 语义 |
| `progress-ticks` | 3–5 个节点圆点/短线 | 阶段刻度 |

**触发与播放顺序（页内推进）**

1. 进入本页：`progress-track` / `progress-fill` 从上一页同名元素 Morph 过来（宽度可变化），不写入场。
2. 本页推进：`progress-fill` 用 `wipeIn(direction: right)` 揭示到新宽度（400–600ms）——这读作“进度向前”。
3. 新步骤标签 `fadeIn`（afterPrevious，250ms）；刻度点 `fadeIn` 依次 80ms 错峰。
4. 不循环；不自动播放（除非现场自动演示，且 `trigger: afterPrevious` 可控）。

**跨页状态延续**

- 同一 `progress-fill` / `progress-track` / `progress-label` 跨章节复用；每页只改 `bounds.width` 与 label 文本；
- 下一页**禁止**给 `progress-fill` 写入场；Morph 会把宽度变化插值为连续增长（这是最可靠的“状态延续”）；
- 进度只增不减；换章节可新建一个 `progress-*`（新 id），旧条保留为已完成状态。

**参数如何确定**

| 参数 | 规则 |
| --- | --- |
| 页内揭示时长 | 400–600ms；步骤多时取短 |
| 跨页 Morph | 1200–1800ms；与 deck 级 `transitionMs` 一致 |
| 进度值 | 由真实步骤计算（completed / total），不得随意取整造假 |
| 步进 | 单调递增；每页最多推进 1–2 步 |
| 循环 | 不支持；不要做“来回扫动”的假进度 |
| 缓动 | 预设即可 |

**与转场/共享元素配合**

- 进度条是“跨页共享元素”的最佳示例：`progress-fill` 在 P2/P4/P6 逐页变宽，Morph 自动插值；
- 与章节色条/页脚共享元素一起用，形成“同一根导航轴”；
- 目标页不再加 build，新增的只有该页内容。

**降级阶梯**

| 环境 | 行为 |
| --- | --- |
| PowerPoint | `wipeIn` + Morph 宽度都支持；`deck_motion_audit` 验证结构 |
| 不支持 Morph 的播放器 | 用 `fadeIn` 到新宽度（无插值），或直接静态显示；在说明里写“无宽度过渡” |
| PDF/打印 | 静态最终宽度；不承诺动画 |
| 完全不支持 | 静态进度条 + 文本“2/5”；不伪造动画 |

**使用边界**

- 每页最多一条进度条；
- 不要与正文 build 抢注意力：进度条动画先于正文，或与正文同页只动一次；
- 不要做“无限循环扫光”；
- 进度条不能替代页码/章节标题的语义；它只是辅助。

**落地映射**

- **生成规则**：新增 `motion-recipe: "progress"`；引擎组合 `track/fill/label/ticks`；校验宽度单调、共享 id、目标页无入场。
- **提示词**：SKILL 增加“进度条只表达真实步骤”“跨页共享 id + 宽度变化”的写法与反例。
- **配置**：`motionProfile` / `motionBudgetMs` 同上；增加 `progress` 预设（细/粗、是否带刻度）。
- **检查**：`deck_motion_audit` 输出 `progress[]`（page、value、delta）并断言单调；`ppt_check` 增加“假进度/反复扫动”warning。

### 2.4 与连续转场、共享元素的统一规则

1. **命名**：共享元素统一 `wheel-*` / `progress-*` / `rail-*` / `title` / `folio`；跨页只改 `bounds` / 内容，不改 id。
2. **目标页禁入场**：任何在上一页存在的共享元素，目标页不得写 `fadeIn` / `riseUpIn` / `wipeIn`。
3. **预算**：单页 build 总时长 ≤3s（默认），`motionBudgetMs` 可配；主运动 + 辅助错峰 60–150ms。
4. **顺序**：先 Morph 到位，再页内 build；不要把“入场”和“Morph”同时用于同一对象。
5. **冲突**：同页既有轮盘又有进度条时，只能二选一作为主运动；另一个静态或删掉。
6. **可编辑**：所有轮盘扇区、进度条填充必须保持 shape/text，不用图片替代；降级时也保持。

### 2.5 降级矩阵（统一口径）

| 能力 | PowerPoint 桌面/365 | WPS | LibreOffice 预览/PDF | 完全不支持时 |
| --- | --- | --- | --- | --- |
| Morph / byObject | 支持 | 多数支持（待验证） | 不播放，仅静态 | 静态页 + 说明 |
| 共享元素位移/缩放 | 支持 | 待验证 | 静态 | 静态 |
| `wipeIn` 进度揭示 | 支持 | 待验证 | 静态最终态 | 静态进度条 + 文本 |
| `spin` + `spinDegrees` 轮盘 | 支持 | 待验证 | 静态最终态 | 两页预置角度 / 静态高亮 |
| 循环/重复 | **不支持**（schema 无 repeat） | 不支持 | — | 不做循环；需要循环只能用视频（另立项） |
| 3D 模型 / 粒子 | 3D 原生；粒子无原生 | 待验证 | 静态 | 不做/视频素材 |

> **待验证**：WPS 对 `spinDegrees`、`wipeIn`、`p159:morph` 的实际支持；LibreOffice 对形状 emphasis 的播放。方案落地前用真实文件在 PowerPoint/WPS 各做一次样张再定默认降级路径。

---

## 三、字体升级方案

### 3.1 现状

- 已有：字体解析（工程 assets/fonts → 系统）、fsType 许可、EOT/子集嵌入、CFF 跳过、缺字体提示、字形量测、`deck_font_contract` 逐字面报告。
- 不足：
  1. 没有**结构化的字体目录**（语言/角色/字重/许可/轮廓/可嵌入/缺字回退）；
  2. theme 只有 title/display/body/caption 四个角色，没有 data/quote/emphasis；
  3. 没有按章节/页功能的分配规则，模型容易全篇一个字体；
  4. `ALTERNATIVES` 只有族名级替代，没有角色级回退；
  5. 检查只报“缺字体”，不报“实际用了哪个替代字体”“是否缺字”。

### 3.2 候选字体库（分层，按本机实测）

> 说明：`fsType editable` = 允许可编辑嵌入；`无限制位` = fsType 0（installable，仍以最终授权为准）；`CFF` 字体在当前 EOT 链路会被跳过嵌入。**系统已安装 ≠ 允许随文件分发，公开前需再核授权。**

#### A. 中文正文/标题（CJK 覆盖已验证）

| 字族 | 可用字重 | 轮廓 | fsType | 建议角色 |
| --- | --- | --- | --- | --- |
| Microsoft YaHei（微软雅黑） | Regular / Bold | glyf | editable | 正文、界面标签、数据页标题（最稳） |
| DengXian（等线） | Regular / Bold | glyf | editable | 正文替代、轻量标题 |
| SimHei（黑体） | Regular | glyf | editable | 强标题（单字重，需配合字号/字距） |
| SimSun（宋体） | Regular | glyf | editable | 长文正文（阅读型）、公文感 |
| STZhongsong（华文中宋） | Regular | glyf | editable | 封面/章节/关键句（serif 编辑感） |
| KaiTi（楷体） | Regular | glyf | editable | 短引语（18–24pt，1–2 行） |
| LiSu（隶书） | Regular | glyf | 无限制位 | 4–8 字国风题字（仅装饰） |

#### B. 中文候选（需处理/待验证）

| 字族 | 现状 | 处理 |
| --- | --- | --- |
| MiSans | CFF，editable | 字形现代；当前 EOT 不能嵌 → 用 `fontEmbed: off` 或转 TTF（外部转换，**待验证**） |
| Noto Sans SC（OTF） | CFF，无限制位 | 可读性好；嵌入会跳过 → 同上 |
| Noto Sans SC（VF）/ Noto Serif SC（VF） | glyf，无限制位，**可变字体** | **待验证**：fontkit/子集/LibreOffice/PowerPoint 对 VF 的实例化与嵌入；验证前不当默认 |
| 阿里巴巴普惠体 | 本机未探测到 | **待验证**安装与授权；不得假设可用 |
| 方正粗黑宋简体 | 本机未探测到（文档提到） | **待验证**安装与授权 |

#### C. 拉丁/数字/代码（均含 0–9，不含中文）

| 字族 | 字重 | 轮廓 | fsType | 建议角色 |
| --- | --- | --- | --- | --- |
| Times New Roman | Regular / Bold | glyf | editable | 编辑/学术数字、年份、引文 |
| Georgia / Cambria | R/B/I | glyf | editable | 英文引语/编辑式标题（serif） |
| Bahnschrift | Regular（可变实例） | glyf | editable | 数据/KPI 数字（现代） |
| Segoe UI | R/B/I | glyf | editable | 英文正文/双语注释 |
| Impact / Arial Black | Regular | glyf | editable | 英文强标题（仅短句） |
| Consolas | R/B/I | glyf | editable | 代码/参数/编号 |

### 3.3 角色与选择依据

| 角色 | 选择依据 | 首选（本机） | 备选/回退 | 限制 |
| --- | --- | --- | --- | --- |
| **标题 Title** | 页面主张；需在 3 米外识别；字数 ≤20 | 微软雅黑 Bold；学术/编辑类可用华文中宋 Regular（大字号） | 等线 Bold / 黑体 | 不用楷体/隶书做长标题 |
| **正文 Body** | 连续阅读；小字号；信息密度 | 微软雅黑 Regular | 等线 / 宋体（阅读型） | ≥14pt；不用书法体 |
| **数据 Data** | 数字/百分比/KPI；需要等宽感与对齐 | Times New Roman Bold（学术）/ Bahnschrift（现代） | Segoe UI Semibold | 数字与单位同族；不用花体 |
| **引语 Quote** | 1–2 行、情感/人文；需要温度 | 华文中宋 Regular / 楷体（18–24pt） | 宋体 | 楷体只做短引语，不做正文 |
| **重点 Emphasis** | 同一角色内的层级强调；只改字重/颜色 | 同族 Bold（微软雅黑 Bold / 宋体 Bold） | 字号 + 颜色 | 不用第三种字族来“强调” |
| **注释/来源 Caption** | 小字、低对比；不抢主视觉 | 微软雅黑 Regular 9–11pt | 等线 | 不用 serif 小字密集排版 |
| **代码/参数 Mono** | 代码、命令、编号 | Consolas | — | 不与中文正文混排 |

### 3.4 搭配与分配规则（解决“通篇同一字体”）

1. **总量上限**：一套 deck 最多 **2 个中文字族 + 1 个 Latin 主字族 + 1 个数字/代码字族**；超出即违规。
2. **角色矩阵**：每页至少区分“标题 / 正文 / 数据或注释”三层；同一页不超过 3 个字体族。
3. **章节变化**：按章节功能分配，不是随机轮换——
   - 封面/章节页：serif 标题（华文中宋） + sans 正文（微软雅黑）；
   - 方法与数据页：sans 标题 + sans 正文 + 数字字体（Times/Bahnschrift）；
   - 引语/人文页：serif 引语（华文中宋/楷体） + sans 正文；
   - 结论/行动页：sans 标题 + sans 正文 + 数字强调。
4. **字重变化**：同族内用 Regular/Medium/Bold 三档；标题 Bold、正文 Regular、注释 Regular（可降 80% 透明度）；不用伪粗/伪斜。
5. **一致性**：同一角色跨页保持同族同字重；只允许“章节级”变化（如第 1 章 serif 标题、第 2 章 sans 标题），不允许页与页随机跳。
6. **中英配对**：中文 serif ↔ 英文 serif（Georgia/Cambria/Times）；中文 sans ↔ 英文 sans（Segoe UI/Arial）；数字用独立 data 字族；同一文本框尽量只放一种语言（混排需分别设 run 字体）。
7. **可读性优先**：投屏正文 ≥14pt，注释 ≥9pt；不为了“多样”把正文换成 serif 小字。

### 3.5 可用性、授权与回退

1. **CJK 覆盖**：每个候选字族必须做“中/文/常用标点/数字”的 cmap 检查（fontkit `hasGlyphForCodePoint`）；覆盖不全的只能做局部装饰。
2. **字重**：只使用真实存在的字重；缺 bold 时用同族 Medium 或字号/颜色强调，**不用伪粗**（本次答辩稿就遇到“华文中宋无 Bold”）。
3. **授权/嵌入**：`fsType` 为 editable/installable 才可考虑嵌入；Restricted/BitmapOnly 禁止；CFF/OTTO 在当前 EOT 链路跳过（需换 TTF 或 `fontEmbed: off`）；公开分发前再核 license。
4. **目标环境**：优先选目标机器常见的系统字体（微软雅黑/等线/宋体/黑体）或把字体放进 `assets/fonts/`；嵌入是兜底，不是许可豁免。
5. **回退链**：角色级回退（不是族名级）：
   - 标题：华文中宋 → 宋体 → 微软雅黑 Bold；
   - 正文：微软雅黑 → 等线 → 宋体；
   - 数据：Times New Roman → Bahnschrift → Segoe UI；
   - 引语：华文中宋 → 楷体 → 宋体；
   - 每次回退都写入 `fontPlan.fallbacks[]` 并在交付说明中显示。
6. **禁止静默替换**：解析不到/不可嵌入时，必须暴露 `missing` / `blocked` / `substituted`，不能只在日志里提示。

### 3.6 把“缺字/替换/实际渲染”纳入检查

新增三项检查（优先级见第四节）：

1. **逐字符覆盖**：`deck_font_contract` 对每个文本元素抽取字符集，逐字检查所选 face 的 cmap；输出 `coverage: {checked, missing: [char...]}`。
2. **替换映射**：渲染后从 PDF 的 `/BaseFont` 或渲染器诊断中提取实际使用的字体，与 `fontPlan` 对比，输出 `substituted[]`（`planned → actual`）；无法提取时明确 `unverified`，不假装通过。
3. **导出后实际渲染**：`ppt_export` 的 postflight 增加“字体槽位 vs `fontPlan`”一致性；`deck_font_contract` 提供 `renderProbe` 选项（LibreOffice 渲染一次，读实际字体名）；PowerPoint/WPS 侧用样张人工/COM 抽页复核（自动化待验证）。

---

## 四、插件落地方式

### 4.1 数据/配置/模板改动

| 层 | 改动 | 说明 |
| --- | --- | --- |
| PPTD schema | `Page.motionRecipe?: 'wheel' \| 'progress'`（或 `MotionSpec` 描述目标/步骤） | 让“轮盘/进度条”成为可校验的声明，而不是散落动画 |
| PPTD schema | `Animation.repeat?: never`（明确禁止）或新增 `loop` 仅用于媒体 | 保持“形状动画不循环”的边界 |
| PPTD schema | `theme.fontRoles`：`title/body/data/quote/emphasis/caption`，每项 `{ latin, ea, fallback[] }` | 角色化字体分配 |
| PPTD schema | `deck.fontPlan`：章节 → 角色 → 字族/字重；`fallbacks[]` | 章节级变化与回退记录 |
| ExportConfig | `motionProfile: 'strict'\|'balanced'\|'off'`、`motionBudgetMs`、`progressStyle` | 动效预算与风格 |
| 字体目录 | 新 `src/core/fonts/catalog.ts`：family、langs、roles、weights、outline、fsType、embedSupport、fallback | 结构化候选库；从本机探测与文档生成 |
| 模板 | 各 `design_system/*/*/theme.yml` 增补 `fontRoles`（title/body/data/quote/emphasis/caption） | 现有 theme 只有 4 角色 |
| 配置 | 插件设置增加 `motionDefaultProfile`、`fontCatalogPath` | 无 Config schema 的现状需新增（当前 `Config.listConfigs` 显示 absent） |

### 4.2 生成规则与提示词

| 能力 | 生成规则（代码/引擎） | 提示词（SKILL/reference） |
| --- | --- | --- |
| 轮盘 | 新 `src/core/deckcraft/motion-recipes.ts`：`buildWheelRecipe()` 生成扇区/指针/结果/动画序列；`spinDegrees` 公式；校验目标扇区存在 | `SKILL.md` 增“何时用轮盘、参数公式、降级说法”；`continuity-playbook.md` 增示例 |
| 进度条 | `buildProgressRecipe()`：track/fill/label/ticks；宽度单调；跨页共享 | `SKILL.md` 增“真实进度、跨页共享、禁止假进度”；`continuity-playbook.md` 增示例 |
| 字体角色 | 引擎 `resolveContent` 先按 `theme.fontRoles[role]` 选族/字重，再回退；`deck_font_contract` 输出角色覆盖 | `typography.md` 增角色矩阵、章节变化规则、回退链；`fonts.md` 增 catalog 说明 |
| 降级 | 引擎/构建前检查 `motionProfile` 与目标格式；不支持的 recipe 落静态并在 `warnings` 说明 | SKILL 增“降级阶梯表”；交付话术模板 |
| 预算 | `motionBudgetMs` 在 build 时统计每页 duration 总和，超限 warning/阻断（可配） | SKILL 增“预算规则与例外” |

### 4.3 检查流程改动

| 检查 | 现状 | 新增 |
| --- | --- | --- |
| `deck_motion_audit` | 共享元素 / byObject / 重复入场 / timing | 增加 `recipes[]`（wheel/progress）、参数断言（spinDegrees、progress 单调）、预算与禁用循环；输出 `violations[]` 与 `degraded[]` |
| `ppt_check` | overflow/bounds/overlap/contrast/structure | 增加 `motion`（预算/重复/假进度）warning；`font` 增加角色缺失、覆盖不足、替换未声明 |
| `deck_font_contract` | 逐字面用量/来源/许可/嵌入 | 增加角色覆盖、逐字符 cmap、`renderProbe` 实际字体、`fallbacks[]` |
| `ppt_export` postflight | ZIP 回读、字体槽位 | 增加 `fontPlan` 一致性、动画数量/recipe 清单、降级声明 |
| 真实放映 | 无 | P2：PowerPoint COM 导出 MP4/抽帧；WPS 样张（待验证） |

### 4.4 实施优先级

| 优先级 | 内容 | 依赖 | 产出/验收 |
| --- | --- | --- | --- |
| **P0** | 字体 catalog + theme `fontRoles` + 角色解析与回退；`deck_font_contract` 角色/覆盖/替换报告；`deck_motion_audit` 增加 recipe 声明与循环禁用；SKILL/typography 文档更新 | 现有 resolver/contract/audit | 单测 + 样例 deck；`deck_font_contract` 输出角色表；无“未声明替换” |
| **P1** | 轮盘 recipe（引擎 + 工具 + 审计断言）；进度条 recipe（跨页共享 + 宽度单调）；`motionProfile`/`motionBudgetMs` 配置与警告；降级阶梯落地 | P0 的 schema/审计 | 两个 recipe 各 2 页样张；PowerPoint 真机播放/页图；审计 pass |
| **P2** | 章节级 `fontPlan` 变化；字体 `renderProbe` 自动提取；动画预算 lint 进阶；WPS 兼容样张；PowerPoint 播片抽帧自动化 | P1 | 真实 PPTX + 播放证据；WPS 报告 |
| **P3（研究）** | 3D 模型样张（glb/gltf）；粒子/片头视频；媒体动效（视频/音频播放控制） | 另行立项 | 可行性样张，不承诺进主链路 |

> 本次只交付方案文档，不改当前答辩稿；P0 可在下一次迭代开工。

---

## 五、验收标准

### 5.1 轮盘与进度条

- [ ] 每页最多一个主运动；轮盘只用于“选择/分配/抽取”语义，进度条只表达真实步骤。
- [ ] 轮盘 `spinDegrees` 与目标扇区严格对应（公式可复算，误差 ≤0.1°）；目标扇区高亮与结果徽章在旋转之后出现。
- [ ] 进度条跨页共享同一 `progress-fill`；宽度单调递增；页面上的数值与真实步骤一致，不出现“假 80%”。
- [ ] 共享元素在目标页**没有**入场动画；`deck_motion_audit` 无 `duplicate-entrance`。
- [ ] 所有轮盘扇区/进度条都是可编辑 shape/text，不是整页图片。
- [ ] 不支持的播放器/格式有明确降级（静态高亮/两页预置/文本化），且交付说明写明。

### 5.2 字体

- [ ] 每个文本元素都能映射到角色（title/body/data/quote/emphasis/caption），有选择依据；不是“随机换字体”。
- [ ] 一套 deck ≤2 个中文字族 + 1 Latin + 1 数字/代码；同角色跨页一致；章节级变化有理由。
- [ ] 字重是真实存在的；缺 bold 时用同族 Medium/字号/颜色，不用伪粗。
- [ ] `deck_font_contract` 显示每个字面的来源、fsType、轮廓、可嵌入性；CFF/不可嵌有明确处理。
- [ ] 逐字符覆盖无缺字；替换有 `substituted[]` 记录；导出后实际渲染与 `fontPlan` 一致（或标注 `unverified`）。
- [ ] 目标机未装字体时，嵌入或回退可读；公开分发前授权已核对。

### 5.3 检查与交付口径

- [ ] `deck_motion_audit` 输出 recipe/violations/degraded；`ppt_check` 增加 motion/font 检查且不误报。
- [ ] `ppt_export` postflight 通过；降级项在 `warnings`/`limitations` 中可见。
- [ ] 不接受：只列效果名词、只列字体清单、未验证就写“已支持”、修改当前答辩稿冒充本次范围。

---

## 六、本次核查方法与证据

- 代码/文档核对：`src/core/pptd/schema.ts`（95 动画 token、42 转场、`Animation` 字段、`ANIMATION_OPTION_APPLICABILITY`、`DEFAULT_EXPORT`）、`src/core/engine/officekit.ts`（`setShapeAnimation` 映射）、`src/core/deckcraft/motion-audit.ts`、`src/core/fonts/resolver.ts`（`ALTERNATIVES`）、`src/core/fonts/fsType.ts`、`src/core/fonts/embed-pipeline.ts`、`src/core/review/fontLicense.ts`、`src/core/review/measure.ts`、`src/tools/deck-font-contract.ts`、`skills/ppt-maker/SKILL.md`、`reference/deckcraft/continuity-playbook.md`、`reference/deckcraft/typography.md`、`reference/fonts.md`、`academic/teal-green-academic-defense/theme.yml`。
- 字体实测：`node .artifacts/tmp/font-probe2.cjs`（fontkit 逐 face 读取 family/subfamily/outline/fsType/“中”字覆盖）；结果见 1.1-D。
- 容量核对：`ppt_check` 与 `deck_motion_audit` 在现有答辩稿上的只读结果（不修改文件）：QA pass、motion audit pass；说明现有链路可用，但缺少上文列出的复合能力。

> 结论：本方案不把“效果名”当能力，也不把“字体清单”当系统；每一项都对应到 schema/engine/prompt/config/check 的具体改动与可验证的验收条件。
