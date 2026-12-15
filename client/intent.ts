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
