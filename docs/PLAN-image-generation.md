# 方案书：阶段 3 降级 + 配图生成渠道接入

日期：2026-12-16
状态：待用户确认后实施（本文档不预设已授权）

本方案分两部分，**独立提交、互不依赖**：

- **A. 阶段 3 降级**——只改文档与标注，不动功能，不新增工具。
- **B. 配图生成渠道接入**——新增第 20 个工具 `deck_image_generate`，触碰 AGENTS.md 的「19 个工具」红线，**必须用户明确授权才能做**。

---

## 〇、背景与已确认事实

### 0.1 阶段 3 的现状

阶段 3（画路线 + Morph 铺链配方）已实施并提交 `e2b28ce`。真机画线验收已做，结论：

- 交互可用，路线能画、能记、能持久化。
- **回显条件过严**：`client/components/Stage.tsx:50-53` 要求 `i.page === state.currentPage + 1 && i.elementId === selectedId`，即必须「当前页 = 意图所在页」且「选中该元素」才显示路线，用户反馈需要手动切页。
- **下游无法兑现**：PPTD 的 `Animation` 接口无 `points` / `motionPath` 字段，`applyAnimations` 不写路径数据，库层 `setShapeAnimation` 无路径插值入口；`animMotion` 动作路径确认不支持。motion-path 意图只能用 Morph 逐页铺链近似，12 个途经点 = 插 12 页，交付物本身不成立。

用户决定：**降级**，不启动阶段 3b（真 `animMotion` 注入）。

### 0.2 配图链路现状

- 轮盘扇段**已经是 image 元素**：`skills/ppt-maker/reference/deckcraft/radial-chapter-wheel.md` 第 94 行「扇段必须是 image 元素」，形如 `elementType: image` + `src: media/ring-a.png` + `cropPath`（扇形路径）；中心 hub 是 `fill: { type: 'image', src: hubImage }`。
- 引擎支持 image 元素（`src/core/engine/officekit.ts:612`、`src/core/pptd/schema.ts:321/332`）。
- **瓶颈 100% 在素材供给**：插件没有任何获取图片的通道。

### 0.3 渠道实测结果（2026-12-16，本机）

| 渠道 | 成本 | 要 key | 实测 |
|---|---|---|---|
| 豆包 CLI | 免费 | 免（需豆包账号） | **已跑通**：2 分 11 秒出图，1536×1536，PNG 3.88 MB |
| 硅基流动 | Kolors 模型 0 元；注册另送额度 | 要 | 端点可达（`api.siliconflow.cn` 返回 401 = 要 key） |
| 商汤 Token Plan | Free 档 ¥0，**每模型每 5 小时 1,500 次** | 要 | 端点可达（`api.sensenova.cn` 返回 404 = 路径待核） |
| Iconify | 免费 | 免 | **已跑通**：`api.iconify.design/search` 200 / 754ms，SVG 直取 200 / 790ms |
| AI Horde | 免费 | 免（匿名 `0000000000`） | 可达但匿名排队 1070 位、预计 29 分钟 |
| Pollinations | 已改收费 | 要 | **连不上**（42.6s 超时）；旧端点二次请求 HTTP 402 |
| Openverse | 免费 | 免 | **连不上**（21s 超时） |
| Wikimedia Commons | 免费 | 免 | **连不上**（21s 超时） |
| loremflickr | 免费 | 免 | HTTP 500 |
| picsum | 免费 | 免 | 可达（8s），但只能随机图、不能按主题 |

**结论**：优先档 = 豆包 CLI / 硅基流动 / 商汤；兜底档只有 Iconify 真正可用（AI Horde 太慢，不进工具）。

### 0.4 豆包 CLI 的确切用法（实测）

```powershell
doubao --service-start            # 必须先启动后台服务，否则 --service-status 报「未开启」
doubao auth status                # 登录态检查；已登录时输出「登录成功，账号已通过验证」
doubao -C <dir> -p "<提示词>" --output-format json --permission-mode always_allow
```

返回结构（实测）：

```json
{ "type":"result", "subtype":"success", "is_error":false,
  "session_id":"...", "log_id":"...", "message_id":"...",
  "result": { "type":"text", "content":"D:\\...\\wheel-01.png" },
  "tool_calls":[ { "name":"Bash", "input": { "command":"... Invoke-WebRequest -Uri https://aka.doubaocdn.com/s/xxx -OutFile ..." } } ] }
```

要点：

- CLI 内部生图后，用它自己的 Bash 从 CDN 下载到提示词里指定的绝对路径。**提示词必须写明保存路径**。
- 耗时约 2 分钟，工具超时必须放宽（默认 120s 不够）。
- 全程未弹权限确认（`--permission-mode always_allow`）。
- npm 包 `@bytedance/doubao-cli` 仅 44 KB、零依赖，是 launcher，真二进制从 CDN 按平台下载（win32-x64 / darwin-arm64 / linux-x64，**不支持 macOS Intel 与 Windows ARM**）。
- LICENSE 为「北京春田知韵科技有限公司…All rights reserved」，**无再分发授权，故不内置**，只做探测与引导。
- README 写明「无需启动完整桌面客户端」，不依赖豆包桌面 App。

### 0.5 Iconify 的确切用法（实测）

```
GET https://api.iconify.design/search?query=compass&limit=2
→ {"icons":["mdi:compass","mdi:compass-outline","line-md:compass", ...]}

GET https://api.iconify.design/mdi/compass.svg
→ SVG 文本（324 字节）
```

---

## A. 阶段 3 降级

### A.1 目标

把 motion-path 从「卖点」降为「实验性能力」，如实记录真机结论，**不删代码**（保留能力，等引擎支持或阶段 3b 拍板）。

### A.2 改动清单

| 文件 | 改动 |
|---|---|
| `skills/ppt-maker/SKILL.md` | 「motion-path 的 Morph 铺链配方」小节加**实验性**标注；在小节开头写明「PPTD 引擎不支持 `animMotion` 动作路径，本配方是逐页 Morph 近似，N 点 = 插 N 页，页数会膨胀且每页只有一个元素」；第 2 步的 motion-path 半句同步加「（实验性）」 |
| `README.md` / `README_en.md` | 意图类型列表里 `motion-path` 后加「（实验性）」；能力清单不再把它算作核心能力 |
| `docs/STATUS.md` | 新增「deck-intent 阶段 3 降级」小节：真机画线验收结论（交互可用 / 回显条件过严 / 下游无法兑现）、`animMotion` 不支持的证据（`schema.ts` 无 `points`/`motionPath`、`applyAnimations` 不写路径、`setShapeAnimation` 无路径插值入口）、降级决定与日期 |
| `CHANGELOG.md` | 记一条：阶段 3 标为实验性，说明原因 |
| `ROADMAP.md` | 第 9 条之外补一条：阶段 3b（真 `animMotion`）保持「未启动」，注明需用户拍板 |

### A.3 可选：回显条件修复

`client/components/Stage.tsx:50-53` 现条件：

```ts
const recordedPath = selectedId
  ? (state.intents.find(
      (i) => i.kind === 'motion-path' && i.page === state.currentPage + 1 && i.elementId === selectedId,
    )?.points ?? null)
  : null
```

建议改为「同页即显示，不要求选中」：

```ts
const recordedPath =
  state.intents.find((i) => i.kind === 'motion-path' && i.page === state.currentPage + 1)?.points ?? null
```

**取舍**：`PathDrawOverlay` 的 `recorded` 只画线不拦截指针，放开选中条件不会影响点选；但同一页有多条路线时会同时显示多条，可能显乱。

**建议**：做这一步，改完跑 `tests/client-store.test.ts` 与 `npm run build:preview`。若用户认为降级后不值得动代码，则跳过并在 STATUS 记「回显条件未修」。

### A.4 不做的事

- 不删 `motionPathIntent` / `rdp` / `resampleByArcLength` / `PathDrawOverlay` / `addMotionPathIntent`。
- 不改 `client/intent.ts` 的导出签名（测试依赖）。
- 不动 `animMotion`（阶段 3b，未拍板）。
- 不新增/删除工具（保持 19 个）。

### A.5 验收

- `npm run typecheck`、`npm run build`（若改了 Stage.tsx，另加 `npm run build:preview`）。
- 定向测试：`npx vitest run tests/client-intent.test.ts tests/client-store.test.ts`。
- `npm run check:pack`。
- 文档自查：随包文档不得出现开发机绝对路径、个人专名、会话编号。

### A.6 停点

A 部分做完即停下汇报，**不自动进入 B**。

---

## B. 配图生成渠道接入

> **前置授权**：本部分新增第 20 个工具，触碰 `AGENTS.md` 的「19 个工具」红线。`docs/EXEC-workbench-intent.md:17` 与 `docs/PLAN-deck-intent-stage3.md:16` 都写明「若阶段中被迫加工具，先停下报用户，按维护契约全名单同步」。**未经用户明确同意，不得实施本部分。**

### B.1 工具接口

新增 `src/tools/deck-image-generate.ts`，导出 `registerImageGenerateTool(ctx: PluginToolCtx)`，注册名 `deck_image_generate`。

注册形态照抄现有只读工具（参考 `src/tools/deck-font-contract.ts`）：

```ts
ctx.tools.register({
  name: 'deck_image_generate',
  description: '...',
  parameters: { type: 'object', additionalProperties: false, required: ['dir', 'prompt'], properties: { ... } },
  output: { schema: resultSchema({ ... }), render: renderSummary((result) => ...) },
  execute: async (args, exec) => { ... }
})
```

`resultSchema` / `renderSummary` / `toolError` / `resolveSessionCwd` 均来自 `./shared.js`。

#### parameters

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `dir` | string | 是 | PPTD 工程目录（相对会话 cwd） |
| `prompt` | string | 是 | 生图提示词（英文或中文均可；豆包 CLI 走中文没问题） |
| `saveAs` | string | 否 | 相对工程 `media/` 的文件名，缺省由工具生成 `img-<时间戳>.png` |
| `size` | string | 否 | 形如 `1024x1024`；缺省 `1024x1024`，Iconify 渠道忽略 |
| `provider` | string | 否 | `auto`（缺省）/ `doubao-cli` / `siliconflow` / `sensenova` / `iconify`；显式指定时不做优先级回退 |
| `configure` | object | 否 | `{ provider, apiKey }`；传了则**只写配置不生图**，返回当前各渠道就绪状态 |

#### 返回

成功：

```json
{ "ok": true, "dir": "...", "provider": "doubao-cli", "path": "media/img-xxx.png",
  "absolutePath": "D:\\...\\media\\img-xxx.png", "bytes": 3881375, "width": 1536, "height": 1536,
  "warnings": [] }
```

需要配置（生成前探测失败）：

```json
{ "ok": false, "needConfig": {
    "tried": ["doubao-cli", "siliconflow", "sensenova"],
    "missing": [
      { "provider": "doubao-cli", "reason": "CLI 未安装", "fix": "npm install -g @bytedance/doubao-cli --foreground-scripts" },
      { "provider": "siliconflow", "reason": "缺 API Key", "fix": "到 https://cloud.siliconflow.cn 创建 key 后，用 configure 参数写入" },
      { "provider": "sensenova", "reason": "缺 API Key", "fix": "到 https://platform.sensenova.cn 创建 key 后，用 configure 参数写入" }
    ],
    "fallback": "iconify" },
  "warnings": [] }
```

全部失败：

```json
{ "ok": false, "error": { "code": "AllProvidersFailed", "message": "..." },
  "manual": "请把图片放到工程 media/ 目录后，用 ppt_edit 的 image 元素引用", "warnings": [] }
```

`output.schema` 用 `resultSchema()` 包裹，`additionalProperties` 保持宽松（照 `deck-font-contract.ts` 的写法）；`render` 用 `renderSummary` 输出「用了哪个渠道、存哪、多大」。

### B.2 渠道优先级（`provider: auto`）

```
doubao-cli  →  siliconflow  →  sensenova  →  iconify
```

规则：

1. 逐个探测，**第一个就绪的渠道直接执行**，不再往下探。
2. 全部生成渠道都不就绪时，**自动退到 Iconify**（免费免 key，实测可用），并在 `warnings` 里说明「已降级为图标，非生成图」。
3. Iconify 也失败 → 返回 `AllProvidersFailed` + 手动放图指引，**不抛异常**（模型能继续排版）。
4. 显式指定 `provider` 时不做回退，失败即报错。

**不做 AI Horde**：匿名排队 29 分钟，不适合进流程。

### B.3 各渠道实现

#### B.3.1 豆包 CLI（`src/core/image/doubao-cli.ts`）

探测：

1. 解析命令：照抄 `@local/dsh-subagent-doubao` 包里 `doubao-cli.js` 的 `resolveDoubaoCommand()`（Windows 走 `process.execPath + %APPDATA%\npm\node_modules\@bytedance\doubao-cli\scripts\run.cjs`）。**只借鉴逻辑，不 import 该包**（本包不依赖它）。
2. `doubao auth status` → 输出含「登录成功」视为已登录。
3. `doubao --service-status` → 不含「已开启」时先跑 `doubao --service-start`。

生成：

```
doubao -C <工程目录> -p "<提示词 + 保存路径 + 只回复路径>" --output-format json --permission-mode always_allow
```

提示词模板（**必须写明绝对保存路径**）：

```
请生成一张图片：<prompt>。把生成的图片保存到 <工程绝对路径>\media\<saveAs>（PNG 格式）。完成后只回复文件路径。
```

解析与校验：

- 取 `result.content` 的文本，提取路径（优先取 `result.content` 里的绝对路径；兜底用 `<dir>/media/<saveAs>`）。
- 校验文件存在、字节数 > 0、PNG 文件头 `89 50 4E 47`、能用图像库读出宽高。
- **超时**：生成实测 2 分 11 秒，工具超时设 **300 秒**（默认 120s 会误杀）。执行前在 `warnings` 里写「生图约需 1–3 分钟」。

平台判断：非 win32-x64 / darwin-arm64 / linux-x64 直接判为不可用，返回 `needConfig` 条目并注明平台限制。

#### B.3.2 硅基流动（`src/core/image/siliconflow.ts`）

> **实施前必须先核对官方文档的请求/响应格式**，本次只实测到端点可达（401 = 要 key）。

已知：

- 端点：`POST https://api.siliconflow.cn/v1/images/generations`
- 鉴权：`Authorization: Bearer <apiKey>`
- 模型：`Kwai-Kolors/Kolors`（**免费模型，0 元**）
- `image_size` 必填，Kolors 推荐值 `1024x1024`（1:1）
- 返回结构按 OpenAI 风格 `data[0].url`（**需核对**），下载后写入 `media/`

注意：其他生图模型收费（如 `OpenMOSS-Team/MOSS-Image` ¥0.30/张），**默认只用 Kolors**。

#### B.3.3 商汤 SenseNova（`src/core/image/sensenova.ts`）

> **实施前必须先核对 `https://platform.sensenova.cn/docs` 的端点、请求体与返回结构**，本次只实测到 `api.sensenova.cn` 可达（`/v1/models` 返回 404，说明路径不对）。

已知：

- 模型 ID：`sensenova-u1.5-lite`（生成与编辑一体，最高 4096×4096）
- Free 档 ¥0，**每模型每 5 小时 1,500 次**；额度按「5 小时 + 每周」滚动窗口恢复
- 公测期设 `watermark=false` 可出**无水印**高清图
- 控制台 `https://platform.sensenova.cn` 创建 `sk-` 开头的 key，最多 20 个
- **限时免费**：官方已明示 Lite / Pro 付费档即将上线，工具返回的 `warnings` 里要写「商汤为公测期免费额度，政策可能调整」

#### B.3.4 Iconify 兜底（`src/core/image/iconify.ts`）

已实测可用，流程：

1. `GET https://api.iconify.design/search?query=<关键词>&limit=5` → 取 `icons[0]`（形如 `mdi:compass`）。
2. `GET https://api.iconify.design/<prefix>/<name>.svg` → 存为 `media/<saveAs>.svg`。
3. 返回 `provider: 'iconify'`，并在 `warnings` 写「已降级为图标（SVG），非生成图」。

关键词从 `prompt` 里取：优先用英文关键词，否则截取 prompt 前几个字。搜索无结果时换用宽泛词（`shape` / `circle`）再试一次，仍无结果则报失败。

**注意**：SVG 落盘后，工程侧按 SVG 页/元素处理，不要当位图 `src` 用；这条路径的产物用途与生成图不同，SKILL 配方里要写清楚。

### B.4 配置

新增 `$DSH_HOME/deck-craft-studio/config.json`（与 `state.json` 同级，DSH_HOME 默认 `~/.dsh`）：

```json
{
  "image": {
    "provider": "auto",
    "siliconflow": { "apiKey": "sk-..." },
    "sensenova": { "apiKey": "sk-..." }
  }
}
```

- 新增 `plugin/host/config-store.mjs`：读写上述文件，**参考 `plugin/host/state-store.mjs` 的现有写法**（原子写、缺文件返回默认值、损坏文件不崩）。
- **不写进 `state.json`**：state.json 按会话存意图，配置是全局的，两者生命周期不同。
- key **明文存本地文件**；工具返回与日志里**一律不回显 key**（只回显前 4 位 + `***`）。
- `configure` 参数：传 `{ provider, apiKey }` 时写配置并返回各渠道就绪状态（不生图），这样用户把 key 发给模型后，**模型调一次工具就完成配置**，不需要用户手动改文件。

### B.5 SKILL 配方

`skills/ppt-maker/SKILL.md` 新增「配图生成」章节：

1. **什么时候调**：页面需要配图（轮盘扇段、章节页背景、插图位）且工程 `media/` 里没有合适素材时。
2. **怎么写 prompt**：主体 + 风格 + 构图 + 配色（与 deck 的设计系统一致）；轮盘扇段要写「主体居中、四周留白」，因为会被 `cropPath` 裁成扇形。
3. **生图慢**：豆包 CLI 约 1–3 分钟，先告知用户再调。
4. **拿到路径后怎么用**：
   - 普通配图：`ppt_edit` 加 `elementType: image`、`src: media/xxx.png`。
   - 轮盘扇段：按 `radial-chapter-wheel.md` 的 image 元素 + `cropPath` 配方填 `src`。
   - 中心 hub：`fill: { type: 'image', src: 'media/xxx.png' }`。
5. **降级读法**：`provider: 'iconify'` 说明拿到的是图标 SVG，不是生成图，用途不同，别当照片用。
6. **回执要求**：写明用了哪个渠道、存哪、多大；降级时要明说降级了。

同时在 SKILL frontmatter 的 `description` 里把工具数从 19 改成 20。

### B.6 工具数 19 → 20 的全名单同步

**红线文件，必须全改，漏一处即失败**（历史踩过：`scripts/smoke-isolated.mjs` 曾停在 14 个，报「Expected 14 tools, got 19」）。

测试与脚本：

| 文件 | 改什么 |
|---|---|
| `tests/host-contract.test.ts:245-251` | 用例标题「19 个工具…」→ 20；`expect([...defs.keys()].sort()).toEqual([...])` 的名单加 `deck_image_generate`（**按字母序插入**） |
| `scripts/smoke-isolated.mjs:73-82` | `expectedTools` 数组加 `deck_image_generate`；`tools.size !== expectedTools.length` 自动跟着变 |
| `tests/tools-e2e.test.ts` | 名单与数量断言同步 |

源码注释：

| 文件 | 改什么 |
|---|---|
| `src/index.ts:277` | 注释「共 19 个」→ 20，并在 `registerToolSuite()` 的数组里加 `registerImageGenerateTool` |
| `src/lazy-tools.ts:7` | 注释「共 19 个」→ 20 |

文档与元数据：

| 文件 | 改什么 |
|---|---|
| `AGENTS.md:9` | 工具数与清单描述 |
| `AGENTS.md:62` | `apply()` 说明 |
| `AGENTS.md:141` | 验收标准里的工具数 |
| `INSTALL.md:47` | 安装后自检的工具数与清单 |
| `package.json:5` | 包 description 的「19 tools」 |
| `locale/zh.json:4` / `locale/en.json:4` | 插件描述 |
| `docs/DETAIL.md:7` | 工具清单 |
| `docs/STATUS.md:17` / `:34` / `:157` | 注册面小节与汇总 |
| `README.md:9` / `:22` / `:69` | 三处工具数 |
| `README_en.md:9` | 工具数 |
| `skills/ppt-maker/SKILL.md:3` | frontmatter description 的「19 个」 |
| `docs/preview/fixture.json:776` | 预览图里的文字「19 个工具  /  PPTD → PPTX」→ 20（改完要重截预览图） |

### B.7 测试

新增 `tests/image-generate.test.ts`（**纯逻辑，不打真实网络**）：

1. 优先级选择：mock 各渠道就绪状态，验证 `auto` 的选择顺序与「第一个就绪即用」。
2. 显式 `provider` 不回退。
3. 全部生成渠道不就绪 → 退到 Iconify，`warnings` 含降级说明。
4. Iconify 也失败 → `AllProvidersFailed`，不抛异常。
5. `configure` 写入后各渠道就绪状态变化；key 不出现在返回里。
6. 豆包 CLI 解析：给一份实测 JSON 样本，验证路径提取；给损坏/空文件，验证报错。
7. PNG 校验：合法头通过、非法头拒绝、零字节拒绝。
8. 配置文件读写：缺文件返回默认、损坏文件不崩、原子写。
9. 提示词模板包含绝对保存路径。

同步更新 `tests/host-contract.test.ts`、`scripts/smoke-isolated.mjs`、`tests/tools-e2e.test.ts`。

### B.8 六步验收

```
npm run typecheck
npm run build
npm run build:preview        # 改 client 才需要；本部分不改 client，但预览图文字变了要重截
npm run check:mounts
npm run check:build
npm run check:pack
$env:NODE_OPTIONS='--max-old-space-size=12288'; npx vitest run --no-file-parallelism   # 约 8–11 分钟
```

跑 vitest 时 PATH 必须含 `C:\Windows\System32`（否则 `reg.exe` 不可达、字体用例假失败）。

**真机验收（机器测不了，必须人工）**：

1. 新会话 invoke 技能后工具表出现 `deck_image_generate`（20 个）。
2. 豆包 CLI 渠道：实际出一张图并落进工程 `media/`，`ppt_edit` 引用后能渲染。
3. 缺 key 时返回的 `needConfig` 文案可照做。
4. 全部渠道不可用时的降级行为符合预期。

### B.9 停点

- 方案书确认后先实施 A，A 验收通过并汇报后，**再开始 B**。
- B 做完六步验收即停，**不自动 push**。
- 硅基流动与商汤的接口格式如核对后发现与本文档假设不符，**停下报用户**，不擅自改方案。

---

## 待用户拍板

1. **B 部分是否授权**（新增第 20 个工具，触碰 AGENTS.md 红线）。
2. **A.3 回显条件修复**做不做（建议做）。
3. **本地 9 笔提交**（`f258093` → `e2b28ce`）是否 push——**本方案不涉及 push**。
