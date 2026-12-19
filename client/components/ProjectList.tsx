/**
 * ProjectList：本会话已登记工程的卡片列表 + 「导入 .pptx 提示」。
 *
 * 面板还没有合适的「导入」入口——导入是模型调 ppt_import 的活，
 * 这里做的是**清空态** + 选择已有工程（切换走 store.actions.openProject）。
 * 每行卡片只有两栏：工程目录（标题）与 `key <key>`（副标；/state 的 ProjectEntry 只回
 * {key, dir}，没有页数与 revision 可展示），点击即切工程。
 */
import * as React from 'react'
import type { PptStore } from '../store'
import { PptMark, ImportGlyph } from '../icons'

const START_PROMPT = '请用 DeckCraft Studio 做一份演示：先确认受众与目标，再设计视觉系统和连续场景，创建 PPTD 工程，渲染、质检并导出可编辑 PPTX。'

export function ProjectList({ store }: { store: PptStore }) {
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(START_PROMPT)
      store.actions.toast('提示词已复制，粘贴到对话即可开始', 'info')
    } catch {
      store.actions.toast('复制失败：请直接输入「用 DeckCraft 做一份演示」', 'error', { lingerMs: 30000 })
    }
  }

  if (!state.projects.length) {
    return (
      <div className="ppt-blank">
        <div className="ppt-blank-card">
          <div className="ppt-brand">
            <PptMark size={24} />
            <span>DeckCraft</span>
          </div>
          <p className="ppt-blank-title">还没有演示文稿工程</p>
          <p className="ppt-blank-desc">
            在对话里说「用 DeckCraft 做一份演示」；已有 PPTX 让模型先 <strong>ppt_import</strong>，已有工程用{' '}
            <strong>ppt_open</strong>。
          </p>
          <div className="ppt-actions-row">
            <button type="button" className="ppt-btn ppt-btn-primary" onClick={() => void copyPrompt()}>
              复制开始提示词
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="ppt-blank">
      <div className="ppt-blank-card">
        <div className="ppt-brand">
          <PptMark size={24} />
          <span>DeckCraft</span>
        </div>
        <p className="ppt-blank-desc">点一份继续编辑；或者让模型 <strong>ppt_open</strong>。</p>
        <div className="ppt-projlist" role="list">
          {state.projects.map((proj) => {
            const active = proj.key === state.activeKey
            return (
              <button
                key={proj.key}
                type="button"
                className="ppt-projrow"
                data-active={active ? 'true' : 'false'}
                onClick={() => void store.actions.openProject(proj.key)}
                aria-pressed={active}
              >
                <span className="ppt-projrow-title">
                  <PptMark size={14} />
                  {proj.dir}
                </span>
                <span className="ppt-projrow-meta">key {proj.key}</span>
              </button>
            )
          })}
        </div>
        <p className="ppt-blank-desc">
          <ImportGlyph size={13} style={{ verticalAlign: -2 }} /> 导入 .pptx → 走模型工具（ppt_import / ppt_open）
        </p>
      </div>
    </div>
  )
}
