/**
 * deck-intent 直发适配层（client/host-bridge.ts）的决策测试：
 * 三条路线的优先级、降级纪律（缺席不抛、不冒充成功）、组合规则（note 进消息）。
 * 不碰宿主对象——全部用假 ctx / 假门面，验证的是**选择逻辑**，不是宿主实现。
 */
import { describe, expect, it, vi } from 'vitest'
import { createHostBridge, type SessionInputLike, type ConversationLike } from '../client/host-bridge'

/** 假 ctx：service() 走 ctx.get(key)。 */
function makeCtx(services: Record<string, unknown>) {
  return { get: (key: string) => services[key] }
}

/** 假会话作用域：actx.get('conversation')。 */
function makeActx(conversation: unknown) {
  return { get: (key: string) => (key === 'conversation' ? conversation : undefined) }
}

function makeSessionInput(overrides: Partial<SessionInputLike> = {}): SessionInputLike & {
  insertQuote: ReturnType<typeof vi.fn>
  submit: ReturnType<typeof vi.fn>
} {
  return {
    insertQuote: vi.fn(() => true),
    submit: vi.fn(),
    setDraft: vi.fn(),
    addReferences: vi.fn(() => true),
    canInsertReferences: vi.fn(() => true),
    notify: vi.fn(),
    ...overrides,
  } as never
}

const SUMMARY = { label: 'deck-intent', title: '测试', body: '摘要' }

describe('probe：路线可达性报告', () => {
  it('宿主面全缺席时报全 false 且不抛', () => {
    const bridge = createHostBridge(makeCtx({}), 's1')
    const caps = bridge.probe()
    expect(caps.routeProps).toBe(false)
    expect(caps.routeInput).toBe(false)
    expect(caps.routeSend).toBe(false)
    expect(caps.inputMethods.insertQuote).toBe(false)
    expect(caps.notes.length).toBeGreaterThan(0)
  })

  it('逐路线识别：props.inputActions（嵌套，2026-12-15 实测形态）/ input / send', () => {
    const input = makeSessionInput()
    const conversation: ConversationLike = {
      send: vi.fn(async () => {}),
      input: { for: () => input },
    }
    const ctx = makeCtx({ sessions: { scope: () => makeActx(conversation) } })
    const bridge = createHostBridge(ctx, 's1', () => ({
      sessionId: 's1',
      inputActions: {
        insertQuote: vi.fn(() => true),
        submit: vi.fn(),
        captureInsertion: vi.fn(() => ({ start: 0, end: 0, draftRev: 0 })),
        insertText: vi.fn(() => true),
      },
    }))
    const caps = bridge.probe()
    expect(caps.routeProps).toBe(true)
    expect(caps.routeInput).toBe(true)
    expect(caps.routeSend).toBe(true)
    expect(caps.inputMethods.addReferences).toBe(true)
    expect(caps.propKeys).toContain('inputActions')
    expect(caps.actionKeys).toContain('insertQuote')
  })

  it('平铺形态防御：动作面直接挂在 props 上也能识别', () => {
    const bridge = createHostBridge(makeCtx({}), 's1', () => ({
      insertQuote: vi.fn(() => true),
      submit: vi.fn(),
    }))
    expect(bridge.probe().routeProps).toBe(true)
  })

  it('会话作用域缺席时 conversation 也不可用（绝不回落根作用域）', () => {
    const rootConversation: ConversationLike = { send: vi.fn(async () => {}) }
    const bridge = createHostBridge(makeCtx({ sessions: {}, conversation: rootConversation }), 's1')
    expect(bridge.probe().routeSend).toBe(false)
  })
})

describe('sendQuote：组合与路线优先级', () => {
  it('路线甲优先：props.inputActions 走 insertText+insertQuote+submit，不动输入门面', async () => {
    const input = makeSessionInput()
    const conversation: ConversationLike = {
      send: vi.fn(async () => {}),
      input: { for: () => input },
    }
    const actions = {
      captureInsertion: vi.fn(() => ({ start: 1, end: 1, draftRev: 2 })),
      insertText: vi.fn(() => true),
      insertQuote: vi.fn(() => true),
      submit: vi.fn(),
    }
    const bridge = createHostBridge(
      makeCtx({ sessions: { scope: () => makeActx(conversation) } }),
      's1',
      () => ({ sessionId: 's1', inputActions: actions }),
    )
    const outcome = await bridge.sendQuote({ quote: '{"v":"deck-intent/v1"}', summary: SUMMARY, note: '改这页' })
    expect(outcome).toMatchObject({ ok: true, route: 'props' })
    expect(actions.insertText).toHaveBeenCalledWith('改这页', { start: 1, end: 1, draftRev: 2 })
    expect(actions.insertQuote).toHaveBeenCalledWith('{"v":"deck-intent/v1"}', SUMMARY)
    expect(actions.submit).toHaveBeenCalled()
    expect(input.insertQuote).not.toHaveBeenCalled()
    expect(conversation.send).not.toHaveBeenCalled()
  })

  it('路线乙：note 与 quote 合并进同一个引用块再提交', async () => {
    const input = makeSessionInput()
    const conversation: ConversationLike = { send: vi.fn(async () => {}), input: { for: () => input } }
    const bridge = createHostBridge(makeCtx({ sessions: { scope: () => makeActx(conversation) } }), 's1')
    const outcome = await bridge.sendQuote({ quote: '{"v":"deck-intent/v1"}', summary: SUMMARY, note: '改这页' })
    expect(outcome).toMatchObject({ ok: true, route: 'input' })
    expect(input.insertQuote).toHaveBeenCalledWith('改这页\n\n{"v":"deck-intent/v1"}', { ...SUMMARY, body: '改这页' })
    expect(input.submit).toHaveBeenCalled()
    expect(conversation.send).not.toHaveBeenCalled()
  })

  it('路线乙 insertQuote 被拒绝（返回 false）时不冒充成功、不重复发', async () => {
    const input = makeSessionInput({ insertQuote: vi.fn(() => false) })
    const conversation: ConversationLike = { send: vi.fn(async () => {}), input: { for: () => input } }
    const bridge = createHostBridge(makeCtx({ sessions: { scope: () => makeActx(conversation) } }), 's1')
    const outcome = await bridge.sendQuote({ quote: 'q', summary: SUMMARY })
    expect(outcome).toMatchObject({ ok: false, route: 'input' })
    expect(input.submit).not.toHaveBeenCalled()
    expect(conversation.send).not.toHaveBeenCalled()
  })

  it('路线丙：门面缺席时 conversation.send 整条直发', async () => {
    const send = vi.fn(async () => {})
    const conversation: ConversationLike = { send }
    const bridge = createHostBridge(makeCtx({ sessions: { scope: () => makeActx(conversation) } }), 's1')
    const outcome = await bridge.sendQuote({ quote: '{"v":"deck-intent/v1"}', summary: SUMMARY, note: '改这页' })
    expect(outcome).toMatchObject({ ok: true, route: 'send' })
    expect(send).toHaveBeenCalledWith('改这页\n\n{"v":"deck-intent/v1"}')
  })

  it('全缺席 → 剪贴板降级，ok=false 且明示手动粘贴', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      configurable: true,
    })
    const bridge = createHostBridge(makeCtx({}), 's1')
    const outcome = await bridge.sendQuote({ quote: 'q', summary: SUMMARY, note: 'n' })
    expect(outcome).toMatchObject({ ok: false, route: 'clipboard' })
    expect(outcome.detail).toContain('手动粘贴')
    expect(writeText).toHaveBeenCalledWith('n\n\nq')
  })

  it('门面抛异常时降级到 conversation.send（降级链不中断）', async () => {
    const input = makeSessionInput({ insertQuote: vi.fn(() => { throw new Error('boom') }) })
    const send = vi.fn(async () => {})
    const conversation: ConversationLike = { send, input: { for: () => input } }
    const bridge = createHostBridge(makeCtx({ sessions: { scope: () => makeActx(conversation) } }), 's1')
    const outcome = await bridge.sendQuote({ quote: 'q', summary: SUMMARY })
    expect(outcome).toMatchObject({ ok: true, route: 'send' })
  })
})

describe('insertReferenceChip：引用芯片', () => {
  const REF = { source: 'deck-craft-studio', ref: 'e1', label: '元素 e1', clipboardText: '@deck-e1' }

  it('addReferences+submit 成功', async () => {
    const input = makeSessionInput()
    const conversation: ConversationLike = { input: { for: () => input } }
    const bridge = createHostBridge(makeCtx({ sessions: { scope: () => makeActx(conversation) } }), 's1')
    const outcome = await bridge.insertReferenceChip(REF)
    expect(outcome).toMatchObject({ ok: true, route: 'input' })
    expect(input.addReferences).toHaveBeenCalledWith([REF])
    expect(input.submit).toHaveBeenCalled()
  })

  it('输入框忙（canInsertReferences=false）时如实拒绝', async () => {
    const input = makeSessionInput({ canInsertReferences: vi.fn(() => false) })
    const conversation: ConversationLike = { input: { for: () => input } }
    const bridge = createHostBridge(makeCtx({ sessions: { scope: () => makeActx(conversation) } }), 's1')
    const outcome = await bridge.insertReferenceChip(REF)
    expect(outcome.ok).toBe(false)
    expect(outcome.detail).toContain('正忙')
    expect(input.addReferences).not.toHaveBeenCalled()
  })

  it('芯片通道缺席 → 纯文本直发兜底', async () => {
    const send = vi.fn(async () => {})
    const conversation: ConversationLike = { send }
    const bridge = createHostBridge(makeCtx({ sessions: { scope: () => makeActx(conversation) } }), 's1')
    const outcome = await bridge.insertReferenceChip(REF)
    expect(outcome).toMatchObject({ ok: true, route: 'send' })
    expect(send).toHaveBeenCalledWith('@deck-e1')
  })
})

describe('navigator 覆盖还原', () => {
  it('用例内覆盖的 navigator 在收尾时还原为原描述符', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    expect(descriptor).toBeDefined()
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText: async () => {} } },
      configurable: true,
    })
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor)
    expect(Object.getOwnPropertyDescriptor(globalThis, 'navigator')).toEqual(descriptor)
  })
})
