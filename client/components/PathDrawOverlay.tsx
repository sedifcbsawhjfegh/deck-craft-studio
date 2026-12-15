/**
 * 画路线层（deck-intent 阶段 3）：盖在画布上的全画布透明 SVG，只在「画路线」模式下收指针事件。
 *
 * 坐标系：SVG 的 viewBox 与逻辑画布同尺寸（pt），随 .pptd-canvas 一起缩放——
 * <polyline points> 直接写 pt；指针的屏幕坐标用 getBoundingClientRect 换算回 pt。
 * 只产采样点（交给 Stage 调 store.actions.addMotionPathIntent），不写工程、不发请求。
 */
import * as React from 'react'

export interface PathDrawOverlayProps {
  /** deck 尺寸（pt）。 */
  size: [number, number]
  /** 画路线模式是否开着。 */
  active: boolean
  /** 当前页选中元素已记的路线（回显，来自 state.intents 派生）。 */
  recorded: Array<[number, number]> | null
  onCommit: (points: Array<[number, number]>) => void
  onCancel: () => void
}

/** 采样最小间距（pt）：小于它的移动不追加点，防采样点爆炸。 */
const MIN_SAMPLE_STEP_PT = 6

/** 指针事件 → 画布 pt 坐标（按实际渲染尺寸换算，clamp 到画布内）。 */
function toPt(e: React.PointerEvent<SVGSVGElement>, size: [number, number]): [number, number] | null {
  const rect = e.currentTarget.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const x = (e.clientX - rect.left) * (size[0] / rect.width)
  const y = (e.clientY - rect.top) * (size[1] / rect.height)
  return [Math.max(0, Math.min(size[0], x)), Math.max(0, Math.min(size[1], y))]
}

function pointsAttr(points: Array<[number, number]>): string {
  return points.map((p) => `${p[0]},${p[1]}`).join(' ')
}

export function PathDrawOverlay({ size, active, recorded, onCommit, onCancel }: PathDrawOverlayProps) {
  // 采样数组放 ref（不触发重渲染）；实时折线另存一份 state 供渲染。
  const pointsRef = React.useRef<Array<[number, number]>>([])
  const [live, setLive] = React.useState<Array<[number, number]>>([])
  const [w, h] = size

  // 退出画路线模式（过 Esc / 收笔 / 翻页）时清掉半截采样与实时折线。
  React.useEffect(() => {
    if (!active) {
      pointsRef.current = []
      setLive([])
    }
  }, [active])

  // Esc 退出：不产意图。
  React.useEffect(() => {
    if (!active) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, onCancel])

  const releaseCapture = (e: React.PointerEvent<SVGSVGElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* 指针已释放时忽略 */
    }
  }

  return (
    <>
      <svg
        className={`ppt-pathdraw${active ? ' ppt-pathdraw-active' : ''}`}
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          if (!active || e.button !== 0) return
          e.preventDefault()
          e.stopPropagation()
          const p = toPt(e, size)
          if (!p) return
          pointsRef.current = [p]
          setLive([p])
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            /* 不支持指针捕获时仍可在 SVG 上收到 move/up */
          }
        }}
        onPointerMove={(e) => {
          if (!active) return
          const pts = pointsRef.current
          if (!pts.length) return
          const p = toPt(e, size)
          if (!p) return
          const last = pts[pts.length - 1]
          if (Math.hypot(p[0] - last[0], p[1] - last[1]) < MIN_SAMPLE_STEP_PT) return
          pts.push(p)
          setLive(pts.slice())
        }}
        onPointerUp={(e) => {
          if (!active) return
          const pts = pointsRef.current
          if (!pts.length) return
          pointsRef.current = []
          setLive([])
          releaseCapture(e)
          onCommit(pts)
        }}
        onPointerCancel={(e) => {
          // 取消：清掉半截，不产意图。
          pointsRef.current = []
          setLive([])
          releaseCapture(e)
        }}
      >
        {recorded && recorded.length >= 2 ? (
          <>
            <polyline className="ppt-pathdraw-recorded" points={pointsAttr(recorded)} />
            <circle className="ppt-pathdraw-dot" cx={recorded[0][0]} cy={recorded[0][1]} r={5} />
            <circle className="ppt-pathdraw-dot" cx={recorded[recorded.length - 1][0]} cy={recorded[recorded.length - 1][1]} r={5} />
          </>
        ) : null}
        {active && live.length >= 2 ? (
          <polyline className="ppt-pathdraw-live" points={pointsAttr(live)} />
        ) : null}
      </svg>
      {active ? <div className="ppt-pathdraw-hint">按住拖出路线，松手记意图，Esc 取消</div> : null}
    </>
  )
}