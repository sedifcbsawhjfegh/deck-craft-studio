# DeckCraft Studio · 精演工坊

**独立的设计与演示工作台**，不是只生成 PPT 的脚本集合。模型负责内容、设计与连续场景；你在 DSH 右侧栏里看同一份 PPTD 工程，直接改字、调页、换图、回滚，再导出可编辑的 PPTX / PDF。

> 本项目**基于 dsh-ppt-maker 2.1.0 修改**，上游提交 `d2472187919bb3e3e51410cd9f6456be6390b5e6`。不是 OMSociety 的官方版本。MIT 许可与版权继承见 [LICENSE](LICENSE)、[NOTICE](NOTICE.md) 和 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 相关项目

- **[deck-craft](https://github.com/sedifcbsawhjfegh/deck-craft)（DeckCraft 精演工坊 skill）**：同一套设计方法论的技能形态，不带引擎——技能入口、字体契约与连续性手册等参考文档、PowerPoint 动效校验与放映导出脚本。本插件（DeckCraft Studio）是它的工程化形态：把同一套方法论做进独立插件，自带 PPTD 引擎、20 个工具与右侧栏工作台。两个仓库独立安装、互不依赖：要方法论与可复用提示词，用 skill；要完整的建工程 → 编辑 → 质检 → 导出链路，用本插件。
- **[dsh-ppt-maker](https://github.com/OMSociety/dsh-ppt-maker)（上游）**：本仓库 fork 自其 2.1.0（提交 `d2472187919bb3e3e51410cd9f6456be6390b5e6`），此后独立演进，运行时不依赖上游插件。

## 工作台预览

右侧栏「DeckCraft 工作台」与模型操作同一份 PPTD 工程：翻页、点选、改字、质检、动效审计、历史回滚、导出。下面两张由 `npm run build:preview` 产出的**正式 client 组件**页面截取（浅色 / 深色），只把网络传输换成本地 fixture——图中画布下方的意图条、选中元素角上的「记意图 / 画路线」与画布上的路线回显即 deck-intent 入口；预览没有宿主通道，发送按钮呈禁用态。

![DeckCraft 工作台 · 浅色](docs/workbench-light.png)

![DeckCraft 工作台 · 深色](docs/workbench-dark.png)

## 为什么不是依赖 PPT Maker

包内保留并维护自己的完整引擎：`@office-kit/pptx`、PPTD 读写、15 个 `ppt_*` 工具加 4 个只读 `deck_*` 工具与配图工具 `deck_image_generate`（共 20 个）、真实渲染、规则质检、字体嵌入、PPTX/PDF 导出和右侧栏工作台。源码、构建产物和 DeckCraft 技能一起发布，运行时不导入 `dsh-ppt-maker`。

### DeckCraft 增加的设计能力

- **字体契约**：商务科技、编辑/咨询/法律/学术、人文、国风、消费、粗犷力量型的中英文字体分工；英文与数字按 display / editorial / body / data / mono 五层。
- **版式纪律**：每页一个视觉主角，拒绝等宽卡片海；让比较、流程、层级、数据各用合适的结构。
- **连续场景**：相邻页复用 `elementId`，目标页连续对象不再入场；新增内容才做克制 build。
- **三重验收**：真实静态渲染 + PPTX OOXML 结构 + 支持环境中的 PowerPoint 放映抽帧。
- **`deck_motion_audit`**：只读检查同名对象、`morph option="byObject"`、目标页重复入场和 `p:timing`；支持 PPTD 源与导出后的 PPTX。
- **`deck_font_contract`**：只读字体契约——逐字面（family × slot）报使用页码、来源（工程 `assets/fonts/` / 系统 / 缺失）、fsType 许可、CFF 与缺字重闸、缺失替代建议，导出前就能决定嵌字体还是换字体。
- **原生公式**：正文里的 `\(...\)` LaTeX 导出为 PowerPoint 原生、可编辑的 OMML 公式（独立成段 display，混排行内；线性文本作旧阅读器兜底）。
- **矢量图标**：`icon` 元素内置 151 个 Font Awesome Free 图标，写成 `a:custGeom` 并按 contain 等比居中，不拉变形。
- **曲线与裁剪**：`line.curve` 支持折线 / 二次·三次贝塞尔 / 平滑样条（单形状保 `elementId`）；`cropShape custom` 导出为图片自定义轮廓；形状、边框与页面背景都支持径向渐变。
- **工作台「动效」面板**：右侧栏一键跑只读连续性审计，结果显示在工具栏下方，和「质检」面板并列常驻。
- **工作台「宿主自检」面板**：deck-intent 一键直发通道（把「改哪里、怎么改」直送当前会话对话）的体检入口——探测三条直发路线与降级通道，通道不可用时明示「请手动粘贴」，不冒充成功。
- **工作台意图条（deck-intent）**：点选元素后画布下方出现「想怎么改」输入框——「发给 AI」把元素引用（位置/字号/颜色/文本摘录快照）与意图句一键直发进当前会话对话；「记一条」攒进意图列表，可逐条删除、「全部发送」合成一条消息。**直接在画布上拖动选中元素**会记一条 `move` 移动意图（拖动过程不改工程，松手才换算坐标入列表）；选中元素点角上的「画路线」手画一条线，会记成 `motion-path` 运动路线意图（途经点简化后封顶 12 个，已记路线在画布上回显，由 AI 用 Morph 逐页铺链近似）——**实验性**：引擎不支持真路径动画（`animMotion`），铺链是 N 点插 N 页的近似，页数会膨胀，详见 SKILL 的配方说明。意图按会话与工程自动保存在宿主状态里，重开不丢。意图只记录不写工程，执行交给模型（SKILL 含解析与回读硬步骤）。

## 安装

本插件已发布到 npm：**[deck-craft-studio](https://www.npmjs.com/package/deck-craft-studio)**。最简单的方式是直接对 DSH 说：

> 把 npm 包 deck-craft-studio 安装到 DSH 上并启用。

CLI 可管理的 profile 也可以直接 `dsh plugin add deck-craft-studio`（只安装不构建，包内自带 `lib/` 产物）。

DSH Desktop 的 `desktop` profile 由 Electron 独占：在 **Plugins → Add plugin** 选择本目录（或对 DSH 说上面那句让它走宿主安装入口）；CLI 脚本会明确拒绝这个 profile，不会伪造成功。其他可由 CLI 管理的 profile 见 [INSTALL.md](INSTALL.md)。

> 迁移期不要同时让旧 PPT Maker 与本插件触发工具注册：两者都使用兼容既有工程的 `ppt_*` 名称，重复全局注册会冲突。本插件不需要旧插件存在；最终可卸载旧 PPT Maker。

安装细节、Git 安装与迁移注意见 [INSTALL.md](INSTALL.md)。

## 最小工作流

1. `ppt_create` 创建空工程，`ppt_themes` 选择设计系统。
2. `ppt_edit` 写页面；共享对象使用稳定 `elementId`。
3. `ppt_render` 渲染最终 PPTX 的逐页 PNG，并实际看图。
4. `ppt_check` 跑全页规则质检；`deck_motion_audit` 审计连续性；`deck_font_contract` 核对字体契约。
5. `ppt_export` 导出 PPTX，按需同时导出 PDF。
6. 对成品再跑一次 `deck_motion_audit { pptx: "<成品路径>" }`。有 PowerPoint 时用内置 `Export-DeckVideo.ps1` 导出 MP4 并抽帧；不要把 PNG 当成动画验收。

`deck_motion_audit` 的 `pass:true` 只代表结构检查通过，不能替代实际放映。工具只读，不改工程或 QA 账本。

## 保留的 12 个工具

| 工具 | 用途 |
| --- | --- |
| `ppt_create` / `ppt_themes` | 创建 PPTD 工程 / 查询 30 套设计系统 |
| `ppt_edit` / `ppt_undo` / `ppt_redo` | 原子编辑、乐观锁与历史游标 |
| `ppt_svg` / `ppt_render` | SVG 页源与编译 / 最终成品逐页渲染 |
| `ppt_check` / `ppt_export` | 规则与可选 AI 质检 / 字体嵌入及 PPTX、PDF 发布 |
| `ppt_import` / `ppt_patch` | 全量逆向 / 不破坏未建模部件的外科手术轻改 |
| `ppt_open` | 在右侧栏工作台打开工程 |

新增七个只读/配方工具：第 13 个 `deck_motion_audit`（连续动效审计：同名对象、`morph option="byObject"`、目标页重复入场、`p:timing`，并附 motion-design 设计规则——指针指向、进度语义、文字压轮盘、轮毂居中）、第 14 个 `deck_font_contract`（字体契约预检）、第 15 个 `ppt_wheel_recipe`（章节导航环：图片扇段 + hub + 指针）、第 16 个 `deck_visual_balance`（视觉平衡：字号阶梯/色系聚类/文字占位/三卡同构/版式节奏）、第 17 个 `ppt_arc_window_recipe`（弧形亮窗折射窗轮盘：背景出血 + 压暗 + `useBgFill` 4 扇叶 + 5 档预设 + 文本安全区）、第 18 个 `ppt_compass_wheel_recipe`（章节罗盘：扇叶=章节、三态明暗、指针恒指当前章、进章脉冲；三种 style `mechanical` / `compass` / `dial`，支持 `themePack` 主题包、`intraStepDeg` 章内微转、`hubMarkColor` 轮毂字色，给 `plan` 可整册排程）、第 19 个 `deck_storyboard`（连续性分镜助手：逐对相邻页给出 elementId 复用/断开/已共享/改名建议，每条带理由、收益、风险与 patch 提示，只读不改工程）、第 20 个 `deck_image_generate`（配图生成与配置向导：auto 按优先级选择豆包 CLI → 硅基流动 Kolors → 商汤 sensenova-u1.5-lite → local-texture 本地离线纹理底图；本地纹理标记 `quality=texture/degraded=true`，不是 AI 插画。Iconify 仅显式指定或允许图标降级时使用，返回许可与降级标记；文件原子写入工程 `media/`、默认不覆盖同名素材；支持 `action: doctor/setup/run` 只读体检、最小步骤与确认后的白名单动作，`configure` 写入 API Key 并按可用接口验证；豆包 CLI 版本以 2.x（实测最高 2.38.4）为已知兼容范围，超出或读不到仅给 warning 不阻断；配图配置带 `schemaVersion: 1` 并兼容旧配置；需要排查时设 `DECK_CRAFT_IMAGE_DEBUG=1` 才写脱敏诊断日志）。PPTD 完整格式见 [docs/pptd-spec.md](docs/pptd-spec.md)。

## 开发与维护

要求 Node ≥22.19.0。仓库用 npm 与 `package-lock.json`：

```powershell
npm ci
npm run typecheck
npm run build
npm run check:mounts
npm run check:pack
$env:NODE_OPTIONS='--max-old-space-size=12288'
npx vitest run --no-file-parallelism
```

- 改 `src/` 或 `client/` 后必须重跑 `npm run build`，提交 `lib/index.js` 与 `lib/client.js`。
- `src/core/deckcraft/` 放 DeckCraft 核心算法；`src/tools/deck-motion-audit.ts` 只负责 DSH 工具契约。
- `skills/ppt-maker/` 是为兼容上游资源路径保留的技能资源目录；其中主技能注册名 `deck-craft-studio`，并含 `reference/deckcraft/` 与验证脚本。
- 新工具必须补 output schema、注册表、测试、技能与 README；不允许做空 UI。
- 不上传字体二进制、用户原始 PPT、个人数据；不覆盖已有 PPT 或非空工程目录。

当前实测证据、安装状态与未完成项见 [docs/STATUS.md](docs/STATUS.md)；后续模块见 [ROADMAP.md](ROADMAP.md)。
