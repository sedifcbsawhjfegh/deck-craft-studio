/**
 * Stage：画布——PptdView 把页 AST 直接渲染成 DOM，ElementOverlay 盖透明选择框。
 *
 * 底图与选择层共用同源 DOM 和逻辑坐标系：打开即渲染，矢量缩放保持清晰，
 * 选择框不会因独立光栅化链路产生坐标偏差。
 *
 * 坐标系：deck.size（pt）为逻辑坐标。ElementOverlay 作为 PptdView 的 overlay 传进
 * 逻辑画布内部，随整体 scale 缩放——所以 overlay 里的元素直接用 pt 坐标即可对齐。
 *
 * 交互：
 *   - 单击覆盖层元素 → store.actions.setSelection([elementId])（同时触发右栏展开）。
 *   - 双击文本元素 → 就地编辑（TextEditor 顶在该元素位置）。
 *   - 点画布空白 → 取消选择（右栏随之收起）。
 */
import * as React from 'react'
import type { PptStore } from '../store'
import { PptdView, type PptdElement, type PptdPage } from './PptdView'
import { TextEditor } from './TextEditor'
import { PathDrawOverlay } from './PathDrawOverlay'
import { deckTheme } from '../render/resolve'
import { screenDeltaToPt } from '../intent'

export function Stage({ store }: { store: PptStore }) {
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [editing, setEditing] = React.useState<string | null>(null)
  // 画路线模式（deck-intent 阶段 3）：开着时盖一层透明 SVG 收指针；pathTarget 记着给哪个元素画线。
  const [pathMode, setPathMode] = React.useState(false)
  const [pathTarget, setPathTarget] = React.useState<string | null>(null)

  // Stage 挂载或翻页时主动拉页 AST；确保 PptdView 与 ElementOverlay 有几何可用
  React.useEffect(() => {
    if (state.activeKey) void store.actions.ensurePageLoaded()
  }, [state.activeKey, state.currentPage, store])

  // 在翻页或切工程时退出编辑态与画路线模式
  React.useEffect(() => {
    setEditing(null)
    setPathMode(false)
    setPathTarget(null)
  }, [state.activeKey, state.currentPage])

  if (!state.activeKey) return <div className="ppt-stage ppt-stage-empty" />

  const size = (state.deck?.size ?? [960, 540]) as [number, number]
  const theme = deckTheme(state.deck)
  const page = (state.currentPageData ?? null) as PptdPage | null
  const elements = Array.isArray(page?.elements) ? (page!.elements as PptdElement[]) : []
  // 选中元素在当前页已记的路线：从 state.intents 派生（删芯片时回显自动消失）。
  const selectedId = state.selection?.ids[0] ?? null
  const recordedPath = selectedId
    ? (state.intents.find(
        (i) => i.kind === 'motion-path' && i.page === state.currentPage + 1 && i.elementId === selectedId,
      )?.points ?? null)
    : null

  return (
    <div className="ppt-stage" data-page={state.currentPage + 1}>
      <PptdView
        page={page}
        size={size}
        theme={theme}
        resolveMedia={(src) => store.actions.mediaUrl(src)}
        className="ppt-stage-pptd"
        overlay={
          <>
            <ElementOverlay
              elements={elements}
              selection={state.selection}
              dragDisabled={editing !== null || pathMode}
              onSelect={(ids) => store.actions.setSelection(ids)}
              onEnterEdit={(elementId) => setEditing(elementId)}
              onIntent={(elementId) => store.actions.addIntent(undefined, elementId)}
              onMoveIntent={(elementId, to) => store.actions.addMoveIntent(elementId, to)}
              onDrawPath={(elementId) => {
                setPathTarget(elementId)
                setPathMode(true)
                store.actions.setSelection([elementId])
              }}
            />
            <PathDrawOverlay
              size={size}
              active={pathMode}
              recorded={recordedPath}
              onCommit={(points) => {
                setPathMode(false)
                const target = pathTarget
                setPathTarget(null)
                if (!target) return
                const entryId = store.actions.addMotionPathIntent(target, points)
                if (entryId === null) store.actions.toast('路线太短或元素不在当前页，没记这条意图', 'error')
                else store.actions.toast('已记一条运动路线意图', 'info')
              }}
              onCancel={() => {
                setPathMode(false)
                setPathTarget(null)
              }}
            />
            {editing ? <TextEditor store={store} elementId={editing} onDone={() => setEditing(null)} /> : null}
          </>
        }
      />
    </div>
  )
}

/** 拖拽起判阈值（屏幕像素）：小于它的松手仍按单击选中处理。 */
const DRAG_THRESHOLD_PX = 3

/** 从元素向上找带 scale 的 .pptd-canvas，解析 2D 变换矩阵的 a 分量；失败兜底 1。 */
function parseCanvasScale(target: HTMLElement): number {
  const canvas = target.closest('.pptd-canvas') as HTMLElement | null
  if (!canvas) return 1
  const transform = getComputedStyle(canvas).transform
  if (!transform || transform === 'none') return 1
  const match = transform.match(/matrix\(([^)]+)\)/)
  if (!match) return 1
  const a = Number.parseFloat(match[1].split(',')[0] ?? '')
  return Number.isFinite(a) && a > 0 ? a : 1
}

interface DragSession {
  id: string
  pointerId: number
  startClientX: number
  startClientY: number
  origX: number
  origY: number
  w: number
  h: number
  scale: number
  active: boolean
}

/**
 * 透明选择框：每元素一个绝对定位 div，单击 setSelection([id])、双击 onEnterEdit。
 * 选中元素可按住拖拽：拖动中只改本地 transform 画 ghost（**不写工程、不发请求**），
 * 松手把目标 bounds 作为 move 意图交给 onMoveIntent；未过阈值仍算单击。
 * 坐标与 PptdView 逻辑画布同系（pt），随整体 scale——指针位移要除回缩放比。
 */
function ElementOverlay({
  elements,
  selection,
  dragDisabled,
  onSelect,
  onEnterEdit,
  onIntent,
  onMoveIntent,
  onDrawPath,
}: {
  elements: PptdElement[]
  selection: { page: number; ids: string[] } | null
  dragDisabled: boolean
  onSelect: (ids: string[]) => void
  onEnterEdit: (elementId: string) => void
  onIntent: (elementId: string) => void
  onMoveIntent: (elementId: string, to: [number, number, number, number]) => void
  onDrawPath: (elementId: string) => void
}) {
  const selectedId = selection && selection.ids.length ? selection.ids[0] : null
  // 拖拽过程不需要 React 重渲染，全部走 ref + 直接 DOM transform。
  const dragRef = React.useRef<DragSession | null>(null)
  // 拖拽松手后浏览器会补发一次 click；用它吞掉，避免误触发选中逻辑。
  const suppressClickIdRef = React.useRef<string | null>(null)

  const endDrag = (e: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    if (commit && drag.active) {
      const dx = screenDeltaToPt(e.clientX - drag.startClientX, drag.scale)
      const dy = screenDeltaToPt(e.clientY - drag.startClientY, drag.scale)
      // 先清 ghost 再通知上层（上层会 patch 触发重渲染）。
      e.currentTarget.style.transform = ''
      suppressClickIdRef.current = drag.id
      onMoveIntent(drag.id, [drag.origX + dx, drag.origY + dy, drag.w, drag.h])
    } else if (drag.active) {
      e.currentTarget.style.transform = ''
    }
    dragRef.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* 指针已释放时忽略 */
    }
  }

  return (
    // 容器接收「点空白」→ 取消选择；元素框自己 stopPropagation，不会误触取消。
    // 容器要 pointer-events:auto 才收得到空白点击（样式里 overlay 默认 none，这里覆盖）。
    <div
      className="ppt-overlay ppt-overlay-active"
      aria-hidden={false}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSelect([])
      }}
    >
      {elements.map((el) => {
        const id = el.elementId
        const bounds = el.bounds
        if (!id || !bounds || bounds.length !== 4) return null
        const [x, y, w, h] = bounds
        const isSel = selectedId === id
        const isText = el.elementType === 'text'
        const draggable = isSel && !dragDisabled
        return (
          <div
            key={id}
            role="button"
            tabIndex={0}
            aria-pressed={isSel}
            data-element-id={id}
            data-element-type={el.elementType || ''}
            className={`ppt-element${isSel ? ' ppt-element-on' : ''}${isText ? ' ppt-element-text' : ''}${draggable ? ' ppt-element-draggable' : ''}`}
            style={{ left: x, top: y, width: w, height: h, touchAction: draggable ? 'none' : undefined }}
            onClick={(e) => {
              e.stopPropagation()
              if (suppressClickIdRef.current === id) {
                suppressClickIdRef.current = null
                return
              }
              onSelect([id])
            }}
            onDoubleClick={(e) => {
              e.stopPropagation()
              if (isText) onEnterEdit(id)
            }}
            onPointerDown={(e) => {
              if (!draggable || e.button !== 0) return
              e.preventDefault()
              e.stopPropagation()
              dragRef.current = {
                id,
                pointerId: e.pointerId,
                startClientX: e.clientX,
                startClientY: e.clientY,
                origX: x,
                origY: y,
                w,
                h,
                scale: parseCanvasScale(e.currentTarget),
                active: false,
              }
              try {
                e.currentTarget.setPointerCapture(e.pointerId)
              } catch {
                /* 不支持指针捕获时仍可在元素上收到 move/up */
              }
            }}
            onPointerMove={(e) => {
              const drag = dragRef.current
              if (!drag || drag.id !== id || drag.pointerId !== e.pointerId) return
              const dxScreen = e.clientX - drag.startClientX
              const dyScreen = e.clientY - drag.startClientY
              if (!drag.active) {
                if (Math.hypot(dxScreen, dyScreen) < DRAG_THRESHOLD_PX) return
                drag.active = true
              }
              const dx = screenDeltaToPt(dxScreen, drag.scale)
              const dy = screenDeltaToPt(dyScreen, drag.scale)
              e.currentTarget.style.transform = `translate(${dx}px, ${dy}px)`
            }}
            onPointerUp={(e) => endDrag(e, true)}
            onPointerCancel={(e) => endDrag(e, false)}
            aria-label={elementLabel(el)}
            title={isText ? '双击、Enter 或 F2 改字；选中后可拖动记移动意图' : isSel ? '拖动以记录移动意图（不会直接改工程）' : undefined}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'F2') {
                e.preventDefault()
                onSelect([id])
                if (isText) onEnterEdit(id)
              } else if (e.key === ' ') {
                e.preventDefault()
                onSelect([id])
              }
            }}
          >
            {isSel ? (
              <>
                <button
                  type="button"
                  className="ppt-element-intent"
                  title="把这个元素记成一条修改意图（执行交给 AI）"
                  onClick={(e) => {
                    e.stopPropagation()
                    onIntent(id)
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                >
                  记意图
                </button>
                <button
                  type="button"
                  className="ppt-element-intent ppt-element-path"
                  title="手画一条运动路线，记成意图（执行交给 AI）"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDrawPath(id)
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                >
                  画路线
                </button>
              </>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

const TYPE_NAMES: Record<string, string> = {
  text: '文本',
  shape: '形状',
  line: '线条',
  image: '图片',
  icon: '图标',
  table: '表格',
  chart: '图表',
}

/** 元素框的可访问名：类型 + 文字前 20 字（无文字时用元素 ID）。 */
export function elementLabel(el: { elementType?: string; elementId?: string; content?: unknown }): string {
  const kind = TYPE_NAMES[el.elementType ?? ''] ?? '元素'
  const raw = (el.content as { text?: unknown } | undefined)?.text
  const text = typeof raw === 'string' ? raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : ''
  if (text) return `${kind}：${text.length > 20 ? `${text.slice(0, 20)}…` : text}`
  return `${kind} ${el.elementId ?? ''}`.trim()
}