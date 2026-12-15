# deck-intent 阶段 3 实施方案书（便宜模型执行版）

状态：待执行（2026-12-16 写）。阶段 0/1/2 已完成，阶段 1、阶段 2 的验收结论见 `docs/STATUS.md`。
本文把阶段 3 拆成**照做即可**的实施规格：每个文件改什么、函数长什么样、测试加在哪、验收跑什么、哪里必须停。

**给执行模型的话**：不要自由发挥。本文没写的改动不要做；与本文冲突时停下报用户。凡带「（待真会话验收）」的项，代码 + 六步验收过了就算这轮完成，真机那一步交给用户，不要伪造实测结果。

## 0. 阶段 3 目标与边界

**目标**：选中元素后手画一条路线 → 采样简化成 `motion-path` 意图 → SKILL.md 教模型用 Morph 逐页铺链近似 → 用一个实验工程验证近似效果并写结论。

**边界（红线）**：

1. 意图只记录，**不写工程、不产生 revision**——画路线全程零编辑请求，测试里有断言。
2. **阶段 3 零宿主改动**：`/intents` 路由已在阶段 2 打通（只校验 `kind` 是字符串），`state-store.mjs` / `routes.mjs` / `api.ts` / `store.ts` 的持久化链路一行都不动。
3. 不新增/删除工具（19 个不变）；不碰 `host-bridge.ts`；不动 `animMotion`（那是阶段 3b，用户没点头不做）。
4. `lib/index.js` / `lib/client.js` 由 build 产出，禁手改。

## 1. 开工前必读（按序）

1. `AGENTS.md`（仓库维护契约）。
2. `docs/PLAN-deck-intent-stage23.md` 第 2 节（阶段 3 的原始设想，本文是它的定稿版；**与本文冲突时以本文为准**）。
3. `docs/STATUS.md`「deck-intent 阶段 1」「deck-intent 阶段 2」两节。
4. 代码：`client/intent.ts`、`client/store.ts`（意图五动作 + `addMoveIntent` + `schedulePersistIntents`）、`client/components/Stage.tsx`、`client/components/PptdView.tsx`（看 `overlay` 挂载与 `.pptd-canvas` 的 transform）、`client/styles.ts`（`.ppt-overlay` / `.ppt-element-intent`）、`scripts/preview/main.tsx`（`#intent=1` 钩子）。
5. `skills/ppt-maker/SKILL.md`「工作台意图（deck-intent/v1）」章节 + `reference/deckcraft/continuity-playbook.md`（Morph 合同：同名 elementId、目标页禁入场、morph 1200–1800ms）。

**现状盘点（已存在，不要重写）**：

- `IntentKind` 已含 `'motion-path'`，`DeckIntent.points` 字段已定义，`serializeIntents` 透传 from/to/points 并剔除本地 id，`intentLabel` 已有 motion-path 文案（`运动路线 N 个途经点`）——**这三个都不用改**。
- `Stage.tsx` 的 `ElementOverlay`：选中框右上角有「记意图」按钮（`.ppt-element-intent`，已 `onPointerDown` stopPropagation 防拖拽）；`dragDisabled` 控制能否拖拽。
- `PptdView` 把 `overlay` 渲染在 `.pptd-canvas` 内部（`transform: translate() scale()`），所以 overlay 里的东西直接用 pt 坐标就对齐、随画布缩放。
- `store.ts` 已有 `addMoveIntent` 模式（找元素 → 纯函数构造 → patch → `schedulePersistIntents()` → 返回 id 或 null）。

## 2. 实施

### 2.1 `client/intent.ts`：采样简化 + motion-path 构造器

在 `moveIntent` 之后、`screenDeltaToPt` 之前新增（`intentLabel` 不动）：

```ts
/** 途经点上限：客户端封顶，模型不用再抽稀。 */
export const MOTION_PATH_MAX_POINTS = 12

/** 点 p 到线段 ab 的最短距离（pt）。 */
function pointToSegmentDistance(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/**
 * Ramer–Douglas–Peucker 折线简化（pt 坐标）。tol 默认 4（pt）。
 * 迭代实现（采样点可能上千，递归会爆栈）；至少保留首尾；返回新数组，不改入参。
 */
export function rdp(points: Array<[number, number]>, tol = 4): Array<[number, number]> {
  const n = points.length
  if (n <= 2) return points.map((p) => [p[0], p[1]] as [number, number])
  const keep = new Uint8Array(n)
  keep[0] = 1
  keep[n - 1] = 1
  const stack: Array<[number, number]> = [[0, n - 1]]
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number]
    let maxDist = 0
    let index = -1
    for (let i = a + 1; i < b; i += 1) {
      const d = pointToSegmentDistance(points[i], points[a], points[b])
      if (d > maxDist) { maxDist = d; index = i }
    }
    if (index !== -1 && maxDist > tol) {
      keep[index] = 1
      stack.push([a, index], [index, b])
    }
  }
  const out: Array<[number, number]> = []
  for (let i = 0; i < n; i += 1) if (keep[i]) out.push([points[i][0], points[i][1]])
  return out
}

/**
 * 按累计弧长等距重采样成 n 个点（保首尾，坐标取整）。
 * 采样点密度不均时按索引抽稀会偏离路线，所以按弧长走。
 */
export function resampleByArcLength(points: Array<[number, number]>, n: number): Array<[number, number]> {
  if (points.length <= n) return points.map((p) => [Math.round(p[0]), Math.round(p[1])] as [number, number])
  const cum: number[] = [0]
  for (let i = 1; i < points.length; i += 1) {
    cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  }
  const total = cum[cum.length - 1]
  // 全部点重合：不构成路线，返回空数组，由 motionPathIntent 按「少于 2 点」拒掉。
  if (total === 0) return []
  const out: Array<[number, number]> = []
  let j = 0
  for (let k = 0; k < n; k += 1) {
    const target = (total * k) / (n - 1)
    while (j < points.length - 2 && cum[j + 1] < target) j += 1
    const seg = cum[j + 1] - cum[j]
    const t = seg > 0 ? (target - cum[j]) / seg : 0
    out.push([
      Math.round(points[j][0] + (points[j + 1][0] - points[j][0]) * t),
      Math.round(points[j][1] + (points[j + 1][1] - points[j][1]) * t),
    ])
  }
  return out
}

/**
 * 由手画采样点建一条 motion-path 意图。pageIndex 是 0-based 页下标。
 * points 是**元素中心应经过的途经点**（pt，画布坐标，所见即所画，不归一化）。
 * 流程：rdp 简化 → 超过 MOTION_PATH_MAX_POINTS 则按弧长重采样封顶 → 坐标取整。
 * 采样点 < 2、缺 elementId、或简化后 < 2 → null。
 * 不做越界校验（越界点由 UI 采样阶段 clamp 到画布内）。
 */
export function motionPathIntent(
  pageIndex: number,
  el: IntentElementLike,
  points: Array<[number, number]>,
): DeckIntent | null {
  if (!el.elementId || !Array.isArray(points) || points.length < 2) return null
  const simplified = rdp(points, 4)
  if (simplified.length < 2) return null
  const finalPoints = simplified.length > MOTION_PATH_MAX_POINTS
    ? resampleByArcLength(simplified, MOTION_PATH_MAX_POINTS)
    : simplified.map((p) => [Math.round(p[0]), Math.round(p[1])] as [number, number])
  if (finalPoints.length < 2) return null
  const snapshot: IntentSnapshot = { elementType: el.elementType }
  if (Array.isArray(el.bounds) && el.bounds.length === 4) snapshot.bounds = [...el.bounds] as IntentSnapshot['bounds']
  return { kind: 'motion-path', page: pageIndex + 1, elementId: el.elementId, points: finalPoints, snapshot }
}
```

### 2.2 新组件 `client/components/PathDrawOverlay.tsx`

全画布透明 SVG，只在画路线模式激活。规格：

- Props：
  ```ts
  {
    size: [number, number]          // deck 尺寸（pt）
    active: boolean                 // 画路线模式是否开着
    recorded: Array<[number, number]> | null  // 当前页选中元素已记的路线（回显）
    onCommit: (points: Array<[number, number]>) => void
    onCancel: () => void
  }
  ```
- 渲染：组件返回一个 Fragment，两个平级节点（**提示条 div 不能塞进 `<svg>` 里，SVG 内不渲染 HTML**）：
  ```tsx
  <>
    <svg className={`ppt-pathdraw${active ? ' ppt-pathdraw-active' : ''}`} viewBox={`0 0 ${size[0]} ${size[1]}`} preserveAspectRatio="none">
      {/* 回显折线 + 首尾圆点（recorded 非空时） */}
      {/* 正在画的实时折线（active 且已有采样点时） */}
    </svg>
    {active ? <div className="ppt-pathdraw-hint">按住拖出路线，松手记意图，Esc 取消</div> : null}
  </>
  ```
  放在 Stage 的 overlay 里、**ElementOverlay 之后**（后渲染即在上层）。`.pptd-canvas` 是 `position:absolute`，所以 `inset:0` 的 SVG 与提示条都以画布为定位基准；SVG 尺寸等于画布 pt 尺寸、viewBox 也是 `0 0 W H`，所以 **`<polyline points>` 里直接写 pt**。屏幕坐标 → pt 的换算只发生在指针事件里（见下）。`pointer-events` 只在 `active` 时为 `auto`；非激活时若 `recorded` 非空，只画回显折线且不拦事件。
- 内容（都在 `<svg>` 内）：
  - 正在画的实时折线：`<polyline className="ppt-pathdraw-live" points="x,y x,y …">`；
  - 回显折线：`<polyline className="ppt-pathdraw-recorded" points=…>` + 首尾两个 `<circle className="ppt-pathdraw-dot" r="5">`。
- 采样（**只在 active 时**）：
  - `onPointerDown`（`button === 0`）：`e.preventDefault()`、`setPointerCapture`，用 `svg.getBoundingClientRect()` 换算 pt：`x = (e.clientX - rect.left) * (size[0] / rect.width)`，`y` 同理；**clamp 到 `[0, size]`**；起点放进 ref 数组。
  - `onPointerMove`：同上换算；与上一点距离 **≥ 6pt** 才追加（节流，防采样点爆炸）。
  - `onPointerUp`：把采样数组交给 `onCommit`，清空实时折线，释放捕获。
  - `onPointerCancel`：清空实时折线，不产意图。
- 实时折线用 React state 存（点数已节流，几百点没问题）；采样数组本身放 `useRef`，避免每点重渲染。
- Escape 退出：`useEffect` 在 `active` 时挂 `window` 的 `keydown`，`e.key === 'Escape'` → `onCancel()`；卸载时摘掉。

### 2.3 `client/styles.ts`：加样式

在 `.ppt-element-draggable` 那行后面追加（不要改已有规则）：

```css
.ppt-pathdraw{position:absolute;inset:0;pointer-events:none;overflow:visible}
.ppt-pathdraw-active{pointer-events:auto;cursor:crosshair;touch-action:none}
.ppt-pathdraw-live{fill:none;stroke:var(--dsw-alias-border-l1);stroke-width:2;stroke-dasharray:6 4;pointer-events:none}
.ppt-pathdraw-recorded{fill:none;stroke:var(--dsw-alias-border-l1);stroke-width:2;pointer-events:none;opacity:.75}
.ppt-pathdraw-dot{fill:var(--dsw-alias-border-l1);pointer-events:none}
.ppt-pathdraw-hint{position:absolute;left:50%;top:8px;transform:translateX(-50%);padding:4px 10px;font-size:12px;border-radius:4px;background:var(--dsw-alias-bg-layer-1,rgba(0,0,0,.6));color:var(--dsw-alias-label-primary);pointer-events:none;white-space:nowrap}
.ppt-element-path{cursor:crosshair}
```

若某个 `--dsw-*` 变量在浅色主题下不可见，就用相邻已有规则里同用途的变量（参照 `.ppt-element-intent`），不要引入新色值。

### 2.4 `client/components/Stage.tsx`：入口按钮 + 模式切换

1. 组件顶部加两个 state：`const [pathMode, setPathMode] = React.useState(false)`、`const [pathTarget, setPathTarget] = React.useState<string | null>(null)`（记下正在给哪个元素画线，收笔时直接用它，不依赖 selection 的时序）。
2. 翻页 / 切工程时退出模式：已有的 `useEffect([state.activeKey, state.currentPage])` 里追加 `setPathMode(false)` 与 `setPathTarget(null)`。
3. `ElementOverlay` 加两个 prop：`dragDisabled={editing !== null || pathMode}`（画路线时禁止拖拽）、`onDrawPath={(elementId) => { setPathTarget(elementId); setPathMode(true); store.actions.setSelection([elementId]) }}`。
4. 选中框角标区（`isSel` 分支）在「记意图」按钮旁**再加一个按钮**：
   ```tsx
   <button
     type="button"
     className="ppt-element-intent ppt-element-path"
     title="手画一条运动路线，记成意图（执行交给 AI）"
     onClick={(e) => { e.stopPropagation(); onDrawPath(id) }}
     onPointerDown={(e) => e.stopPropagation()}
     onDoubleClick={(e) => e.stopPropagation()}
   >
     画路线
   </button>
   ```
5. overlay 里在 `ElementOverlay` 之后渲染：
   ```tsx
   <PathDrawOverlay
     size={size}
     active={pathMode}
     recorded={recordedPath}
     onCommit={(points) => {
       setPathMode(false)
       const target = pathTarget
       setPathTarget(null)
       if (!target) return
       const entryId = store.actions.addMotionPathIntent(target, points)
       if (entryId === null) store.actions.toast('路线太短或元素不在当前页，没记这条意图', 'error')
       else store.actions.toast('已记一条运动路线意图', 'info')
     }}
     onCancel={() => { setPathMode(false); setPathTarget(null) }}
   />
   ```
6. `recordedPath` 从 state 派生（**不要另存一份**，这样删芯片时回显自动消失）：
   ```ts
   const selectedId = state.selection?.ids[0] ?? null
   const recordedPath = selectedId
     ? (state.intents.find((i) => i.kind === 'motion-path' && i.page === state.currentPage + 1 && i.elementId === selectedId)?.points ?? null)
     : null
   ```

### 2.5 `client/store.ts`：`addMotionPathIntent`

照 `addMoveIntent` 的模式写，放在它后面：

```ts
/**
 * 手画路线收笔记一条 motion-path 意图（deck-intent 阶段 3）：只进列表，不写工程、不产生修订。
 * 同一元素同一页只留一条路线：重画时先删旧条目再记新的。返回新条目 id，失败返回 null。
 */
addMotionPathIntent(elementId: string, points: Array<[number, number]>): number | null {
  if (!state.activeKey) return null
  const page = (state.currentPageData ?? null) as { elements?: IntentElementLike[] } | null
  const el = (page?.elements ?? []).find((e) => e.elementId === elementId)
  if (!el) return null
  const intent = motionPathIntent(state.currentPage, el, points)
  if (!intent) return null
  const rest = state.intents.filter(
    (entry) => !(entry.kind === 'motion-path' && entry.page === intent.page && entry.elementId === elementId),
  )
  intentSeq += 1
  const entry: IntentEntry = { ...intent, id: intentSeq }
  patch({ intents: [...rest, entry] })
  schedulePersistIntents()
  return entry.id
}
```

import 里补 `motionPathIntent`；`IntentElementLike` 已在 import 中。**其余（持久化、恢复、closeLocal、dispose）一行不动。**

### 2.6 `skills/ppt-maker/SKILL.md`：Morph 铺链配方

把「工作台意图」章节第 2 步里 `motion-path` 那半句改成指向新小节：*「motion-path 按下方『motion-path 的 Morph 铺链配方』办」*，然后在该章节「处理规矩」列表之后新增：

> #### motion-path 的 Morph 铺链配方
>
> `points` 是**元素中心应经过的途经点**（pt，画布坐标，N ≥ 2，客户端已封顶 12 个）。这是逐页 Morph 近似，不是真路径动画。
>
> 1. 读 `snapshot.bounds` 拿到元素宽高 `w`/`h`（不改尺寸，只挪位置）。
> 2. 在意图所在页**之后**插入 N 页（`ppt_edit` 的 `add_page` 带 `index`，页序以 `appliedOps` 回执为准），每页**只放这一个元素**：同名 `elementId`、bounds = `[px - w/2, py - h/2, w, h]`（`px`/`py` 为对应途经点），背景沿用原页 `background`。不要用 `page_duplicate`（会把整页其他元素一起带过去）。
> 3. 原页不改；原页 → 第 1 个途经页这一步位移也由 Morph 完成。
> 4. **全部插入页里该元素禁止入场动画**；deck 的 `export.transition: morph`，`export.transitionMs` 每段取 800–1200，途经点多时取小值。
> 5. 铺完必须 `deck_motion_audit`：零 duplicate-entrance、零 blocker；再 `ppt_render` 逐页出图，核对元素中心落在途经点上。
> 6. 回执里必须写：铺了几页、这是逐页 Morph 近似、段落感随页数变化。**不要承诺「沿路径连续动画」**——真路径动画（`animMotion`）本引擎不支持，要做需另行拍板。

### 2.7 实验（条件分支，做不了就如实标待做）

- **执行环境有 `ppt_*` / `deck_*` 工具时**：在本机工程根目录新建测试工程（不入包，如 `deckcraft-motion-path-lab`），跑两例——
  - 例 1 直线：2 个途经点 `[100,270] → [860,270]`，插 2 页；
  - 例 2 曲线：5 个途经点沿一条弧线，插 5 页。
  - 每例 `ppt_render` 出图 + `deck_motion_audit` 零 duplicate-entrance；目视评级（轨迹可读 / 段落感强 / 不像）写进 `docs/STATUS.md` 新增的「Morph 路线近似实验」小节，附页数与途经点数。渲染失真如实写，不拿静态 PNG 冒充放映验收；没放 PowerPoint 就写「放映级验证待做」。
- **没有工具时**：跳过实验，STATUS 里写「Morph 路线近似实验：待有工具的会话执行」，**不伪造出图结论**。

### 2.8 测试清单

`tests/client-intent.test.ts` 追加：

1. `rdp`：共线中间点被吃掉、只留首尾；折点距离 > tol 时保留；tol 边界（恰等于 tol 不保留）；入参 0/1/2 点直接返回拷贝；不改原数组。
2. `resampleByArcLength`：点数 ≤ n 原样取整返回；点数 > n 时返回恰好 n 个点、首尾与原首尾一致、相邻间距近似相等。
3. `motionPathIntent`：正常路径（kind/page 1-based/points 取整/snapshot 带 bounds）；点数 < 2 → null；缺 elementId → null；30 个点 → 封顶 12 且保首尾；所有点全重合（总弧长 0）→ null。
4. `serializeIntents`：含 motion-path + move + reference 混合时，`points` / `from` / `to` 都在、id 被剔除。

`tests/client-store.test.ts` 追加（沿用现有 `seedStore` / `mockApi`）：

5. `addMotionPathIntent` 进列表，`lastSeenRevision` 与 `draft` 不变（画路线不产生工程修订），`mockApi.edit` 未被调用。
6. 同一元素重画：列表里只剩一条该元素的 motion-path（新 points），其他意图不受影响。
7. 推进 fake timers 300ms 后 `mockApi.saveIntents` 被调用，且载荷里的条目不含 `id`。
8. 元素不在当前页 → 返回 null、列表不变。

`tests/host.test.ts` **不加用例**（阶段 3 零宿主改动）。

### 2.9 预览、文档、验收与停点

1. `scripts/preview/main.tsx` 的 `#intent=1` 钩子：在现有 reference + move 两条之后，再 `store.actions.addMotionPathIntent(pick.elementId, [[x1,y1],[x2,y2],[x3,y3]])` 记一条（点要落在页面内）；`npm run build:preview` 后重截 README 浅/深两图（Edge 无头 1256×808）。**若路线回显把版面挤坏或压住正文，就不补这条示例、截图沿用阶段 2 的**，不要为了截图改布局。
2. 文档同步：CHANGELOG Unreleased 加阶段 3 条目；README / README_en 工作台节补一句「选中元素点『画路线』手画一条线，记成运动路线意图，由 AI 用 Morph 逐页铺链」；STATUS 新增「deck-intent 阶段 3」小节（逐项状态 + 「真机画线验收：待做」）。
3. 六步全过：`npm run typecheck`、`npm run build`、`npm run check:mounts`、`npm run check:build`、`npm run check:pack`、`$env:NODE_OPTIONS='--max-old-space-size=12288'; npx vitest run --no-file-parallelism`（约 8–11 分钟；**shell 的 PATH 必须包含 Windows 系统目录**，否则字体用例会因为找不到 `reg.exe` 假失败——这不是代码回归）。
4. 一个 commit 收阶段 3（含 lib 产物、预览产物、截图、文档）：`feat(workbench): deck-intent 阶段 3——画路线 + Morph 铺链配方`。
5. **停点**：把六步结果和实验结论（做了就贴结论，没做就说明原因）报用户，等拍板是进阶段 3b（真 `animMotion` spike）还是收尾定版。**不要自行进 3b，不要 push。**

## 3. 阶段 3 之后（仅列，不在本轮做）

- **阶段 3b**（用户点头才做）：导出后处理注入 `p:animMotion` OOXML 的 spike；不改 `@office-kit/pptx`、不动词表锚 0.30.0；失败就 revert 并在 STATUS 记死路证据。
- **收尾**：CHANGELOG 定版 0.4.0（阶段 1+2+3）→ 六步 → `check:pack` 红线扫描（绝对路径/专名/会话编号/密钥）→ commit → push 须用户当轮确认。

## 4. 易踩坑清单（执行时对照自查）

1. `points` 是 pt 不是屏幕像素：SVG 用 `viewBox` + `getBoundingClientRect` 换算，别写死 scale。
2. 画路线全程**零编辑请求、revision 不动**——用户拍板的红线，测试有断言。
3. 采样点必须节流（≥6pt）和 clamp，否则拖出画布会产出越界坐标。
4. 同一元素只留一条路线：重画先删旧的，别让列表堆一堆 motion-path。
5. 回显从 `state.intents` 派生，不要另存一份，否则删了芯片折线还在。
6. 「画路线」按钮必须 `onPointerDown` stopPropagation，否则点按钮会触发拖拽。
7. 画路线模式开着时要禁拖拽（`dragDisabled`），Esc 必须能退出。
8. `rdp` 用迭代实现，采样点上千时递归会爆栈。
9. SKILL 配方里的页数 = 途经点数（N 点插 N 页），不是 N-1；回执要报页数。
10. 不新增工具、不碰 host-bridge、不动宿主三件套（`state-store.mjs` / `routes.mjs` / `api.ts`）。
