# AGENTS.md — DeckCraft Studio 维护契约

适用范围：本仓库全部目录。这是接手开发的第一入口；对外说明见 [README.md](README.md)。
最后更新：2026-12-06

## 项目概览

DeckCraft Studio（精演工坊）是基于 dsh-ppt-maker 2.1.0 修改的独立 DSH 插件 + 随包技能，做 PPT 的设计、生成、编辑、连续动效审计、逆向与本地导出。
宿主半侧注册 20 个工具（15 个 `ppt_*`，含 `ppt_wheel_recipe` / `ppt_arc_window_recipe` / `ppt_compass_wheel_recipe` 三个配方生成器；另有 `deck_motion_audit`、`deck_storyboard`、`deck_font_contract`、`deck_visual_balance` 四个只读工具与配图工具 `deck_image_generate`）与 webServer 路由；浏览器半侧是右侧栏「DeckCraft 工作台」标签页；`skills/ppt-maker/` 是为兼容上游资源路径保留的技能资源目录，注册技能名为 `deck-craft-studio`。

| 项 | 事实 |
|---|---|
| 语言 / 运行时 | TypeScript、ESM；Node 版本按 [package.json](package.json) 的 `engines.node` 选择 |
| 构建 | 宿主半侧 tsup：`src/` → `lib/index.js`；客户端半侧 esbuild：`client/` → `lib/client.js` |
| 测试 | Vitest，`tests/**/*.test.ts`，全局超时 20s（[vitest.config.ts](vitest.config.ts)） |
| 包管理 | npm，锁文件 `package-lock.json`；根目录的 `pnpm-lock.yaml` / `pnpm-workspace.yaml` 未入库，勿提交 |
| 引擎 | `@office-kit/pptx`、`@deepseek-ai/libreoffice-kit` 的固定版本以 [package.json](package.json) 的 `dependencies` 为准 |
| 宿主契约 | 面板与工具依赖的宿主包由 DSH 运行时提供：peer 只列运行期 import 的宿主包名（`@deepseek-ai/dsh-native-command`，区间 `*`，标 `optional`）；`engines.dsh` 写 `"*"`，即接受任意宿主版本，宿主能力差异由运行期探测与降级处理，不设版本闸 |

文档索引（按读序）：

- [docs/pptd-spec.md](docs/pptd-spec.md) — PPTD 格式契约（改格式前必读）
- [skills/ppt-maker/SKILL.md](skills/ppt-maker/SKILL.md) — 技能正文，模型侧用法

## 常用命令

| 目的 | 命令 |
|---|---|
| 安装依赖 | `npm install` |
| 构建两类产物 | `npm run build` |
| 生成 README 工作台预览 | `npm run build:preview`（正式 client 组件 + `docs/preview/fixture.json`；改 client 后需同步重出预览图） |
| 全部测试 | `npx vitest run`（先设 12GB 堆并串行跑，见下） |
| 单文件测试 | `npx vitest run tests/host.test.ts` |
| 类型检查（两个 tsconfig） | `npm run typecheck` |
| 挂载面静态核对 | `npm run check:mounts` |
| 构建产物漂移核对 | `npm run check:build`（须在 build 之后） |
| 发布物清单核对 | `npm run check:pack` |

测试要大堆并串行跑：堆不足时会在跑到一半报 `FATAL ERROR: invalid table size`；并行跑则可能用例全过后仍以 exit 1 收尾，报 `[vitest-worker]: Timeout calling "onTaskUpdate"`。旗标要直接交给 vitest——`npm test -- <旗标>` 会被 npm 12 当成自己的配置，报 `Unknown cli flag: --file-parallelism`：

```bash
NODE_OPTIONS=--max-old-space-size=12288 npx vitest run --no-file-parallelism
npx vitest run tests/host.test.ts
```

Windows PowerShell 里先设环境变量，再跑第二句：`$env:NODE_OPTIONS='--max-old-space-size=12288'`。

`tests/corpus/*.pptx` 随仓库分发（`.gitignore` 的 `*.pptx` 为它开了 `!tests/corpus/*.pptx` 例外），干净克隆即可跑全量。`tests/corpus/sensitive-words.txt` 含来源专名，仍只在本机存在；缺它时红线用例标为 skipped。

字体用例取系统已装中文字体（微软雅黑/等线/黑体/楷体），候选不在位时 skip+原因；PPT_TEST_FONT 仅 embed/e2e 生效。

## 架构边界

三个面各有独立产物与加载方式，不要互相 import：

```text
宿主半侧    src/**            → lib/index.js    （tsup 单文件 ESM，随包提交）
客户端半侧  client/**         → lib/client.js   （esbuild，__ModuleLoader__ 形态，随包提交）
宿主路由    plugin/host/*.mjs （纯 JS，被 src/index.ts 动态 import；不 import lib/）
```

- `src/index.ts` 的 `apply()` 做三件事：注册 DeckCraft 技能、懒展开注册 15 个 ppt_* 工具（含 ppt_wheel_recipe、ppt_arc_window_recipe、ppt_compass_wheel_recipe）与 deck_motion_audit / deck_storyboard / deck_font_contract / deck_visual_balance / deck_image_generate（共 20 个）、起 webServer 前缀路由。
- 工具链：`src/tools/*.ts`（raw JSON-Schema 注册）→ `src/core/project/store.ts`（PPTD 工程读写）→ `src/core/engine/officekit.ts`（引擎实现）→ 产物。
- 工作台链：浏览器每 3s 轮询 `/deck-craft-studio/api/*` → `plugin/host/routes.mjs` → 经 `deps.core` 注入的同一批 `src/core` 函数（路由侧不 import `lib/`）。每个请求先过宿主准入：`ctx.connection.requestRejection` 存在（宿主 <= 0.2.2-rc.5，WebServer 不传 Peer）时调用它，不存在（>= 0.2.3-alpha.1）时要求 handler 第三参 Peer 的 `principal.kind` 为 `owner`，否则 403；通过后再执行 `sameOrigin` 纵深校验与业务处理。
- 引擎隔离：`src/core/engine/types.ts` 是接口层，换引擎只动 `officekit.ts`。新增引擎能力先扩接口，再在 `officekit.ts` 实现，其它模块只依赖 `types.ts`。
- 客户端 bundle 只允许 require 平台种子表里的 9 个模块（react 系 + cordis + dsh-client-*），种子表逐字写在 [tests/client-bundle.guard.test.ts](tests/client-bundle.guard.test.ts)。

### 设计取舍（改动前先看它们在守什么）

- **`store.ts` 是工程的唯一写者**：页面、deck、plan、brief、manifest 的变更都经它；`baseRevision` 乐观锁挡并发覆盖，合并窗口内的连续保存合成一个历史版本；所有写入集中在 store，快照与 manifest 因此保持一致。
- **撤销/重做是游标模型**：`history/` 只追加快照，manifest 存当前游标；撤销只移游标，新编辑截断被放弃的分支，`r0000` 是永久锚点。
- **服务端持有权威状态**：工作台画面来自服务端快照；轮询失败时保留最后一次有效画面并提示。
- **主线全 TypeScript，SVG 页轨例外**：SVG 页由 vendored 的 ppt-master Python 转换器经子进程编译，产物仍进同一套 PPTX 工程与发布管线。
- **质检两层**：规则层（溢出/出界/重叠/对比度/结构/字体）阻断导出；AI 视觉层按需只给建议。对比度按每个 run 实测。
- **字体嵌入是 OOXML 后处理**：fsType 许可、子集化、EOT 封装、关系与 content type 都在导出后段完成；预览与质检渲染未嵌字体的裸字节。
- **导出只有一条发布管线**：`ppt_export` 与面板导出共用它，QA 指纹不一致返回 409 `StaleQaReport`，覆盖不全返回 `QaCoverageIncomplete`。
- **预览图来自正式组件**：`npm run build:preview` 把真实 client 组件与 CSS 连同真实工程 fixture 打成自包含页面，只把网络传输换成本地数据，README 的工作台图由它截取。

## 关键目录

| 我要… | 改这里 |
|---|---|
| 加 / 改一个 ppt_* 或 deck_* 工具 | 新建 `src/tools/<名字>.ts`，并加进 `src/index.ts` 的 `registerToolSuite()` 列表——两处都改，漏一处工具不出现；整组经一个回调注册，`src/lazy-tools.ts` 不用动 |
| 改 PPTD → pptx 写出 | `src/core/engine/officekit.ts`（接口在 `src/core/engine/types.ts`） |
| 改 pptx → PPTD 逆向 | `src/core/reverse/`：`read.ts` 读、`map.ts` 映射、`writeProject.ts` 落盘、`apply.ts` 占位回插 |
| 改工程读写 / 快照 / 乐观锁 | `src/core/project/store.ts`（唯一写者）、`src/core/project/history.ts`（append-only 快照 + 游标） |
| 改工作台界面 | `client/`：状态在 `client/store.ts`，组件在 `client/components/`，渲染在 `client/render/` |
| 改宿主 HTTP 路由 | `plugin/host/routes.mjs`；它要的 core 函数在 `src/index.ts` 的 `core: {...}` 里加 |
| 改质检 | 规则层 `src/core/review/index.ts`，AI 层 `src/core/review/ai.ts`，字体许可 `src/core/review/fontLicense.ts` |
| 改连续动效审计 | 核心规则 `src/core/deckcraft/motion-audit.ts`（含 motion-design 轮盘设计规则）；工具契约 `src/tools/deck-motion-audit.ts`；测试 `tests/deck-motion-audit.test.ts` |
| 改连续性分镜助手 | 核心规则 `src/core/deckcraft/storyboard.ts`（纯函数 `planStoryboardPages` + 工程入口 `planStoryboard`）；工具契约 `src/tools/deck-storyboard.ts`；测试 `tests/deck-storyboard.test.ts`；配方 `skills/ppt-maker/reference/deckcraft/storyboard-guide.md` |
| 改章节罗盘轮盘配方 | `src/core/deckcraft/compass-wheel-recipe.ts`（工具 `src/tools/compass-wheel-recipe.ts`）；配方文档 `skills/ppt-maker/reference/deckcraft/compass-wheel.md`；测试 `tests/compass-wheel-recipe.test.ts` |
| 改弧形亮窗（折射窗轮盘）配方 | `src/core/deckcraft/arc-window-recipe.ts`（工具 `src/tools/arc-window-recipe.ts`）；常量与 `skills/ppt-maker/reference/deckcraft/arc-window-wheel.json` 逐值对拍，防漂移测试 `tests/arc-window-recipe.test.ts` |
| 改动效参考渲染器（开门/光锥/曲线/视差/光轴） | `skills/ppt-maker/scripts/motion/`（九个 numpy+Pillow 渲染器 + README 索引），配方在 `skills/ppt-maker/reference/deckcraft/motion-effects-playbook.md` |
| 改预览保真策略（LibreOffice 失真特性表 / PowerPoint 实渲自动升级） | `src/core/render/fidelity.ts`（扫描 + 实测表）、`src/core/render/powerpoint-com.ts`（COM 桥）、工具 `src/tools/render.ts`；测试 `tests/render-fidelity.test.ts` |
| 改字体契约 | `src/core/fonts/contract.ts`（用量/来源/许可/可嵌入性）；工具 `src/tools/deck-font-contract.ts`；测试 `tests/font-contract.test.ts` |
| 改 LaTeX 公式 | `src/core/engine/formula.ts`（LaTeX → MathML → OMML → `MathNodeSpec`）；引擎接线在 `officekit.ts` 的 `splitFormulas`；测试 `tests/formula.test.ts` |
| 改图标包 | `src/core/engine/icons.ts`（查询/几何/等比适配）+ 生成物 `icon-data.ts`；名单与生成脚本 `scripts/build-icon-pack.mjs`（`--check` 校验）；测试 `tests/icons.test.ts` |
| 改图片自定义轮廓 | `src/core/engine/pic-geometry-patch.ts`（保存后在 zip 内把 `p:pic` 的 `spPr` 换成 `a:custGeom`）；测试 `tests/engine-deckcraft-gaps.test.ts` |
| 改字体嵌入 | `src/core/fonts/`（eot / fsType / resolver / subset / usage / embed / selfcheck）+ `embed-pipeline.ts` |
| 改 PPTD 格式 | 先改 `docs/pptd-spec.md`，再改 `src/core/pptd/schema.ts`、`parse.ts` 与两侧映射 |
| 加测试 | `tests/<主题>.test.ts`；真实 pptx 语料放 `tests/corpus/`，文件名一律中性（`real-*` / `tpl-*`），不得带来源机构、会议或主题专名 |

## 修改契约

- 改 `src/` 或 `client/` 任何源码：必须 `npm run build`，并把 `lib/index.js`、`lib/client.js` 一起提交。原因：`dsh plugin add` 只安装不构建，产物不跟上用户就拿到旧代码。
- 改工具的参数或返回：必须给 `output` 补 raw JSON-Schema，且 schema 只能是对象根、`required` 含 `ok`、关键词落在宿主支持的子集内。原因：宿主对 `output.schema` 调 `assertSupportedJsonSchema`（`minLength` 之类越界关键词即注册失败），而逐工具 try/catch 把它吞成一条 warn；`parameters` 位置不设子集限制，两者门槛不同，别互相照抄。判据在 [tests/host-contract.test.ts](tests/host-contract.test.ts)。
- 加 / 删工具：工具名集合与注册数被 [tests/tools-e2e.test.ts](tests/tools-e2e.test.ts) 和 [tests/host-contract.test.ts](tests/host-contract.test.ts) 硬断言，两处一起改。
- 改 PPTD 字段或方言：先改 `docs/pptd-spec.md`（契约文档），再改实现；改完跑 `npx vitest run tests/corpus-roundtrip.test.ts tests/reverse-import.test.ts`。
- 升引擎或 libreoffice-kit 版本：先跑 `npx vitest run tests/corpus-roundtrip.test.ts` 与 `npx vitest run tests/fonts-e2e.test.ts`。`@office-kit/pptx` 是 0.x 单维护者，破坏性变更只由语料对拍兜住。
- 改挂载声明：`cordis.patch.yml` 里的 name 必须等于 `package.json` 的 name，`dsh` 段要同时有 `bundle.patch` 与 `client.platform`；改完跑 `npm run check:mounts`。
- 改依赖：用 npm 装，锁文件 `package-lock.json` 随改动一起提交；不要引入 `pnpm-lock.yaml`。

## 禁止操作

- 禁止把 `llm` / `attachments` 加进 `src/index.ts` 的 `inject`。原因：Cordis 对「声明注入但服务缺席」会让 `apply()` 无限期挂起且全程静默，实测症状是技能在目录里看得见、12 个工具与 webServer 路由全部消失。二者只能经 `ctx.get()` 调用时懒取，缺席时由 `src/core/review/ai.ts` 自行降级。
- `connection` 必须保留在 `src/index.ts` 的 `inject`；`requestRejection` 存在时接入 `createApiHandler`，不存在时由 handler 按 Peer 判 owner。原因：所有 `/deck-craft-studio/api/*` 请求都先由宿主统一认证；拒绝时不得解析会话、读取请求体或进入业务读写。
- 禁止在 `src/` 里回落 `process.cwd()`。原因：会话 cwd 只能取 `exec.agent.session.id` → `ctx.sessions.get(id).header.cwd`，回落会把工程写进宿主进程目录；取不到就报错。
- 禁止手改 `lib/index.js`、`lib/client.js`。原因：二者是 tsup / esbuild 产物，且 EOL 由 `.gitattributes` 钉死为 `lf`，重新落盘别转成 CRLF；要改先改 `src/` 或 `client/` 再 `npm run build`。
- 禁止在 `client/` 里 import `@deepseek-ai/*` 宿主包。原因：浏览器模块表只有 9 项平台种子，多一个依赖整块面板不加载（守卫测试会红）。
- 禁止把未脱敏的原始语料提交进仓库（含真实人名、机构、校徽）；原始素材留在仓库之外。`tests/corpus/` 只收脱敏变体，改写与复查用 `scripts/desensitize-corpus.mjs`，红线抽查在 `tests/corpus-roundtrip.test.ts`。
- 禁止未获用户确认就 push 远端。原因：推送时机由用户定（多 PR 一起推），本地提交不受限。

## 验收标准

`.github/workflows/ci.yml` 在 windows-latest 与 ubuntu-latest 上跑下面六步；本地验收同样是这六步，改动完成 = 全部通过：

```bash
npm run typecheck
npm run build
npm run check:mounts
npm run check:build
npm run check:pack
NODE_OPTIONS=--max-old-space-size=12288 npx vitest run --no-file-parallelism
```

全量测试本机约 11 分钟（约 640s，重文件集中在语料逆向、字体与端到端；CI 上略慢）。CI 在 windows-latest 与 ubuntu-latest 上跑全量：ubuntu 先装 `fonts-noto-cjk fonts-wqy-zenhei fonts-dejavu-core`，两端都先执行 `node scripts/prepare-vendor-env.mjs` 备好 SVG 转换器环境（**需 Python ≥3.11**，钉版轮子的要求；脚本自动挑达标解释器，可用 `PYTHON` 指定、`PIP_INDEX` 换源，默认源是 `https://pypi.org/simple`，版本闸与默认源由 `tests/vendor-env.test.ts` 守着）；依赖真实字体或 Python 环境的用例在缺件时按 `tests/__fixtures__/venv.ts` 与字体候选表跳过并打印缺项。`npm run check:build` 按内容比对 `lib/index.js`、`lib/client.js` 与 HEAD 的哈希（构建是确定性的）。`npm ci` 要能用默认配置直接跑通——锁文件里出现非 `registry.npmjs.org` 的解析地址时，安装会失败。

视觉改动要两条渲染链分别看：工作台 DOM 显示，与导出的 PPTX → PDF → PDFium 渲染图；两者一致才算通过。

面板与工作台的改动另有一步机器测不了的验收：在宿主里跑一遍——侧栏出现「DeckCraft 工作台」页签、新会话 invoke `deck-craft-studio` 技能后 20 个工具进场、`ppt_import` 导入一份 `tests/corpus/` 的 pptx 后可翻页/点选/改字、导出的产物能在 PowerPoint 打开。

## 提交与协作

- 分支：`main` 是发布线，工作分支用 `feat/<主题>` 或 `fix/<主题>`（近例：`feat/history-qa-transitions`、`fix/right-rail-collapse-invisible`）。
- Commit：Conventional Commits + 中文描述，scope 用改动所在的面：`engine` / `tools` / `host` / `workbench` / `fonts` / `reverse` / `docs` / `chore`，如 `feat(engine): …`、`fix(workbench): …`、`docs(readme): …`。
- PR：以 `.github/workflows/ci.yml` 的结果为准，合并前本地再跑一遍「验收标准」那六步。

## 已知风险区

| 路径 | 风险 | 改动前后置动作 |
|---|---|---|
| `tests/corpus/*.pptx` | 20 份语料随仓库分发，文件名与用例名一律中性；能倒推到具体会议的字面量（地点、日期、届次）均使用占位 | 新增或替换语料：先补 `scripts/desensitize-corpus.mjs` 的 `RULES` 再跑，跑完用 `--check` 复查为 0 命中，最后跑 `npx vitest run tests/corpus-roundtrip.test.ts` |
| `tests/host-contract.test.ts` | 硬断言工具名集合、注册数与 `output.schema` 的关键词子集 | 加删工具或改 schema 后必跑 |
| `src/index.ts` | `core: {...}` 接线漏传函数 → 运行时 `is not a function` | 改后 `npm run build`；`tests/host-bundle.test.ts` 是哨兵 |
| `src/tools/*.ts` | 缺 `output` schema → 宿主拒收、被吞成 warn，工具静默全灭 | 每个工具都要 output schema；跑 `tests/tools-e2e.test.ts` |
| `src/lazy-tools.ts` | 工具懒展开只在技能被成功 invoke 后发生，改触发条件会让工具静默不出场 | 跑 `tests/lazy-tools.test.ts`，并在新会话里验证「invoke 技能后工具进场」 |
| `src/core/fonts/` | TTC 表目录 offset 是文件绝对偏移（勿加 faceOffset）；fontkit 的 fsType 是位域对象（勿 `Number()` 直接比） | 跑 `tests/fonts-embed.test.ts` 与 `tests/fonts-e2e.test.ts` |
| `src/core/reverse/map.ts` | 逆向保真覆盖富文本、graphicFrame 分类与背景继承，自动化只有合成 fixture | 跑 `tests/reverse-import.test.ts`；真实语料没有逆向回归落点，改动后人工 `ppt_import` 一份 `tests/corpus/` 文件复核 |
| `src/core/fonts/embed.ts` | 重打包字节的确定性靠固定 ZIP 条目时间戳（`ZIP_EPOCH`）；已嵌槽位跳过保证幂等 | 改重打包或嵌入登记逻辑后跑 `tests/fonts-embed.test.ts`（含「同输入字节确定」「已嵌产物原样返回」两条断言） |
| `src/core/export-pipeline.ts` | 预览/质检必须渲染**未嵌字体**的裸字节：LibreOffice 会误用嵌入的子集 EOT，出现字形张冠李戴（「0」渲染成「A」） | 别把渲染源换成嵌字体后的字节；字体嵌入的真实效果只能靠 PowerPoint/WPS 人工核对 |
| `src/core/export-pipeline.ts` 的 `renderPptxImages` | libreoffice-kit 直接光栅化 Office 文件受 Windows 125% 缩放影响，成图被放大 1.25 倍而右/下裁切 | 渲染固定走 PPTX → PDF → PDFium PNG |
| `src/core/svg/compiler.ts` 的 `SVG_COMPILER_VERSION` | 编译缓存键与 QA 指纹都含它；`skills/ppt-maker/vendor/ppt-master/` 变更而版本号不变时，缓存与 QA 结论仍沿用旧值 | 改转换器代码必须同时升这个版本号 |
| `src/core/engine/officekit.ts` 的 SVG 页导入 | SVG 编译产物用 CSS px（9525 EMU），主 deck 用 pt（12700 EMU），未适配的 SVG 页只占画布 75% | 导入前先 `setSlideSize(..., { content: 'fit' })` 适配主画布；4:3 与 16:9 都有 `tests/svg-page.test.ts` 守着 |
| `src/core/engine/chart-patch.ts` | 引擎库不支持图案填充与逐点标签框的 XML 字段，靠保存后的 zip 内 chart XML 后处理补上；`c15:layout` 的扩展 URI 与 `c:extLst` 包裹写错时，渲染无任何变化也不报错（LibreOffice 实测） | 改后跑 `tests/chart-pattern-labels.test.ts`，并渲染含图案/环形图的语料页人工比对 |
| `src/core/engine/icon-data.ts` | 生成物：手改会被 `--check` 判漂移；图标数据是 Font Awesome Free（CC BY 4.0），必须保留署名 | 改名单只改 `scripts/build-icon-pack.mjs`，重生成并跑 `node scripts/build-icon-pack.mjs --check` 与 `tests/icons.test.ts` |
| `src/core/engine/formula.ts` | `temml` / `mathml2omml` 是**外部运行期依赖**（tsup 不内联），漏进 dependencies 会让安装后 import 失败；公式真实排版只有 PowerPoint/WPS 能证明，LibreOffice 显示线性兜底 | 改后跑 `tests/formula.test.ts`，并导出 PPTX 用 PowerPoint COM 导一张页图核对 |
| `src/core/render/powerpoint-com.ts` | PowerPoint COM 只有 Windows + 装了 PowerPoint 可用；WPS 抢注 `PowerPoint.Application` 注册表、或宿主沙箱禁止子进程 piped stdio 时会失败 | 失败必须抛 `PowerPointUnavailableError`，由 `ppt_render` 降级到 LibreOffice 并**如实告警**，不得静默假装保真；改后跑 `tests/render-fidelity.test.ts` 与 `DECK_RENDER_INTEGRATION=1 npx vitest run tests/render-fidelity-integration.test.ts` |
| `src/core/export-pipeline.ts` 的渲染临时根 | 有些 Windows 环境子进程只被放行工作区写入，LibreOffice 在 TEMP 里写 PDF 报 `0x507 / Access`；`renderPptxImages` / `convertPptxToPdf` 按 TEMP → 工作区 → 工程 → 状态目录自动回退 | 测试环境由 `tests/setup-env.ts` 固定 `DECK_CRAFT_TEMP_DIR` 到仓库内；删改回退链要跑 `tests/tools-e2e.test.ts` 与 `scripts/smoke-isolated.mjs` |
| `src/core/svg/compiler.ts` 的子进程与错误详情 | vendored Python 同样只被放行工作区写入：工程建在系统 TEMP 时写 `.cache/svg/*.pptx` 报 `PermissionError [Errno 13]`。驱动脚本把原因写在 **stdout 的 JSON 回执**、stderr 为空串，只取 stderr 会抛出没有原因的错误 | 测试工程一律建在 `DECK_CRAFT_TEMP_DIR` 下（见 `tests/svg-page.test.ts` 的 `beforeAll`）；改错误处理要保住「stderr → stdout 回执 error → message」三级回退，跑 `tests/svg-page.test.ts`（需先 `node scripts/prepare-vendor-env.mjs`，`PYTHON` 给绝对路径） |

## 出错怎么办

| 症状（可检索片段） | 处理 |
|---|---|
| `FATAL ERROR: invalid table size` / `Allocation failed - JavaScript heap out of memory` | 设 12GB 堆再跑：`$env:NODE_OPTIONS='--max-old-space-size=12288'` |
| `[vitest-worker]: Timeout calling "onTaskUpdate"`（用例其实全过，却以 exit 1 收尾） | 高负载下 worker RPC 超时，非用例失败：加 `--no-file-parallelism` 或加大堆重跑 |
| `Test timed out in 20000ms` | 重文件（fonts-embed / tools-e2e / qa-ledger / fonts-resolver）单独跑 `npx vitest run tests/<文件>`；全局超时在 `vitest.config.ts` |
| `[check-build] lib/ 有未提交漂移` | `npm run build`，把两个产物一起提交 |
| `[check-mounts] … 不一致` | 对齐 `cordis.patch.yml` 的 name 与 `package.json` 的 name、`dsh` 段，再 build |
| `listProjectHistory is not a function` | `src/index.ts` 的 core 接线改了没重跑 `npm run build` |
| 面板整块不加载 / `missed the module table` | 客户端 bundle 引了平台种子之外的包；跑 `tests/client-bundle.guard.test.ts` |
| 会话工具表里没有 `ppt_*` 或 `deck_motion_audit` | 懒展开未触发，先在对话里 invoke `deck-craft-studio` 技能 |
| 产物里有「此处原为 SmartArt 图示」一类占位 | 预期行为（dropped + 占位回插），语义见 `docs/pptd-spec.md` |

## 维护

本文件与代码同 PR 更新。改动以下内容时必须同步本文件：`package.json` 的 scripts 与引擎选择、`src/index.ts` 的工具注册表与 inject 列表、`cordis.patch.yml` 的挂载声明、语料与脱敏红线。工具增减还要同步 [README.md](README.md) 与 [skills/ppt-maker/SKILL.md](skills/ppt-maker/SKILL.md) 里的工具清单；工具名录以 `src/index.ts` 的注册表与那两条测试断言为准。PPTD 格式契约全量自包含于 [docs/pptd-spec.md](docs/pptd-spec.md)，本仓格式以它为准。
本文件写的是约定与边界，发现与代码不符时先判断哪边过时：约定过时改本文件，代码违规改代码。

## 待办（有触发条件）

- **移除旧宿主兼容分支（已决定不删，保留）**：2026-12-13 确认。宿主已到 0.3.0-rc.1，`requestRejection` 在 `dsh-host-webserver` 包里已不存在，旧分支在现行宿主上确实走不到（实测：`/deck-craft-studio/api/*` 下任意路径返 401，未注册前缀返 404，说明路由注册与 Peer 准入都正常）。但**保留**该分支以继续兼容 `<= 0.2.2-rc.5` 的老宿主——用户明确要求留低版本适配。因此：`engines.dsh` 保持 `"*"` 不收窄，`tests/` 里依赖 `requestRejection` 的用例继续保留（它们守的是老路径仍可用，不是假绿）。将来若决定只支持 `>= 0.2.3-alpha.1`，再一并删分支、删用例、收紧 `engines.dsh`、CHANGELOG 记 Removed。
