/**
 * buildWheelNavRecipe — 章节导航环的代码级配方生成器。
 *
 * 纯函数：输入章节数与当前节，输出可直接交给 `ppt_edit add_element` 的
 * 元素数组（图片扇段 + 共享遮罩 + 中心 hub + 固定指针 + 上下渐变 + 首屏标签）。
 * 不读写工程、不依赖 store；调用方负责把 media/ring-*.png 与 hub 图片放进工程。
 *
 * 关键约束（来自脚本样板验证）：
 *  - 扇段必须是 `elementType: image` + `cropShape custom`；`shape + fill.image`
 *    导出为 p:sp，`a:xfrm rot` 会丢失。
 *  - 四个/六个扇段同 bounds、同 rotation；轴心 = 共同包围盒中心。
 *  - 封面与章节页的 `wheel-mask` 同 id；封面孔=整环，章节页孔=视窗。
 */

export type WheelNavMode = 'cover' | 'section'

export interface WheelNavRecipeOptions {
  /** 章节名，顺序即 A/B/C/D；2–8 个。 */
  chapters: string[]
  /** 当前节下标，0 起。封面模式忽略。 */
  activeIndex?: number
  mode?: WheelNavMode
  /** 每个扇段的图片；省略则用 media/ring-<i>.png。 */
  sectorImages?: string[]
  /** 中心 hub 图片；省略则用 media/hub.png。 */
  hubImage?: string
  /** 中心静态字（默认当前节字母）。 */
  hubMark?: string
  /** 中心字颜色：默认奶油白（配深色 hub 图）；浅色 hub 图请传深色系，否则字看不见。 */
  hubMarkColor?: string
  /** 纸色，遮罩/渐变用。 */
  paperColor?: string
}

export interface WheelNavRecipe {
  mode: WheelNavMode
  sectorCount: number
  activeIndex: number
  rotation: number
  center: [number, number]
  bounds: [number, number, number, number]
  viewport: [number, number, number, number]
  elementIds: string[]
  elements: Array<Record<string, unknown>>
  warnings: string[]
}

const COVER = {
  size: 300,
  cx: 480,
  cy: 300,
  outerR: 150,
  innerR: 80
} as const
const SECTION = {
  size: 480,
  cx: 240,
  cy: 270,
  outerR: 240,
  innerR: 130
} as const
const GAP_DEG = 8
const VIEWPORT = [0, 60, 280, 460] as const
const PAPER = '#F6F4EF'

export class WheelNavRecipeError extends Error {
  readonly code = 'WheelNavRecipeError'
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new WheelNavRecipeError(message)
}

export function normalize360(deg: number): number {
  const v = deg % 360
  const normalized = v < 0 ? v + 360 : v
  return normalized === 0 ? 0 : normalized
}

/** 第 i 节的目标旋转（度，顺时针）：把该节中心转到左侧 180°。 */
export function wheelNavRotation(sectorCount: number, activeIndex: number): number {
  assert(Number.isInteger(sectorCount) && sectorCount >= 2 && sectorCount <= 8, 'chapters 数量须为 2–8')
  assert(Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < sectorCount, 'activeIndex 越界')
  return normalize360((-360 * activeIndex) / sectorCount)
}

function anglePoint(cx: number, cy: number, radius: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180
  return [Math.round((cx + radius * Math.cos(rad)) * 10) / 10, Math.round((cy + radius * Math.sin(rad)) * 10) / 10]
}

/**
 * 环形扇段路径：外弧 + 内弧，带 gap 度缺口。viewBox 与 bounds 同尺寸。
 * centerDeg 为该扇段中心角（屏幕坐标，0°=右，顺时针）。
 */
export function annularSectorPath(
  size: number,
  outerR: number,
  innerR: number,
  centerDeg: number,
  spanDeg: number,
  gapDeg = GAP_DEG
): string {
  const c = size / 2
  const half = spanDeg / 2 - gapDeg / 2
  const a1 = centerDeg - half
  const a2 = centerDeg + half
  const o1 = anglePoint(c, c, outerR, a1)
  const o2 = anglePoint(c, c, outerR, a2)
  const i2 = anglePoint(c, c, innerR, a2)
  const i1 = anglePoint(c, c, innerR, a1)
  return `M${o1[0]},${o1[1]} A${outerR},${outerR} 0 0 1 ${o2[0]},${o2[1]} L${i2[0]},${i2[1]} A${innerR},${innerR} 0 0 0 ${i1[0]},${i1[1]} Z`
}

function textElement(
  elementId: string,
  bounds: [number, number, number, number],
  text: string,
  fontSize: number,
  color: string,
  fontFamily = '微软雅黑',
  align: [string, string] = ['center', 'top'],
  shadow?: { color: string; blur: number; offset: [number, number] }
): Record<string, unknown> {
  return {
    elementId,
    elementType: 'text',
    bounds,
    content: {
      text,
      fontSize,
      color,
      fontFamily,
      padding: [0, 0, 0, 0],
      align,
      ...(shadow ? { shadow } : {})
    }
  }
}

function sectorElement(index: number, src: string, path: string, bounds: [number, number, number, number], rotation: number): Record<string, unknown> {
  return {
    elementId: `wheel-sector-${index}`,
    elementType: 'image',
    bounds,
    rotation,
    src,
    cropShape: {
      shapeName: 'custom',
      viewBox: [bounds[2], bounds[3]],
      path
    }
  }
}

/**
 * 生成首屏或章节页的轮盘框架元素。
 * 生成顺序即 z-order：扇段 → 遮罩 → 指针 → hub → hub 字 → 渐变 → 首屏标签。
 */
export function buildWheelNavRecipe(options: WheelNavRecipeOptions): WheelNavRecipe {
  const chapters = options.chapters
  assert(Array.isArray(chapters) && chapters.length >= 2 && chapters.length <= 8, 'chapters 须为 2–8 个字符串')
  assert(chapters.every((c) => typeof c === 'string' && c.trim() !== ''), 'chapters 不能为空字符串')
  const n = chapters.length
  const mode: WheelNavMode = options.mode ?? 'cover'
  assert(mode === 'cover' || mode === 'section', 'mode 须为 cover 或 section')
  const activeIndex = mode === 'cover' ? 0 : (options.activeIndex ?? 0)
  assert(Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < n, 'activeIndex 越界')
  const paper = options.paperColor ?? PAPER
  const images = options.sectorImages ?? Array.from({ length: n }, (_, i) => `media/ring-${i}.png`)
  assert(Array.isArray(images) && images.length === n, 'sectorImages 数量必须等于 chapters 数量')
  assert(images.every((s) => typeof s === 'string' && s.trim() !== ''), 'sectorImages 不能有空路径')
  const hubImage = options.hubImage ?? 'media/hub.png'
  const mark = options.hubMark ?? String.fromCharCode(65 + activeIndex)

  const geo = mode === 'cover' ? COVER : SECTION
  const bounds: [number, number, number, number] = mode === 'cover' ? [330, 150, 300, 300] : [0, 30, 480, 480]
  const rotation = mode === 'cover' ? 0 : wheelNavRotation(n, activeIndex)
  const span = 360 / n
  const warnings: string[] = []
  if (n === 2 && mode === 'section') warnings.push('N=2 的相邻扇段在对面，视窗里看不到相邻部分；建议改用进度条')
  if (n > 6) warnings.push('N>6 扇段与标签更密，首屏标签可能需缩小或外置图例')

  const elements: Array<Record<string, unknown>> = []
  for (let i = 0; i < n; i += 1) {
    const centerDeg = 180 + (360 * i) / n
    const path = annularSectorPath(geo.size, geo.outerR, geo.innerR, centerDeg, span)
    elements.push(sectorElement(i, images[i]!, path, bounds, rotation))
  }

  const hole =
    mode === 'cover'
      ? `M${bounds[0]},${bounds[1]} H${bounds[0] + bounds[2]} V${bounds[1] + bounds[3]} H${bounds[0]} Z`
      : `M${VIEWPORT[0] + 0.5},${VIEWPORT[1]} H${VIEWPORT[0] + VIEWPORT[2]} V${VIEWPORT[1] + VIEWPORT[3]} H${VIEWPORT[0] + 0.5} Z`
  elements.push({
    elementId: 'wheel-mask',
    elementType: 'shape',
    shapeName: 'custom',
    viewBox: [960, 540],
    path: `M0,0 H960 V540 H0 Z ${hole}`,
    bounds: [0, 0, 960, 540],
    fill: { type: 'solid', color: paper }
  })

  elements.push({
    elementId: 'wheel-pointer',
    elementType: 'shape',
    shapeName: 'rect',
    bounds: [334, 246, 2, 48],
    fill: { type: 'solid', color: '#111827' }
  })

  elements.push({
    elementId: 'wheel-hub',
    elementType: 'shape',
    shapeName: 'ellipse',
    bounds: mode === 'cover' ? [420, 240, 120, 120] : [150, 180, 180, 180],
    fill: { type: 'image', src: hubImage }
  })
  elements.push(
    textElement(
      'wheel-hub-mark',
      mode === 'cover' ? [440, 280, 80, 40] : [200, 240, 80, 60],
      mark,
      mode === 'cover' ? 20 : 44,
      options.hubMarkColor ?? '#F8F1E3',
      'Times New Roman',
      ['center', 'middle']
    )
  )

  const fadeTop = {
    elementId: 'wheel-fade-top',
    elementType: 'shape',
    shapeName: 'rect',
    bounds: [0, 60, 280, 48],
    fill: { type: 'gradient', angle: 90, stops: [{ color: paper, position: 0 }, { color: `${paper}00`, position: 1 }] }
  }
  const fadeBottom = {
    elementId: 'wheel-fade-bottom',
    elementType: 'shape',
    shapeName: 'rect',
    bounds: [0, 472, 280, 48],
    fill: { type: 'gradient', angle: 90, stops: [{ color: `${paper}00`, position: 0 }, { color: paper, position: 1 }] }
  }
  elements.push(fadeTop, fadeBottom)

  if (mode === 'cover') {
    const midR = (geo.outerR + geo.innerR) / 2
    for (let i = 0; i < n; i += 1) {
      const deg = 180 + (360 * i) / n
      const [x, y] = anglePoint(geo.cx, geo.cy, midR, deg)
      elements.push(
        textElement(
          `wheel-label-${String.fromCharCode(97 + i)}`,
          [Math.round(x - 20), Math.round(y - 10), 40, 20],
          String.fromCharCode(65 + i),
          18,
          '#F8F1E3',
          'Times New Roman',
          ['center', 'middle'],
          { color: '#00000099', blur: 4, offset: [0, 1] }
        )
      )
    }
  }

  return {
    mode,
    sectorCount: n,
    activeIndex,
    rotation,
    center: [geo.cx, geo.cy],
    bounds,
    viewport: [VIEWPORT[0], VIEWPORT[1], VIEWPORT[2], VIEWPORT[3]],
    elementIds: elements.map((e) => String(e.elementId)),
    elements,
    warnings
  }
}