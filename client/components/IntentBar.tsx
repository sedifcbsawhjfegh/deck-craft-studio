/**
 * 意图条（deck-intent 第一层）：选中元素后出现在画布下方。
 *
 * 一行「想怎么改」输入框 + 「发给 AI」（选中元素 + 意图句一键直发）+ 「记一条」
 * （攒进意图列表）；列表可逐条删除、「全部发送」合成一条消息。发送走 host-bridge
 * 的降级链（槽位动作面 → 会话输入门面 → 整条直发 → 剪贴板+告警），结果如实进状态条。
 *
 * 预览 fixture 没有宿主（bridge=null）：条子照常显示可攒意图，发送按钮禁用并说明原因。
 */
import * as React from 'react'
import type { PptStore } from '../store'
import type { HostBridge, SendOutcome } from '../host-bridge'
import { intentLabel } from '../intent'
import { CloseGlyph } from '../icons'

const ROUTE_LABEL: Record<string, string> = {
  props: '槽位动作面',
  input: '会话输入门面',
  send: '整条直发',
  clipboard: '剪贴板',
}

export function IntentBar({ store, bridge }: { store: PptStore; bridge: HostBridge | null }) {
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [note, setNote] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const hasSelection = Boolean(state.selection?.ids.length)
  const intents = state.intents
  if (!hasSelection && !intents.length) return null

  const report = (outcome: SendOutcome, sentList: boolean) => {
    if (outcome.ok) {
      store.actions.toast(`已直发（${ROUTE_LABEL[outcome.route] ?? outcome.route}）`, 'info')
      setNote('')
      if (sentList) store.actions.clearIntents()
    } else {
      store.actions.toast(outcome.detail, 'error', { lingerMs: 10000 })
    }
  }

  const sendNow = async () => {
    if (busy) return
    const payload = store.actions.selectionQuote(note)
    if (!payload) {
      store.actions.toast('先在画布上点选一个元素', 'error')
      return
    }
    if (!bridge) {
      store.actions.toast('预览模式没有宿主直发通道', 'error')
      return
    }
    setBusy(true)
    try {
      report(await bridge.sendQuote({ ...payload, note: note.trim() || undefined }), false)
    } finally {
      setBusy(false)
    }
  }

  const sendAll = async () => {
    if (busy) return
    const payload = store.actions.intentQuote()
    if (!payload) return
    if (!bridge) {
      store.actions.toast('预览模式没有宿主直发通道', 'error')
      return
    }
    setBusy(true)
    try {
      report(await bridge.sendQuote({ ...payload, note: note.trim() || undefined }), true)
    } finally {
      setBusy(false)
    }
  }

  const selectedId = hasSelection ? state.selection!.ids[0] : null

  return (
    <div className="ppt-intentbar">
      <div className="ppt-intentbar-row">
        <span className="ppt-intentbar-target" title={selectedId ?? undefined}>
          {selectedId ? `选中：${selectedId}` : '未选中元素'}
        </span>
        <input
          className="ppt-intentbar-input"
          type="text"
          value={note}
          aria-label="意图句"
          placeholder="想怎么改？（可留空＝只发元素引用）"
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && hasSelection) void sendNow()
          }}
        />
        <button
          type="button"
          className="ppt-btn ppt-btn-primary"
          disabled={busy || !hasSelection || !bridge}
          title={bridge ? '把选中元素与意图句一键送进当前会话对话' : '预览模式没有宿主直发通道'}
          onClick={() => void sendNow()}
        >
          发给 AI
        </button>
        <button
          type="button"
          className="ppt-btn"
          disabled={!hasSelection}
          title="攒进意图列表，稍后一起发送"
          onClick={() => {
            if (store.actions.addIntent(note) !== null) setNote('')
          }}
        >
          记一条
        </button>
      </div>
      {intents.length ? (
        <div className="ppt-intentbar-row ppt-intentbar-list">
          {intents.map((entry) => (
            <span key={entry.id} className="ppt-intent-chip" title={entry.note || intentLabel(entry)}>
              <span className="ppt-intent-chip-text">
                {intentLabel(entry)}
              </span>
              <button
                type="button"
                className="ppt-intent-chip-x"
                aria-label="删除这条意图"
                title="删除这条意图"
                onClick={() => store.actions.removeIntent(entry.id)}
              >
                <CloseGlyph size={11} />
              </button>
            </span>
          ))}
          <span className="ppt-spacer" />
          <button
            type="button"
            className="ppt-btn ppt-btn-outline"
            disabled={busy || !bridge}
            title={bridge ? '把攒下的意图合成一条消息直发' : '预览模式没有宿主直发通道'}
            onClick={() => void sendAll()}
          >
            全部发送（{intents.length}）
          </button>
        </div>
      ) : null}
    </div>
  )
}
