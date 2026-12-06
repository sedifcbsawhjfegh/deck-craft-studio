/**
 * Toolbar：顶栏（撤销 / 重做 / 导出 / 刷新）＋冲突 / 外部修改 / 保存态横幅。
 *
 * 「导出 .pptx」：POST /export 一次走完整 build → pptx，由宿主落到工程目录 `export/` 下，
 * 面板只把落点报给用户（桌面外壳的下载没有可回读的落点，不做浏览器下载）。
 * `stage` 这一杆成功才会刷 banner；409 冲突时不再让用户乱点导出按钮（先消化横幅）。
 */
import * as React from 'react'
import type { PptStore } from '../store'
import { ExportGlyph, HistoryGlyph, RedoGlyph, UndoGlyph } from '../icons'

export function Toolbar({
  store,
  historyOpen,
  onShowHistory,
}: {
  store: PptStore
  historyOpen?: boolean
  onShowHistory?: () => void
}) {
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
  const disabled = !state.activeKey || state.saving
  const inConflict = Boolean(state.conflict || state.externalChange)

  const onExport = async () => {
    await store.actions.exportDeck()
  }

  const copyDraft = async () => {
    const json = store.actions.draftJson()
    if (!json) return
    try {
      await navigator.clipboard.writeText(json)
      store.actions.toast('草稿 JSON 已复制，可先留存再处理冲突', 'info')
    } catch {
      store.actions.toast('复制失败：浏览器未授权剪贴板；草稿仍保留在本地', 'error', { lingerMs: 30000 })
    }
  }

  const discardWithConfirm = (message: string, action: () => Promise<unknown>) => {
    if (window.confirm(`${message}\n\n建议先点「复制草稿」留存。确定继续？`)) void action()
  }

  return (
    <>
      <div className="ppt-toolbar">
        {state.activeKey ? (
          <span className="ppt-toolbar-project">
            <strong>{(state.deck as { title?: string } | null)?.title ?? state.activeKey}</strong>
            {state.deckPages.length ? <span className="ppt-toolbar-meta">{state.deckPages.length} 页</span> : null}
            <span className="ppt-toolbar-meta">第 {state.lastSeenRevision} 版</span>
            {state.draft?.ops.length ? <span className="ppt-toolbar-meta">草稿 {state.draft.ops.length}</span> : null}
          </span>
        ) : null}
        <span className="ppt-spacer" />
        <button
          type="button"
          className="ppt-btn"
          disabled={disabled || inConflict}
          onClick={() => void store.actions.runCheck()}
          title="先保存草稿，再跑全页规则质检；结果显示在下方，不会自动消失"
        >
          质检
        </button>
        <button
          type="button"
          className="ppt-btn"
          disabled={disabled || inConflict}
          onClick={() => void store.actions.runMotionAudit()}
          title="只读检查相邻页共享元素、Morph byObject 与重复进场；不改工程、不渲染"
        >
          动效
        </button>
        <button
          type="button"
          className={`ppt-btn${historyOpen ? ' ppt-btn-on' : ''}`}
          disabled={disabled}
          onClick={() => onShowHistory?.()}
          title="版本历史：预览并恢复到任意历史版本"
        >
          <HistoryGlyph size={13} /> 历史
        </button>
        <button
          type="button"
          className="ppt-btn"
          disabled={disabled || !state.canUndo}
          onClick={() => void store.actions.undo()}
          title="撤销上一步修改"
        >
          <UndoGlyph size={13} /> 撤销
        </button>
        <button
          type="button"
          className="ppt-btn"
          disabled={disabled || !state.canRedo}
          onClick={() => void store.actions.redo()}
        >
          <RedoGlyph size={13} /> 重做
        </button>
        <button
          type="button"
          className="ppt-btn"
          disabled={disabled || inConflict}
          onClick={() => void onExport()}
          title="导出 .pptx 到工程目录的 export/ 下"
        >
          <ExportGlyph size={13} /> 导出 .pptx
        </button>
      </div>
      {state.conflict ? (
        <div className="ppt-banner" data-kind="error">
          和服务端冲突了
          {typeof state.conflict.revision === 'number' ? `（服务端已改到 rev ${state.conflict.revision}）` : ''}。
          可先复制草稿留存；采用服务端版本会丢弃本地草稿。
          <button type="button" className="ppt-btn" onClick={() => void copyDraft()}>复制草稿</button>
          <button type="button" className="ppt-btn ppt-btn-primary" onClick={() => discardWithConfirm('采用服务端版本并丢弃本地草稿？', () => store.actions.resolveConflictTheirs())}>
            采用服务端版本
          </button>
        </div>
      ) : null}
      {state.externalChange ? (
        <div className="ppt-banner">
          {state.externalChange.closed
            ? '工程已在外部关闭。本地草稿仍保留，可先复制。'
            : `外部已修改（rev ${state.externalChange.revision}）。可先复制草稿留存。`}
          <button type="button" className="ppt-btn" onClick={() => void copyDraft()}>复制草稿</button>
          {state.externalChange.closed ? (
            <button type="button" className="ppt-btn" onClick={() => discardWithConfirm('关闭本地视图并丢弃草稿？', async () => store.actions.closeLocal())}>
              关闭本地视图
            </button>
          ) : (
            <button type="button" className="ppt-btn" onClick={() => discardWithConfirm('拉取服务端版本并丢弃本地草稿？', () => store.actions.acceptExternal())}>
              拉取服务端版本
            </button>
          )}
        </div>
      ) : null}
      {state.qa ? (
        <div className="ppt-qa" data-pass={state.qa.pass ? 'true' : 'false'}>
          <div className="ppt-qa-head">
            <strong>{state.qa.pass ? '质检通过' : '质检未通过'}</strong>
            <span>{state.qa.issues.length} 条提示</span>
            <span className="ppt-spacer" />
            <button type="button" className="ppt-btn" onClick={() => store.actions.clearQa()}>关闭</button>
          </div>
          {state.qa.issues.length ? (
            <ul className="ppt-qa-list">
              {state.qa.issues.map((issue, index) => (
                <li key={`${issue.page}-${issue.category}-${index}`} data-severity={issue.severity}>
                  <strong>第 {issue.page} 页 · {issue.category}</strong>
                  <span>{issue.description}</span>
                  {issue.suggestion ? <em>{issue.suggestion}</em> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {state.motion ? (
        <div className="ppt-motion" data-pass={state.motion.pass ? 'true' : 'false'}>
          <div className="ppt-motion-head">
            <strong>{state.motion.pass ? '动效审计通过' : '动效审计未通过'}</strong>
            <span>
              {state.motion.summary.sharedElementPairs}/{state.motion.summary.adjacentPairs} 对相邻页有共享元素
            </span>
            <span>{state.motion.summary.duplicateEntrances} 处重复进场</span>
            <span className="ppt-spacer" />
            <button type="button" className="ppt-btn" onClick={() => store.actions.clearMotion()}>关闭</button>
          </div>
          {state.motion.issues.length ? (
            <ul className="ppt-motion-list">
              {state.motion.issues.map((issue, index) => (
                <li key={`${issue.page}-${issue.category}-${index}`} data-severity={issue.severity}>
                  <strong>{issue.page ? `第 ${issue.page} 页 · ` : ''}{issue.category}</strong>
                  <span>{issue.description}</span>
                  {issue.suggestion ? <em>{issue.suggestion}</em> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {state.motion.limitations.length ? (
            <p className="ppt-motion-note">{state.motion.limitations[0]}</p>
          ) : null}
        </div>
      ) : null}
      {state.error && state.status === 'ready' ? (
        <div className="ppt-banner" data-kind="error">
          {state.error}
        </div>
      ) : null}
      {state.toast?.kind === 'error' && !state.qa ? (
        <div className="ppt-banner ppt-banner-detail" data-kind="error">
          <span>{state.toast.text}</span>
          <button type="button" className="ppt-btn" onClick={() => store.actions.dismissToast()}>关闭</button>
        </div>
      ) : null}
    </>
  )
}
