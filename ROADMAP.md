# DeckCraft Studio roadmap

## 0.1 — 独立可用骨架（已完成）

- [x] 从 dsh-ppt-maker 2.1.0 精确 fork 源码，不改安装目录。
- [x] 保留完整 PPTD、12 个 `ppt_*` 工具、预览/导出、字体嵌入、规则质检和右侧栏工作台。
- [x] 内置 DeckCraft 技能、字体契约、连续性手册和三重验收规则。
- [x] 新增 `deck_motion_audit`，支持 PPTD 设计意图与 PPTX 实际 OOXML 两种审计。
- [x] 补充公开仓库与发布流程文档（仅在用户明确要求推送后执行推送）。
- [ ] 在全新会话中验证技能触发、工具进场与右侧栏 UI 的实际装载（0.2 交付时由用户本机复核）。

## 0.2 — 设计表达能力与可维护性（本次交付）

- [x] `deck_font_contract`：只读字体契约——逐字面（family × slot）报用量页码、来源、fsType 许可、CFF 与缺字重闸、缺失替代；与字体嵌入检查同源。
- [x] LaTeX → 原生可编辑公式：`a14:m` + OMML，独立成段 display、与文字混排行内；线性文本作旧阅读器兜底。已用 PowerPoint COM 导出页图核对分式与根式排版。
- [x] 离线图标包：Font Awesome Free 7.3.1 的 151 个图标（`fas` 92 / `far` 29 / `fab` 30），写成 `a:custGeom`，contain 等比居中；`--check` 防生成物漂移。
- [x] 折线 / 曲线 `line`：`sharp` 折线、`round` 二次/三次贝塞尔、`smooth` 平滑样条；多点线落成单形状保住 `elementId`；没写 `border` 的线按默认实线导出（否则不可见）。
- [x] 图片自定义裁剪轮廓：`cropShape custom` → 保存后把 `p:pic` 的 `spPr` 换成 `a:custGeom`。
- [x] 径向渐变：形状、边框与页面背景都透传 `path="circle"` + 中心 `fillToRect`。
- [x] 段前距 `marginTop` → `spcBef`（文字与表格单元格，逆向按 `spcBefPts` 读回）。
- [x] 右侧栏「动效」面板：只读连续性审计，结果与「质检」并列常驻。
- [x] 渲染临时根自动回退：TEMP → 会话工作区 → 工程 → 用户状态目录；`DECK_CRAFT_TEMP_DIR` 可固定。0x507 失败给出可操作诊断，不再静默。
- [x] 质检的缺字体预检渲染失败不再静默：转成 warning issue，写清原因与恢复办法。
- [x] 用户本机复核（2026-12-13 反馈「已经用过了」）：工具进场与右侧栏「DeckCraft 工作台」实际交互。宿主已升到 0.3.0-rc.1，兼容性另经四层取证：插件 `fiberPhase=active`、真调 `ppt_themes` 返 30 主题、`/deck-craft-studio/api/*` 返 401 而未注册前缀返 404（路由确实注册）、右侧栏 seat 与 `peer.principal.kind` 契约未变。面板在新版下的逐像素画面未由 agent 复核（浏览器停在登录页，未索取令牌）。

## 0.4 — 工作台意图直达（方案已定稿，待执行）

> 方案书 [docs/PLAN-workbench-intent.md](docs/PLAN-workbench-intent.md)、执行书 [docs/EXEC-workbench-intent.md](docs/EXEC-workbench-intent.md)。2026-12-14 用户拍板：元素引用一键直发；拖拽只记意图、AI 执行；动画先 Morph 近似实验、不行再试真路径动画。

- [ ] 阶段 0：宿主输入门面本机实测（insertQuote/submit 往返、忙时队列、多会话不串），结论写 STATUS；不过闸门不开工。
- [ ] 阶段 1：元素引用 + 意图条 + 一键直发（deck-intent/v1，SKILL 解析章节，不新增工具）。
- [ ] 阶段 2：拖拽记意图 + 批量发送 + 插件状态持久化（不写工程、不碰工程固定结构）。
- [x] 阶段 3：画路线 + Morph 近似实验——**已降级为实验性（2026-12-16）**：`animMotion` 动作路径确认不支持，逐页 Morph 铺链近似（N 点插 N 页）效果一般、页数膨胀，用户定案降级。详见 `docs/STATUS.md`「deck-intent 阶段 3 降级」。
- [ ] 阶段 3b（真 `animMotion`）：**未启动，需用户拍板**——思路是导出后处理注入 `p:animMotion` OOXML（不改 `@office-kit/pptx`、不动词表锚 0.30.0），失败即 revert 并在 STATUS 记死路证据。

## 后续模块

> 动效与字体的系统性升级方案见 [docs/PLAN-motion-font-upgrade.md](docs/PLAN-motion-font-upgrade.md)（现状诊断 / 动效升级 / 字体升级 / 落地方式 / 验收标准）。

> **范围决定（2026-12-13，用户）**：只做 **1、3、7**；2、4、5、6、8 本轮不做。第 1、3、7 条均已完成并经独立复核。集成（工具注册表、工具数断言、README/SKILL/AGENTS/CHANGELOG、`npm run build` 与全量验收）由主线统一收口。

1. 连续性分镜助手：**（已完成并经独立复核）** 从叙事结构生成共享对象合同，而不是给所有页强加 Morph。`deck_storyboard` 逐对相邻页给出 elementId 的复用 / 断开 / 已共享 / 改名建议，每条带理由、收益、风险与 patch 提示；核心 `src/core/deckcraft/storyboard.ts`，配方 `storyboard-guide.md`。真实工程 `wheel-ss40-1to1`（19 页）实跑通过。
2. 演讲备注与排练计时：备注已写入；页级 `advanceAfterMs` 只在逆向方言记录。缺的是生成方言的时间预算、讲稿导出与排练视图。
3. 媒体动效（P3，保守版口径）：**（已完成并经独立复核）** **说人话就是「PPT 里的视频/音频怎么播」**——点一下开始播、切到这一页自动播、播到第 8 秒暂停、循环、播完淡出、裁剪片段、跨页放背景音乐。它管的是播放器本身，不是画面特效；和 Morph（形状/文字的运动）不是一类东西。实现顺序：先在 PPTD 里做媒体占位元素；导出时保留 `p:media` 部件与页面关系（别把视频弄丢、别让页面指向空气）；在交付说明与工具返回里逐页标明哪些页因媒体而牺牲逐元素可编辑性；有 PowerPoint 时做真实播放验证。不在这一阶段做粒子/3D。
4. 高级动效探索（3D 模型 / 粒子）：**排在媒体动效保守版之后**，先不启动。**3D 模型**是 PowerPoint 原生对象（glb/gltf 经 `mc:AlternateContent` + `am3d`，可旋转、可配合 Morph），技术上能写进 PPTX；**粒子**没有原生 OOXML 表达，只能预渲染成视频（不可编辑、体积大、跨机器播放风险高），最多当片头素材。真要启动，先做「真实 PPTX + PowerPoint 放映」样张再决定；失败就回退到现有 Morph + 页内 build，不影响普通交付。
5. 图表扩展：chartex 五类（waterfall / heatmap / treemap / sunburst / sankey）与三维、曲面图在 `@office-kit/pptx` 里没有写入接口，当前落占位并建议改用 SVG 页。要做原生支持得等库提供接口，或自写 chartex 部件（工作量大，先不排期）。
6. 品牌 VI：色板、字体、Logo 安全区与母版约束（用户当前没有这类需求，暂缓）。
7. CFF/OTF 字体嵌入：**（已完成）** 裸 OTF 与 EOT 直封 CFF 经真机证明均被 PowerPoint 忽略；可行路径是 CFF → TrueType `glyf` → 现有 EOT 链，subset/full 都在真机生效。转换有损、full 体积约 4×，优先 subset；可变 CFF 拒绝。证据在 `skills/ppt-maker/reference/deckcraft/cff-embedding.md`。
8. `deck_motion_audit` 的放映验收：用 PowerPoint COM 导出 MP4 后抽帧，把「实际运动」补成可重复的证据，而不只证明 OOXML 结构。
9. 配图与代码绘制组件：**（已启动，方案书 [docs/PLAN-image-generation.md](docs/PLAN-image-generation.md)，2026-12-16 用户授权新增第 20 个工具 `deck_image_generate`）** 解决配图缺失与字体排版生硬。两条设想路线：AI 生成图片（排版好看的配图、甚至直接生成 PPT 组件图）；代码绘制可直接进 PPT 的组件/元素/自绘字体。渠道实测结论（2026-12-16）：豆包 CLI 已跑通（2 分 11 秒，1536×1536）；硅基流动 Kolors 免费模型、商汤 Token Plan（每 5 小时 1500 次）端点可达待核格式；兜底只有 Iconify 可用（免费免 key，SVG）。Pollinations 已改收费且连不上，Openverse / Wikimedia 连不上，AI Horde 匿名排队约 29 分钟不进工具。字体侧调研：Google Fonts 的刘建毛草 / 志莽行书 / 龙藏体为 OFL 可嵌入，但用户反馈「不够好看」，暂缓。**2026-12-17 更新**：P0/P1/P2/P3 均已落地——auto 兜底改为离线 `local-texture`，新增只读 doctor、最小步骤 setup、白名单确认动作 run，`configure` 后按可用只读接口验证；P3 增加豆包 CLI 版本兼容提示（2.x 基线、实测最高 2.38.4，范围外只 warning）、opt-in 诊断日志（`DECK_CRAFT_IMAGE_DEBUG=1`）与配置 `schemaVersion`/迁移。**后续待评估**：是否引入 Openverse/Wikimedia 等免费图库或新的免 key 渠道——当前真实反馈不足以支持接入不稳定/匿名服务，若启动须先补齐许可、限额、失败分类和测试再进入 auto 顺序。

每个模块必须同时具备：源码、工具 schema、测试、技能文档、真实 PPTX 验证；不接受空 UI 占位。
