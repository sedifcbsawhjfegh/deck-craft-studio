# 方案书：配图渠道产品化加固与配置引导

日期：2026-12-17  
状态：**P0/P1/P2/P3 均已实施并通过本地验收；当前不 push。**  
基线：`54eab48 feat(image): deck_image_generate 配图生成渠道接入（第 20 个工具）`

## 一、目标与判断标准

目标不是继续堆生图渠道，而是把现有 `deck_image_generate` 做到可以交付给陌生用户：

1. **不闯祸**：不静默覆盖素材、不留半截图片、不隐瞒第三方素材许可、不未经同意改用户系统。
2. **总有可用结果**：优先返回真正 AI 配图；无法满足时明确降级，并尽量提供本地、离线、确定性的纹理底图。
3. **配置有人带着走**：诊断、步骤、可代执行动作、人工步骤和配置后验证全部由工具结构化提供，不依赖模型背流程。
4. **失败可解释**：用户能看懂现在是什么状态、为什么降级、下一步能做什么；开发者能在 opt-in 诊断日志中定位问题。
5. **不把核心可用性押在第三方免费服务上**：免费额度、匿名服务和网络图库只作为增强，不作为最后防线。

本方案**保持 20 个工具不变**，只扩展 `deck_image_generate` 的参数、返回和内部能力，不新增第 21 个工具。

---

## 二、现状与差距

以下结论来自当前源码，不是推测。

### 2.1 许可与商用风险

- `src/core/image/iconify.ts` 直接取搜索结果的 `icons[0]` 并下载 SVG，没有读取图标集的作者与许可证，也没有返回署名要求。
- Iconify 是图标聚合入口，不同图标集许可证不同；不能把「Iconify 免费」等同于「所有图标都无需署名或可任意商用」。
- AI 生图渠道也不能笼统标成「无版权限制」；使用权、商用限制和署名要求应以对应服务条款及账号计划为准。

### 2.2 降级不够透明

- 当前 auto 顺序为 `doubao-cli → siliconflow → sensenova → iconify`。
- 三个生成渠道不可用时，Iconify 成功会返回 `ok: true`；降级说明只在 `warnings` 中，便宜模型可能忽略，最后把单色图标当成轮盘插画。
- 没有结构化的 `quality` / `degraded` 字段，调用方无法稳定地区分「AI 配图」与「图标兜底」。

### 2.3 文件发布不够安全

- `src/core/image/save.ts` 直接 `writeFileSync` 到最终文件名；下载中断、进程退出或校验失败可能留下不完整产物。
- 豆包 CLI 直接写入约定最终路径，失败时也可能留下不完整文件。
- 同名 `saveAs` 会静默覆盖；默认文件名使用毫秒时间戳，并发调用存在撞名风险。

### 2.4 探测有副作用且重复执行

- `src/core/image/doubao-cli.ts` 的 `probeDoubaoCli()` 每次生成都会运行 `auth status` 与 `--service-status`。
- 探测发现服务未开启时会直接执行 `--service-start`。这不符合「探测只读」的语义，也未经用户明确同意改变本机服务状态。
- 没有短时探活缓存，连续生成会重复 spawn；Windows 下额外延迟明显。
- 未安装、未登录、版本不兼容、服务异常等状态的区分仍较粗。

### 2.5 配置引导只完成了一半

- `configure` 已能写入硅基流动和商汤 key，返回会脱敏。
- `MissingProvider.fix` 仍是一句话，没有机器可读的分步流程。
- 豆包「安装 → 登录 → 服务检查」与两家「注册/实名 → 创建 key → configure → 验证」没有固化。
- `configure` 只写不验；错误 key 可能到正式生图时才暴露。
- 没有用户确认后由工具执行固定动作的入口；模型只能转告命令，或自行拼命令，行为不稳定。

---

## 三、总体产品行为

### 3.1 默认 auto 链

P0 完成后、P1 尚未完成时：

```text
doubao-cli → siliconflow → sensenova
```

- auto 不再默认退到 Iconify。
- 三家均不可用或失败时，返回结构化 `needConfig` / `manual`，并清楚列出降级选项。
- 只有显式 `provider: "iconify"`，或显式 `allowIconFallback: true` 时才使用 Iconify。

P1 完成后：

```text
doubao-cli → siliconflow → sensenova → local-texture
```

- `local-texture` 是本地确定性纹理底图，不联网、不需要 key、不安装软件。
- 它不是 AI 插画，也不是照片；产物必须标记为 `quality: "texture"`、`degraded: true`。
- 默认 auto 优先争取真正 AI 配图，最后才使用纹理，不把纹理伪装成生成插画。
- 显式指定任一 provider 时仍不回退。

### 3.2 产物等级

所有成功产物统一返回：

| 字段 | 含义 |
|---|---|
| `quality` | `generated`（AI 生图）/ `texture`（本地纹理）/ `icon`（第三方图标） |
| `degraded` | 相对「按提示词生成插画」是否发生能力降级；texture/icon 必须为 true |
| `provider` | 实际渠道 |
| `path` / `absolutePath` | 最终发布后的文件位置 |
| `bytes` / `width` / `height` | 校验后的真实文件信息 |
| `license` | 来源、条款/许可证、作者、署名要求及提示 |
| `warnings` | 失败顺延、降级、政策变化等；render 时必须醒目展示，不能只放尾部一句 |

### 3.3 工具动作

扩展 `deck_image_generate`，不新增工具：

```text
action = generate（缺省） | doctor | setup | run
```

- `generate`：现有生图行为的产品化版本。
- `doctor`：只读体检，不安装、不启动服务、不登录、不真生图。
- `setup`：根据体检结果返回去重、排序后的待办步骤，不执行有副作用动作。
- `run`：执行白名单中的固定动作；没有 `confirm: true` 时只返回动作预览，不执行。
- 现有 `configure` 保留，用于写入 key 并尽量验证，保证旧调用兼容。
- 为保持 schema 与宿主调用简单，`dir` 继续必填并校验工程；doctor/setup/run 也复用同一工程上下文，但不写页面和 revision。

---

## 四、P0：止血与合规（第一期）

目标：不改变工具数量，不增加新渠道，先消除商用交付中不可接受的问题。

### P0.1 许可与来源信息

新增统一的产物来源类型，建议落在 `src/core/image/types.ts`：

```ts
interface ImageLicenseInfo {
  kind: 'ai-generated' | 'third-party-icon' | 'plugin-generated'
  name: string
  spdx: string | null
  url: string | null
  author: string | null
  source: string
  requiresAttribution: boolean | null
  note: string
}
```

要求：

1. Iconify 选中图标后，根据其图标集查询真实许可证与作者；可使用 Iconify 的集合元数据接口，但实施时须先核对实际返回结构。
2. 许可证无法识别时，**不得默认当成可自由商用素材**；返回 `unknown` 和醒目提示。无法确认许可的图标不作为正常成功产物静默交付。
3. AI 生图渠道返回对应服务条款入口和「使用权以渠道服务条款/账号计划为准」，不虚构 SPDX，不宣称公共领域。
4. 本地纹理标记为插件算法生成，无第三方素材署名要求。
5. render 中对需要署名或许可未知的产物前置提示；SKILL 要求模型把必要署名写进页面备注或合适位置，不能只在自己的聊天回执里提一句。

### P0.2 原子发布

所有渠道统一经过「临时文件 → 校验 → 发布」：

1. 在工程 `media/` 内创建同目录临时文件，例如 `.deck-image-<随机ID>.png`。
2. 下载或 CLI 输出只写临时文件；校验非空、格式有效、尺寸可读。
3. 校验通过后 `rename` 到最终文件名；失败清理临时文件。
4. 临时文件不得进入 PPTD 引用；只有最终发布路径可以返回给模型。
5. 豆包 CLI 存到别处时，也先复制到临时文件再校验、发布。
6. Iconify SVG 同样先写临时文件并校验，不直接覆盖正式文件。

### P0.3 覆盖保护与唯一命名

1. `saveAs` 已存在且未传 `overwrite: true`：自动分配 `name-2.png`、`name-3.png`……并在返回中说明实际文件名。
2. 默认文件名加入随机成分，不能只靠毫秒时间戳。
3. `overwrite: true` 才允许替换既有文件；替换仍走临时文件与原子发布。
4. 保留现有 `saveAs` 安全校验，禁止路径分隔符、`..`、控制字符和特殊字符。

### P0.4 降级透明化

1. `GeneratedFile` 与工具成功返回增加 `quality` / `degraded` / `license`。
2. auto 默认不再使用 Iconify；增加 `allowIconFallback?: boolean`，缺省 false。
3. 只有显式允许时才进入 Iconify，且返回必须醒目标记「这是单色图标，不是按提示词生成的插画」。
4. auto 三个生成渠道都失败时返回现有结构化失败，不抛业务异常；附 doctor/setup 建议与手动放图方式。
5. 更新 SKILL：模型不得把 texture/icon 描述成 AI 插画；回执必须先说明实际产物等级，再说明路径。

### P0.5 凭据与错误信息

1. `configure` 做最小格式校验：去除首尾空白、拒绝空白/控制字符、拒绝明显截断或带多余文本的输入；不凭空规定各家 key 的固定长度。
2. 所有错误、render 和诊断输出统一经过 key 脱敏；下载 URL 中若带签名参数，也不得完整写入日志。
3. 非 Windows 平台尽量将配置文件权限设为仅当前用户可读写；Windows 依赖用户目录 ACL，并在文档中如实说明。
4. 配置文件继续原子写、损坏按默认处理；不得把 key 写进工程、PPTD、state.json 或日志。

### P0.6 探测改为只读

1. `probeDoubaoCli()` 不再执行 `--service-start`。
2. 服务未开启时返回明确状态与修复步骤，由正式生成流程或 P2 的确认动作处理。
3. P0 阶段生成前如确需服务，**不得静默启动**；先返回服务未开启的结构化提示，等 P2 提供确认执行入口。
4. 将 ENOENT、平台不支持、未登录、服务未开、其他执行失败分别归类；未知错误保留截断后的诊断信息，不笼统写成「未安装」。

### P0 验收

新增/更新纯逻辑测试：

- AI/图标/纹理三类 `license` 与 `quality` 映射；许可未知时不静默放行。
- 同名文件不覆盖、自动改名、显式 overwrite。
- 默认文件名并发生成不撞名。
- 临时文件校验失败被清理，正式文件不出现；已有正式文件不被失败调用破坏。
- auto 不再隐式进入 Iconify；显式允许时才进入，且 `degraded: true`。
- 探测不执行 `--service-start`；各类失败原因可区分。
- 返回和错误中不出现完整 key。

定向测试至少包括：

```powershell
npx vitest run tests/image-generate.test.ts tests/host-contract.test.ts tests/tools-e2e.test.ts tests/host-bundle.test.ts tests/lazy-tools.test.ts
```

然后执行：

```powershell
npm run typecheck
npm run build
npm run check:mounts
npm run check:build
npm run check:pack
node scripts/smoke-isolated.mjs
```

**P0 完成后停下汇报，不自动进入 P1。**

---

## 五、P1：离线可用与诊断（第二期）

### P1.1 新增 `local-texture` 渠道

新增 `src/core/image/local-texture.ts`，生成确定性 PNG 纹理底图。

实现约束：

1. 使用 Node 内置能力与 `node:zlib` 编码 PNG，不引入原生二进制依赖，不依赖网络。
2. 不先走 SVG 兜底，避免 SVG 在 PPTD 渲染和 PPTX 导出中的兼容性不确定。
3. 支持少量明确风格：柔和渐变、几何构成、纸纹/颗粒、水墨感径向晕染；每种都由固定算法生成，不宣称 AI 绘画。
4. 根据 prompt、size 和风格参数生成稳定随机种子；同输入得到同结果，便于测试和复现。
5. 限制尺寸和像素总量，防止超大图片导致内存/CPU 失控；沿用 size 校验并设置合理上限。
6. 只生成适合背景、轮盘 hub、扇段底纹的抽象素材，不伪造主体插画。
7. 产物为 `quality: "texture"`、`degraded: true`，`license.kind: "plugin-generated"`。

auto 行为：

- 三个 AI 渠道按顺序尝试；第一个就绪者执行，执行失败记录 warning 并顺延。
- AI 渠道均不可用/失败后进入 local-texture。
- local-texture 成功仍要在 render 首行写「已使用本地纹理底图（非 AI 插画）」。
- local-texture 也失败才返回 `AllProvidersFailed` 和手动放图指引。
- 显式 `provider` 不回退；`local-texture` 也允许显式指定，方便用户主动只要底图。

### P1.2 `action: "doctor"`

返回结构化报告，至少包含：

| 检查项 | 内容 |
|---|---|
| runtime | 平台、架构、Node 是否满足；不暴露无关隐私 |
| filesystem | 配置目录与工程 media 是否可写 |
| npm | 是否可用于后续豆包安装，只探测，不安装 |
| doubao-cli | 平台支持、是否安装、版本（可得时）、登录态、服务状态 |
| siliconflow | 是否配置 key、格式检查、上次/本次只读验证状态 |
| sensenova | 同上，并附免费政策可能变化提示 |
| iconify | 网络与许可元数据是否可取，只读、短超时 |
| local-texture | 是否可执行及 media 可写性 |

每项统一：

```ts
{ id, ok, status, detail, steps?: SetupStep[] }
```

纪律：

- doctor 不安装、不启动服务、不登录、不真生图、不消耗生图额度。
- key 只返回 masked 状态，不返回完整值。
- 网络探测设置短超时；单家失败不阻塞整份报告。
- 报告末尾给 `recommendedAction`，例如「可直接生图」「建议先登录豆包」「将使用本地纹理」。

### P1.3 探活缓存与并发去重

1. 对豆包 CLI 探测和只读网络探测使用进程内短缓存，TTL 60 秒。
2. 相同 key 的并发探测共享同一个 Promise，避免连续生图时重复 spawn/请求。
3. `configure`、`run` 成功后清除对应缓存，立即重探。
4. 缓存只存状态，不新增明文 key 副本，不持久化登录态。
5. 真正生图不缓存，不用旧探活结果掩盖本次执行错误。

### P1 验收

新增测试：

- local-texture 离线成功、确定性、尺寸/像素上限、PNG 合法性、许可与降级字段。
- auto 在三家 AI 不可用/失败后退到 texture；显式 provider 不回退。
- doctor 无副作用、单家超时/失败不拖垮报告、key 不泄漏。
- 探活缓存命中、并发去重、configure/run 后失效。

执行 P0 的全部工程验收命令，并增加 local-texture 的定向测试。

真机必须验证：在无 key 的测试配置下，auto 能生成纹理，`ppt_edit` 引用后 `ppt_render` 与导出均正常。

**P1 完成后停下汇报，不自动进入 P2。**

---

## 六、P2：可执行配置向导（第三期）

### P2.1 机器可读步骤

`MissingProvider` 保留 `fix` 兼容旧调用，同时增加 `steps: SetupStep[]`：

```ts
interface SetupStep {
  id: string
  kind: 'auto' | 'manual' | 'open' | 'configure' | 'verify'
  title: string
  detail: string
  operation?: 'install_doubao_cli' | 'start_doubao_service'
  commandPreview?: string
  url?: string
  impact?: string
  requiresConfirmation: boolean
}
```

固化流程：

**豆包 CLI**

1. 检查平台与 Node/npm。
2. 安装：`npm install -g @bytedance/doubao-cli --foreground-scripts`（auto，需确认，明确全局安装影响）。
3. 重新探测安装结果。
4. 登录：由用户在终端执行 `doubao login` 并完成扫码/账号登录（manual；工具不跑交互式登录，不接触凭据）。
5. 检查登录与服务；服务未开时提供固定启动动作（auto，需确认）。
6. 再跑 doctor，确认可生成。

**硅基流动 / 商汤**

1. 打开对应官方控制台。
2. 注册、实名及开通要求以官方页面为准，步骤中不硬编码可能过时的额度承诺。
3. 创建 API Key。
4. 用户把 key 提供给当前会话后，由模型调用 `configure`。
5. 验证并重新 doctor；失败则说明是格式问题、鉴权失败还是网络问题。

SKILL 只负责按工具返回展示步骤、询问确认和转交人工步骤，不再自己记忆或发明流程。

### P2.2 `action: "setup"`

1. 内部复用 doctor，输出当前需要做的最小步骤集合。
2. 按「立即可自动完成 → 需要用户操作 → 最后验证」排序。
3. 不重复展示已完成步骤，不同时抛出三个渠道的整套教程；优先推荐一个最符合 auto 顺序的可行渠道。
4. 用户明确表示要配置某家时，才只展示该家流程。
5. 没有缺失项时返回「已可生图」和当前默认渠道，不制造配置任务。

### P2.3 `action: "run"` 白名单与确认门禁

只允许：

| operation | 固定行为 | 是否需 confirm |
|---|---|---|
| `install_doubao_cli` | 使用本机 npm 全局安装 `@bytedance/doubao-cli` | 是 |
| `start_doubao_service` | 使用已解析的豆包命令执行 `--service-start` | 是 |
| `check_doubao_login` | 执行只读 `auth status` | 否，但通常优先由 doctor 完成 |

硬性要求：

1. 未传 `confirm: true` 时，只返回 `requiresConfirmation: true`、动作说明、命令预览、影响范围和预计耗时，**绝不执行**。
2. `confirm: true` 只代表确认当前这一次 operation，不能作为任意命令通行证。
3. argv 由代码固定生成；用户不能传命令、参数、URL 或安装包名。
4. 不使用 shell 拼接；Windows 正确解析 `npm.cmd`，Unix 使用 `npm`，设置超时、输出上限和错误脱敏。
5. 不提供任意命令执行，不执行 `doubao login`，不自动下载或内置 CLI 安装包。
6. 执行后清理探活缓存并重新检查；只报告真实结果，不把「命令退出 0」直接等同于「登录成功/服务可用」。
7. 全局安装失败时保留原状态，不重试轰炸，不擅自更换镜像源或修改 npm 配置。

### P2.4 configure 后验证

1. 写 key 前做格式校验，写入后继续原子保存与脱敏。
2. 优先使用官方低成本、只读、不会消耗生图额度的鉴权/模型查询接口验证。
3. 实施时必须核对官方文档；无法确认合适接口时只返回 `verified: false`、`formatOnly: true`，**不得伪称 key 有效**。
4. 验证失败时保留还是回滚 key 要明确：建议保留配置并返回 `saved: true, verified: false`，让用户修正网络或重新 configure；不把网络失败误报成 key 无效。
5. 401/403 才明确提示鉴权失败；429、5xx、超时分别表达，不混为一谈。

### P2.5 SKILL 配置章节

新增或改写配置引导章节，固定顺序：

```text
先 doctor → 展示当前状态与推荐动作 → 询问是否由 AI 代执行
→ 有 confirm 才 run → 登录/扫码等人工步骤交还用户
→ configure/验证 → 再 doctor → 开始生图
```

同时要求：

- 用户想自己操作时，原样给出步骤，不强迫 AI 代跑。
- 用户只要求生图时，不无缘无故进入全局安装流程。
- 降级为 texture/icon 时先说清楚，不用「生成成功」掩盖质量差异。

### P2 验收

新增测试：

- steps 的内容、排序、去重与完成状态。
- 无 confirm 时绝不调用 runner；有 confirm 也只执行白名单固定 argv。
- 非白名单 operation、额外参数和命令注入输入全部拒绝。
- 安装/启动失败不伪报成功；执行后缓存失效并重探。
- 不调用交互式 login。
- configure 的 saved/verified/formatOnly 状态及 401、429、5xx、超时分类。
- SKILL 与工具 render 均包含确认和人工登录要求。

执行全部工程验收命令；定向测试不得真实安装、启动服务或联网。

真机验收单独进行：

1. 在未安装豆包 CLI 的测试环境中，doctor/setup 能给出正确步骤。
2. 不带 confirm 的 run 不执行；用户确认后只执行选定动作。
3. 登录步骤由人完成；完成后 doctor 状态更新。
4. 错误 key、网络失败、正确 key 三种情况回执准确。

**P2 完成后停下汇报，不自动进入 P3。**

---

## 七、P3：稳态运营（已实施，2026-12-17）

实施记录：
1. 豆包 CLI 版本探测与提示：`assessDoubaoVersion` 以 2.x（已知兼容范围 2.0.0–2.38.4，实测最高 2.38.4）为基线；范围外或无法读取版本只产生 warning，不阻断探测和生图，doctor/setup/生图结果都会带出。
2. opt-in 调试日志：仅当环境变量 `DECK_CRAFT_IMAGE_DEBUG=1/true/yes/on` 时追加写入 `$DSH_HOME/deck-craft-studio/image-debug.log`；每行 JSON 只含时间、平台/架构、阶段、渠道/操作、耗时、状态/错误类型与脱敏短摘要，不记录完整 key、Bearer、签名 URL、完整提示词或子进程原始输出。
3. 配置结构：顶层 `schemaVersion: 1`；无 `schemaVersion` 的旧配置按版本 0 读取并补齐默认值，下次 `configure`/`writeProviderKey` 写入时升级为 1；未来/非法版本与损坏文件均不炸工具。
4. 再评估免费图库/免 key 渠道：本轮真实使用反馈仍以 AI 渠道和本地纹理为主，未引入 Openverse/Wikimedia 或匿名排队服务作为可用性底座；不新增渠道。
5. 新增渠道门槛保持不变：若要新增，优先补齐许可、限额、失败分类和测试，再进入 auto 顺序。

原规划项：

1. 豆包 CLI 版本探测、已知兼容范围与升级提示；未知版本给 warning，不直接判死。
2. opt-in 调试日志：仅由明确环境开关开启；记录阶段、耗时、状态码、平台与错误分类，不记录完整 key、签名 URL 和完整 prompt。
3. 配置文件增加 `schemaVersion` 与迁移逻辑；旧配置可读，新字段有默认值。
4. 根据真实使用反馈再评估 CC 图搜索（Openverse/Wikimedia）或其他免 key 生图；不得把匿名排队、临时免费或条款不稳定服务作为可用性底座。
5. 若要新增渠道，优先补齐许可、限额、失败分类和测试，再进入 auto 顺序。

---

## 八、明确不做

- 不内置豆包 CLI：其 npm 包没有再分发授权。
- 不未经确认全局安装、启动服务或修改 npm 配置。
- 不代替用户扫码/登录，不收集账号凭据。
- 不提供任意 shell/命令执行入口。
- 不把 Iconify 当作与 AI 插画等价的默认产物。
- 不把无法确认许可的第三方图标标成可自由商用。
- 不把 local-texture 宣称为 AI 生图。
- 不新增第 21 个工具，不改页面、manifest、revision。
- 不在本方案中处理阶段 3 回显、`animMotion`、书法字体或 `wheel-label-b` 遗留问题。
- 不 push。

---

## 九、代码与文档同步清单

预计代码位置（实施时按实际依赖调整）：

| 文件 | 改动 |
|---|---|
| `src/core/image/types.ts` | 产物等级、许可、步骤、doctor/run 类型；P1 加 `local-texture` provider |
| `src/core/image/save.ts` | 临时文件、校验、原子发布、唯一命名、覆盖保护 |
| `src/core/image/doubao-cli.ts` | 只读探测、错误分类、临时输出；P2 白名单动作 |
| `src/core/image/iconify.ts` | 许可/作者元数据、许可未知处理、显式降级 |
| `src/core/image/siliconflow.ts` / `sensenova.ts` | 来源条款信息、错误分类；P2 只读 key 验证 |
| `src/core/image/config.ts` | 格式校验、权限、缓存失效配合；P3 schemaVersion |
| `src/core/image/generate.ts` | auto 新顺序、degraded、doctor/setup、探活缓存；P1 接入 texture |
| `src/core/image/local-texture.ts` | P1 新增，纯 Node PNG 纹理 |
| `src/tools/deck-image-generate.ts` | action/operation/confirm/overwrite/allowIconFallback 参数与 output schema/render |
| `tests/image-generate.test.ts` | 扩充上述全部纯逻辑测试，必要时拆分测试文件 |

文档同步：

- `skills/ppt-maker/SKILL.md`：产物等级、许可署名、降级回执、doctor/setup/run 配置向导。
- `docs/DETAIL.md`、`docs/STATUS.md`：实际实现状态与真机验证结果。
- `README.md`、`README_en.md`、`INSTALL.md`：零配置行为、可选 AI 渠道、确认动作与配置方式。
- `CHANGELOG.md`：按 P0/P1/P2 实际提交记录行为变化，尤其 auto 不再默认 Iconify。
- `ROADMAP.md`：P3 与后续渠道只列未完成事项。
- 工具总数仍为 20；**不需要改工具数量断言、locale 的工具数、预览 fixture 或预览截图**。若实际改了相关文案，再按维护契约同步，不能漏改。

---

## 十、统一验收与提交纪律

每一期都必须：

1. 定向 vitest 通过。
2. `npm run typecheck` 通过。
3. `npm run build` 通过。
4. `npm run check:mounts` 通过。
5. `npm run check:build` 通过；提交后如检查要求，再复跑确认与 HEAD 一致。
6. `npm run check:pack` 通过。
7. `node scripts/smoke-isolated.mjs` 通过并识别 20 个工具。
8. 全量 vitest 按仓库既有命令执行；已知 `check-pack` 与 `chart-pattern-labels` 在全量负载下可能超时，必须单独重跑确认，不能直接把超时当功能回归，也不能隐瞒。
9. 新文档和返回文案不得泄漏开发机绝对路径、个人专名、会话编号或完整 key。
10. 每期单独提交、停下汇报，未经用户明确同意不进入下一期、不 push。

跑 vitest 时 PATH 必须含 `C:\Windows\System32`，避免 `reg.exe` 不可达导致字体用例假失败。

---

## 十一、实施顺序与停点

```text
用户确认方案
  → P0 止血与合规 → 验收 → 本地提交 → 停下汇报
  → 用户确认后 P1 离线纹理与 doctor → 验收 → 本地提交 → 停下汇报
  → 用户确认后 P2 配置向导 → 验收 → 本地提交 → 停下汇报
  → P3 另立任务，不自动开始
```

如果实施中发现官方接口、许可证元数据或宿主能力与本方案假设不符：**先停下汇报，不用猜测的接口上线，不擅自扩大范围。**

---

## 十二、待用户确认的行为变化

1. auto 不再默认用 Iconify 兜底；P1 后默认最后防线改为本地纹理。
2. 同名素材默认不覆盖，自动改名；只有 `overwrite: true` 才覆盖。
3. 探测不再自动启动豆包后台服务；安装与启动服务都必须经 `confirm: true`。
4. Iconify 只有显式指定或 `allowIconFallback: true` 才使用，并增加许可检查与醒目降级说明。
5. 本方案只扩展第 20 个工具，保持工具总数不变；各期独立提交，仍不 push。
