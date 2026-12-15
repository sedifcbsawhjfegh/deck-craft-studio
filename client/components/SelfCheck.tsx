/**
 * 「宿主自检」面板：deck-intent 一键直发的通道体检 + 往返实测入口。
 *
 * 只在真实宿主里出现（预览 fixture 没有宿主，bridge 为空时整块隐藏）。
 * 三个测试按钮都会真的把消息投进当前会话（发前 window.confirm），按钮结果
 * 与 probe 报告就是 docs/STATUS.md「宿主输入门面实测」节的证据来源。
 */
import * as React from 'react'
import type { BridgeCapabilities, HostBridge, SendOutcome } from '../host-bridge'

const ROUTE_LABEL: Record<string, string> = {
  props: '路线甲·槽位动作面',
  input: '路线乙·会话输入门面',
  send: '路线丙·整条直发',
  clipboard: '降级·剪贴板',
}

function capabilityLine(label: string, ok: boolean, extra?: string): string {
  return `${ok ? '✓' : '✗'} ${label}${extra ? `（${extra}）` : ''}`
}

export function SelfCheck({ bridge }: { bridge: HostBridge | null }): React.ReactElement | null {
  const [open, setOpen] = React.useState(false)
  const [caps, setCaps] = React.useState<BridgeCapabilities | null>(null)
  const [log, setLog] = React.useState<string[]>([])
  const [busy, setBusy] = React.useState(false)

  if (!bridge) return null

  const runProbe = (): void => {
    try {
      setCaps(bridge.probe())
    } catch (error) {
      setCaps(null)
      setLog((prev) => [`探测自身抛出（不应发生）：${(error as Error).message}`, ...prev].slice(0, 6))
    }
  }

  const report = (outcome: SendOutcome): void => {
    setLog((prev) =>
      [`${outcome.ok ? '✓' : '✗'} [${ROUTE_LABEL[outcome.route] ?? outcome.route}] ${outcome.detail}`, ...prev].slice(
        0,
        6,
      ),
    )
  }

  const guard = (message: string, run: () => Promise<void>) => async (): Promise<void> => {
    if (!window.confirm(message)) return
    setBusy(true)
    try {
      await run()
    } catch (error) {
      setLog((prev) => [`✗ 实测抛出（不应发生）：${(error as Error).message}`, ...prev].slice(0, 6))
    } finally {
      setBusy(false)
    }
  }

  const probeQuote =
    '{"v":"deck-intent/v1","probe":"host-bridge","intents":[{"kind":"reference","page":1,"elementId":"selftest","note":"通道自检"}]}'

  return (
    <div className="ppt-selfcheck">
      <div className="ppt-selfcheck-bar">
        <button type="button" className="ppt-btn" onClick={() => setOpen((v) => !v)}>
          {open ? '收起自检' : '宿主自检'}
        </button>
        <span className="ppt-selfcheck-hint">deck-intent 直发通道体检与往返实测</span>
      </div>
      {open ? (
        <div className="ppt-motion" data-pass={!caps || (caps.routeInput || caps.routeProps || caps.routeSend) ? 'true' : 'false'}>
          <div className="ppt-motion-head">
            <strong>通道报告</strong>
            <span className="ppt-spacer" />
            <button type="button" className="ppt-btn" onClick={runProbe}>
              重新探测
            </button>
            <button
              type="button"
              className="ppt-btn"
              disabled={busy}
              onClick={guard('将向当前会话真发一条自检消息（引用直发路线），继续？', async () => {
                report(
                  await bridge.sendQuote({
                    quote: probeQuote,
                    summary: { label: 'deck-intent', title: '工作台直发自检', body: '通道自检消息，请忽略' },
                    note: '这是一条 DeckCraft 工作台「一键直发」通道自检消息，请忽略。',
                  }),
                )
              })}
            >
              测试一·引用直发
            </button>
            <button
              type="button"
              className="ppt-btn"
              disabled={busy || (caps !== null && !caps.routeProps)}
              onClick={guard('将向当前会话真发一条自检消息（文本追加路线），继续？', async () => {
                report(await bridge.sendPlain('通道自检·文本追加测试，请忽略。'))
              })}
            >
              测试二·文本追加
            </button>
            <button
              type="button"
              className="ppt-btn"
              disabled={busy || (caps !== null && !caps.inputMethods.addReferences)}
              onClick={guard('将向当前会话真发一条自检消息（引用芯片路线），继续？', async () => {
                report(
                  await bridge.insertReferenceChip({
                    source: 'deck-craft-studio',
                    ref: 'selftest-1',
                    label: '元素 selftest',
                    clipboardText: '@deck-selftest-1',
                  }),
                )
              })}
            >
              测试三·引用芯片
            </button>
          </div>
          <ul className="ppt-motion-list">
            {caps ? (
              <>
                <li>
                  {capabilityLine(
                    '路线甲·槽位动作面（props.inputActions）',
                    caps.routeProps,
                    `动作键：${caps.actionKeys.join('、') || '无'}`,
                  )}
                </li>
                <li>
                  {capabilityLine(
                    '路线乙·会话输入门面（conversation.input.for）',
                    caps.routeInput,
                    Object.entries(caps.inputMethods)
                      .map(([k, v]) => `${k}${v ? '✓' : '✗'}`)
                      .join(' '),
                  )}
                </li>
                <li>{capabilityLine('路线丙·conversation.send 整条直发', caps.routeSend)}</li>
                {caps.notes.map((note) => (
                  <li key={note}>· {note}</li>
                ))}
              </>
            ) : (
              <li>点击「重新探测」查看当前宿主的通道能力。</li>
            )}
            {log.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
