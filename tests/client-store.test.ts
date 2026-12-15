/**
 * PptStore 时序与纪律：mock 掉 client/api.ts 的 fetch，只验证 store 的**决策**——
 * init 把 /state 拉进快照；applyPoll 无草稿静默重载、有草稿只亮「外部已修改」；
 * stage 立 flush、409 挂 conflict 且 draft 留身；undo 之前草稿必须先 flush。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// client/store.ts 只在相对路径里 import './api'，vitest 的 vi.mock 按同样的相对路径抓。
const mockApi = vi.hoisted(() => ({
  state: vi.fn(),
  tabOpened: vi.fn(),
  setActive: vi.fn(),
  project: vi.fn(),
  page: vi.fn(),
  edit: vi.fn(),
  undo: vi.fn(),
  redo: vi.fn(),
  restoreHistory: vi.fn(),
  uploadMedia: vi.fn(),
  check: vi.fn(),
  exportPptxToProject: vi.fn(),
  intents: vi.fn(),
  saveIntents: vi.fn(),
  mediaUrl: vi.fn(() => '/deck-craft-studio/api/media'),
}))
vi.mock('../client/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../client/api')>()
  return { ...actual, api: mockApi }
})

import { ConflictError } from '../client/api'
import { createPptStore, type PptStore } from '../client/store'

const STATE_R1 = {
  ok: true as const,
  cwd: 'C:/ws',
  projects: [{ key: 'k1', dir: 'a/deck.pptd' }],
  activeKey: 'k1',
  openRequests: [],
  manifest: { revision: 1, title: 'T', pageCount: 3 },
}

const DECK = {
  title: 'T',
  size: [960, 540] as [number, number],
  pages: ['pages/01.page', 'pages/02.page'],
}

const PROJECT_R1 = {
  ok: true as const,
  key: 'k1',
  dir: 'a/deck.pptd',
  revision: 1,
  manifest: { revision: 1, title: 'T' },
  deck: DECK,
  pages: DECK.pages.map((path) => ({ path })),
}

const PAGE_1 = { elements: [{ elementId: 'el-1', elementType: 'text', bounds: [10, 10, 100, 30], content: { text: 'hi' } }] }

function seedStore(): PptStore {
  mockApi.state.mockResolvedValue(STATE_R1)
  mockApi.project.mockResolvedValue(PROJECT_R1)
  mockApi.tabOpened.mockResolvedValue({ ok: true })
  mockApi.setActive.mockResolvedValue({ ok: true, key: 'k1' })
  mockApi.page.mockResolvedValue({ ok: true, path: 'pages/01.page', page: PAGE_1, revision: 1 })
  mockApi.edit.mockResolvedValue({ ok: true, revision: 2, appliedOps: [], warnings: [] })
  mockApi.undo.mockResolvedValue({ ok: true, revision: 3, undoneOps: [] })
  mockApi.redo.mockResolvedValue({ ok: true, revision: 2, undoneOps: [] })
  mockApi.uploadMedia.mockResolvedValue({ ok: true, src: 'media/x.png', bytes: 1 })
  mockApi.intents.mockResolvedValue({ ok: true, intents: [] })
  mockApi.saveIntents.mockResolvedValue({ ok: true, count: 0 })
  return createPptStore('s1')
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PptStore 状态纪律', () => {
  it('init 拉 /state：projects 进来，activeKey 成为活动工程，status 变 ready', async () => {
    const store = seedStore()
    await store.actions.init()
    const snap = store.getSnapshot()
    expect(snap.status).toBe('ready')
    expect(snap.projects).toHaveLength(1)
    expect(snap.activeKey).toBe('k1')
    expect(snap.lastSeenRevision).toBe(1)
    expect(mockApi.state).toHaveBeenCalledWith('s1')
    store.dispose()
  })

  it('重启竞态：init 撞「会话尚未注册」的 400 不进错误屏，保持 loading 等宿主就绪', async () => {
    const store = seedStore()
    // 宿主刚起来时 sessions.get 还没注册该会话：/state 回 400——这是已知瞬时态，
    // 用户应看到「正在打开工作台」而非「无法解析会话工作目录」错误屏
    mockApi.state.mockRejectedValueOnce(new Error('无法解析会话工作目录：s1'))
    await store.actions.init()
    expect(store.getSnapshot().status).toBe('loading')
    expect(store.getSnapshot().error).toBeNull()
    expect(mockApi.state).toHaveBeenCalledTimes(1)
    store.dispose()
  })

  it('重启竞态：等待中由轮询把人带进面板（loading 态 applyPoll 成功即恢复）', async () => {
    const store = seedStore()
    mockApi.state.mockRejectedValueOnce(new Error('无法解析会话工作目录：s1'))
    await store.actions.init()
    expect(store.getSnapshot().status).toBe('loading')

    // 会话注册完成后某次轮询成功（本会话恰好没有任何工程）：直接恢复成 empty
    await store.actions.applyPoll({ ...STATE_R1, projects: [], activeKey: null, manifest: null })
    expect(store.getSnapshot().status).toBe('empty')
    store.dispose()
  })

  it('重启竞态：init 自身静默重试，800ms 后自动再拉一次直到成功', async () => {
    const store = seedStore()
    mockApi.state
      .mockRejectedValueOnce(new Error('无法解析会话工作目录：s1'))
      .mockRejectedValueOnce(new Error('无法解析会话工作目录：s1'))
    await store.actions.init()
    expect(store.getSnapshot().status).toBe('loading')

    await vi.advanceTimersByTimeAsync(800)
    expect(mockApi.state).toHaveBeenCalledTimes(2)
    expect(store.getSnapshot().status).toBe('loading')

    await vi.advanceTimersByTimeAsync(800)
    expect(mockApi.state).toHaveBeenCalledTimes(3)
    // 第三次拉取走 seedStore 的默认成功 mock：恢复 ready
    expect(store.getSnapshot().status).toBe('ready')
    store.dispose()
  })

  it('重启竞态：等满 3 秒提示换成「宿主正在就绪」，超过 15 秒预算才升级成错误屏', async () => {
    const store = seedStore()
    mockApi.state.mockRejectedValue(new Error('无法解析会话工作目录：s1'))
    await store.actions.init()
    expect(store.getSnapshot().loadingHint).toBeNull()

    await vi.advanceTimersByTimeAsync(3500)
    expect(store.getSnapshot().status).toBe('loading')
    expect(store.getSnapshot().loadingHint).toContain('宿主正在就绪')

    // 预算耗尽（15 秒）：才允许挂 error
    await vi.advanceTimersByTimeAsync(13000)
    expect(store.getSnapshot().status).toBe('error')
    expect(store.getSnapshot().error).toContain('无法解析会话工作目录')
    store.dispose()
  })

  it('exportDeck：toast 挂导出文件路径（打开方式菜单的数据源），并视觉残留 10 秒', async () => {
    const store = seedStore()
    await store.actions.init()
    mockApi.exportPptxToProject.mockResolvedValue({
      relativePath: 'a/export/x-r1.pptx',
      absolutePath: 'C:/ws/a/export/x-r1.pptx',
      filename: 'x-r1.pptx',
      revision: 1,
      bytes: 2048,
    })
    const res = await store.actions.exportDeck()
    expect(res).not.toBeNull()
    const snap = store.getSnapshot()
    expect(snap.toast?.text).toContain('已导出 a/export/x-r1.pptx')
    expect(snap.toast?.file).toBe('C:/ws/a/export/x-r1.pptx')

    // 普通 info 2.6s 就消；导出 toast 要留够点开「打开方式」的时间
    await vi.advanceTimersByTimeAsync(5000)
    expect(store.getSnapshot().toast?.text).toContain('已导出')
    await vi.advanceTimersByTimeAsync(6000)
    expect(store.getSnapshot().toast).toBeNull()
    store.dispose()
  })

  it('exportDeck 先 flush 防抖草稿，再导出磁盘上的最新稿', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.stage({ op: 'update_element', page: 'pages/01.page', elementId: 'el-1', patch: { content: { text: '最后一笔' } } })
    mockApi.exportPptxToProject.mockResolvedValue({ relativePath: 'a/export/x-r1.pptx', absolutePath: 'C:/ws/a/export/x-r1.pptx', filename: 'x-r1.pptx', revision: 2, bytes: 2048 })
    const res = await store.actions.exportDeck()
    expect(res).not.toBeNull()
    expect(mockApi.edit).toHaveBeenCalledTimes(1)
    expect(mockApi.exportPptxToProject).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().draft).toBeNull()
    store.dispose()
  })

  it('runCheck 先 flush 草稿，质检结果常驻到 clearQa，不被 toast 超时清掉', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.stage({ op: 'update_page', page: 'pages/01.page', patch: {} })
    mockApi.check.mockResolvedValue({ ok: true, pass: false, issues: [{ page: 1, severity: 'blocker', category: 'text-overflow', description: '文字溢出' }], fingerprint: 'fp' })
    const pass = await store.actions.runCheck()
    expect(pass).toBe(false)
    expect(mockApi.edit).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().qa?.issues).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(31000)
    expect(store.getSnapshot().toast).toBeNull()
    expect(store.getSnapshot().qa?.pass).toBe(false)
    store.actions.clearQa()
    expect(store.getSnapshot().qa).toBeNull()
    store.dispose()
  })

  it('冲突时 draftJson 提供非破坏性复制出口；外部关闭与外部修改可区分', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.stage({ op: 'update_page', page: 'pages/01.page', patch: { x: 1 } })
    mockApi.edit.mockRejectedValueOnce(new ConflictError(5))
    await vi.runAllTimersAsync()
    expect(store.actions.draftJson()).toContain('"ops"')
    await store.actions.applyPoll({ ...STATE_R1, activeKey: null, manifest: null })
    expect(store.getSnapshot().externalChange).toMatchObject({ closed: true })
    store.actions.closeLocal()
    expect(store.getSnapshot().activeKey).toBeNull()
    expect(store.getSnapshot().draft).toBeNull()
    store.dispose()
  })

  it('applyPoll 安静重载：无草稿时 revision 前进就推进 lastSeenRevision，不亮横幅', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.applyPoll({ ...STATE_R1, manifest: { ...STATE_R1.manifest, revision: 3 } })
    const snap = store.getSnapshot()
    expect(snap.lastSeenRevision).toBe(3)
    expect(snap.externalChange).toBeNull()
    expect(snap.conflict).toBeNull()
    store.dispose()
  })

  it('applyPoll 有冲突时 revision 前进也只亮「外部已修改」，不静默重载', async () => {
    const store = seedStore()
    await store.actions.init()
    // stage → 攒批 → flush → 409：conflict 就位、draft 留身
    mockApi.edit.mockRejectedValueOnce(new ConflictError(5))
    await store.actions.stage({ kind: 'update_page', pageIndex: 0, set: {} })
    await vi.runAllTimersAsync() // 过防抖窗，flush 真的发出并撞 409
    expect(store.getSnapshot().conflict).toEqual({ revision: 5 })
    // 冲突未决时 applyPoll 撞 revision 前进：只亮 banner，绝不推进 lastSeenRevision
    await store.actions.applyPoll({ ...STATE_R1, manifest: { ...STATE_R1.manifest, revision: 6 } })
    expect(store.getSnapshot().externalChange).toEqual({ revision: 6 })
    expect(store.getSnapshot().lastSeenRevision).toBe(1)
    store.dispose()
  })

  it('flush 在飞时 applyPoll 撞 revision 前进：saving 亮出、externalChange 亮起、saving 结束后草稿才清', async () => {
    const store = seedStore()
    await store.actions.init()
    let resolvePending: ((v: { ok: true; revision: number; applied: number }) => void) | undefined
    mockApi.edit.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve
        }),
    )
    // stage 只攒批不立即 flush；过防抖窗后 flush 发出 fetch，此时 fetch 还挂着
    await store.actions.stage({ kind: 'update_page', pageIndex: 0, set: {} })
    expect(store.getSnapshot().saving).toBe(false) // 还没过防抖窗，fetch 未发
    await vi.runAllTimersAsync() // 过防抖窗，flush 发出（edit 是 pending 的）
    expect(store.getSnapshot().saving).toBe(true)
    expect(store.getSnapshot().draft).not.toBeNull()
    // 轮询撞上来：不得推进 lastSeenRevision（在飞那次成功了会自动推）
    await store.actions.applyPoll({ ...STATE_R1, manifest: { ...STATE_R1.manifest, revision: 9 } })
    expect(store.getSnapshot().externalChange).toEqual({ revision: 9 })
    expect(store.getSnapshot().lastSeenRevision).toBe(1)
    // flush 成功：draft 清掉、conflict/externalChange 也一并收走（flush 成功补丁里显式清了）
    resolvePending?.({ ok: true, revision: 2, applied: 1 })
    await vi.runAllTimersAsync()
    expect(store.getSnapshot().saving).toBe(false)
    expect(store.getSnapshot().draft).toBeNull()
    expect(store.getSnapshot().externalChange).toBeNull()
    expect(store.getSnapshot().lastSeenRevision).toBe(2)
    store.dispose()
  })

  it('stage 一杆 op：先记入 draft，过防抖窗再 flush；成功后 draft 清空，lastSeenRevision 推进', async () => {
    const store = seedStore()
    await store.actions.init()
    const ok = await store.actions.stage({ kind: 'update_page', pageIndex: 0, set: { 'a.b': 1 } })
    expect(ok).toBe(true)
    // 攒批：还没过防抖窗，fetch 未发，draft 留着
    expect(mockApi.edit).not.toHaveBeenCalled()
    expect(store.getSnapshot().draft).not.toBeNull()
    await vi.runAllTimersAsync() // 过防抖窗，flush 发出并成功
    expect(mockApi.edit).toHaveBeenCalledWith('s1', 'k1', 1, [{ kind: 'update_page', pageIndex: 0, set: { 'a.b': 1 } }])
    const snap = store.getSnapshot()
    expect(snap.draft).toBeNull()
    expect(snap.lastSeenRevision).toBe(2)
    expect(snap.saving).toBe(false)
    store.dispose()
  })

  it('stage 撞 409：挂 conflict，draft 留在身上（未提交），saving 复位；再 stage 不送', async () => {
    const store = seedStore()
    await store.actions.init()
    mockApi.edit.mockRejectedValueOnce(new ConflictError(5))
    const ok = await store.actions.stage({ kind: 'remove_page', pageIndex: 0 })
    expect(ok).toBe(true) // stage 只攒批：409 在过防抖窗那次 flush 才撞
    await vi.runAllTimersAsync()
    const snap = store.getSnapshot()
    expect(snap.conflict).toEqual({ revision: 5 })
    expect(snap.draft, '409 不许清草稿：用户要在横幅上决定').not.toBeNull()
    expect(snap.saving).toBe(false)
    // 冲突未决时再 stage：不攒第二杆、不再 fetch——弹一句只（409 是编辑动作在横幅下审）
    mockApi.edit.mockClear()
    const ok2 = await store.actions.stage({ kind: 'add_page', at: 0 })
    expect(ok2).toBe(false)
    expect(mockApi.edit, '冲突未决不得再撞 409').not.toHaveBeenCalled()
    expect(store.getSnapshot().draft?.ops, '冲突未决时 stage 暂不攒 op').toHaveLength(1)
    store.dispose()
  })

  it('草稿未过防抖窗就点 undo：先把草稿 flush 成 /edit，不静默丢弃', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.stage({ kind: 'move_page', from: 0, to: 1 })
    // 不推进定时器：草稿仍在 pending
    expect(store.getSnapshot().draft).not.toBeNull()
    await store.actions.undo()
    expect(mockApi.edit).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().draft).toBeNull()
    expect(store.getSnapshot().lastSeenRevision).toBe(2)
  })

  it('canUndo=false 时不调 /undo，游标要靠 /state 上来', async () => {
    const store = seedStore()
    await store.actions.init()
    // stage（攒批）→ 过防抖窗 flush 成功 → 推 canUndo=true 的 state 进来 → undo 才通过
    await store.actions.stage({ kind: 'move_page', from: 0, to: 1 })
    await vi.runAllTimersAsync()
    expect(store.getSnapshot().lastSeenRevision).toBe(2)
    // 此刻 canUndo=false（STATE_R1 的），undo 不该发出
    await store.actions.undo()
    expect(mockApi.undo).not.toHaveBeenCalled()
    // 推 host 说可撤销
    await store.actions.applyPoll({ ...STATE_R1, manifest: { ...STATE_R1.manifest, revision: 2, canUndo: true } })
    await store.actions.undo()
    expect(mockApi.undo).toHaveBeenCalledWith('s1', 'k1', 2)
    expect(store.getSnapshot().lastSeenRevision).toBe(3)
    store.dispose()
  })

  it('restoreRevision：成功推游标并清选择；409 挂 conflict 横幅', async () => {
    const store = seedStore()
    await store.actions.init()
    mockApi.restoreHistory.mockResolvedValueOnce({ revision: 2, undoneOps: ['add_page'], warnings: [] })
    const ok = await store.actions.restoreRevision(0)
    expect(ok).toBe(true)
    expect(mockApi.restoreHistory).toHaveBeenCalledWith('s1', 'k1', 0, 1)
    const snap = store.getSnapshot()
    expect(snap.lastSeenRevision).toBe(2)
    expect(snap.selection).toBeNull()
    expect(snap.conflict).toBeNull()

    mockApi.restoreHistory.mockRejectedValueOnce(new ConflictError(7))
    const ok2 = await store.actions.restoreRevision(1)
    expect(ok2).toBe(false)
    expect(store.getSnapshot().conflict).toEqual({ revision: 7 })
    store.dispose()
  })

  it('openProject 有草稿/冲突：拒切，不假正经切过去', async () => {
    const store = seedStore()
    await store.actions.init()
    mockApi.edit.mockRejectedValueOnce(new ConflictError(5))
    await store.actions.stage({ kind: 'add_page', at: 0 })
    await vi.runAllTimersAsync() // 过防抖窗，flush 撞 409，draft 留身
    expect(store.getSnapshot().draft).not.toBeNull()
    await store.actions.openProject('other')
    expect(store.getSnapshot().activeKey).toBe('k1')
    expect(mockApi.project, '不得拉 other 的 manifest').toHaveBeenCalledTimes(1) // init 那一次
    store.dispose()
  })

  it('openProject 干净切换：拉 manifest + activeKey 换位 + revision 进 lastSeen', async () => {
    const store = seedStore()
    await store.actions.init()
    mockApi.project.mockResolvedValueOnce({ ...PROJECT_R1, key: 'k2', revision: 7, deck: DECK, pages: DECK.pages.map((path) => ({ path })) })
    await store.actions.openProject('k2')
    const snap = store.getSnapshot()
    expect(snap.activeKey).toBe('k2')
    expect(snap.lastSeenRevision).toBe(7)
    expect(snap.deckPages).toEqual(DECK.pages)
    expect(snap.currentPage).toBe(0)
    expect(snap.draft).toBeNull()
    store.dispose()
  })

  it('setPage 翻页 → 清掉 currentPageData（过期） → ensurePageLoaded 重拉这一页', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.ensurePageLoaded()
    const baseline = store.getSnapshot()
    expect(baseline.currentPageData).toBeTruthy()
    expect(baseline.currentPageRevision).toBe(1)
    // 翻页
    mockApi.page.mockResolvedValueOnce({ ok: true, path: 'pages/02.page', page: { elements: [] }, revision: 1 })
    store.actions.setPage(1)
    // setPage 里顺手调了一次 ensurePageLoaded——它在另一只 promise 上，等一个微任务 + 时钟 tick
    await Promise.resolve()
    await vi.runAllTimersAsync()
    const after = store.getSnapshot()
    expect(after.currentPage).toBe(1)
    expect(after.currentPageData).toEqual({ elements: [] })
    expect(mockApi.page).toHaveBeenCalledWith('s1', 'k1', 'pages/02.page')
    store.dispose()
  })

  it('updateElement 走 stage：op 形状匹配，elementId/page/patch 三项都在', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.ensurePageLoaded()
    const ok = await store.actions.updateElement('el-1', { content: { text: '改了' } })
    expect(ok).toBe(true)
    // 攒批：过防抖窗才真正 flush
    expect(mockApi.edit).not.toHaveBeenCalled()
    await vi.runAllTimersAsync()
    expect(mockApi.edit).toHaveBeenCalledWith('s1', 'k1', 1, [
      { op: 'update_element', page: 'pages/01.page', elementId: 'el-1', patch: { content: { text: '改了' } } },
    ])
    store.dispose()
  })

  it('保存返回编辑版本并重拉页内容', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.ensurePageLoaded()
    expect(store.getSnapshot().currentPageRevision).toBe(1)
    mockApi.edit.mockResolvedValueOnce({ ok: true, revision: 2, appliedOps: [], warnings: [] })
    mockApi.page.mockResolvedValue({
      ok: true,
      path: 'pages/01.page',
      page: { elements: [{ elementId: 'el-1', content: { text: '服务端已存' } }] },
      revision: 2,
    })
    await store.actions.updateElement('el-1', { content: { text: '改了' } })
    await vi.runAllTimersAsync()
    expect(store.getSnapshot().lastSeenRevision).toBe(2)
    await Promise.resolve()
    await vi.runAllTimersAsync()
    expect(store.getSnapshot().currentPageData).toEqual({
      elements: [{ elementId: 'el-1', content: { text: '服务端已存' } }],
    })
    store.dispose()
  })

  it('movePage / duplicatePage / removePage / addPage 各自走对应 op 的 stage', async () => {
    const store = seedStore()
    await store.actions.init()
    // 攒批期：每次 stage 都把 op 加进 draft，过防抖窗一次性送出——所以四次 stage 合并成一次 edit 调用
    await store.actions.movePage('pages/01.page', 1)
    await store.actions.duplicatePage('pages/02.page')
    await store.actions.removePage('pages/02.page')
    await store.actions.addPage()
    await vi.runAllTimersAsync()
    expect(mockApi.edit).toHaveBeenCalledTimes(1)
    expect(mockApi.edit.mock.calls[0][3]).toEqual([
      { op: 'move_page', page: 'pages/01.page', toIndex: 1 },
      { op: 'page_duplicate', page: 'pages/02.page' },
      { op: 'remove_page', page: 'pages/02.page' },
      { op: 'add_page', content: { elements: [] } },
    ])
    store.dispose()
  })

  it('undo 成功后推进 lastSeenRevision、清页 AST 缓存，并随后自动重拉页内容', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.stage({ op: 'update_page', page: 'pages/01.page', patch: {} })
    await vi.runAllTimersAsync() // 过防抖窗 flush 成功，lastSeenRevision 才到 2
    expect(store.getSnapshot().lastSeenRevision).toBe(2)
    await store.actions.applyPoll({ ...STATE_R1, manifest: { ...STATE_R1.manifest, revision: 2, canUndo: true } })
    // 先拉一页进 pagesAst，验证 undo 会清掉它
    mockApi.page.mockResolvedValueOnce({ ok: true, path: 'pages/01.page', page: { elements: [{ elementId: 'e1' }] }, revision: 2 })
    await store.actions.ensurePageAst(0)
    expect(store.getSnapshot().pagesAst[0]).toBeTruthy()
    mockApi.undo.mockResolvedValueOnce({ ok: true, revision: 3, undoneOps: ['u1'] })
    mockApi.page.mockResolvedValueOnce({ ok: true, path: 'pages/01.page', page: { elements: [] }, revision: 3 })
    await store.actions.undo()
    expect(store.getSnapshot().lastSeenRevision).toBe(3)
    expect(store.getSnapshot().pagesAst).toEqual({})
    // undo 完了之后顺手 ensurePageLoaded：等一个微任务 + 时钟 tick 让那次 async 走完
    await Promise.resolve()
    await vi.runAllTimersAsync()
    expect(store.getSnapshot().currentPageData).toEqual({ elements: [] })
    expect(store.getSnapshot().currentPageRevision).toBe(3)
    store.dispose()
  })

  it('uploadMedia 走 /media/upload 通道：宿主要 key 与 base64 data，返回的 src 不会自动写进元素', async () => {
    const store = seedStore()
    await store.actions.init()
    const res = await store.actions.uploadMedia({ name: 'cat.png', mime: 'image/png', data: 'aGVsbG8=' })
    expect(mockApi.uploadMedia).toHaveBeenCalledWith('s1', 'k1', { name: 'cat.png', mime: 'image/png', data: 'aGVsbG8=' })
    expect(res.src).toBe('media/x.png')
    // 上传本身不写元素 src——那是 Inspector 去调用 updateElement('id', {src}) 的活
    expect(mockApi.edit).not.toHaveBeenCalled()
    store.dispose()
  })
})

describe('PptStore 横幅动作与导出基线', () => {
  it('acceptExternal：同一工程强制重拉，修订基线推进到磁盘版本', async () => {
    const store = seedStore()
    await store.actions.init()
    mockApi.project.mockClear()
    await store.actions.applyPoll({ ...STATE_R1, manifest: { ...STATE_R1.manifest, revision: 3 } })
    // 无草稿：静默推进；人为制造一份草稿后再让外部推进，触发「外部已修改」
    await store.actions.stage({ kind: 'move_page', from: 0, to: 1 })
    mockApi.edit.mockRejectedValueOnce(new ConflictError(5, 'revision 冲突'))
    await vi.runAllTimersAsync()
    expect(store.getSnapshot().conflict).toEqual({ revision: 5 })
    mockApi.project.mockResolvedValueOnce({ ...PROJECT_R1, revision: 5, manifest: { revision: 5, title: 'T' } })
    await store.actions.resolveConflictTheirs()
    const snap = store.getSnapshot()
    expect(mockApi.project).toHaveBeenCalledWith('s1', 'k1')
    expect(snap.lastSeenRevision).toBe(5)
    expect(snap.conflict).toBeNull()
    expect(snap.draft).toBeNull()
    store.dispose()
  })

  it('exportDeck 是只读操作：不改写本地修订基线', async () => {
    const store = seedStore()
    await store.actions.init()
    await store.actions.applyPoll({ ...STATE_R1, manifest: { ...STATE_R1.manifest, revision: 4 } })
    expect(store.getSnapshot().lastSeenRevision).toBe(4)
    mockApi.exportPptxToProject.mockResolvedValueOnce({ relativePath: 'export/T.pptx', absolutePath: 'C:/ws/export/T.pptx', filename: 'T.pptx', revision: 3, bytes: 2048 })
    await store.actions.exportDeck()
    expect(store.getSnapshot().lastSeenRevision).toBe(4)
    store.dispose()
  })
})

describe('PptStore 意图（deck-intent）：只记录不写工程', () => {
  async function readyStore(): Promise<PptStore> {
    const store = seedStore()
    await store.actions.init()
    await store.actions.ensurePageLoaded()
    return store
  }

  it('没选中元素时 addIntent 拒绝并提示；不产生任何编辑请求', async () => {
    const store = await readyStore()
    expect(store.actions.addIntent('改竖排')).toBeNull()
    expect(store.getSnapshot().intents).toHaveLength(0)
    expect(store.getSnapshot().toast?.kind).toBe('error')
    expect(mockApi.edit).not.toHaveBeenCalled()
    store.dispose()
  })

  it('选中后 addIntent：1-based 页号 + 现状快照进列表，revision 不动', async () => {
    const store = await readyStore()
    store.actions.setSelection(['el-1'])
    const id = store.actions.addIntent('  改竖排  ')
    expect(id).not.toBeNull()
    const snap = store.getSnapshot()
    expect(snap.intents).toHaveLength(1)
    expect(snap.intents[0]).toMatchObject({
      kind: 'reference',
      page: 1,
      elementId: 'el-1',
      note: '改竖排',
      snapshot: { elementType: 'text', bounds: [10, 10, 100, 30], text: 'hi' },
    })
    expect(snap.lastSeenRevision).toBe(1)
    expect(mockApi.edit).not.toHaveBeenCalled()
    store.dispose()
  })

  it('指定 elementId（舞台角标入口）不依赖 selection；找不到元素如实拒绝', async () => {
    const store = await readyStore()
    expect(store.actions.addIntent(undefined, 'el-1')).not.toBeNull()
    expect(store.actions.addIntent(undefined, 'nope')).toBeNull()
    expect(store.getSnapshot().intents).toHaveLength(1)
    store.dispose()
  })

  it('removeIntent / clearIntents 逐条与整列清理', async () => {
    const store = await readyStore()
    const a = store.actions.addIntent('一', 'el-1')!
    store.actions.addIntent('二', 'el-1')
    store.actions.removeIntent(a)
    expect(store.getSnapshot().intents.map((i) => i.note)).toEqual(['二'])
    store.actions.clearIntents()
    expect(store.getSnapshot().intents).toHaveLength(0)
    store.dispose()
  })

  it('selectionQuote 直发载荷不进列表；intentQuote 序列化整列（fenced、剔除 id）', async () => {
    const store = await readyStore()
    store.actions.setSelection(['el-1'])
    const direct = store.actions.selectionQuote('换个颜色')
    expect(direct!.quote.startsWith('```json\n')).toBe(true)
    expect(store.getSnapshot().intents).toHaveLength(0)
    store.actions.addIntent('改竖排', 'el-1')
    const batch = store.actions.intentQuote()
    const payload = JSON.parse(batch!.quote.slice(8, -4))
    expect(payload.v).toBe('deck-intent/v1')
    expect(payload.project).toBe('k1')
    expect(payload.size).toEqual([960, 540])
    expect(payload.intents[0].id).toBeUndefined()
    expect(batch!.summary.title).toBe('1 条修改意图')
    store.dispose()
  })

  it('切工程清意图；同工程强制重载（采用外部修改）保留意图', async () => {
    const store = await readyStore()
    store.actions.addIntent('改竖排', 'el-1')
    await store.actions.acceptExternal()
    expect(store.getSnapshot().intents).toHaveLength(1)
    await store.actions.openProject('k2')
    expect(store.getSnapshot().activeKey).toBe('k2')
    expect(store.getSnapshot().intents).toHaveLength(0)
    store.dispose()
  })

  it('addMoveIntent：from/to bounds 进列表且 revision、draft 都不动（拖拽不写工程）', async () => {
    const store = await readyStore()
    const beforeRevision = store.getSnapshot().lastSeenRevision
    const id = store.actions.addMoveIntent('el-1', [120, 80, 100, 30])
    expect(id).not.toBeNull()
    const intent = store.getSnapshot().intents[0]
    expect(intent).toMatchObject({
      kind: 'move',
      page: 1,
      elementId: 'el-1',
      from: [10, 10, 100, 30],
      to: [120, 80, 100, 30],
    })
    expect(store.getSnapshot().lastSeenRevision).toBe(beforeRevision)
    expect(store.getSnapshot().draft).toBeNull()
    expect(mockApi.edit).not.toHaveBeenCalled()
    // 越界目标不记
    expect(store.actions.addMoveIntent('el-1', [9999, 9999, 100, 30])).toBeNull()
    store.dispose()
  })

  it('意图增删后 300ms 防抖落盘：发往 /intents 的内容剔除本地 id', async () => {
    const store = await readyStore()
    store.actions.addIntent('改竖排', 'el-1')
    store.actions.addMoveIntent('el-1', [40, 40, 100, 30])
    // 防抖窗内还没发
    expect(mockApi.saveIntents).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    expect(mockApi.saveIntents).toHaveBeenCalledTimes(1)
    const [sid, key, list] = mockApi.saveIntents.mock.calls[0]
    expect(sid).toBe('s1')
    expect(key).toBe('k1')
    expect(list).toHaveLength(2)
    expect(list[0].id).toBeUndefined()
    expect(list[1].kind).toBe('move')

    store.actions.removeIntent(store.getSnapshot().intents[0].id)
    await vi.advanceTimersByTimeAsync(300)
    expect(mockApi.saveIntents).toHaveBeenCalledTimes(2)
    expect(mockApi.saveIntents.mock.calls[1][2]).toHaveLength(1)
    store.dispose()
  })

  it('切工程时防抖窗内的旧工程意图立即补发，不等 300ms', async () => {
    const store = await readyStore()
    store.actions.addIntent('改竖排', 'el-1')
    await store.actions.openProject('k2')
    expect(mockApi.saveIntents).toHaveBeenCalledWith('s1', 'k1', expect.any(Array))
    store.dispose()
  })

  it('切到新工程后从 /intents 恢复列表并重编本地 id；接口失败按空列表不炸', async () => {
    const store = await readyStore()
    mockApi.intents.mockResolvedValueOnce({
      ok: true,
      intents: [{ kind: 'move', page: 1, elementId: 'el-1', from: [1, 2, 3, 4], to: [5, 6, 3, 4] }],
    })
    await store.actions.openProject('k2')
    // restoreIntents 是 switchProject 内的 void 异步，冲掉微任务
    await vi.advanceTimersByTimeAsync(0)
    const intents = store.getSnapshot().intents
    expect(intents).toHaveLength(1)
    expect(intents[0].id).toEqual(expect.any(Number))
    expect(intents[0]).toMatchObject({ kind: 'move', elementId: 'el-1' })
    store.dispose()
  })

  it('addMotionPathIntent：路线进列表，revision 与 draft 不动（画路线不写工程）', async () => {
    const store = await readyStore()
    const beforeRevision = store.getSnapshot().lastSeenRevision
    const id = store.actions.addMotionPathIntent('el-1', [[50, 50], [120, 90], [200, 50]])
    expect(id).not.toBeNull()
    const intent = store.getSnapshot().intents[0]
    expect(intent).toMatchObject({ kind: 'motion-path', page: 1, elementId: 'el-1' })
    expect(intent.points).toEqual([[50, 50], [120, 90], [200, 50]])
    expect(store.getSnapshot().lastSeenRevision).toBe(beforeRevision)
    expect(store.getSnapshot().draft).toBeNull()
    expect(mockApi.edit).not.toHaveBeenCalled()
    store.dispose()
  })

  it('同一元素重画路线替换旧条目，其他意图不受影响', async () => {
    const store = await readyStore()
    store.actions.addIntent('改色', 'el-1')
    store.actions.addMoveIntent('el-1', [40, 40, 100, 30])
    expect(store.actions.addMotionPathIntent('el-1', [[10, 10], [100, 100]])).not.toBeNull()
    const second = store.actions.addMotionPathIntent('el-1', [[20, 20], [200, 100], [300, 30]])
    expect(second).not.toBeNull()
    const intents = store.getSnapshot().intents
    const paths = intents.filter((i) => i.kind === 'motion-path')
    expect(paths).toHaveLength(1)
    expect(paths[0].id).toBe(second)
    expect(paths[0].points).toEqual([[20, 20], [200, 100], [300, 30]])
    expect(intents.filter((i) => i.kind !== 'motion-path')).toHaveLength(2)
    store.dispose()
  })

  it('画路线后 300ms 防抖落盘：载荷含 points 且剔除本地 id', async () => {
    const store = await readyStore()
    store.actions.addMotionPathIntent('el-1', [[50, 50], [120, 90], [200, 50]])
    expect(mockApi.saveIntents).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    expect(mockApi.saveIntents).toHaveBeenCalledTimes(1)
    const [sid, key, list] = mockApi.saveIntents.mock.calls[0]
    expect(sid).toBe('s1')
    expect(key).toBe('k1')
    expect(list).toHaveLength(1)
    expect(list[0].id).toBeUndefined()
    expect(list[0]).toMatchObject({
      kind: 'motion-path',
      elementId: 'el-1',
      points: [[50, 50], [120, 90], [200, 50]],
    })
    store.dispose()
  })

  it('元素不在当前页或路线无效 → null，列表不变', async () => {
    const store = await readyStore()
    expect(store.actions.addMotionPathIntent('nope', [[10, 10], [100, 100]])).toBeNull()
    expect(store.actions.addMotionPathIntent('el-1', [[10, 10]])).toBeNull()
    expect(store.actions.addMotionPathIntent('el-1', [[10, 10], [10, 10]])).toBeNull()
    expect(store.getSnapshot().intents).toHaveLength(0)
    store.dispose()
  })

  it('混合列表 intentQuote 序列化：motion-path 的 points 保留、本地 id 剔除', async () => {
    const store = await readyStore()
    store.actions.addIntent('改色', 'el-1')
    store.actions.addMoveIntent('el-1', [40, 40, 100, 30])
    store.actions.addMotionPathIntent('el-1', [[50, 50], [120, 90], [200, 50]])
    const batch = store.actions.intentQuote()
    const payload = JSON.parse(batch!.quote.slice(8, -4))
    expect(payload.intents).toHaveLength(3)
    for (const it of payload.intents) expect(it.id).toBeUndefined()
    expect(payload.intents[0].note).toBe('改色')
    expect(payload.intents[1]).toMatchObject({ kind: 'move', to: [40, 40, 100, 30] })
    expect(payload.intents[2]).toMatchObject({
      kind: 'motion-path',
      points: [[50, 50], [120, 90], [200, 50]],
    })
    store.dispose()
  })
})
