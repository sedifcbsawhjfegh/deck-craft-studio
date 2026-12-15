# 工作台意图直达执行书（deck-intent）

配套方案：[PLAN-workbench-intent.md](PLAN-workbench-intent.md)。本文只写「怎么干、怎么验、什么时候停」。
状态：阶段 0 已完成（2026-12-15 使用者真会话实测，路线乙/丙往返通过，闸门放行；逐项证据见 STATUS「宿主输入门面实测」）。阶段 1 起按本文推进；任何阶段未过闸门不得进入下一阶段。

## 通用规矩（每个阶段都适用）

1. 改动完成 = 六步验收全过：
   - `npm run typecheck`
   - `npm run build`
   - `npm run check:mounts`
   - `npm run check:build`
   - `npm run check:pack`
   - `$env:NODE_OPTIONS='--max-old-space-size=12288'; npx vitest run --no-file-parallelism`（约 11 分钟，必须串行 + 12GB 堆）
   单文件快验：`npx vitest run tests/xxx.test.ts`。
2. 改 `client/` 必须 `npm run build` 且 `npm run build:preview` 重出 `docs/preview/workbench.html`；`lib/index.js`、`lib/client.js` 两产物随提交，禁手改。
3. 不新增/删除工具：注册表、tests/tools-e2e.test.ts、tests/host-contract.test.ts 名单与数量、README、SKILL 工具数、AGENTS 均不动（19 个口径）。若阶段中被迫加工具，先停下报用户，按维护契约全名单同步。
4. 随包红线：文档不含开发机绝对路径、个人专名、会话编号；本文与方案书不进 `files` 白名单（仓库内文档，与 PLAN-motion-font-upgrade 同待遇）。
5. 每阶段一个 commit（含产物与文档）；**push 必须用户当轮确认**，不默认推。
6. 禁止伪造执行结果；没验证的能力写「已知限制」。视觉改动双链核对：工作台 DOM + PPTX→PDF→PDFium 渲染图。

## 阶段 0：宿主挂载实测（开工前置，约半天）

目标：把方案书「契约层已核实」升级成「本机实测通过」，或如实否决直发。

1. 在 DSH 里打开本工作台座位，实测取动作的路径：槽位 props 是否带 `InputActions`；否则 `ctx.conversation.input.for(会话ctx)` 是否可解析（特征检测，缺席不抛）。
2. 往返实测：`insertQuote(测试原文, 摘要)` + `submit()` → 新会话消息里确认模型收到原文引用块；再测 `insertText` 追加与 `addReferences` 自定义 source 芯片的发送展开文本。
3. 忙时实测：会话运行中点发送 → 确认入 next-turn 队列不丢；提交进行中 `canInsertReferences()` 为 false 时按钮行为。
4. 多会话实测：两个会话各开工作台，意图与发送不串会话。
5. 结论写 `docs/STATUS.md`「宿主输入门面实测」节（含宿主版本、日期、逐项结果）。

**闸门**：直发往返通过 → 进阶段 1。门面缺席或往返失败 → 停，报用户实测证据与备选（剪贴板+告警 / 引用芯片仅入输入框），由用户改决定，不擅自换目标。

## 阶段 1：元素引用 + 意图条 + 一键直发

改动面：
1. `client/components/IntentBar.tsx`（新）：意图输入框、发送按钮、意图列表、全部发送、逐条删除。
2. `client/components/Stage.tsx`：选中工具条加「发给 AI / 记意图」入口；复用现有 selection。
3. `client/store.ts`：intents 状态（per-session）、快照采集（bounds/字号/颜色/动画现状）。
4. `client/panel.tsx`、`client/styles.ts`：挂载与样式；文案走现有 locale 模式。
5. 直发适配层（client 内新小模块）：特征检测取门面 → insertQuote/insertText/submit；降级链剪贴板+toast 告警；类型用本地结构化声明，不新增外部 import（guard 种子表不动）。
6. `skills/ppt-maker/SKILL.md`：deck-intent/v1 解析与执行章节（含回读硬步骤）。
7. 测试：`tests/client-store.test.ts` 增意图状态用例；新增意图格式序列化单测；guard 测试保持绿。
8. 文档：README 工作台节补意图条说明；CHANGELOG Unreleased 记条目；STATUS 记实测。
9. 截图：工作台视觉变化 → 用 build:preview 产物以 Edge 无头重截 README 两张图（浅/深）。

验收：六步 + build:preview + 双链；真会话里点选→填意图→一键发送→模型 ppt_edit 执行→渲染回读一致。
版本：阶段 1+2 完成后定 0.4.0（CHANGELOG 收口时定稿）。

## 阶段 2：拖拽记意图 + 批量发送 + 持久化

改动面：
1. `Stage.tsx`：拖拽手柄 + ghost 预览（只画不写）；松手产 move 意图。
2. `plugin/host/state-store.mjs`：状态文件增 intents 字段（按会话+工程）；旧状态文件缺字段按空处理（前向兼容）。
3. `plugin/host/routes.mjs`：`GET/POST /intents`（读写意图列表，鉴权沿用现有统一访问检查）。
4. `client/api.ts`：intents 读写对接；刷新后恢复列表。
5. 测试：`tests/host.test.ts` 增 intents 路由与兼容用例；client-store 用例补拖拽意图。
6. 文档：CHANGELOG、STATUS、README 同步。

验收：六步 + 双链；拖拽不产生工程修订（revision 不变断言）；发送后模型执行 move 与 ghost 位置一致（渲染图比对）。
**闸门**：阶段 2 过 → 报用户，确认进阶段 3。

## 阶段 3：画路线 + Morph 近似实验

改动面：
1. 画路线 overlay（client）：指针采样 → RDP 简化 → 归一化点列 → motion-path 意图。
2. `skills/ppt-maker/SKILL.md`：Morph 铺链配方（共用 elementId、目标页禁入场、morph 转场、中间页数量建议）。
3. 实验工程：真实 deck 铺 3 页链（直线 1 例 + 曲线 1 例），`ppt_render` 逐页出图与所画路线比对；`deck_motion_audit` 必须零 duplicate-entrance。
4. 结论写 STATUS「Morph 路线近似实验」节：误差目视评级 + 页数的代价。

**闸门**：实验结论交用户拍板。满意 → 收尾定版；不满意 → 阶段 3b。

## 阶段 3b（条件启动）：真 animMotion spike

1. 只在导出后处理（release.ts postflight 链）注入 `p:animMotion` OOXML；不改 `@office-kit/pptx` 引擎、不改 PPTD 生成方言词表（词表锚 0.30.0 复核结论不动）。
2. 样张：真 PPTX + PowerPoint COM 放映导出 MP4 抽帧，核对运动轨迹；COM 缺席如实告警并停。
3. 失败回退：保留 Morph 方案，spike 代码 revert，STATUS 记死路证据。

## 收尾（每阶段通用）

CHANGELOG 定版条目 → 六步全过 → check:pack 复核随包清单（红线扫描：绝对路径/专名/会话编号/密钥）→ commit → 等用户确认 push。
回滚：按阶段 commit 单独 revert；state-store 新字段前向兼容，revert 不坏旧状态。