/**
 * SVG path → DrawingML custom geometry.
 *
 * Extracted from the engine so the icon pack and any other vector source
 * (formula rendering, custGeom crop shapes) share one parser. Coordinates are
 * amplified by PATH_SCALE because DrawingML path points are integers; the
 * path's own `w`/`h` carry the same amplification so the aspect ratio is
 * preserved.
 */
import type { CustomGeometryInput, GeomCommand } from '@office-kit/pptx'

export const PATH_SCALE = 1000

export type CubicSegment = [number, number, number, number, number, number]

/**
 * SVG elliptical arc (endpoint parameterization, SVG 1.1 Appendix F.6) →
 * cubic Bézier segments of at most 90° each. Out-of-range radii are scaled up
 * per F.6.6; a zero radius degenerates to a straight line.
 */
export function arcToCubics(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  rotationDeg: number,
  large: boolean,
  sweep: boolean,
  x2: number,
  y2: number
): CubicSegment[] {
  if (x1 === x2 && y1 === y2) return []
  let rx = Math.abs(rxIn)
  let ry = Math.abs(ryIn)
  if (rx === 0 || ry === 0) return [[x1, y1, x2, y2, x2, y2]]
  const phi = (rotationDeg * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const x1p = cos * dx + sin * dy
  const y1p = -sin * dx + cos * dy
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
  if (lambda > 1) {
    const s = Math.sqrt(lambda)
    rx *= s
    ry *= s
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
  const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den))
  const cxp = (coef * rx * y1p) / ry
  const cyp = (-coef * ry * x1p) / rx
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
    return a
  }
  const theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
  let delta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
  if (!sweep && delta > 0) delta -= 2 * Math.PI
  if (sweep && delta < 0) delta += 2 * Math.PI
  const count = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9))
  const step = delta / count
  const k = (4 / 3) * Math.tan(step / 4)
  const point = (t: number) => ({
    x: cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
    y: cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos
  })
  const deriv = (t: number) => ({
    x: -rx * Math.sin(t) * cos - ry * Math.cos(t) * sin,
    y: -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos
  })
  const out: CubicSegment[] = []
  for (let n = 0; n < count; n++) {
    const a = theta1 + n * step
    const b = a + step
    const pa = point(a)
    const pb = n === count - 1 ? { x: x2, y: y2 } : point(b)
    const da = deriv(a)
    const db = deriv(b)
    out.push([pa.x + k * da.x, pa.y + k * da.y, pb.x - k * db.x, pb.y - k * db.y, pb.x, pb.y])
  }
  return out
}

/**
 * Parse one SVG path (`M L H V C S Q A Z`, absolute and relative) into a
 * single DrawingML path. Every subpath shares one <a:path>, so DrawingML fills
 * them with the even-odd rule: an inner contour cuts a hole as in the source.
 * Returns the paths array only; callers wrap it in `{ paths }` themselves when
 * they need `CustomGeometryInput`.
 */
export function svgPathToGeometryPaths(
  path: string,
  viewBox: [number, number],
  onWarn?: (message: string) => void
): CustomGeometryInput['paths'] | null {
  const tokens = path.match(/[MmLlHhVvCcSsQqZzAa]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g)
  if (!tokens) return null
  const paths: CustomGeometryInput['paths'][number][] = []
  let commands: GeomCommand[] = []
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0
  // Second control point of the previous C/S segment, for S reflection.
  let lastCubic: { x: number; y: number } | null = null
  let nextCubic: { x: number; y: number } | null = null
  let i = 0
  let cmd = ''
  const num = () => Number(tokens[i++])
  const pushMove = (x: number, y: number) => commands.push({ kind: 'moveTo', pt: { x, y } })
  const pushLine = (x: number, y: number) => commands.push({ kind: 'lnTo', pt: { x, y } })
  const pushCubic = (x1: number, y1: number, x2: number, y2: number, x: number, y: number) =>
    commands.push({ kind: 'cubicBezTo', pts: [{ x: x1, y: y1 }, { x: x2, y: y2 }, { x, y }] })
  const scalePt = (p: { x: number; y: number }) => ({ x: Math.round(p.x * PATH_SCALE), y: Math.round(p.y * PATH_SCALE) })
  const flush = () => {
    if (commands.length > 0) {
      const scaled = commands.map((c): GeomCommand => {
        if (c.kind === 'moveTo' || c.kind === 'lnTo') return { kind: c.kind, pt: scalePt(c.pt) }
        if (c.kind === 'cubicBezTo') return { kind: 'cubicBezTo', pts: [scalePt(c.pts[0]), scalePt(c.pts[1]), scalePt(c.pts[2])] }
        return c
      })
      paths.push({ w: Math.round(viewBox[0] * PATH_SCALE), h: Math.round(viewBox[1] * PATH_SCALE), commands: scaled })
    }
    commands = []
  }

  while (i < tokens.length) {
    const t = tokens[i]
    if (/^[A-Za-z]$/.test(t)) {
      cmd = t
      i++
      if (cmd === 'Z' || cmd === 'z') {
        commands.push({ kind: 'close' })
        cx = startX
        cy = startY
        lastCubic = null
        continue
      }
    }
    const rel = cmd === cmd.toLowerCase()
    const op = cmd.toUpperCase()
    nextCubic = null
    try {
      if (op === 'M') {
        const x = num()
        const y = num()
        cx = rel ? cx + x : x
        cy = rel ? cy + y : y
        pushMove(cx, cy)
        startX = cx
        startY = cy
        cmd = rel ? 'l' : 'L' // implicit lineTo after M
      } else if (op === 'L') {
        const x = num()
        const y = num()
        cx = rel ? cx + x : x
        cy = rel ? cy + y : y
        pushLine(cx, cy)
      } else if (op === 'H') {
        const x = num()
        cx = rel ? cx + x : x
        pushLine(cx, cy)
      } else if (op === 'V') {
        const y = num()
        cy = rel ? cy + y : y
        pushLine(cx, cy)
      } else if (op === 'C') {
        const x1 = num()
        const y1 = num()
        const x2 = num()
        const y2 = num()
        const x = num()
        const y = num()
        const p1 = rel ? { x: cx + x1, y: cy + y1 } : { x: x1, y: y1 }
        const p2 = rel ? { x: cx + x2, y: cy + y2 } : { x: x2, y: y2 }
        const p = rel ? { x: cx + x, y: cy + y } : { x, y }
        pushCubic(p1.x, p1.y, p2.x, p2.y, p.x, p.y)
        cx = p.x
        cy = p.y
        nextCubic = p2
      } else if (op === 'S') {
        const x2 = num()
        const y2 = num()
        const x = num()
        const y = num()
        const p1 = lastCubic ? { x: 2 * cx - lastCubic.x, y: 2 * cy - lastCubic.y } : { x: cx, y: cy }
        const p2 = rel ? { x: cx + x2, y: cy + y2 } : { x: x2, y: y2 }
        const p = rel ? { x: cx + x, y: cy + y } : { x, y }
        pushCubic(p1.x, p1.y, p2.x, p2.y, p.x, p.y)
        cx = p.x
        cy = p.y
        nextCubic = p2
      } else if (op === 'Q') {
        const x1 = num()
        const y1 = num()
        const x = num()
        const y = num()
        const q = rel ? { x: cx + x1, y: cy + y1 } : { x: x1, y: y1 }
        const p = rel ? { x: cx + x, y: cy + y } : { x, y }
        // Quadratic → cubic: both control points sit 2/3 of the way toward q.
        pushCubic(cx + (2 / 3) * (q.x - cx), cy + (2 / 3) * (q.y - cy), p.x + (2 / 3) * (q.x - p.x), p.y + (2 / 3) * (q.y - p.y), p.x, p.y)
        cx = p.x
        cy = p.y
      } else if (op === 'A') {
        const rx = num()
        const ry = num()
        const rot = num()
        const large = num() !== 0
        const sweep = num() !== 0
        const x = num()
        const y = num()
        const p = rel ? { x: cx + x, y: cy + y } : { x, y }
        for (const seg of arcToCubics(cx, cy, rx, ry, rot, large, sweep, p.x, p.y)) pushCubic(...seg)
        cx = p.x
        cy = p.y
      } else {
        break
      }
      lastCubic = nextCubic
    } catch {
      onWarn?.('SVG 路径解析中断')
      break
    }
  }
  flush()
  if (paths.length === 0) return null
  return paths
}

/** Convenience wrapper: one path string → a complete custom geometry. */
export function svgPathToCustomGeometry(
  path: string,
  viewBox: [number, number],
  onWarn?: (message: string) => void
): CustomGeometryInput | null {
  const paths = svgPathToGeometryPaths(path, viewBox, onWarn)
  return paths ? { paths } : null
}