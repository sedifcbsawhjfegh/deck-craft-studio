# DeckCraft Studio 实测状态

更新时间：2026-12-19（Asia/Shanghai）

本文件只记**已执行并留有证据**的状态；未验证的项目一律写在「已知限制」里，不当成能力宣传。文中不含开发机绝对路径，工程一律以仓库内相对路径或工程名指代。

## 身份与基线

| 项 | 证据 |
| --- | --- |
| 包名 / 版本 | `deck-craft-studio`，`package.json` v0.4.0 |
| Fork 基线 | dsh-ppt-maker 2.1.0，提交 `d2472187919bb3e3e51410cd9f6456be6390b5e6` |
| 发布状态 | GitHub 公开仓库 `sedifcbsawhjfegh/deck-craft-studio`（`main`，0.4.0 提交 `4208ff9`）；npm `deck-craft-studio@0.4.0` 已于 2026-12-19 发布并成为 `latest`（发布经 npm 异步处理约 2 分钟，期间 registry 临时显示 `0.0.0-stage` 占位） |
| 运行依赖 | 未声明/未导入 `dsh-ppt-maker`；自带 office-kit、libreoffice-kit、PPTD、工具与工作台；运行期依赖含 `temml`、`mathml2omml` |
| 许可 | MIT；上游与 DeckCraft 原作者版权保留；Font Awesome Free 图标按 CC BY 4.0 署名（见 `THIRD_PARTY_NOTICES.md`） |

## 注册面（20 个工具）

| 组 | 工具 |
| --- | --- |
| 工程与编辑 | `ppt_create`、`ppt_themes`、`ppt_edit`、`ppt_undo`、`ppt_redo`、`ppt_open` |
| 页面与渲染 | `ppt_svg`、`ppt_render` |
| 质检与发布 | `ppt_check`、`ppt_export` |
| 改稿 | `ppt_import`、`ppt_patch` |
| 轮盘配方 | `ppt_wheel_recipe`（章节导航环）、`ppt_compass_wheel_recipe`（章节罗盘 mechanical/compass/dial）、`ppt_arc_window_recipe`（弧形亮窗折射窗） |
| 只读审计 / 规划 | `deck_motion_audit`（连续性 + motion-design 设计规则）、`deck_storyboard`（分镜阶段建议 elementId 复用/断开/改名）、`deck_font_contract`（字体契约）、`deck_visual_balance`（视觉平衡） |
| 配图 | `deck_image_generate`（auto：豆包 CLI → 硅基流动 → 商汤 → local-texture 本地纹理；Iconify 需显式选择或允许降级；doctor 只读体检 / setup 步骤 / run 白名单确认动作；原子落盘、同名保护、许可元数据；只写 media/，不改页面与 revision） |

工具名集合与注册数由 `tests/tools-e2e.test.ts`、`tests/host-contract.test.ts`、`tests/host-bundle.test.ts`、`scripts/smoke-isolated.mjs` 硬断言。

## 工作台面板重设计（2026-12-19）

面板（DSH 右侧栏「DeckCraft 工作台」）按宿主 0.3.0 的设计语言整份重做，目标是与原生界面同调、可直接商用。本轮只动 `client/` 与预览桩，宿主半侧无改动（重建后 `lib/index.js` 与 HEAD 逐字节相同）。

| 项 | 做了什么 |
| --- | --- |
| 样式层 | `client/styles.ts` 整份重写：面板 token 层 `--ppt-*` 全部映射宿主 `--dsw-*`（逐个带兜底）；字号只留 11/12/13/14 四档、圆角只留 4/8/12/16（画布内的 pt 坐标元素除外）；结构线统一 0.5px 发丝线 + `border-l3`；焦点环直接吃 `--dsw-focus-ring-width/color`（不在面板根上再起别名，否则会挡掉宿主 pointer 模态下的 transparent 抑制）；hover 全量 `@media (hover:hover)` 门控、`:active` 走 interactive-bg-active、禁用态 opacity .4 + not-allowed；错误 / 成功 / 警告改走 `--dsw-alias-state-*`（原先用的 `--dsw-alias-label-status-error` 宿主并不存在）；画布底用 `--dsw-alias-bg-document-preview`、页片用 `--dsw-elevation-prominent`；菜单走 MenuSurface 同款（毛玻璃 + prominent + radius lg） |
| 顶栏 | 38px 头 + 28px 图标钮 + 单一实心主按钮「导出」；「宿主自检」收进「诊断」图标钮，默认不常驻；窄栏（480）不再溢出 |
| 图标 | 全部改宿主同款描边体系：16 视框 / 1.35 描边 / 圆头圆角 / 只吃 currentColor |
| 缩略图 | 页码徽标常驻左下；复制 / 删除改 22px 图标钮，hover 或键盘聚焦才浮出（触屏常驻）；插入指示条与载入条统一胶囊圆角 |
| 右栏 | 修掉「选中元素后属性面板不渲染」：展开态改为从 selection 直接派生（`rightOpen = Boolean(selectedId) && dismissedFor !== selectedId`），手动收起只记被收起时的元素 id |
| 反馈 | 冲突 / 外部修改横幅在窄栏下按钮整块换行右对齐；瞬时消息只走页脚状态条（去掉与之重复的错误横幅），错误提示在状态条内给关闭钮；质检 / 动效结果面板共用 `.ppt-sheet`，列表内滚 |
| 版本历史 | 行改两行（版本号 + 标签 + 时间同行右对齐）；预览区含翻页与「恢复到此版本」 |
| 预览桩 | `scripts/preview/main.tsx` 的 hostTheme 换成逐值对齐 0.3.0 的深浅两套真实 token；新增 `#view=qa\|motion\|conflict\|history`、`#empty=1`、`#debug=1\|open`、`pick=<rev>` |

验收证据：改造后 19 张无头截图（480 / 760 / 1200 × 深浅，以及诊断、空态、质检、动效、冲突、版本历史含预览态）逐张目视；静态审计确认样式里没有死规则、组件没有未定义类名（唯一一处 `ppt-rail-handle-left` 已删）。窄栏验收一律用 480：无头 Edge 的窗口宽度有 480 下限，用 420 截图会裁出「假溢出」。

## 配图生成渠道（2026-12-16）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 工具 | 已落地 | `src/tools/deck-image-generate.ts` 注册 `deck_image_generate`（第 20 个工具）；`src/core/image/`：`generate.ts`（编排）、`doubao-cli.ts`、`siliconflow.ts`、`sensenova.ts`、`iconify.ts`、`config.ts`、`png.ts`、`save.ts`、`run.ts`、`types.ts` |
| 优先级 | 已落地 | `auto`：doubao-cli → siliconflow → sensenova → iconify；第一个就绪即用；执行失败 auto 顺延；显式 provider 不回退；全部失败返回 `AllProvidersFailed` + `manual`，不抛异常 |
| 接口核对 | 已核对（两处与方案书初稿不同） | 硅基流动官方返回键是 `images[0].url`（不是 OpenAI 的 `data[0].url`，两者库内都兼容）；商汤端点是 `https://token.sensenova.cn/v1/images/generations`（不是 `api.sensenova.cn`），请求体 `size/output_format/response_format/watermark/prompt_extend`，`size` 需 32 的倍数、512–4096、比例 ≤3:1（库内自动规整） |
| 配置 | 已落地 | `$DSH_HOME/deck-craft-studio/config.json`（与 state.json 同级，原子写、损坏按默认）；`configure: { provider, apiKey }` 只写配置不生图；返回只给前 4 位 + `***`。实现放在 `src/core/image/config.ts`（不是方案书的 `plugin/host/config-store.mjs`：读它的工具随 `lib/index.js` 运行，TS 侧不能静态 import `.mjs`，放 core 才进打包产物） |
| 单测 | 初版 31 passed；P0 加固后 37 passed | `tests/image-generate.test.ts`：优先级 / 显式不回退 / Iconify 显式降级与许可 / 全失败 / configure 校验与不回显 key / 豆包输出解析 / PNG 校验 / 配置读写 / 提示词模板 / 尺寸规整 / 原子发布与同名保护 |
| SKILL 配方 | 已写 | `skills/ppt-maker/SKILL.md`「配图生成」章节；frontmatter 工具数 19 → 20 |
| 已验证 / 未验证 | 机器测全部通过；**真机验收未做** | 真机待办：新会话 invoke 后工具表 20 个；豆包 CLI 实际出一张图落进 `media/` 并 `ppt_edit` 引用可渲染；缺 key 的 `needConfig` 文案可照做；全部渠道不可用时降级符合预期。方案书阶段只实测过豆包 CLI 能出图（2 分 11 秒 1536×1536 PNG）与 Iconify 可达，硅基流动 / 商汤只核对到官方接口格式（无 key 未真调） |

## 配图渠道 P3 稳态运营（2026-12-17）

- **豆包 CLI 版本提示**：已知兼容范围 2.0.0–2.38.4（实测最高 2.38.4）。`probeDoubaoCliDetailed` 记录 `versionStatus`（verified/newer_untested/older_untested/unknown）与 `versionWarning`；范围外或读不到版本仍判 `ready`，warning 同时进入 doctor 详情、setup 的 `warnings` 和实际走豆包的生图结果 `warnings`。不把未知版本直接判死。
- **opt-in 诊断日志**：新增 `src/core/image/debug-log.ts`，仅当 `DECK_CRAFT_IMAGE_DEBUG=1/true/yes/on` 时写 `$DSH_HOME/deck-craft-studio/image-debug.log`。覆盖 `generate`、`generate.attempt`、`doctor`、`doctor.check`、`configure`、`key.verify`、`run` 阶段，记录平台/架构、渠道/操作、耗时、状态/错误类型；只对显式 `detail` 做统一脱敏并截断 240 字，不传入提示词、请求体、子进程输出或原始 key。关闭时零写入，写日志失败被吞掉不影响主流程。
- **配置 schemaVersion**：`IMAGE_CONFIG_SCHEMA_VERSION = 1`，`ImageConfig.schemaVersion?` 可选兼容旧构造；`migrateImageConfig` 把无版本旧配置按版本 0 读取并补齐 provider/渠道默认值，`saveImageConfig` 统一写出 `schemaVersion: 1`。未来版本、非法版本按已知字段读取，损坏文件回默认配置，不炸工具。
- **再评估免费图库**：本轮未新增 Openverse/Wikimedia 或匿名免 key 渠道。真实反馈仍以 AI 渠道（装好豆包 CLI 后可用）和离线纹理为主，无足够证据支持接入不稳定服务；后续若评估须先补齐许可、限额、失败分类与测试。
- **测试**：`tests/image-p3.test.ts` 8 条；配图四组定向共 70 条通过；全量串行 `npx vitest run --no-file-parallelism` 为 **84 passed / 1 skipped 文件，771 passed / 3 skipped 用例**（退出码 0，无超时）。
- **真机验证（2026-12-17，隔离 DSH Web + 真实模型）**：
  - 启动时设 `DECK_CRAFT_IMAGE_DEBUG=1`，环境含本机真实豆包 CLI（2.38.4，已登录、后台服务已开启），配置目录预置一份无 `schemaVersion` 的旧版 config（含测试用 key）。
  - `doctor` 首次读取旧版配置成功（返回脱敏 `sk-l***`），并识别 doubao-cli 为 `ready`、显示版本 `2.38.4` 且无版本 warning；`setup` 返回“已可生图：默认优先使用 doubao-cli”；随后 `configure` 写入新的测试 key，硅基流动真实请求返回 HTTP 401 并判 `invalid_key`，落盘配置升级为 `"schemaVersion": 1`；再次 `doctor` 显示新 key 脱敏 `sk-p***`。
  - 指定 `provider: "local-texture"` 生成 `p3-deck/media/p3-tex.png`（32,843 字节），render 首行正确标注“已使用本地纹理底图（非 AI 插画）”。
  - `image-debug.log` 共 32 行，包含 `doctor`/`doctor.check`/`key.verify`/`configure`/`generate` 阶段；全文件检索确认不含完整测试 key、旧 key、`Bearer sk-`、提示词唯一标记 `P3-DEBUG-SECRET` 或“几何底纹”文本。
  - 清理说明：临时隔离环境与测试工程在验收后删除。

## 配图渠道 P1/P2 落地（2026-12-17）

- **auto 兜底**：`doubao-cli → siliconflow → sensenova → local-texture`。`local-texture` 纯 Node 离线编码 PNG（4 种风格、同输入同字节、单边 ≤2048、总像素 ≤4,194,304），`quality:"texture"`、`degraded:true`、`license.kind:"plugin-generated"`；render 首行固定写“已使用本地纹理底图（非 AI 插画）”。
- **doctor/setup/run**：`action:"doctor"` 只读体检 8 项且不安装/不启动/不登录/不生图；`action:"setup"` 只推荐一个渠道并输出去重步骤；`action:"run"` 仅允许 `install_doubao_cli`、`start_doubao_service`、`check_doubao_login`，有副作用动作必须 `confirm:true`，argv 固定、登录交还用户。
- **configure 验证**：硅基流动按官方只读 `GET /v1/models` 验证并区分 401/403/429/5xx/超时/网络错误；商汤暂无可核对只读接口，只做格式校验并明确 `verified:false, formatOnly:true`。验证失败保留配置。
- **测试**：`tests/image-p1.test.ts` 9 条、`tests/image-p2.test.ts` 16 条；`tests/image-generate.test.ts` 37 条（auto 语义已更新）。真机验证结果见下节。

## 配图渠道 P1/P2 真机验证（2026-12-17）

在隔离的 DSH Web 实例（独立 `DSH_HOME`、去掉豆包 CLI 所在目录的 `PATH`、空 `APPDATA`）中由真实模型经 `ppt-maker` 技能调用工具，结果为：

- **P1 离线兜底**：不指定 provider 调用 `deck_image_generate`，真实走 `local-texture`，落地 `media/wheel-hub.png`（29,334 字节，1024×1024，`geometric`），返回文案明确为“本地纹理底图（非 AI 插画）”；随后 `ppt_wheel_recipe` / `ppt_edit` 引用该图，`ppt_check` 通过（106 条，均为 warning），默认 LibreOffice 渲染出 `page-01.png`，`ppt_export` 导出单页 PPTX 成功。
- **P2 体检与配置**：`doctor` 正确报告 runtime/filesystem/npm/iconify/local-texture 就绪、豆包 CLI `not_installed`、硅基流动与商汤 `missing_key`，不触发安装或生图；`setup` 推荐豆包并给出 5 步；`run install_doubao_cli` 不带 `confirm` 只返回待确认、不执行；带 `confirm` 后固定 argv 执行并如实报错；`configure` 写硅基假 key 后真实请求返回 HTTP 401 并判 `invalid_key`，商汤返回 `saved:true, verified:false, formatOnly:true`。
- **真机暴露并修复**：`run` 返回缺 `action:"run"` 导致未确认预览被误渲染成“已生成配图”；商汤 `formatOnly` 场景文案把未验证 key 说成“可直接生图”。两处已修并补测试，配图三文件 62 条单测通过；修复后重启隔离实例再次由真实模型调用 `run install_doubao_cli`（不带 confirm），返回“需要你先确认，尚未执行：全局安装豆包 CLI…”并正确展示命令、影响与耗时，未触发安装。
- **测试环境限制**：全量串行跑时本机 CPU 持续满载，`check-pack`、`qa-ledger`、`host.test.ts` 的 `open-menu`（均 20s 超时）与 `reverse-corpus` 的 `tpl-badge-red-desens`（120s 超时）超时；这些属于既有重文件在负载下的超时，未观察到与本次改动相关的断言失败。

## 配图渠道 P0 商用加固（2026-12-17）

依据 `docs/PLAN-image-onboarding.md` 第一期，只扩展第 20 个工具，不新增工具：

- **降级语义变更**：auto 链改为 `doubao-cli → siliconflow → sensenova`，不再默认退 Iconify；只有显式 `provider: "iconify"` 或 `allowIconFallback: true` 才获取图标。成功产物新增 `quality`（`generated` / `icon`，`texture` 留给 P1）、`degraded`、`license`。
- **许可**：Iconify 下载前读取 `/collections?prefix=` 的作者与许可证（实测 `mdi` 为 Apache-2.0）；许可无法确认时 fail-closed，不保存 SVG。AI 渠道返回服务条款提示，不虚构 SPDX。
- **文件安全**：图片先写同目录临时文件、校验格式后 rename；默认不覆盖已有素材，冲突自动分配 `-2/-3` 文件名，`overwrite: true` 才替换；默认文件名加入随机段。
- **豆包探测无副作用**：`probeDoubaoCli()` 不再自动执行 `--service-start`；未安装、未登录、服务未开启、平台不支持分别返回稳定 code 与修复文案。
- **配置安全**：configure 前校验 key 最小格式与 `Bearer` 误粘贴；配置文件非 Windows 尝试 0600；错误输出统一脱敏已知 key、Bearer、token/signature 等参数。
- **测试**：`tests/image-generate.test.ts` 扩到 37 条，覆盖新降级语义、许可未知、同名保护、原子发布、非法内容清理、key 校验与“不自动启动服务”。定向注册面、typecheck、build、check:mounts、check:pack（252 文件）与 smoke（20 工具、真实 PPTX/PDF）通过；全量串行首轮 736 passed / 2 个重文件 120s/60s 超时 / 3 skipped，单独重跑 `reverse-corpus` + `tools-e2e` 共 28 条全部通过，等价 738 passed / 3 skipped。

## 0.3.0 新增能力（分镜 / 媒体 / CFF 嵌入）

| 能力 | 实现位置 | 证据 |
| --- | --- | --- |
| `deck_storyboard`（第 19 个工具） | `src/core/deckcraft/storyboard.ts` + `src/tools/deck-storyboard.ts` | 逐对相邻页给 elementId 复用/断开/已共享/改名建议，带理由与 patch 提示；`tests/deck-storyboard.test.ts`；配方 `storyboard-guide.md`；ROADMAP 记录真实工程 `wheel-ss40-1to1`（19 页）实跑通过 |
| 媒体元素（`elementType: media`） | `src/core/engine/officekit.ts` 的 `buildMedia` + `src/core/pptd/schema.ts` | 视频/音频写 `p:media` + rels + `p:timing`；click/auto、裁剪、循环、播完行为、跨页 BGM、音量/静音；`tests/media-element.test.ts`（tiny-mp4/mp3 fixture）；配方 `media-playback.md`；spec §6.9 |
| CFF/OTF 字体嵌入 | `src/core/fonts/cff-to-ttf.ts` + `embed-pipeline.ts` | CFF → TrueType `glyf` → 现有 EOT 链；真机 PowerPoint subset/full 均验证生效（唯一族名 + 无嵌入对照像素哈希不同，见 `cff-embedding.md`）；`tests/fonts-cff.test.ts`；可变 CFF 拒绝 |

## 宿主输入门面实测（deck-intent 阶段 0）

使用者于 2026-12-15 在真实 DSH 会话里点按工作台「宿主自检」面板的三个实测按钮并截图回传；逐项结论如下（宿主为使用者本机安装版，面板报告与对话内消息为证）。

| 项 | 结果 | 证据与说明 |
| --- | --- | --- |
| 契约核实 | 已完成 | 从宿主安装包提取输入门面类型契约（SessionInput / InputActions / IConversation）与官方队列面板的真实取用路径（`sessions.scope` → `actx.get('conversation')` → `input.for(actx)`），结论落在 `docs/PLAN-workbench-intent.md` |
| 路线乙·会话输入门面 | **实测通过** | `conversation.input.for(actx)` 解析成功，insertQuote / setDraft / addReferences / canInsertReferences / submit / notify 全部在位；「测试一·引用直发」经 insertQuote+submit 后，引用块（摘要 + deck-intent/v1 JSON 原文）出现在会话消息里 |
| 路线丙·整条直发 | **实测通过** | 「测试二·文本追加」经 `conversation.send` 整条进入会话（排队回合），纯文本消息在对话内可见。该次调用从路线乙降级而来（insertQuote 在忙期抛出被捕获），降级链按设计工作 |
| 路线甲·槽位动作面 | **实测通过**（2026-12-16 复测） | 实测 props 平铺键为 sessionId、inputActions、useXxx 钩子等——动作面**嵌套在 `props.inputActions`**，不在 props 本身（首版适配层读错位置报 ✗）。修正为优先读 `props.inputActions`（平铺形态保留防御）后复测：通道报告 5×「✓ [路线甲·槽位动作面] 已由槽位动作面直发（insertText+insertQuote+submit）」，真会话端到端的一键发送同样经此路线入对话 |
| 引用芯片（addReferences） | **死路（自定义 source）** | 芯片插入返回 true 且输入框可见「@元素 …」，但提交时宿主横幅报 `slash: no serializer for reference source "deck-craft-studio"`——宿主没有自定义 source 的序列化器，消息发不出去，芯片滞留草稿。结论：deck-intent 不走芯片路线，主路用路线乙引用块；适配层返回值已改为「插入并触发提交，发送与否以对话内实际出现为准」，不再宣称已发送 |
| 忙时入队 / 提交期按钮行为 | **未实测** | 会话运行中发送是否入 next-turn 队列、`canInsertReferences()` 忙期表现，尚无落盘证据 |
| 多会话不串 | **未实测**（代码层有守） | 适配层只走 `sessions.scope(sessionId)` 会话作用域、不回落根作用域（单测覆盖）；两个真实会话各开工作台的交叉实测未做 |

阶段 0 闸门判定：直发往返（路线乙、丙）通过 → 允许进阶段 1；路线甲复测已随阶段 1 的真会话验收补做并通过；忙时入队与多会话交叉仍待实测。

## deck-intent 阶段 1（元素引用 + 意图条 + 一键直发）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 意图格式与纯逻辑 | 已落地 | `client/intent.ts`：deck-intent/v1（fenced JSON、坐标与 PPTD 同系 pt、载荷带 deck 尺寸、1-based 页号、snapshot 只取相关字段）；`tests/client-intent.test.ts` 9 条 |
| 意图条 UI 与 store | 已落地 | `client/components/IntentBar.tsx`（输入框 / 发给 AI / 记一条 / 逐条删除 / 全部发送）、Stage 选中元素角标「记意图」、store 意图状态（切工程清、同工程强制重载保留）；client-store 意图用例 6 条（含「不产生编辑请求、revision 不动」断言） |
| 模型侧契约 | 已落地 | `skills/ppt-maker/SKILL.md`「工作台意图（deck-intent/v1）」章节：校验 → ppt_edit 执行 → 动效审计 → 渲染回读 → 逐条回执；纯引用（空 note）只确认收到不自作主张改 |
| 预览页 | 已重出 | `npm run build:preview`（意图条在预览里可攒意图，发送按钮禁用并说明「预览模式没有宿主直发通道」） |
| 真会话端到端 | **实测通过**（2026-12-16） | 真实 DSH 会话全流程走通：选中第 4 页标题 → 意图条填「把这个标题的字号从 32 改成 36」→「发给 AI」→ deck-intent/v1 引用块（含 snapshot）入会话 → 模型定位工程执行（`pages/04.page` 标题 fontSize 32→36，manifest revision 与 checksum 同步更新，导出 `轮盘章节导航-fontsize36.pptx`）→ 渲染回读一致（工作台重载新版，Inspector 字号显示 36）→ 回执（产物表 + 「字号 36pt 在当前 bounds 内未超出」）。已知注意点：载荷 `project` 为工程 id 非路径，模型需自行在磁盘定位工程目录，全盘搜索会超时（实测中模型自行缩小范围后命中） |

## deck-intent 阶段 2（拖拽 move 意图 + 意图持久化）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| move 纯逻辑 | 已落地 | `client/intent.ts`：`moveIntent()`（from/to bounds，x/y 取整、w/h 不变，越界或缺字段返回 null）、`screenDeltaToPt()`（按画布缩放换算屏幕位移）、`intentLabel()`（reference/move/motion-path 芯片文案）；`tests/client-intent.test.ts` |
| 画布拖拽 ghost | 已落地（待真机拖拽验收） | `client/components/Stage.tsx`：选中元素 pointer 拖拽，3px 阈值区分点击；拖动中只改 DOM `transform` 画 ghost、不发编辑请求；松手换算 pt 调 `addMoveIntent`，拖拽后补发的 click 被吞；文本编辑态禁用拖拽；`styles.ts` 加 `ppt-element-draggable`（move 光标 + touch-action:none）。无头预览无法模拟真实 pointer 拖拽，**真机拖拽与误触率待下轮在 DSH 内验收** |
| 会话/工程持久化 | 已落地 | `state-store.mjs` 会话状态新增按工程分桶的 `intents`（旧档缺字段返回 `{}`，无会话仍为 null；`saveSession` 不传 intents 时保留盘上原值；`loadIntents/saveIntents`，空数组删该工程字段）；`store.mjs` 的 `persistSession` 明确不碰 intents；`routes.mjs` 新增 `GET/POST /api/intents`（统一鉴权 + 会话/工程解析，POST 校验数组、每条字符串 kind、上限 200 条，未知 key 404）；`client/api.ts`、`client/store.ts` 接入：300ms 防抖保存、切工程前立即 flush、切回异步恢复（本地 id 重新分配、不入库）、`closeLocal` 取消待存且不用空列表覆盖磁盘、`dispose` best-effort flush |
| 测试 | 定向通过 | `client-intent` / `client-store` / `host` / `persist-state` 四个文件 **91 passed**（含 /intents 往返、400/404、旧 state 兼容、空数组清字段、防抖剔除 id、切工程 flush/恢复、关闭不覆盖）；全量串行验收见下方「已执行命令」。 |
| 预览与文档 | 已更新 | `scripts/preview/main.tsx` 的 `#intent=1` 钩子补一条 move 示例并 mock `/intents`；README 中英文、CHANGELOG Unreleased 同步 |

## deck-intent 阶段 3（画路线 + Morph 铺链配方）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 采样简化纯逻辑 | 已落地 | `client/intent.ts`：`rdp()`（迭代实现，默认 tol 4pt）、`resampleByArcLength()`（按弧长等距重采样）、`motionPathIntent()`（简化 → 封顶 12 点 → 取整；不足 2 点 / 全重合 / 缺 elementId → null）；`tests/client-intent.test.ts` 新增 11 条 |
| 画路线 overlay | 已落地（待真机画线验收） | `client/components/PathDrawOverlay.tsx` 全画布透明 SVG（viewBox 同 pt 系）；采样最小间距 6pt、坐标 clamp 到画布内；实时虚线折线、已记路线回显（折线 + 首尾圆点，从 `state.intents` 派生）、Esc 取消；`Stage.tsx` 选中框新增「画路线」按钮，画路线模式禁拖拽；`styles.ts` 加 `.ppt-pathdraw*`。无头预览无法模拟真实 pointer 拖画，**真机画笔手感与误触待下轮在 DSH 内验收** |
| store | 已落地 | `client/store.ts` `addMotionPathIntent()`：同元素同页重画替换旧路线，只 patch 意图并走既有 300ms 防抖持久化，不写工程、revision 不动；`tests/client-store.test.ts` 新增 5 条 |
| 模型侧配方 | 已落地 | `skills/ppt-maker/SKILL.md`「motion-path 的 Morph 铺链配方」：N 点插 N 页、每页只放该元素、同名 elementId、禁入场、morph 800–1200ms、`deck_motion_audit` 零 duplicate-entrance + `ppt_render` 回读、回执写页数且不承诺真路径动画 |
| 宿主改动 | 无 | 阶段 3 零宿主改动，`/intents` 路由与 `state-store.mjs` 未动 |
| 预览与文档 | 已更新 | `scripts/preview/main.tsx` 的 `#intent=1` 钩子补一条 motion-path 示例（三条芯片入镜）；README 浅/深图重截；README / README_en、CHANGELOG Unreleased 同步 |
| Morph 路线近似实验 | **待做**（需 `ppt_*` / `deck_*` 工具的真实会话） | 本会话没有 PPT 工具，未跑实验工程、未出图；不伪造评级 |
| 真机验收 | **待做** | 手画画线 → 发给 AI → 模型按配方铺链 → 回读位置一致；留给用户或有 GUI 的会话 |

## deck-intent 阶段 3 降级（2026-12-16）

阶段 3 画路线功能**降级为实验性**，不启动阶段 3b（真 `animMotion` 注入）。代码一字未删（`motionPathIntent` / `rdp` / `resampleByArcLength` / `PathDrawOverlay` / `addMotionPathIntent` 全部保留），只改标注与文档。

**真机画线验收结论**（用户在工作台实画一条路线后反馈）：

- 交互可用：路线能画、能记、能持久化。
- 回显条件过严：`client/components/Stage.tsx:50-53` 要求「当前页 = 意图所在页」且「选中该元素」才显示路线，用户反馈需要手动切页才能看到——降级后**不修**，如实记在此处。
- 下游无法兑现：motion-path 只能用 Morph 逐页铺链近似，12 个途经点 = 插 12 页，每页只剩这一个元素、其余全是背景，放映时是连续换页而非连续运动；插在原文中间还会切断内容流。用户判断「效果一般」，定案降级。

**`animMotion` 不支持的证据**（DSH 会话实测核对）：

- PPTD `Animation` 接口（`src/core/pptd/schema.ts` 约 547 行）只有 `effect` / `direction` / `trigger` / `durationMs` / `delayMs` / `build` 等字段，**没有 `points` / `motionPath`**。
- `applyAnimations`（`src/core/engine/officekit.ts` 约 2159 行）调 `setShapeAnimation` 时只转发上述已知字段，**不写任何路径数据**。
- 库层 `setShapeAnimation(shape, opts: AnimationOptions)` 未暴露可用的路径插值入口。
- 历史结论「`animMotion`（动作路径）不支持」成立。

**同步改动**：`skills/ppt-maker/SKILL.md` 的铺链配方加「（实验性）」标题与「不是路径动画」提示块、第 2 步的 motion-path 半句加「（实验性）」；`README.md` / `README_en.md` 的 motion-path 句加实验性标注与代价说明；`CHANGELOG.md` 记一条；`ROADMAP.md` 把阶段 3b 标为「未启动、需用户拍板」。

**真机遗留（未解）**：DSH 实验会话的 `wheel-label-b` 文字溢出 blocker（高度 20 装不下 18pt 文字，溢出 15.8px，建议高度 ≥38）与意图快照过时问题在 DSH 侧未处理；实验工程 `deckcraft-wheel-nav-final\deck` 仍是 6 页、revision 31。

## 轮盘章节页重叠与配图变形根治（2026-12-18）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 根因 | 已定位（坐标级） | 旧配方 hub 排在遮罩**之上**、右沿 330 伸出视窗 280；章节配图左沿 302 压住轮毂；配图与左扇段同源；`fit:"cover"` 被引擎当 `fill` 拉伸（方形图进 164×398 竖框，纵向约 2.4 倍变形）。方案与决策见 `docs/PLAN-wheel-content-guard.md` |
| 配方 | 已改 | 轮心 (210,270)、hub 半径 80（右沿 290，距视窗线 10pt）、视窗 `x=0–300`；z-order 改为 hub / hub 字在遮罩之下；返回 `contentX=345` 与 `contentZone`；新增可选 `panel`（右侧深色章节面板）；视窗线补进配方；新增 2 条几何自检警告 |
| 引擎 | 已改 | `fit` 同时认字符串与 `{mode}`；`cover` 按原图尺寸写真 srcRect（真裁切，不变形），显式 `crop` 优先；缺省仍按拉伸兼容旧工程，但宽高比偏离原图 >6% 给构建告警；中日韩文字自动补 `lang` + `eaLnBrk` + `hangingPunct` |
| 质检 | 已加 | `deck_visual_balance` 新增 `wheel-nav` 类别：正文压轮毂圆 / 进入视窗 = blocker；hub 排在遮罩之上、hub 伸出视窗、同页图片同源 = warning（opacity < 0.6 的纹理不计）。视窗从遮罩路径解析，不依赖配方常量 |
| 测试 | 已过 | `tests/wheel-nav-recipe.test.ts` 15、`tests/visual-balance-wheel.test.ts` 6、`tests/engine-image-fit.test.ts` 9；`npx tsc --noEmit` 通过 |
| 真实工程复核 | 已跑 | 旧样板工程 10 页跑守卫：4 个章节页全部命中（配图压轮毂 blocker + hub 排序 / 出视窗 / 同源图 warning），与坐标级分析一致 |
| 未做 | — | 样板成品（PPTX/PDF/MP4）未按新配方重出；封面→第一章 Morph 遮罩鬼影（约 0.6s）未治理；WPS 未验证；旧工程不会自动变好看，需用 `ppt_wheel_recipe` 重新生成再跑守卫清理 |

## 引擎词表复核（2026-12-14）

依赖实际为 `@office-kit/pptx@0.30.0`，而规格与 `schema.ts` 的版本锚曾写作 0.24.0。用一次性脚本把 `ANIMATION_ENTRANCE` / `ANIMATION_EMPHASIS` / `ANIMATION_EXIT` / `TRANSITION_EFFECTS` / `TRANSITION_PRESETS` 与引擎类型声明逐项对拍：动画 95 项、转场 42 项、`prstTrans` 预设 12 项，**双向集合差为空**。结论：词表无漂移，锚已更新为 0.30.0；升级引擎时必须重新对拍（写错名字会静默失效，没有报错）。复核脚本与输出留在本地 `.artifacts/`，不入包。

## 0.2.1 新增能力（轮盘成熟化）

| 能力 | 实现位置 | 证据 |
| --- | --- | --- |
| 章节罗盘三种风格 | `src/core/deckcraft/compass-wheel-recipe.ts` | `mechanical` 四色扇面 / `compass` 单色空心 / `dial` 36 刻度分弧；`tests/compass-wheel-recipe.test.ts` |
| 罗盘三项增强 | 同上 | `themePack`（academic/tech/civic）、`intraStepDeg`（章内微转，夹逼 ±扇面角×35%）、`hubMarkColor`（轮毂字色）；单测覆盖 |
| dial 整弧刚性旋转 | 同上 | 章界整体退一格，不再逐刻度弦线平移（修掉「刻度各自漂移」） |
| 弧形亮窗配方 | `src/core/deckcraft/arc-window-recipe.ts` | 与 `skills/ppt-maker/reference/deckcraft/arc-window-wheel.json` 逐值对拍；防漂移测试 `tests/arc-window-recipe.test.ts` |
| 页面背景图出血 | `src/core/engine/officekit.ts` 的 `applyBackgroundFillRect` | `background.fillRect` 写进 `a:stretch/a:fillRect`；`tests/engine-deckcraft-gaps.test.ts` 5 条 |
| 背景素材缺失终止契约 | 同上 | 背景与元素一致抛 `MediaLoadError`，不再吞成 warning |
| motion-design 设计规则 | `src/core/deckcraft/motion-audit.ts` | 指针指向、转角表达进度、正文贴轮盘、轮毂字居中；折射窗与洞内正文按几何豁免 |

## 0.2 已有能力（保留）

| 能力 | 实现位置 | 证据 |
| --- | --- | --- |
| `deck_font_contract` | `src/core/fonts/contract.ts` + `src/tools/deck-font-contract.ts` | 逐字面报使用页/来源/fsType/CFF 与缺字重闸 |
| LaTeX → 原生公式 | `src/core/engine/formula.ts`（temml → MathML → mathml2omml） | 19 条单测；PowerPoint COM 导页图确认分式/根式排版；LibreOffice 预览显示线性兜底（预期） |
| 离线图标包 | `src/core/engine/icon-data.ts` + `icons.ts` | 151 个图标（fas 92 / far 29 / fab 30）；`--check` 一致 |
| 折线 / 曲线 line | `officekit.ts` 的 `lineGeometry` | sharp/round/smooth、单形状保 `elementId` |
| 图片自定义轮廓 | `src/core/engine/pic-geometry-patch.ts` | 保存后 `p:pic` 的 `spPr` 为 `a:custGeom` |
| 径向渐变 | `officekit.ts` 的 `RADIAL_GRADIENT` | 形状与页面背景都写 `<a:path path="circle">` + `fillToRect` |
| 段前距 `marginTop` | `applyParagraphMetrics` | 文字与表格单元格写 `a:spcBef` |
| 右侧栏「动效」面板 | `client/components/Toolbar.tsx` + `plugin/host/routes.mjs` | 宿主路由测试通过；预览 HTML 已重出 |
| 渲染临时根回退 | `src/core/export-pipeline.ts` | TEMP 失败自动回退工作区，并写进质检 warning |
| 预览保真策略 | `src/core/render/fidelity.ts` + `powerpoint-com.ts` | 失真特性扫描；风险页可升级 PowerPoint 实渲，不可用时降级并如实告警 |

## 已执行命令（最近一次全量）

| 检查 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过（host + client 两份 tsconfig） |
| `npm run build` | 通过；`lib/index.js` 1,451,286 B（轮盘配方 / 引擎 / 质检改动后重建）、`lib/client.js` 325,823 B（内容未变） |
| `npm run build:preview` | 通过；README 浅/深截图按 `#intent=1` 重出（含引用 + move + 运动路线三条芯片与路线回显） |
| `npm run check:mounts` | 全绿 |
| `npm run check:pack` | 通过，252 个包文件（入口/图标/挂载/白名单齐全） |
| **全量 Vitest** | **83 files passed / 3 failed / 1 skipped；788 tests passed / 5 failed / 3 skipped；约 1230s**（串行 + 12GB 堆；SVG 环境已就绪）。5 条失败**全部是 TestTimeoutError**：`chart-pattern-labels` 1 条（120s）、`qa-ledger` 2 条（20s）、`reverse-corpus` 2 条（120s，`tpl-badge-blue-desens` / `tpl-badge-red-desens`）。其中 `qa-ledger` 与 `chart-pattern-labels` 已在干净树（`git stash push -u`）复跑得到同样超时，判定为既有重文件在本机负载下的超时，非本次改动引入；`reverse-corpus` 两条与 `chart-pattern-labels` 同属 tpl-badge 语料族，未单独做干净树基线。字体用例依赖系统 PATH 里有 `reg.exe`，精简 PATH 下会假失败（非代码回归） |
| `npm run check:build` | 提交后按 HEAD 校验两个产物无漂移 |
| 独立 smoke | `node scripts/smoke-isolated.mjs` 通过（19 工具、2 页渲染、质检 pass、PPTX+PDF postflight ok、成品审计 2 页 Morph byObject），结果落 `.artifacts/isolated-smoke-*/result.json` |

本轮（轮盘章节页根治）只重跑了 `typecheck`、`build` 与全量 Vitest；`build:preview`、`check:mounts`、`check:pack`、独立 smoke 四行仍是上一轮全量验收的记录，未在本轮重跑。轮盘改动的端到端验证走的是「用新配方重生成样板工程 → 真实引擎构建 → 保存 PPTX → 质检 0 条 wheel-nav 告警 → PowerPoint COM 实渲出图」，样板工程本身未被改动。

## 本轮（工作台面板重设计）已执行命令

上表是**最近一次全量**的记录，本轮未重跑串行全量；下面只列本轮实际跑过的。

| 检查 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过（host + client 两份 tsconfig） |
| `npm run build` | 通过；`lib/index.js` 重建后与 HEAD 逐字节相同（宿主半侧本轮无改动）、`lib/client.js` 331.0 KB |
| `npm run build:preview` | 通过；`docs/preview/workbench.html` 按新面板重出 |
| `npm run check:mounts` | 全绿 |
| `npm run check:pack` | 通过，252 个包文件 |
| 定向 Vitest | `tests/client-bundle.guard.test.ts` + `tests/deckcraft-package-boundary.test.ts` 13 条全绿 |
| 全量 Vitest | **本轮未跑串行全量**（改动只在 `client/`，宿主半侧产物未变）。并行全量一轮为 783 passed / 12 failed / 3 skipped，失败项逐个单独重跑：`client-bundle.guard`（重建产物后通过）、`host`、`check-pack`、`fonts-resolver`、`tools-e2e`、`chart-pattern-labels` 全部通过；`qa-ledger` 2 条在默认 20s 下超时、`--testTimeout=180000` 下通过（15.4s / 12.5s），与上一轮记录的「既有重文件在本机负载下超时」一致 |
| `npm run check:build` | 提交后按 HEAD 校验两个产物无漂移 |
| 独立 smoke | 本轮未重跑（宿主半侧无改动） |


跳过的 3 条用例：`corpus-roundtrip` 的红线抽查 1 条（`tests/corpus/sensitive-words.txt` 只在本机存在，缺件时 skip）；`render-fidelity-integration` 2 条（需 `DECK_RENDER_INTEGRATION=1` 显式开启）。SVG 页用例**本机已实跑**：`node scripts/prepare-vendor-env.mjs` 准备 vendored 环境，**需 Python ≥3.11**，`PYTHON` 要给解释器绝对路径（写 `py -3.13` 会被判不可用），默认源 `https://pypi.org/simple`；wheel CDN 不可达时用 `PIP_INDEX` 显式换镜像。工程目录必须落在工作区内——vendored Python 是子进程，部分 Windows 沙箱只放行工作区写入，建在系统 TEMP 会报 `PermissionError [Errno 13]`。

## 轮盘与连续动效实测（0.2.1）

七份样板工程均在开发机工作区（不随包分发），逐份跑过「规则质检 → 导出 → 成品审计 → PowerPoint COM 出图/出片」：

| 样板工程 | 页数 | Morph byObject | 共享元素对 | 审计 |
| --- | --- | --- | --- | --- |
| `wheel-mechanical-sample` | 8 | 8 | 7 | 0 blocker / 0 motion-design 警告 |
| `wheel-compass-sample` | 8 | 8 | 7 | 同上 |
| `dial-sample` | 6 | 6 | 5 | 同上 |
| `wheel-arc-sample` | 6 | 6 | 5 | 同上 |
| `wheel-nav-sample` | 6 | 6 | 5 | 同上 |
| `wheel-gallery` | 16 | 16 | 15 | 同上 |
| `wheel-ss40-1to1`（模板 1:1 复刻） | 19 | 19 | 18 | 同上 |

七份均导出 PPTX + PDF，并用 PowerPoint COM `CreateVideo` 导出 MP4（25.5–98.4s，1280×720，无音轨）后抽帧目视；SS40 复刻另有与模板原页并排的对照图。

## 最小 PPT 独立实测

```powershell
node scripts/smoke-isolated.mjs
```

| 验收项 | 证据 |
| --- | --- |
| 注册面 | 20 个工具（15 个 `ppt_*` + 4 个只读 `deck_*` + `deck_image_generate`），1 个 `deck-craft-studio` 技能，路由 `/deck-craft-studio/api` |
| 创建 / 编辑 | 2 页 PPTD，revision 1 |
| 渲染 | 2 张 1280×720 真实 PNG（LibreOffice 链路），已目视：径向光晕、平滑曲线、图标正确；公式按线性兜底显示（预期） |
| 质检 | `pass:true`；2 条 warning：本机缺 Noto Sans SC bold 字形、TEMP 渲染回退（0x507） |
| 导出 | PPTX + PDF 落盘；postflight `ok:true`，2 slides，0 errors |
| 源 / 成品审计 | 1 个相邻对、1 个共享元素对、2 页 Morph byObject、0 重复入场、0 blocker |
| 公式真机核对 | PowerPoint COM 导第 2 页 PNG：`(a+b)/2 ≥ √ab` 以分式与根式排版显示，证明是原生公式（0.2.1 期间取证；本轮 smoke 未重跑 COM） |

## 已知限制

1. **渲染临时根**：部分 Windows 环境子进程只被放行工作区写入，LibreOffice 在系统 TEMP 里写 PDF 报 `0x507 / Access`。按「TEMP → 会话工作区 → 工程 → 用户状态目录」自动回退并写 warning；`DECK_CRAFT_TEMP_DIR` 可固定。
2. **安装与 UI**：本包以 `link:` 方式安装并启用；旧 `dsh-ppt-maker@2.1.0` 需禁用以免 `ppt_*` 重名冲突，旧 `deck-craft` 技能已移到 `skills-disabled` 避免抢任务。GUI 与放映已由使用者本机复核（见下表）；宿主 0.3.0-rc.1 下的兼容性另经取证，但面板逐像素画面未由 agent 复核。
3. **Morph 放映**：结构审计只证明 OOXML；实际运动需 PowerPoint 导出 MP4 抽帧。MP4 由 `CreateVideo` 生成，**无音轨**，且导出器会在动画间插入间隔导致时长被拉伸——编排真值看 `p:timing`。
4. **WPS**：使用者本机复核可用（2026-12-13 反馈：在 WPS 中打开并播放本插件产物正常）。仓库内**仍无 WPS 自动化测试**，逐特性覆盖未记录，因此以下两条仍按未测对待：`KWPP.Application` 的 `Presentations.Open` 只吃一个参数（传 PowerPoint 那三个布尔参数会 `E_FAIL`）；逐特性（`custGeom` 多子路径 / `useBgFill` / 背景 `fillRect` / Morph byObject / 嵌字 / `a14:m`）在 WPS 下的表现没有落盘证据。
5. **SVG 页**：需 Python ≥3.11 的 vendored 环境；缺 `skills/ppt-maker/vendor/.venv-ready.json` 时报 `SvgCompilerMissing`、相关用例 skip，不影响其余 17 个工具。本机已准备就绪，`tests/svg-page.test.ts` 6 条全过（含「驱动脚本非零退出且 stderr 为空时错误信息仍带原因」的回归）。工程建在系统 TEMP 时子进程写缓存会被沙箱拒，测试与使用都应落在工作区。
6. **公式限制**：`\left(…\right)` 定界符不随分式拉伸；`\sin` 等函数名为直立文本 run；含 `<br>` 的元素不做公式转换；不认 `a14` 扩展的阅读器显示线性兜底。
7. **图表扩展**：chartex 五类（waterfall/heatmap/treemap/sunburst/sankey）与三维/曲面图库内无写入接口，落占位并建议 SVG 页。
8. **字体嵌入**：CFF/OTTO 轮廓现在走 CFF → TrueType `glyf` → 现有 EOT 链，subset/full 均在真机 PowerPoint 验证生效（唯一族名 + 无嵌入对照，像素哈希不同）。裸 OTF 与直接 EOT 封 CFF **仍不被 PowerPoint 采用**。转换有损（三次曲线固定拆 4 段二次、无原生 hinting），full 模式 EOT 约 25 MB / 原 OTF 6.5 MB（约 4×），优先 subset；可变 CFF 拒绝转换。
9. **动作路径与三维**：`animMotion` 不支持、`scene3d` 只读不写；需要时用 Morph 位移或预渲染帧序列。
10. **预览保真**：LibreOffice 对 pattern 填充、图片 `cropShape`、softEdge、文字渐变、`lineHeight` 有实测失真；`ppt_render engine:"auto"` 会把风险页升级到 PowerPoint 实渲，不可用时降级并告警。
11. **共装冲突**：旧 PPT Maker 与本插件工具名兼容但不允许同时进入同一全局工具层；迁移时一次只启用一个。
12. **deck-intent 直发通道**：路线乙（引用块）、路线丙（整条直发）、路线甲（修正 props.inputActions 嵌套读取后）均已在真实会话实测通过；真会话端到端（意图→直发→模型执行→渲染回读→回执）2026-12-16 走通。忙时入队与多会话交叉未实测。自定义 source 的引用芯片是死路（宿主无序列化器，提交报 `slash: no serializer`），不要据此宣传「芯片引用」能力。载荷 `project` 是工程 id 不是路径，模型需自行定位工程目录（全盘搜索会超时）。证据与逐项结论见「宿主输入门面实测」节。

## 本机复核状态（机器测不了的部分）

| 项 | 状态 | 说明 |
| --- | --- | --- |
| GUI | **已复核**（2026-12-13，使用者） | 侧栏「DeckCraft 工作台」与工具进场已实际用过。agent 侧另证：宿主 0.3.0-rc.1 下插件 `fiberPhase=active`、`ppt_themes` 可调用、`/deck-craft-studio/api/*` 返 401（未注册前缀返 404）。面板逐像素画面 agent 未看到（浏览器停在登录页，未索取令牌）。 |
| 成品 · PowerPoint | **已复核** | COM 逐页导 PNG + `CreateVideo` 导 MP4 抽帧，轮盘转动与页内 build 有落盘证据。 |
| 成品 · WPS | **使用者反馈可用**（2026-12-13） | 仓库无 WPS 自动化测试，逐特性覆盖未记录，别当成全特性已验证。 |
| 字体 | **部分已真机验证，其余仍待人工核对** | CFF/OTF 嵌入路径已真机验证（subset/full 均生效，证据见 `skills/ppt-maker/reference/deckcraft/cff-embedding.md`）；其它字体的嵌入效果仍只能靠 PowerPoint/WPS 人工核对（预览渲染的是未嵌字体裸字节）。 |
