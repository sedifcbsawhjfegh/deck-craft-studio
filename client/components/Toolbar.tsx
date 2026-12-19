/**
 * Toolbar：顶栏（图标钮 + 一个主按钮）＋ 冲突 / 外部修改 / 错误横幅 ＋ 质检 / 动效结果面板。
 *
 * 顶栏对齐原生右侧栏面板的头部：38px 一行、0.5px 发丝分隔、次级墨色的 28px 图标钮，
 * 只留「导出」一个实心主按钮——窄栏里不再被六个文字按钮挤爆。
 *
 * 「导出 .pptx」：POST /export 一次走完整 build → pptx，由宿主落到工程目录 `export/` 下，
 * 面板只把落点报给用户（桌面外壳的下载没有可回读的落点，不做浏览器下载）。
 * `stage` 这一杆成功才会刷 banner；409 冲突时不再让用户乱点导出按钮（先消化横幅）。
 */
import * as React from 'react'
import type { PptStore } from '../store'
import {
  CheckGlyph,
  CloseGlyph,
  ExportGlyph,
  HistoryGlyph,
  MotionGlyph,
  PulseGlyph,
  RedoGlyph,
  UndoGlyph,
} from '../icons'

/** 严重度 → 状态点颜色：阻断红、警告黄、其余品牌蓝。 */
function severityKind(severity: string): 'err' | 'warn' | 'accent' {
  if (severity.includes('block')) return 'err'
  if (severity.includes('warn')) return 'warn'
  return 'accent'
}

export function Toolbar({
  store,
  historyOpen,
  onShowHistory,
  debugOpen,
  onToggleDebug,
}: {
  store: PptStore
  historyOpen?: boolean
  onShowHistory?: () => void
  /** 诊断面板（宿主自检）开合；宿主在时才给这个入口。 */
  debugOpen?: boolean
  onToggleDebug?: () => void
}) {
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
  const disabled = !state.activeKey || state.saving
  const inConflict = Boolean(state.conflict || state.externalChange)
  const title = (state.deck as { title?: string } | null)?.title ?? state.activeKey ?? ''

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
      <div className="ppt-head">
        {state.activeKey ? (
          <div className="ppt-head-title">
            <span className="ppt-head-name" title={title}>
              {title}
            </span>
          </div>
        ) : null}
        {state.activeKey ? (
          <div className="ppt-head-meta">
            <span className="ppt-tag">
              {state.deckPages.length ? `${state.deckPages.length} 页 · ` : ''}r{state.lastSeenRevision}
            </span>
            {state.draft?.ops.length ? (
              <span className="ppt-tag" data-tone="accent">
                草稿 {state.draft.ops.length}
              </span>
            ) : null}
          </div>
        ) : null}
        <span className="ppt-spacer" />
        <div className="ppt-head-tools">
          <button
            type="button"
            className="ppt-iconbtn"
            disabled={disabled || !state.canUndo}
            onClick={() => void store.actions.undo()}
            title="撤销上一步修改"
            aria-label="撤销"
          >
            <UndoGlyph />
          </button>
          <button
            type="button"
            className="ppt-iconbtn"
            disabled={disabled || !state.canRedo}
            onClick={() => void store.actions.redo()}
            title="重做"
            aria-label="重做"
          >
            <RedoGlyph />
          </button>
          <button
            type="button"
            className="ppt-iconbtn"
            data-on={historyOpen ? 'true' : 'false'}
            disabled={disabled}
            onClick={() => onShowHistory?.()}
            title="版本历史：预览并恢复到任意历史版本"
            aria-label="版本历史"
            aria-pressed={Boolean(historyOpen)}
          >
            <HistoryGlyph />
          </button>
          <button
            type="button"
            className="ppt-iconbtn"
            disabled={disabled || inConflict}
            onClick={() => void store.actions.runCheck()}
            title="质检：先保存草稿，再跑全页规则质检；结果显示在下方，不会自动消失"
            aria-label="质检"
          >
            <CheckGlyph />
          </button>
          <button
            type="button"
            className="ppt-iconbtn"
            disabled={disabled || inConflict}
            onClick={() => void store.actions.runMotionAudit()}
            title="动效审计：只读检查相邻页共享元素、Morph byObject 与重复进场；不改工程、不渲染"
            aria-label="动效审计"
          >
            <MotionGlyph />
          </button>
          {onToggleDebug ? (
            <button
              type="button"
              className="ppt-iconbtn"
              data-on={debugOpen ? 'true' : 'false'}
              onClick={() => onToggleDebug()}
              title="诊断：deck-intent 直发通道体检与往返实测"
              aria-label="诊断"
              aria-pressed={Boolean(debugOpen)}
            >
              <PulseGlyph />
            </button>
          ) : null}
        </div>
        <button
          type="button"
          className="ppt-btn ppt-btn-primary"
          disabled={disabled || inConflict}
          onClick={() => void onExport()}
          title="导出 .pptx 到工程目录的 export/ 下"
        >
          <ExportGlyph />
          导出
        </button>
      </div>

      {state.conflict ? (
        <div className="ppt-banner" data-kind="error">
          <span className="ppt-dot" data-kind="err" />
          <span className="ppt-banner-text">
            和服务端冲突了
            {typeof state.conflict.revision === 'number' ? `（服务端已改到 rev ${state.conflict.revision}）` : ''}。
            可先复制草稿留存；采用服务端版本会丢弃本地草稿。
          </span>
          <span className="ppt-banner-actions">
            <button type="button" className="ppt-btn" onClick={() => void copyDraft()}>
              复制草稿
            </button>
            <button
              type="button"
              className="ppt-btn ppt-btn-primary"
              onClick={() => discardWithConfirm('采用服务端版本并丢弃本地草稿？', () => store.actions.resolveConflictTheirs())}
            >
              采用服务端版本
            </button>
          </span>
        </div>
      ) : null}

      {state.externalChange ? (
        <div className="ppt-banner" data-kind="warn">
          <span className="ppt-dot" data-kind="warn" />
          <span className="ppt-banner-text">
            {state.externalChange.closed
              ? '工程已在外部关闭。本地草稿仍保留，可先复制。'
              : `外部已修改（rev ${state.externalChange.revision}）。可先复制草稿留存。`}
          </span>
          <span className="ppt-banner-actions">
            <button type="button" className="ppt-btn" onClick={() => void copyDraft()}>
              复制草稿
            </button>
            {state.externalChange.closed ? (
              <button
                type="button"
                className="ppt-btn"
                onClick={() => discardWithConfirm('关闭本地视图并丢弃草稿？', async () => store.actions.closeLocal())}
              >
                关闭本地视图
              </button>
            ) : (
              <button
                type="button"
                className="ppt-btn"
                onClick={() => discardWithConfirm('拉取服务端版本并丢弃本地草稿？', () => store.actions.acceptExternal())}
              >
                拉取服务端版本
              </button>
            )}
          </span>
        </div>
      ) : null}

      {state.qa ? (
        <div className="ppt-sheet" data-pass={state.qa.pass ? 'true' : 'false'}>
          <div className="ppt-sheet-head">
            <span className="ppt-dot" data-kind={state.qa.pass ? 'ok' : 'err'} />
            <span className="ppt-sheet-title">{state.qa.pass ? '质检通过' : '质检未通过'}</span>
            <span className="ppt-sheet-meta">{state.qa.issues.length} 条提示</span>
            <span className="ppt-spacer" />
            <button
              type="button"
              className="ppt-iconbtn"
              onClick={() => store.actions.clearQa()}
              title="关闭质检结果"
              aria-label="关闭质检结果"
            >
              <CloseGlyph />
            </button>
          </div>
          {state.qa.issues.length ? (
            <ul className="ppt-sheet-list">
              {state.qa.issues.map((issue, index) => (
                <li key={`${issue.page}-${issue.category}-${index}`} className="ppt-sheet-item" data-severity={issue.severity}>
                  <span className="ppt-dot" data-kind={severityKind(issue.severity)} />
                  <span className="ppt-sheet-item-body">
                    <span className="ppt-sheet-item-title">
                      第 {issue.page} 页 · {issue.category}
                    </span>
                    <span className="ppt-sheet-item-desc">{issue.description}</span>
                    {issue.suggestion ? <span className="ppt-sheet-item-sug">{issue.suggestion}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {state.motion ? (
        <div className="ppt-sheet" data-pass={state.motion.pass ? 'true' : 'false'}>
          <div className="ppt-sheet-head">
            <span className="ppt-dot" data-kind={state.motion.pass ? 'ok' : 'err'} />
            <span className="ppt-sheet-title">{state.motion.pass ? '动效审计通过' : '动效审计未通过'}</span>
            <span className="ppt-sheet-meta">
              {state.motion.summary.sharedElementPairs}/{state.motion.summary.adjacentPairs} 对相邻页有共享元素 ·{' '}
              {state.motion.summary.duplicateEntrances} 处重复进场
            </span>
            <span className="ppt-spacer" />
            <button
              type="button"
              className="ppt-iconbtn"
              onClick={() => store.actions.clearMotion()}
              title="关闭动效审计结果"
              aria-label="关闭动效审计结果"
            >
              <CloseGlyph />
            </button>
          </div>
          {state.motion.issues.length ? (
            <ul className="ppt-sheet-list">
              {state.motion.issues.map((issue, index) => (
                <li key={`${issue.page}-${issue.category}-${index}`} className="ppt-sheet-item" data-severity={issue.severity}>
                  <span className="ppt-dot" data-kind={severityKind(issue.severity)} />
                  <span className="ppt-sheet-item-body">
                    <span className="ppt-sheet-item-title">
                      {issue.page ? `第 ${issue.page} 页 · ` : ''}
                      {issue.category}
                    </span>
                    <span className="ppt-sheet-item-desc">{issue.description}</span>
                    {issue.suggestion ? <span className="ppt-sheet-item-sug">{issue.suggestion}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {state.motion.limitations.length ? <p className="ppt-sheet-note">{state.motion.limitations[0]}</p> : null}
        </div>
      ) : null}

      {state.error && state.status === 'ready' ? (
        <div className="ppt-banner" data-kind="error">
          <span className="ppt-dot" data-kind="err" />
          <span className="ppt-banner-text">{state.error}</span>
        </div>
      ) : null}
    </>
  )
}
