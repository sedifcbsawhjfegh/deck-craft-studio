/**
 * 工作台容器：Toolbar + 可收缩三栏（ThumbStrip | Stage | Inspector）。
 *
 * 视图只管读 store 快照 + 调 actions，不自己发请求、不自己记时序——那是 `store.ts` 的活。
 * 组件分布：
 *   - Toolbar.tsx      顶栏（图标钮 + 导出）、冲突条、质检 / 动效结果面板
 *   - ProjectList.tsx  没打开工程时的工程卡片列表（含「让模型导入」引导）
 *   - ThumbStrip.tsx   页缩略图竖条（左栏，可收缩）：PptdView DOM 直渲 + 点选 / 拖拽排序 / 页操作
 *   - Stage.tsx        画布：PptdView DOM 直渲 + ElementOverlay 透明选择框 + TextEditor 就地编辑
 *   - Inspector.tsx    属性面板（右栏，可收缩）：选中元素才展开
 *
 * 两栏收起策略不同，且收起时都不渲染对应组件（不占渲染开销）：
 *   - 左栏「收起留把手」（16px 细条），默认展开，点把手收起/展开；
 *   - 右栏「收起即完全消失，不留把手」——只有选中元素才渲染属性面板；取消选择（点空白）
 *     或点面板头的收起钮即消失。展开与否**由选中态直接推导**（不靠 effect 补状态），
 *     手动收起只记下被收起时的元素 id：改选别的元素自动弹开，同元素重选不弹开。
 *
 * 「精确预览」即「导出 .pptx」（Toolbar 按钮）——宿主一次性走完 buildProjectDeck →
 * libreoffice-kit 渲页，不在面板里另起炉灶。
 */
import * as React from 'react'
import type { PptStore } from './store'
import { api, type OpenApplication } from './api'
import { PptMark, FolderGlyph, ChevronLeftGlyph, ChevronRightGlyph, CloseGlyph } from './icons'
import { ProjectList } from './components/ProjectList'
import { ThumbStrip } from './components/ThumbStrip'
import { Stage } from './components/Stage'
import { Inspector } from './components/Inspector'
import { HistoryDrawer } from './components/HistoryDrawer'
import { Toolbar } from './components/Toolbar'
import { SelfCheck } from './components/SelfCheck'
import { IntentBar } from './components/IntentBar'
import type { HostBridge } from './host-bridge'

/** 右侧栏标签页（tab chip）里那个小标题：品牌图 + 「DeckCraft 工作台」。 */
export function Title() {
  return (
    <span className="ppt-title-label">
      <PptMark size={14} className="ppt-title-glyph" />
      DeckCraft 工作台
    </span>
  )
}

/** 空态卡片的品牌行：品牌标 + 字标。 */
function BrandRow() {
  return (
    <div className="ppt-brand">
      <PptMark size={24} />
      <span>DeckCraft</span>
    </div>
  )
}

/** 「加载中」态（还没拉过 /state；hint 非空时换成具体的等待原因）。 */
function BlankLoading({ hint }: { hint?: string | null }) {
  return (
    <div className="ppt-blank">
      <div className="ppt-blank-card">
        <BrandRow />
        <div className="ppt-sweep" aria-hidden="true" />
        <p className="ppt-blank-desc">{hint || '正在打开工作台…'}</p>
      </div>
    </div>
  )
}

/** 「错误」态：路由没起来 / 网络断了，给个重试。 */
function BlankError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="ppt-blank">
      <div className="ppt-blank-card">
        <BrandRow />
        <p className="ppt-blank-title">面板没打开</p>
        <p className="ppt-blank-desc">{error}</p>
        <div className="ppt-actions-row">
          <button type="button" className="ppt-btn ppt-btn-outline" onClick={onRetry}>
            重试
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * 页脚状态条（面板最后一行）：保存态与 store 的 toast 都落在这里。
 *
 * 页脚状态条使用常驻固定高度，仅更新文字；保存与 toast 的出现/消失不改变顶栏和画布布局。
 * toast 带 file（导出产物）时右侧出「打开 ▾」——与 DSH「已编辑」文件菜单同款的
 * 打开方式选择（关联应用 + 「显示文件位置」固定在底部）。
 * 错误 toast 留得久，右侧给一个关闭钮；普通提示自己会消，不给按钮（免得闪一下）。
 * **一条消息只出现一处**：横幅只留给常驻状态（冲突 / 外部修改 / 加载失败），
 * 瞬时消息一律走这里，不再额外再铺一条横幅。
 */
function StatusBar({ store }: { store: PptStore }) {
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
  const toast = state.toast
  const text = state.saving ? '正在保存…' : toast ? toast.text : ''
  const kind = !state.saving && toast?.kind === 'error' ? 'error' : 'info'
  const file = !state.saving && toast?.kind !== 'error' ? toast?.file : undefined
  const dismissible = !state.saving && toast?.kind === 'error'
  return (
    <div className="ppt-statusbar" data-kind={kind} role="status" aria-live="polite">
      <span className="ppt-statusbar-text" title={text || undefined}>
        {text}
      </span>
      {file && state.activeKey ? (
        <ExportOpenMenu file={file} sessionId={state.sessionId} sessionKey={state.activeKey} />
      ) : dismissible ? (
        <button
          type="button"
          className="ppt-iconbtn ppt-statusbar-close"
          onClick={() => store.actions.dismissToast()}
          title="关闭提示"
          aria-label="关闭提示"
        >
          <CloseGlyph />
        </button>
      ) : null}
    </div>
  )
}

/**
 * 导出产物的「打开方式」分体按钮：主按钮用默认关联应用打开，▾ 出菜单——
 * 关联应用列表（icon + （默认） 标注，来自 dsh-native-command，与 DSH 文件菜单同原语）、
 * 分隔线、「显示文件位置」固定底部。查询在首次点开时惰性发起并缓存。
 */
function ExportOpenMenu({
  file,
  sessionId,
  sessionKey,
}: {
  file: string
  sessionId: string
  sessionKey: string
}) {
  const [open, setOpen] = React.useState(false)
  const [apps, setApps] = React.useState<OpenApplication[] | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const rootRef = React.useRef<HTMLSpanElement | null>(null)

  // 上次「为哪个文件」查过关联应用：文件换了就重查；失败态不再自动重查，等用户点「重试」。
  const queriedFor = React.useRef<string | null>(null)
  const load = React.useCallback(() => {
    queriedFor.current = file
    setError(null)
    api
      .exportOpenMenu(sessionId, sessionKey, file)
      .then((res) => setApps(res.applications))
      .catch((err: unknown) => setError((err as Error).message))
  }, [sessionId, sessionKey, file])

  // 打开菜单 = 查询关联应用（同 DSH：点开才查，结果缓存）。
  // effect 不依赖 error：否则「重试」里清掉 error 会立刻再触发一次查询，两发并发。
  React.useEffect(() => {
    if (!open || apps !== null) return
    if (queriedFor.current === file) return
    load()
  }, [open, apps, file, load])

  // 菜单外点 / Escape 收起。
  React.useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && e.target instanceof Node && !rootRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const fire = async (opts?: { application?: string; action?: 'reveal' }) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await api.exportOpen(sessionId, sessionKey, file, opts)
      setOpen(false)
    } catch (err) {
      setError((err as Error).message)
      setOpen(true)
    } finally {
      setBusy(false)
    }
  }

  const fallback = apps !== null && apps.length === 0 && !error
  return (
    <span className="ppt-openwith" ref={rootRef}>
      <button
        type="button"
        className="ppt-btn ppt-openwith-btn"
        disabled={busy}
        onClick={() => (fallback ? void fire({ action: 'reveal' }) : setOpen((v) => !v))}
        title={fallback ? '没有关联应用，点击在文件夹中显示' : '选择用哪个应用打开导出的 .pptx'}
      >
        {fallback ? '显示文件位置' : <>打开 {open ? '▴' : '▾'}</>}
      </button>
      {open ? (
        <div className="ppt-openwith-menu ppt-menu" role="menu">
          {error ? (
            <div className="ppt-menu-note">
              {error}
              <button type="button" className="ppt-btn ppt-btn-mode" disabled={busy} onClick={() => load()}>
                重试
              </button>
            </div>
          ) : null}
          {!error && apps === null ? <div className="ppt-menu-note">正在读取关联应用…</div> : null}
          {!error && apps
            ? apps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  role="menuitem"
                  className="ppt-menu-item"
                  disabled={busy}
                  onClick={() => void fire({ application: app.id })}
                >
                  {app.icon ? <img className="ppt-openwith-icon" src={app.icon} alt="" /> : <span className="ppt-openwith-icon" />}
                  <span className="ppt-openwith-name">
                    {app.name}
                    {app.default ? <em className="ppt-openwith-default">（默认）</em> : null}
                  </span>
                </button>
              ))
            : null}
          <div className="ppt-menu-sep" />
          <button
            type="button"
            role="menuitem"
            className="ppt-menu-item"
            disabled={busy}
            onClick={() => void fire({ action: 'reveal' })}
          >
            <span className="ppt-openwith-icon">
              <FolderGlyph size={16} />
            </span>
            <span className="ppt-openwith-name">显示文件位置</span>
          </button>
        </div>
      ) : null}
    </span>
  )
}

/** 骨架面板：按 store 快照挑视图。bridge 只在真实宿主里有（预览 fixture 不传，诊断入口自动隐藏）。 */
export function SkeletonPanel({
  store,
  bridge,
  initialDebugOpen,
  initialHistoryOpen,
  initialHistoryRevision,
}: {
  store: PptStore
  bridge?: HostBridge | null
  /** 诊断面板初始是否展开（默认收起；预览截图用）。 */
  initialDebugOpen?: boolean
  /** 版本历史抽屉初始是否展开（默认收起；预览截图用）。 */
  initialHistoryOpen?: boolean
  /** 抽屉打开即选中的版本（预览截图用）。 */
  initialHistoryRevision?: number
}) {
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
  React.useEffect(() => {
    void store.actions.init()
  }, [store])

  // ── 左右栏展开态（面板本地 UI 态，非工程数据，不进 store）──
  const [leftOpen, setLeftOpen] = React.useState(true)
  // 右栏「手动收起」记下被收起时的元素 id：只有改选**别的**元素才重置，同元素重选不弹开。
  const [dismissedFor, setDismissedFor] = React.useState<string | null>(null)
  // 版本历史抽屉：顶栏「历史」按钮开合；恢复成功后抽屉自己关。
  const [historyOpen, setHistoryOpen] = React.useState(Boolean(initialHistoryOpen))
  // 诊断面板（宿主自检）：默认收起，只在真实宿主里给入口。
  const [debugOpen, setDebugOpen] = React.useState(Boolean(initialDebugOpen))

  const selectedId = state.selection && state.selection.ids.length ? state.selection.ids[0] : null
  // 右栏展开与否由选中态直接推导：选中且没被手动收起就展开。
  const rightOpen = Boolean(selectedId) && dismissedFor !== selectedId
  // 取消选择（点空白）时清掉手动收起标记，下次选中又可自动展开。
  React.useEffect(() => {
    if (!selectedId) setDismissedFor(null)
  }, [selectedId])

  const closeRight = () => setDismissedFor(selectedId)

  return (
    <div className="ppt-root">
      <Toolbar
        store={store}
        historyOpen={historyOpen}
        onShowHistory={() => setHistoryOpen((v) => !v)}
        debugOpen={debugOpen}
        onToggleDebug={bridge ? () => setDebugOpen((v) => !v) : undefined}
      />
      {bridge && debugOpen ? <SelfCheck bridge={bridge} onClose={() => setDebugOpen(false)} /> : null}
      {state.status === 'loading' && <BlankLoading hint={state.loadingHint} />}
      {state.status === 'error' && <BlankError error={state.error || '面板载入失败'} onRetry={() => void store.actions.init()} />}
      {state.status === 'empty' && <ProjectList store={store} />}
      {state.status === 'ready' && !state.activeKey && <ProjectList store={store} />}
      {state.status === 'ready' && state.activeKey && (
        <div className="ppt-workbench">
          {/* 左栏：缩略图条（默认展开，可收起，收起不渲染） */}
          {leftOpen ? (
            <div className="ppt-rail ppt-rail-left">
              <ThumbStrip
                store={store}
                headerAction={
                  <button
                    type="button"
                    className="ppt-iconbtn"
                    onClick={() => setLeftOpen(false)}
                    title="收起页列表"
                    aria-label="收起页列表"
                  >
                    <ChevronLeftGlyph />
                  </button>
                }
              />
            </div>
          ) : (
            <button
              type="button"
              className="ppt-rail-handle"
              onClick={() => setLeftOpen(true)}
              title="展开页列表"
              aria-label="展开页列表"
            >
              <span className="ppt-rail-handle-glyph">
                <ChevronRightGlyph size={13} />
              </span>
            </button>
          )}

          {/* 中栏：画布 + 意图条（选中元素或攒了意图时出现） */}
          <div className="ppt-center">
            <Stage store={store} />
            <IntentBar store={store} bridge={bridge ?? null} />
          </div>

          {/* 右栏：属性面板（选中元素才渲染；收起即完全消失，不留把手） */}
          {rightOpen ? (
            <div className="ppt-rail ppt-rail-right">
              <Inspector store={store} onCollapse={closeRight} />
            </div>
          ) : null}

          {/* 版本历史抽屉（覆盖在画布之上；预览只读，恢复走游标移动） */}
          {historyOpen ? (
            <HistoryDrawer
              store={store}
              onClose={() => setHistoryOpen(false)}
              initialRevision={initialHistoryRevision}
            />
          ) : null}
        </div>
      )}
      {state.status === 'ready' ? <StatusBar store={store} /> : null}
    </div>
  )
}
