/**
 * deck-intent/v1：工作台「改哪里、怎么改」的结构化意图（纯逻辑，无 DOM / 无请求）。
 *
 * 一条消息可携带多个意图，原文是 fenced JSON 块，模型侧按 skills/ppt-maker/SKILL.md
 * 的「工作台意图」章节解析执行。坐标与 PPTD 同系：**pt（1pt = 1px 逻辑，spec §1.2）**，
 * 不是归一化——模型拿到 bounds 可直接写 ppt_edit，不做换算（方案书初稿写归一化，
 * 实施时按规格纠正，见 PLAN「坐标口径」注）。
 *
 * 意图只记录、不写工程（用户拍板）：拖拽/画路线产生的 move / motion-path 也走这里，
 * 执行交给模型。snapshot 只带与意图相关的现状字段，不整页 dump。
 */

export type IntentKind = 'reference' | 'move' | 'motion-path'

export interface IntentSnapshot {
  elementType?: string
  /** [x, y, w, h]，pt，同 PPTD bounds。 */
  bounds?: [number, number, number, number]
  fontSize?: number
  color?: string
  /** 纯文本前 40 字（去标记），帮模型对上「是哪个元素」。 */
  text?: string
  /** 该元素现有动画的 effect 名（页级 animations 按 elementId 过滤）。 */
  animations?: string[]
}

export interface DeckIntent {
  kind: IntentKind
  /** 1-based 页号（与用户所见一致；模型侧换算成页数组下标）。 */
  page: number
  elementId: string
  snapshot?: IntentSnapshot
  /** move：起止 bounds（pt）。 */
  from?: [number, number, number, number]
  to?: [number, number, number, number]
  /** motion-path：途经点（pt，画布坐标）。 */
  points?: Array<[number, number]>
  note?: string
}

/** 意图列表里的一条：带本地序号供逐条删除，序列化时剔除。 */
export interface IntentEntry extends DeckIntent {
  id: number
}

/** 序列化载荷里允许出现的元素形状（只读所需字段，其余忽略）。 */
export interface IntentElementLike {
  elementId?: string
  elementType?: string
  bounds?: [number, number, number, number]
  content?: { text?: unknown; fontSize?: unknown; color?: unknown; [key: string]: unknown }
  fill?: unknown
  [key: string]: unknown
}

export interface IntentAnimationLike {
  elementId?: string
  effect?: string | null
}

function colorOf(value: unknown): string | undefined {
  if (typeof value === 'string' && value) return value
  if (value && typeof value === 'object') {
    const c = (value as { color?: unknown }).color
    if (typeof c === 'string' && c) return c
  }
  return undefined
}

/** 采集元素现状快照：只取与「改哪里」相关的字段，文本去标记截 40 字。 */
export function collectSnapshot(
  el: IntentElementLike,
  pageAnimations?: readonly IntentAnimationLike[],
): IntentSnapshot {
  const snap: IntentSnapshot = {}
  if (el.elementType) snap.elementType = el.elementType
  if (Array.isArray(el.bounds) && el.bounds.length === 4) snap.bounds = [...el.bounds] as IntentSnapshot['bounds']
  const fontSize = el.content?.fontSize
  if (typeof fontSize === 'number') snap.fontSize = fontSize
  const color = colorOf(el.content?.color) ?? colorOf(el.fill)
  if (color) snap.color = color
  const raw = el.content?.text
  if (typeof raw === 'string') {
    const plain = raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    if (plain) snap.text = plain.length > 40 ? `${plain.slice(0, 40)}…` : plain
  }
  const effects = (pageAnimations ?? [])
    .filter((a) => a.elementId === el.elementId && typeof a.effect === 'string' && a.effect)
    .map((a) => a.effect as string)
  if (effects.length) snap.animations = effects
  return snap
}

/** 由选中元素建一条 reference 意图（pageIndex 是 0-based 页下标）。 */
export function referenceIntent(
  pageIndex: number,
  el: IntentElementLike,
  note?: string,
  pageAnimations?: readonly IntentAnimationLike[],
): DeckIntent | null {
  if (!el.elementId) return null
  const intent: DeckIntent = {
    kind: 'reference',
    page: pageIndex + 1,
    elementId: el.elementId,
    snapshot: collectSnapshot(el, pageAnimations),
  }
  const trimmed = (note ?? '').trim()
  if (trimmed) intent.note = trimmed
  return intent
}

/**
 * 由一次拖拽建一条 move 意图。pageIndex 是 0-based 页下标；from 取元素当前 bounds，
 * to 为 ghost 松手位置（w/h 不变，阶段 2 不支持缩放）。x/y 四舍五入到整数 pt。
 * 缺 elementId/bounds 或目标整体越出页面时返回 null（调用方提示，不记脏意图）。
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
  if (
    next[0] < 0
    || next[1] < 0
    || next[0] + next[2] > size[0]
    || next[1] + next[3] > size[1]
  ) {
    return null
  }
  return {
    kind: 'move',
    page: pageIndex + 1,
    elementId: el.elementId,
    from,
    to: next,
    snapshot: { elementType: el.elementType, bounds: from },
  }
}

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
 * points 是元素中心应经过的途经点（pt，画布坐标，所见即所画，不归一化）。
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
  // 全部途经点重合 = 零长度路线，不构成运动，按无效拒掉。
  if (!finalPoints.some((p) => p[0] !== finalPoints[0][0] || p[1] !== finalPoints[0][1])) return null
  const snapshot: IntentSnapshot = { elementType: el.elementType }
  if (Array.isArray(el.bounds) && el.bounds.length === 4) snapshot.bounds = [...el.bounds] as IntentSnapshot['bounds']
  return { kind: 'motion-path', page: pageIndex + 1, elementId: el.elementId, points: finalPoints, snapshot }
}

/** 屏幕像素位移 → pt 位移：画布整体按 scale 缩放，指针差值要除回缩放比。 */
export function screenDeltaToPt(delta: number, scale: number): number {
  return scale > 0 ? delta / scale : delta
}

/** 单条意图在列表芯片上的人话文案。 */
export function intentLabel(entry: DeckIntent): string {
  const head = `第${entry.page}页 ${entry.elementId}`
  if (entry.kind === 'move' && entry.from && entry.to) {
    return `${head}：移到 (${entry.to[0]}, ${entry.to[1]})（原 ${entry.from[0]}, ${entry.from[1]}）`
  }
  if (entry.kind === 'motion-path') {
    return `${head}：运动路线 ${entry.points?.length ?? 0} 个途经点`
  }
  return entry.note ? `${head}：${entry.note}` : head
}

/**
 * 序列化成消息原文：fenced JSON 块。剔除本地序号 id；空 note 不写。
 * size 带上 deck 尺寸（pt），模型据此理解坐标量级。
 */
export function serializeIntents(
  project: string,
  size: [number, number],
  intents: readonly DeckIntent[],
): string {
  const clean = intents.map((entry) => {
    const { id: _id, ...rest } = entry as IntentEntry
    const out: DeckIntent = { ...rest }
    if (out.note !== undefined && !out.note.trim()) delete out.note
    return out
  })
  const payload = { v: 'deck-intent/v1', project, size, intents: clean }
  return '```json\n' + JSON.stringify(payload, null, 2) + '\n```'
}

/** 引用块摘要芯片：标题给条数，正文给首条意图句或「页·元素」清单。 */
export function intentSummary(
  project: string,
  intents: readonly DeckIntent[],
): { label: string; title: string; detail: string; body: string } {
  const first = intents.find((i) => i.note?.trim())
  const body = first?.note?.trim()
    || intents.map((i) => `第${i.page}页 ${i.elementId}`).join('；')
  return {
    label: 'deck-intent',
    title: intents.length === 1 ? '1 条修改意图' : `${intents.length} 条修改意图`,
    detail: project,
    body: body.length > 80 ? `${body.slice(0, 80)}…` : body,
  }
}
