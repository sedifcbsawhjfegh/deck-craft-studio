# deck-intent 阶段 2 + 阶段 3 实施方案书（便宜模型执行版）

状态：待执行（2026-12-16 写）。阶段 0、阶段 1 已完成并真会话验收通过，证据见 `docs/STATUS.md`。
本文把 EXEC-workbench-intent.md 的「阶段 2 / 阶段 3 / 阶段 3b」细化成**照做即可**的实施规格：每个文件改什么、函数长什么样、测试加在哪、验收跑什么、哪里必须停。

**给执行模型的话**：不要自由发挥。本文没写的改动不要做；与本文冲突时停下报用户。凡带「（待真会话验收）」的项，代码 + 六步验收过后就算你这轮完成，真会话那一步交给用户（或下一轮有 GUI 能力的会话）做，不要伪造实测结果。

## 0. 开工前必读（按序）

1. `AGENTS.md`（仓库维护契约，工具数 19 个红线）。
2. `docs/PLAN-workbench-intent.md`（总方案，用户三个拍板决定）。
3. `docs/EXEC-workbench-intent.md`（通用规矩：六步验收、随包红线、push 须用户确认）。
4. `docs/STATUS.md`「宿主输入门面实测」「deck-intent 阶段 1」两节。
5. 代码：`client/intent.ts`、`client/store.ts`（意图五动作 + `switchProject` / `closeProject`）、`client/components/Stage.tsx`、`client/components/IntentBar.tsx`、`client/api.ts`、`plugin/host/state-store.mjs`、`plugin/host/store.mjs`、`plugin/host/routes.mjs`、`tests/client-intent.test.ts`、`tests/client-store.test.ts`、`tests/host.test.ts`（重点看 `vi.stubEnv('DSH_HOME', home)` 的隔离写法）、`scripts/preview/main.tsx`（`#intent=1` 钩子）。

**现状盘点（已存在，不要重写）**：

- `client/intent.ts` 已定义 `IntentKind = 'reference' | 'move' | 'motion-path'`，`DeckIntent` 已带 `from` / `to` / `points` 字段，`serializeIntents` / `intentSummary` 已支持多条合发；但 `move` / `motion-path` **还没有任何构造器**，store 也只能造 reference。
- `IntentBar.tsx` 已能攒列表、逐条删、「全部发送」（发送成功才 `clearIntents()`）、失败 toast 留 10 秒；芯片文案现在写死 `第N页 id：note`，move / motion-path 的文案需要补。
- `Stage.tsx` 的 `ElementOverlay` 每元素一个绝对定位 div（pt 坐标，随整体 scale），单击选中、双击文本就地编辑、选中元素带「记意图」角标按钮。
- `state-store.mjs` 落盘 `~/.dsh/deck-craft-studio/state.json`（`DSH_HOME` 环境变量可改根目录），形态 `{ sessions: { sid: { activeKey, projects } } }`，原子写、损坏按空起步；`store.mjs` 的 `persistSession` 每次写全会话记录、`restoreSessionIfAny` 惰性恢复。
- `routes.mjs` 路由串式 if 判断（`route === 'GET /state'` 等），鉴权在 handler 开头统一做（owner principal + sameOrigin）；`api.ts` 有 `call()` 封装（30s 超时、409 → ConflictError）、`q()` 拼 query。

## 1. 阶段 2：拖拽记意图 + 意图持久化

**目标**：画布上拖动选中元素 → 只画 ghost 不写工程 → 松手记一条 `move` 意图；意图列表按「会话 + 工程」落盘，刷新/重启不丢。

### 1.1 `client/intent.ts`：加 move 构造器 + 展示文案

在 `referenceIntent` 之后新增：

```ts
/**
 * 由一次拖拽建一条 move 意图。pageIndex 为 0-based；from/to 均为 pt bounds。
 * from 取元素当前 bounds（信任 AST），to 为 ghost 松手位置；x/y 四舍五入到整数，
 * w/h 原样保留（阶段 2 不支持缩放）。to 越界（出页面或宽高异常）返回 null。
 */
export function moveIntent(
  pageIndex: number,
  el: IntentElementLike,
  to: [number, number, number, number],
  size: [number, number],
): DeckIntent | null {
  if (!el.elementId || !Array.isArray(el.bounds) || el.bounds.length !== 4) return null
  const from = [...el.bounds] as [number, number, number, number]
  const next: [number, number, number, number] = [Math.round(to[0]), Math.round(to[1]), from[2], from[3]]
  if (next[0] < 0 || next[1] < 0 || next[0] + next[2] > size[0] || next[1] + next[3] > size[1]) return null
  return {
    kind: 'move',
    page: pageIndex + 1,
    elementId: el.elementId,
    from,
    to: next,
    snapshot: { elementType: el.elementType, bounds: from },
  }
}

/** 单条意图的列表文案：reference 带 note；move 给 from→to 坐标；motion-path 给点数。 */
export function intentLabel(entry: DeckIntent): string {
  const head = `第${entry.page}页 ${entry.elementId}`
  if (entry.kind === 'move' && entry.from && entry.to) {
    return `${head}：移到 (${entry.to[0]}, ${entry.to[1]})（原 ${entry.from[0]}, ${entry.from[1]}）`
  }
  if (entry.kind === 'motion-path') return `${head}：运动路线 ${entry.points?.length ?? 0} 点`
  return entry.note ? `${head}：${entry.note}` : head
}
```

`serializeIntents` 不用改（透传 from/to/points，剔除 id 的逻辑已有）。`intentSummary` 不用改。

### 1.2 `client/components/Stage.tsx`：拖拽手柄 + ghost

交互定案（不要另造）：

- **只有当前选中元素**（`selectedId === id` 的那个 div）才可拖；未选中的元素仍是「单击选中」。
- 在选中框的 `onPointerDown` 里：若 `e.button !== 0` 直接返回；文本编辑态（`editing !== null`）直接返回；否则 `setPointerCapture(e.pointerId)`、记录起点 `e.clientX/Y` 与元素当前 bounds，进入拖拽候选。
- 移动超过 **3px（屏幕坐标）** 才算拖拽开始：给容器挂 `data-dragging="true"`、置 ghost。否则松手时走原 click 逻辑（保持单击选中行为不变）。
- **pt 换算**：ghost 位移 = `(e.clientX - startX) / scale`。scale 从宿主 DOM 取：在选中框上 `el.closest('.pptd-canvas, .ppt-stage')` 找到带 `transform: translate(...) scale(...)` 的那个容器（读 PptdView 的实际 className 后写死选择器），用 `getComputedStyle(...).transform` 解析 `matrix(a, b, c, d, tx, ty)`，取 `a` 为 scale；解析失败时兜底 scale=1 并在 console.warn 记录。写一个纯函数 `screenDeltaToPt(dx, dy, scale)` 进 `client/intent.ts`（或新 `client/geometry.ts`）方便单测。
- **ghost 只画不写**：拖动中对选中框直接改 `style.transform = translate(dxPt, dyPt)`（pt 单位，因随整体 scale 故视觉跟随）。**不调任何 store 编辑动作、不发请求**。松手前把 transform 清掉恢复原位。
- `onPointerUp`：若构成拖拽 → 计算 `to = [x + dxPt, y + dyPt, w, h]`，调 `store.actions.addMoveIntent(elementId, to)`；返回 null（越界等）时 toast 提示「目标位置出页面，没记这条意图」。随后 `releasePointerCapture`。
- 加 `onPointerCancel`：清 transform、清拖拽态，不产意图。
- 「记意图」角标按钮、双击编辑逻辑原样保留。拖拽手柄样式用现有 `.ppt-element-on` 加 `cursor: move`（仅选中框），不需要新手柄图标。

### 1.3 `client/store.ts`：addMoveIntent + 持久化钩子

1. 新动作：

```ts
addMoveIntent(elementId: string, to: [number, number, number, number]): number | null {
  if (!state.activeKey) return null
  const page = state.currentPageData
  const el = page?.elements?.find(e => e.elementId === elementId)
  if (!el) return null
  const size = (state.deck?.size ?? [960, 540]) as [number, number]
  const intent = moveIntent(state.currentPage, el, to, size)
  if (!intent) return null
  intentSeq += 1
  const entry = { ...intent, id: intentSeq }
  patch({ intents: [...state.intents, entry] })
  return entry.id
}
```

2. **持久化**：把 intents 的增删清三个出口（`addIntent` / `addMoveIntent` / `removeIntent` / `clearIntents`）收敛——patch 之后统一调 `void persistIntents()`。这是一个模块级 debounce（300ms）函数：取 `state.sessionId + state.activeKey + state.intents`，调 `api.saveIntents(...)`；失败只 toast 一次「意图没存上，刷新可能丢」，不阻断操作。
3. **恢复**：`switchProject`（key !== activeKey 分支，现在置 `intents: []` 的那行）改为先置空、再 `void api.intents(sessionId, key).then(res => { if (state.activeKey === key) patch({ intents: res.intents.map((it, i) => ({ ...it, id: ++intentSeq })) }) }).catch(() => {})`。竞态守卫照抄 `ensurePageAst` 的 key 捕获比对。`init`（首次拉 /state 后如有 activeKey）同样恢复一次。
4. `closeProject` 保持 `intents: []`（不动盘；盘上的记录留给下次打开）。
5. **revision 不变断言**：拖拽全程不调 `edit`、不碰 `lastSeenRevision`——测试里直接断言「调 addMoveIntent 前后 `state.lastSeenRevision` 与 draft 不变」。

### 1.4 `plugin/host/state-store.mjs`：intents 字段

- `loadSession` 返回结构加 `intents: Record<string, unknown[]>`：读 `rec.intents`，按「值是数组」过滤，缺字段按 `{}`（前向兼容，旧 state.json 不炸）。
- `saveSession(sessionId, { activeKey, projects, intents })`：`intents` 可选，传入时 merge 进该会话记录；**不传时保留磁盘上已有 intents**（读旧记录合并，避免 store.mjs 现有调用把 intents 冲掉）。
- 新增 `saveIntents(sessionId, key, list)`：loadState → 定位会话（没有则建空壳）→ `record.intents[String(key)] = list`（数组原样存，宿主不理解内部结构）→ saveState。`list` 为空数组时删除该 key 字段（省空间）。入参防御：`list` 非数组抛 400 由路由层接。
- 新增 `loadIntents(sessionId, key)`：返回数组或 `[]`。

### 1.5 `plugin/host/store.mjs`：persistSession 带 intents

`persistSession` 现在每次 `saveSession({ activeKey, projects })` 会全量写会话记录。改成把内存里没有的 intents 交给 state-store 合并（即 1.4 的「不传则保留」语义）即可，**内存 Map 不缓存 intents**（意图的唯一权威在磁盘文件，避免与 routes 直写产生两份真相）。

### 1.6 `plugin/host/routes.mjs`：两条新路由

插在 `POST /tab-opened` 之前，鉴权沿用 handler 开头的统一检查（不要另写）：

```
GET  /intents?sessionId=&key=  → { ok:true, intents: [...] }
POST /intents                  → body { sessionId, key, intents: [...] } → { ok:true, count }
```

- GET：`sessionOf({}, url)` 解析 sessionId/cwd；`key` 取 query；`ss.resolveProject(sessionId, cwd, key)` 为 null → 404；否则 `state-store.loadIntents` 返回。
- POST：body 已按现有 json body 解析惯例读（参照 `POST /edit` 的取参方式）；`intents` 非数组 → 400；逐条校验是对象且有 `kind` 字符串，不合法 → 400。上限 **200 条**（超出 400，防呆）。调 `saveIntents`。
- 未知工程 key → 404（与现有 `/project` 行为一致）。

### 1.7 `client/api.ts`：两个方法

```ts
intents: (sessionId: string, key: string) =>
  call<{ ok: true; intents: unknown[] }>(`/intents?${q({ sessionId, key })}`),

saveIntents: (sessionId: string, key: string, intents: unknown[]) =>
  call<{ ok: true; count: number }>(`/intents`, {
    method: 'POST',
    body: JSON.stringify({ sessionId, key, intents }),
  }),
```

`IntentEntry` 含本地 `id`；序列化发向宿主前剔除 id（复用 serializeIntents 的剔 id 思路，写个 `stripIntentIds` 或在 saveIntents 调用处 map 掉）。读回时由 store 重编号。

### 1.8 测试（阶段 2 新增清单）

- `tests/client-intent.test.ts` 追加：
  1. `moveIntent` 正常：from 取当前 bounds，to 的 x/y 四舍五入、w/h 不变，kind=move，page 1-based。
  2. to 越界（负 x、超出 size）→ null。
  3. 无 elementId / 无 bounds → null。
  4. `intentLabel`：reference 带 note / 无 note、move、motion-path 三种文案。
  5. `serializeIntents` 含 move + reference 混合时 JSON 里 from/to 保留、id 剔除。
- `tests/client-store.test.ts` 追加：
  6. `addMoveIntent` 进列表、`lastSeenRevision` 与 draft 不变（「拖拽不产生工程修订」）。
  7. `switchProject` 切走再切回：mock `api.intents` 返回两条 → 恢复且 id 重编号；mock reject → 列表为空不炸。
  8. `removeIntent` / `clearIntents` 后触发 `api.saveIntents`（debounce 用 `vi.useFakeTimers` 推进 300ms）。
- `tests/host.test.ts` 追加（沿用 `DSH_HOME` 临时目录隔离）：
  9. GET /intents 空 → `[]`；POST 两条 → GET 读回一致。
  10. POST 非数组 / 无 kind → 400；key 未登记 → 404。
  11. 旧格式 state.json（无 intents 字段）→ loadSession 正常、loadIntents 返回 []；saveSession 不带 intents 时盘上已有 intents 保留。
  12. 写空数组 → 该 key 从盘上消失。
- `tests/client-bundle.guard.test.ts` 不动（没有新 import）。

### 1.9 阶段 2 验收与停点

1. 六步全过（见 EXEC 通用规矩）+ `npm run build` + `npm run build:preview`。
2. `scripts/preview/main.tsx` 的 `#intent=1` 钩子补一条 move 示例意图（让列表里出现一条 move 芯片），重截 README 浅/深两图（Edge 无头 1256×808，沿用现有截图命令）。
3. 文档同步：CHANGELOG Unreleased 记「拖拽记意图 + 意图持久化」；README 工作台节补一句「拖动选中元素只记意图，由 AI 执行；意图刷新不丢」；STATUS 阶段 1 表下新增阶段 2 小节（含「真会话验收：待做」）。
4. **一个 commit 收阶段 2**（含 lib 产物、预览产物、截图、文档）。commit message：`feat(workbench): deck-intent 阶段 2——拖拽记意图 + 意图持久化`。
5. **闸门**：报用户六步结果，等确认进阶段 3。真会话验收（拖一个元素 → 发 AI → 模型执行 move → 位置一致）留给用户或有 GUI 的会话，不伪造。

## 2. 阶段 3：画路线 + Morph 近似实验

**目标**：选中元素后手画一条路线 → 采样简化成 `motion-path` 意图；SKILL.md 教模型铺 Morph 链；用一个真实工程验证近似效果并写结论。

### 2.1 `client/intent.ts`：采样简化纯函数 + motion-path 构造器

```ts
/** Ramer–Douglas–Peucker 折线简化（pt 坐标）。tol 默认 4（pt），至少保留首尾。 */
export function rdp(points: Array<[number, number]>, tol = 4): Array<[number, number]>

/**
 * 由手画采样点建 motion-path 意图：先 rdp 简化，封顶 12 个途经点
 * （超过则等距抽稀到 12，保首尾）；首末点不强制对齐元素中心（所见即所画）。
 * 采样点 < 2 或简化后 < 2 → null。
 */
export function motionPathIntent(
  pageIndex: number,
  el: IntentElementLike,
  points: Array<[number, number]>,
): DeckIntent | null
```

`points` 原样为 pt（方案书初稿「归一化途经点」按阶段 1 同款纠正：与 PPTD 同系 pt，不归一化）。snapshot 带 bounds + elementType，帮助模型认元素。

### 2.2 画路线 overlay（client 新组件 `client/components/PathDrawOverlay.tsx`）

- 入口：`Stage.tsx` 的选中框角标区再加一个按钮「画路线」（仅选中态出现；预览与宿主模式都能画，因为只产意图）。
- 进入画路线模式：Stage 内 overlay 层盖一个**全画布**的透明 SVG（viewBox = `0 0 size[0] size[1]`，与 PptdView 同 pt 系、随 scale），`pointer-events: auto`，阻止底下元素框的事件。
- `onPointerDown` 起笔：记录 `getBoundingClientRect` 换算 pt（`scaleX = size[0] / rect.width`），开始采样；`onPointerMove` 每点追加（可做 8pt 最小间距节流）；`onPointerUp` 收笔：`rdp → motionPathIntent` → 成功则 store 新增 `addMotionPathIntent(elementId, points)`（结构照抄 addMoveIntent），toast「已记一条运动路线意图」。
- 画的过程中 SVG `<polyline>` 实时显示所画折线；收笔后保留简化后的 polyline + 首尾圆点作为「已记路线」回显（与意图芯片对应；点芯片 × 删除时清回显）。按 Escape 退出画路线模式不产意图。
- 同一元素同时只留一条 motion-path 回显；重复画 → 替换该元素旧的 motion-path 意图（store 里先 remove 同 kind+elementId 再 add）。
- 顶部给一条小提示条「按住拖出路线，松手记意图，Esc 取消」，样式复用现有 toast/提示条 class。

### 2.3 store：`addMotionPathIntent`

照 1.3 的 addMoveIntent 模式：从当前页找元素 → `motionPathIntent(...)` → patch intents → persistIntents。替换逻辑（同元素旧 motion-path 先删）放这里做。

### 2.4 `skills/ppt-maker/SKILL.md`：补 Morph 铺链配方

在「工作台意图」章节 `motion-path` 那段之后追加可照抄的配方小节「motion-path 的 Morph 铺链」：

1. 读 points（pt，途经点）。**零中间点的直线**：起页元素在 points[0]、末页在 points 末点，两页共用 elementId，目标页该元素禁入场，`export.transition: 'morph'`。
2. **折线/曲线**：相邻途经点之间各铺一页（N 个途经点 → N-1 段 → N 页），每页该元素 bounds 中心放在对应途经点；**全部中间页禁该元素入场动画**；页间转场统一 morph，`transitionMs` 建议 800–1200/段（段多别太长，总长控制在 3s 内）。
3. 途经点超 12 由客户端封顶，模型不用再抽稀；页数代价要在回执里告诉用户（「这条路线铺了 N 页」）。
4. 铺完必跑 `deck_motion_audit`：零 duplicate-entrance、零 blocker 才算过；再 `ppt_render` 逐页出图核对位置落在途经点上。
5. 不要承诺「沿路径连续动画」——这是逐页 Morph 近似，段落感随页数变化；要真路径动画是阶段 3b 的事，不擅自做。

### 2.5 实验（本轮做到「实验工程 + 出图 + 结论」为止）

在本机工程根目录（与本仓库同级的工作区目录）下新建实验工程（例如 `deckcraft-motion-path-lab`，属测试工程不入包）：

- 例 1（直线）：3 页链，一个圆点沿 [100,270] → [860,270]。
- 例 2（曲线）：5 页链，同一 elementId 沿一条弧线的 5 个途经点。
- 每例：`ppt_render` 逐页出图，`deck_motion_audit` 必须零 duplicate-entrance；目视评级（轨迹可读 / 段落感强 / 不像）写进 STATUS 新增「Morph 路线近似实验」节，附每例页数与途经点数。
- 渲染失真（LibreOffice）如实写，不拿静态 PNG 冒充放映验收；能放 PowerPoint 放一次抽帧更好，没有就写「放映级验证待做」。

### 2.6 测试（阶段 3 新增清单）

- `tests/client-intent.test.ts`：`rdp` 共线点被吃掉 / 保首尾 / tol 边界；`motionPathIntent` 正常、少于 2 点 null、超 12 点抽稀保首尾、page 1-based；序列化含 points。
- `tests/client-store.test.ts`：`addMotionPathIntent` 进列表且 revision 不变；同元素重画替换旧意图；与 move/reference 混合后 intentQuote 序列化正确。
- 预览 `#intent=1` 可再加一条 motion-path 示例（可选，截图两张若布局被挤就只保 move）。

### 2.7 阶段 3 验收与停点

六步 + build + build:preview + SKILL/README/CHANGELOG/STATUS 同步 → 一个 commit（`feat(workbench): deck-intent 阶段 3——画路线 + Morph 近似实验`）→ **闸门：实验结论报用户拍板**。满意 → 走收尾定版；不满意 → 进 3b。

## 3. 阶段 3b（条件启动，用户点头才做）：真 animMotion spike

- 只在导出后处理（`release.ts` postflight 链）注入 `p:animMotion` OOXML；**不改 `@office-kit/pptx` 引擎、不动词表锚 0.30.0**。
- 样张：真 PPTX + PowerPoint COM 放映导出 MP4 抽帧核对轨迹；COM 缺席如实告警并停。
- 失败回退：保留 Morph 方案，spike 代码 revert，STATUS 记死路证据。

## 4. 收尾（与 EXEC 一致）

CHANGELOG 定版（阶段 1+2+3 合定 0.4.0）→ 六步全过 → check:pack 复核随包清单（红线扫描：绝对路径/专名/会话编号/密钥）→ commit → **push 必须用户当轮确认**。

回滚：每阶段单独 commit 可 revert；state-store 新字段前向兼容，revert 阶段 2 后旧客户端读带 intents 的 state.json 不炸（多出的字段被忽略）。

## 5. 易踩坑清单（执行时对照自查）

1. pt 不是屏幕像素：ghost 位移必须除 scale（从容器 transform 矩阵取，别写死）。
2. 拖拽阈值 3px 屏幕坐标；没超阈值松手仍算单击。
3. 拖拽/画路线全程**零编辑请求、revision 不动**——这是用户拍板的红线，测试里有断言。
4. state-store 写盘沿用原子写；saveSession 不传 intents 时**不得冲掉**盘上已有 intents。
5. 路由鉴权复用 handler 开头统一检查，别在各路由里各写一套。
6. client 侧不新增 `@deepseek-ai/*` import；guard 种子表不动。
7. `lib/index.js` / `lib/client.js` 由 build 产出，禁手改。
8. 意图发送成功才清列表（IntentBar 现有行为），持久化恢复也遵循「发送后列表已清，盘上也清」。
9. 不新增/删除工具（19 个）；真会话实测做不了就如实写「待做」，不伪造。
10. 宿主自检/直发通道（host-bridge）阶段 2/3 一律不动。
