/**
 * 宿主输入门面适配层（deck-intent 一键直发的“电话线”）。
 *
 * 要回答的问题只有一个：怎么把一段结构化意图送进**当前会话**的对话。三条路线
 * 按可靠性排序，特征检测、逐条降级；任何缺席都不抛错、不冒充成功：
 *
 *   甲. 槽位 props 自带的 InputActions（captureInsertion / insertText / insertQuote / submit）；
 *   乙. 会话作用域的输入门面 conversation.input.for(actx)（insertQuote / setDraft / submit）；
 *   丙. conversation.send(text) 整条直发（排队回合，不动用户草稿）；
 *   丁. 都不可用 → 剪贴板 + 明示告警（降级是兜底不是成功）。
 *
 * 为什么全是结构化声明（*Like）+ 运行时探测：client 禁止 import @deepseek-ai/*，
 * 且宿主面随版本变化——编译期钉死反而脆。probe() 返回的报告就是宿主版本证据，
 * 阶段 0 的实测结论以它为准（docs/STATUS.md「宿主输入门面实测」节）。
 *
 * 参照宿主自带 QueueDock 的取用路径：ctx.sessions.scope(sessionId) →
 * actx.get('conversation') → conversation.input.for(actx)。
 */

export interface QuoteSummaryLike {
  label: string
  title: string
  detail?: string
  body: string
}

export interface TokenSpanLike {
  start: number
  end: number
  draftRev: number
}

export interface ReferenceInsertLike {
  source: string
  ref: string
  label: string
  appearance?: 'session' | 'file' | 'folder'
  clipboardText: string
}

/** 会话作用域输入门面（宿主 SessionInput 的结构化声明）。 */
export interface SessionInputLike {
  insertQuote?: (text: string, summary?: QuoteSummaryLike) => boolean
  setDraft?: (text: string) => void
  addReferences?: (refs: readonly ReferenceInsertLike[]) => boolean
  canInsertReferences?: () => boolean
  submit?: (mode?: unknown, source?: string) => void
  notify?: (level: 'info' | 'error', text: string) => void
  focus?: () => void
}

/** 槽位 props 自带的动作面（宿主 InputActions 的结构化声明）。 */
export interface InputActionsLike {
  captureInsertion?: () => TokenSpanLike
  insertText?: (text: string, span: TokenSpanLike) => boolean
  insertQuote?: (text: string, summary?: QuoteSummaryLike) => boolean
  setDraft?: (text: string) => void
  submit?: () => void
}

export interface ConversationLike {
  send?: (text: string) => Promise<void>
  input?: { for?: (actx: unknown) => SessionInputLike | undefined }
}

/** probe() 的报告：每条路线的可达性 + 门面方法的逐项存在性（宿主版本证据）。 */
export interface BridgeCapabilities {
  routeProps: boolean
  routeInput: boolean
  routeSend: boolean
  inputMethods: {
    insertQuote: boolean
    setDraft: boolean
    addReferences: boolean
    canInsertReferences: boolean
    submit: boolean
    notify: boolean
  }
  /** 槽位 props 实际携带的键名清单（验证「props 是否带 InputActions」的原始证据）。 */
  propKeys: string[]
  /** props.inputActions（或平铺形态）里动作面的键名清单。 */
  actionKeys: string[]
  notes: string[]
}

export type SendRoute = 'props' | 'input' | 'send' | 'clipboard'

export interface SendOutcome {
  ok: boolean
  route: SendRoute
  detail: string
}

export interface SendQuotePayload {
  /** 引用块原文：意图 JSON（deck-intent/v1）。 */
  quote: string
  summary: QuoteSummaryLike
  /** 用户的自然语言意图句；为空则只发引用块。 */
  note?: string
}

export interface HostBridge {
  sessionId: string
  probe(): BridgeCapabilities
  sendQuote(payload: SendQuotePayload): Promise<SendOutcome>
  sendPlain(text: string): Promise<SendOutcome>
  insertReferenceChip(ref: ReferenceInsertLike): Promise<SendOutcome>
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined
}

function fn(value: unknown): ((...args: never[]) => unknown) | undefined {
  return typeof value === 'function' ? (value as (...args: never[]) => unknown) : undefined
}

/** 服务只能通过 ctx.get 读（直接 ctx.xxx 访问未声明的服务会抛），与 client/index.tsx 同款。 */
function service(ctx: unknown, key: string): unknown {
  const c = ctx as { get?: (name: string) => unknown } | null
  try {
    return fn(c?.get) ? c!.get!(key) : undefined
  } catch {
    return undefined
  }
}

function safeCall<T>(f: (() => T) | undefined, fallback: T): T {
  if (!f) return fallback
  try {
    return f()
  } catch {
    return fallback
  }
}

async function safeAwait(f: (() => Promise<void>) | undefined, errorMessage: string): Promise<string | null> {
  if (!f) return errorMessage
  try {
    await f()
    return null
  } catch (error) {
    return `${errorMessage}：${(error as Error).message}`
  }
}

/**
 * 从槽位 props 里取动作面。2026-12-15 宿主实测（使用者截图）：props 平铺的是
 * sessionId / inputActions / useXxx 钩子等键，**动作面嵌套在 props.inputActions**，
 * 不在 props 本身。兼容两种形态：优先 inputActions，退回 props 自身（旧形态防御）。
 */
function slotActions(slotProps: Record<string, unknown> | undefined): InputActionsLike | undefined {
  if (!slotProps) return undefined
  const nested = record(slotProps.inputActions)
  return (nested ?? slotProps) as unknown as InputActionsLike
}

/**
 * 解析三条路线的目标对象。actx 是会话作用域 ctx（宿主 QueueDock 同款取用路径）；
 * 任何一环缺失都只是记录 note，不抛。
 */
function resolveRoutes(ctx: unknown, sessionId: string): {
  input: SessionInputLike | undefined
  conversation: ConversationLike | undefined
  notes: string[]
} {
  const notes: string[] = []
  const sessions = record(service(ctx, 'sessions'))
  const scope = fn(sessions?.scope)
  let actx: unknown
  try {
    actx = scope ? (sessions!.scope as (id: string) => unknown)(sessionId) : undefined
  } catch (error) {
    notes.push(`sessions.scope 抛出：${(error as Error).message}`)
    actx = undefined
  }
  if (!actx) notes.push('会话作用域不可用（sessions.scope 未就绪或会话未注册）')

  let conversation: ConversationLike | undefined
  if (actx) {
    try {
      conversation = service(actx, 'conversation') as ConversationLike | undefined
    } catch {
      conversation = undefined
    }
  }
  if (!conversation) notes.push('conversation 服务不可用')

  let input: SessionInputLike | undefined
  const forFn = fn(record(conversation?.input)?.for)
  if (forFn && actx) {
    try {
      input = (conversation!.input!.for as (a: unknown) => SessionInputLike | undefined)(actx)
    } catch (error) {
      notes.push(`input.for 抛出：${(error as Error).message}`)
    }
  }
  return { input, conversation, notes }
}

async function writeClipboard(text: string): Promise<string | null> {
  try {
    const clip = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator
      ?.clipboard
    const write = fn(clip?.writeText)
    if (!write) return '剪贴板不可用'
    await (clip!.writeText as (t: string) => Promise<void>)(text)
    return null
  } catch (error) {
    return `剪贴板写入失败：${(error as Error).message}`
  }
}

/**
 * 一键直发的组合规则（对齐方案书）：
 *   - 路线甲：insertText(意图句) → insertQuote(意图 JSON, 摘要) → submit()；
 *   - 路线乙：insertQuote(意图句+JSON 合并进一个引用块) → submit()（不动用户草稿）；
 *   - 路线丙：conversation.send(意图句+JSON 整条)（排队回合，不动用户草稿）；
 *   - 降级：剪贴板 + 明示「没有送达，请手动粘贴」。
 */
export function createHostBridge(
  ctx: unknown,
  sessionId: string,
  getSlotProps?: () => unknown,
): HostBridge {
  const probe = (): BridgeCapabilities => {
    const slotProps = record(getSlotProps?.())
    const actions = slotActions(slotProps)
    const routeProps = Boolean(fn(actions?.insertQuote) && fn(actions?.submit))
    const { input, conversation, notes } = resolveRoutes(ctx, sessionId)
    const routeInput = Boolean(fn(input?.insertQuote) && fn(input?.submit))
    const routeSend = Boolean(fn(conversation?.send))
    return {
      routeProps,
      routeInput,
      routeSend,
      inputMethods: {
        insertQuote: Boolean(fn(input?.insertQuote)),
        setDraft: Boolean(fn(input?.setDraft)),
        addReferences: Boolean(fn(input?.addReferences)),
        canInsertReferences: Boolean(fn(input?.canInsertReferences)),
        submit: Boolean(fn(input?.submit)),
        notify: Boolean(fn(input?.notify)),
      },
      propKeys: slotProps ? Object.keys(slotProps) : [],
      actionKeys: actions ? Object.keys(actions as unknown as Record<string, unknown>) : [],
      notes,
    }
  }

  const sendQuote = async (payload: SendQuotePayload): Promise<SendOutcome> => {
    const note = (payload.note ?? '').trim()
    const slotProps = record(getSlotProps?.())
    const actions = slotActions(slotProps)
    const { input, conversation, notes } = resolveRoutes(ctx, sessionId)

    // 路线甲：props.inputActions 动作面——note 与引用块分开插入，消息最漂亮。
    if (actions && fn(actions.insertQuote) && fn(actions.submit)) {
      try {
        if (note && fn(actions.insertText) && fn(actions.captureInsertion)) {
          const span = (actions.captureInsertion as () => TokenSpanLike)()
          ;(actions.insertText as (t: string, s: TokenSpanLike) => boolean)(note, span)
        }
        const okQ = (actions.insertQuote as (t: string, s?: QuoteSummaryLike) => boolean)(
          payload.quote,
          payload.summary,
        )
        if (!okQ) return { ok: false, route: 'props', detail: '槽位 insertQuote 被编辑器拒绝（返回 false）' }
        ;(actions.submit as () => void)()
        return { ok: true, route: 'props', detail: '已由槽位动作面直发（insertText+insertQuote+submit）' }
      } catch (error) {
        notes.push(`路线甲失败：${(error as Error).message}`)
      }
    }

    // 路线乙：会话作用域输入门面——note 合并进引用块，绝不覆盖用户已打的草稿。
    if (fn(input?.insertQuote) && fn(input?.submit)) {
      try {
        const merged = note ? `${note}\n\n${payload.quote}` : payload.quote
        const okQ = (input!.insertQuote as (t: string, s?: QuoteSummaryLike) => boolean)(merged, {
          ...payload.summary,
          body: note || payload.summary.body,
        })
        if (!okQ) return { ok: false, route: 'input', detail: '输入门面 insertQuote 被编辑器拒绝（返回 false）' }
        ;(input!.submit as (m?: unknown, s?: string) => void)()
        return { ok: true, route: 'input', detail: '已由会话输入门面直发（insertQuote+submit）' }
      } catch (error) {
        notes.push(`路线乙失败：${(error as Error).message}`)
      }
    }

    // 路线丙：conversation.send 整条直发（排队回合）。
    const text = [note, payload.quote].filter(Boolean).join('\n\n')
    const sendErr = await safeAwait(
      fn(conversation?.send) ? (conversation!.send as (t: string) => Promise<void>).bind(conversation, text) : undefined,
      'conversation.send 不可用',
    )
    if (!sendErr) return { ok: true, route: 'send', detail: '已由 conversation.send 整条直发（排队回合）' }

    // 降级：剪贴板 + 明示。
    const clipErr = await writeClipboard(text)
    const why = [sendErr, ...notes].filter(Boolean).join('；')
    return {
      ok: false,
      route: 'clipboard',
      detail: clipErr
        ? `没有送达：${why}；${clipErr}。请手动复制意图文本粘贴到对话框。`
        : `没有直发通道（${why}）。意图文本已复制到剪贴板，请手动粘贴发送。`,
    }
  }

  /**
   * 只发一句自然语言（意图句）。text 走 note 通道——路线甲会用 insertText 追加，
   * 引用块只放一个最小标记（quote 契约要求非空）。
   */
  const sendPlain = (text: string): Promise<SendOutcome> =>
    sendQuote({
      quote: '{"v":"deck-intent/v1","probe":"note-only"}',
      summary: { label: 'deck-intent', title: '工作台意图', body: text.slice(0, 80) },
      note: text,
    })

  const insertReferenceChip = async (ref: ReferenceInsertLike): Promise<SendOutcome> => {
    const { input, conversation, notes } = resolveRoutes(ctx, sessionId)
    if (fn(input?.addReferences) && fn(input?.submit)) {
      try {
        const canInsert = fn(input!.canInsertReferences) ? safeCall(input!.canInsertReferences, true) : true
        if (!canInsert) {
          return { ok: false, route: 'input', detail: '输入框正忙（提交进行中），稍后再试' }
        }
        const ok = (input!.addReferences as (r: readonly ReferenceInsertLike[]) => boolean)([ref])
        if (!ok) return { ok: false, route: 'input', detail: 'addReferences 被编辑器拒绝（返回 false）' }
        ;(input!.submit as (m?: unknown, s?: string) => void)()
        // 2026-12-15 实测：自定义 source 的芯片插入返回 true，但宿主提交时报
        // 「slash: no serializer for reference source」——插入成功≠发送成功。
        // submit 的失败发生在宿主内部（横幅告警），这里探测不到，只能如实提示。
        return {
          ok: true,
          route: 'input',
          detail: '芯片已插入并触发提交；自定义 source 宿主可能无序列化器（会横幅告警且不发送），以对话里实际出现为准',
        }
      } catch (error) {
        notes.push(`引用芯片失败：${(error as Error).message}`)
      }
    }
    const text = ref.clipboardText
    const sendErr = await safeAwait(
      fn(conversation?.send)
        ? (conversation!.send as (t: string) => Promise<void>).bind(conversation, text)
        : undefined,
      'conversation.send 不可用',
    )
    if (!sendErr) return { ok: true, route: 'send', detail: '引用芯片通道缺席，已按纯文本整条直发' }
    const clipErr = await writeClipboard(text)
    return {
      ok: false,
      route: 'clipboard',
      detail: clipErr
        ? `没有送达：${sendErr}；${clipErr}`
        : `引用芯片通道缺席（${sendErr}）。文本已复制到剪贴板，请手动粘贴。`,
    }
  }

  return { sessionId, probe, sendQuote, sendPlain, insertReferenceChip }
}
