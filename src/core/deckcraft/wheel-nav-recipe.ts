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
 *  - 章节页的 hub 与 hub 字必须排在遮罩**之下**：遮罩是整页纸色、只在视窗开孔，
 *    排在遮罩之上的东西永远不会被视窗裁掉，一旦正文配图贴到视窗边就会压住轮毂。
 *  - 章节页几何按「轮毂完整落在视窗内 + 右侧扇段完全落在视窗外」求解：
 *    视窗右缘到轮心的距离必须 ≥ 轮毂半径 + 留白，同时 ≤ 内弧在 ±(半扇角−缺口)
 *    处的水平投影，否则视窗边会露出一条扇段残边。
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
  /**
   * 章节页右侧面板（可选）：深色竖带 + 序号 + 小字，用来给章节页一个右锚点。
   * 传了它，正文安全区右界自动收到面板左侧；不传则正文可以一直排到页面右边距。
   */
  panel?: WheelNavPanelOptions
}

export interface WheelNavPanelOptions {
  /** 面板大号序号，例如 "01"。 */
  numeral: string
  /** 面板小字，例如 "CHAPTER A"。 */
  caption?: string
  /** 面板纹理图（可选）：按 cover 比例裁切后低透明度叠在深色底上。 */
  image?: string
  /** 纹理图不透明度 0–1，默认 0.32。 */
  imageOpacity?: number
  /** 面板底色（渐变起点），默认 #0B1B27。 */
  baseColor?: string
  /** 面板底色（渐变终点），默认 #17344B。 */
  baseColorEnd?: string
  /** 序号颜色，默认 #E3B75A。 */
  numeralColor?: string
  /** 细线与分隔线颜色，默认 #D9A441。 */
  accentColor?: string
  /** 小字颜色，默认 #A9BAC6。 */
  captionColor?: string
}

export interface WheelNavRecipe {
  mode: WheelNavMode
  sectorCount: number
  activeIndex: number
  rotation: number
  center: [number, number]
  bounds: [number, number, number, number]
  viewport: [number, number, number, number]
  /** 正文列起点 x：视窗右缘 + CONTENT_GAP。章节/内容页的标题、正文都从这里起。 */
  contentX: number
  /** 正文安全区 [x, y, w, h]；传了 panel 时右界收到面板左侧。 */
  contentZone: [number, number, number, number]
  elementIds: string[]
  elements: Array<Record<string, unknown>>
  warnings: string[]
}

const COVER = {
  size: 300,
  cx: 480,
  cy: 300,
  outerR: 150,
  innerR: 80,
  hubR: 60
} as const
/**
 * 章节页几何：视窗右缘 300，轮心 210。
 * 轮毂半径 80 → 右缘 290，距视窗线 10pt；右侧扇段内弧最左点 = 210 + 130·cos(41°) ≈ 308，
 * 完全落在视窗外（N=4）。N=3 时半扇角更大，内弧会探进视窗，属于可见扇段而非残边。
 */
const SECTION = {
  size: 480,
  cx: 210,
  cy: 270,
  outerR: 240,
  innerR: 130,
  hubR: 80
} as const
const GAP_DEG = 8
const VIEWPORT = [0, 60, 300, 460] as const
const PAPER = '#F6F4EF'
/** 视窗右缘到正文列的间距。 */
const CONTENT_GAP = 45
/** 页面右边距 68pt → 无面板时正文右界。 */
const CONTENT_RIGHT_FULL = 892
/** 章节面板几何：贴右边缘、与视窗同高。 */
const PANEL = { x: 745, y: 60, w: 215, h: 460, inset: 26 } as const
/** 正文列右界到面板的间距。 */
const PANEL_GAP = 25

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
  shadow?: { color: string; blur: number; offset: [number, number] },
  letterSpacing?: number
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
      ...(letterSpacing !== undefined ? { letterSpacing } : {}),
      ...(shadow ? { shadow } : {})
    }
  }
}

function sectorElement(index: number, src: string, path: string, bounds: [number, number, number, number], rotation: number): Record<string, unknown> {
  // 章节页轮心 210、盘径 480 → 扇段 bounds 左缘 -30，刻意伸出画布左侧（被视窗遮罩裁掉）。
  // 必须显式声明 allowOverflow，否则 ppt_check 会把 4 个扇段全判成 out-of-canvas 阻断，卡死导出。
  const over = bounds[0] < 0 || bounds[1] < 0 || bounds[0] + bounds[2] > 960 || bounds[1] + bounds[3] > 540
  return {
    elementId: `wheel-sector-${index}`,
    elementType: 'image',
    bounds,
    rotation,
    ...(over ? { allowOverflow: true } : {}),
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
 * 生成顺序即 z-order：扇段 → hub → hub 字 → 遮罩 → 指针 → 渐变 → 视窗线 → 首屏标签 / 章节面板。
 * hub 与 hub 字排在遮罩之下：遮罩是整页纸色、只在视窗开孔，排在它上面的东西永远
 * 不会被视窗裁掉，正文配图一旦贴到视窗边就会压住轮毂。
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
  const bounds: [number, number, number, number] = [geo.cx - geo.size / 2, geo.cy - geo.size / 2, geo.size, geo.size]
  const rotation = mode === 'cover' ? 0 : wheelNavRotation(n, activeIndex)
  const span = 360 / n
  const warnings: string[] = []
  if (n === 2 && mode === 'section') warnings.push('N=2 的相邻扇段在对面，视窗里看不到相邻部分；建议改用进度条')
  if (n > 6) warnings.push('N>6 扇段与标签更密，首屏标签可能需缩小或外置图例')
  if (mode === 'section') {
    const viewportRight = VIEWPORT[0] + VIEWPORT[2]
    const hubRight = geo.cx + geo.hubR
    if (hubRight > viewportRight - 4) {
      warnings.push(`轮毂右缘距视窗线只有 ${Math.round(viewportRight - hubRight)}pt，视觉上会贴边；把轮心左移或把视窗加宽`)
    }
    const half = span / 2 - GAP_DEG / 2
    const sectorReach = geo.innerR * Math.cos((half * Math.PI) / 180)
    if (geo.cx + sectorReach < viewportRight + 1) {
      warnings.push(
        `N=${n} 时右侧扇段内弧会探进视窗 ${Math.round(viewportRight - (geo.cx + sectorReach))}pt：` +
          '视窗线旁会露出一条扇段边，若看着像残边，把视窗收窄或把轮心右移'
      )
    }
  }

  const elements: Array<Record<string, unknown>> = []
  for (let i = 0; i < n; i += 1) {
    const centerDeg = 180 + (360 * i) / n
    const path = annularSectorPath(geo.size, geo.outerR, geo.innerR, centerDeg, span)
    elements.push(sectorElement(i, images[i]!, path, bounds, rotation))
  }

  // hub 与 hub 字先于遮罩：遮罩只在视窗开孔，排在遮罩之上的元素不会被裁切，
  // 一旦正文配图贴到视窗边就会压住轮毂（docs/PLAN-wheel-content-guard.md）。
  elements.push({
    elementId: 'wheel-hub',
    elementType: 'shape',
    shapeName: 'ellipse',
    bounds: [geo.cx - geo.hubR, geo.cy - geo.hubR, geo.hubR * 2, geo.hubR * 2],
    fill: { type: 'image', src: hubImage }
  })
  const markHeight = mode === 'cover' ? 40 : 60
  elements.push(
    textElement(
      'wheel-hub-mark',
      [geo.cx - 40, geo.cy - markHeight / 2, 80, markHeight],
      mark,
      mode === 'cover' ? 20 : 44,
      options.hubMarkColor ?? '#F8F1E3',
      'Times New Roman',
      ['center', 'middle']
    )
  )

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
    // 章节页：指针在视窗线右侧 6pt；封面页：贴在整环左缘内侧，指向 180° 的当前扇段。
    bounds:
      mode === 'cover'
        ? [geo.cx - geo.outerR + 4, geo.cy - 24, 2, 48]
        : [VIEWPORT[0] + VIEWPORT[2] + 6, geo.cy - 24, 2, 48],
    fill: { type: 'solid', color: '#111827' }
  })

  const fadeTop = {
    elementId: 'wheel-fade-top',
    elementType: 'shape',
    shapeName: 'rect',
    bounds: [VIEWPORT[0], VIEWPORT[1], VIEWPORT[2], 48],
    fill: { type: 'gradient', angle: 90, stops: [{ color: paper, position: 0 }, { color: `${paper}00`, position: 1 }] }
  }
  const fadeBottom = {
    elementId: 'wheel-fade-bottom',
    elementType: 'shape',
    shapeName: 'rect',
    bounds: [VIEWPORT[0], VIEWPORT[1] + VIEWPORT[3] - 48, VIEWPORT[2], 48],
    fill: { type: 'gradient', angle: 90, stops: [{ color: `${paper}00`, position: 0 }, { color: paper, position: 1 }] }
  }
  elements.push(fadeTop, fadeBottom)

  if (mode === 'section') {
    // 视窗线：1pt 暖灰细线标出视窗右缘（遮罩孔的边本身没有描边，不加线时扇段是"被切掉"的观感）
    elements.push({
      elementId: 'wheel-viewport-rule',
      elementType: 'shape',
      shapeName: 'rect',
      bounds: [VIEWPORT[0] + VIEWPORT[2], VIEWPORT[1], 1, VIEWPORT[3]],
      fill: { type: 'solid', color: '#D6CEC0' }
    })
  }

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

  const panel = mode === 'section' ? options.panel : undefined
  if (panel) {
    assert(typeof panel.numeral === 'string' && panel.numeral.trim() !== '', 'panel.numeral 不能为空')
    const accent = panel.accentColor ?? '#D9A441'
    const panelBounds: [number, number, number, number] = [PANEL.x, PANEL.y, PANEL.w, PANEL.h]
    elements.push({
      elementId: 'wheel-panel',
      elementType: 'shape',
      shapeName: 'rect',
      bounds: panelBounds,
      fill: {
        type: 'gradient',
        angle: 90,
        stops: [
          { color: panel.baseColor ?? '#0B1B27', position: 0 },
          { color: panel.baseColorEnd ?? '#17344B', position: 1 }
        ]
      }
    })
    if (panel.image !== undefined && panel.image.trim() !== '') {
      elements.push({
        elementId: 'wheel-panel-art',
        elementType: 'image',
        bounds: panelBounds,
        src: panel.image,
        // cover 才是真裁切：引擎按原图尺寸算 srcRect，fill 会把圆盘拉成长条。
        fit: 'cover',
        opacity: panel.imageOpacity ?? 0.32
      })
    }
    elements.push({
      elementId: 'wheel-panel-hair',
      elementType: 'shape',
      shapeName: 'rect',
      bounds: [PANEL.x - 1, PANEL.y, 1, PANEL.h],
      fill: { type: 'solid', color: accent },
      opacity: 0.55
    })
    elements.push(
      textElement(
        'wheel-panel-numeral',
        [PANEL.x + PANEL.inset, PANEL.y + 24, PANEL.w - PANEL.inset * 2, 104],
        panel.numeral,
        88,
        panel.numeralColor ?? '#E3B75A',
        'Georgia',
        ['left', 'top']
      )
    )
    elements.push({
      elementId: 'wheel-panel-rule',
      elementType: 'shape',
      shapeName: 'rect',
      bounds: [PANEL.x + PANEL.inset, PANEL.y + 140, 36, 2],
      fill: { type: 'solid', color: accent }
    })
    if (panel.caption !== undefined && panel.caption.trim() !== '') {
      elements.push(
        textElement(
          'wheel-panel-caption',
          [PANEL.x + PANEL.inset, PANEL.y + 152, PANEL.w - PANEL.inset * 2, 14],
          panel.caption,
          8.5,
          panel.captionColor ?? '#A9BAC6',
          'Bahnschrift',
          ['left', 'top'],
          undefined,
          1.6
        )
      )
    }
  }

  const contentX = VIEWPORT[0] + VIEWPORT[2] + CONTENT_GAP
  const contentRight = panel ? PANEL.x - PANEL_GAP : CONTENT_RIGHT_FULL
  const contentZone: [number, number, number, number] =
    mode === 'cover' ? [0, 0, 960, 540] : [contentX, VIEWPORT[1], Math.max(0, contentRight - contentX), VIEWPORT[3]]

  return {
    mode,
    sectorCount: n,
    activeIndex,
    rotation,
    center: [geo.cx, geo.cy],
    bounds,
    viewport: [VIEWPORT[0], VIEWPORT[1], VIEWPORT[2], VIEWPORT[3]],
    contentX: mode === 'cover' ? 0 : contentX,
    contentZone,
    elementIds: elements.map((e) => String(e.elementId)),
    elements,
    warnings
  }
}