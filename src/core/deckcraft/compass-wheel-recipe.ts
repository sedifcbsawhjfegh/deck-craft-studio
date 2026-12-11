/**
 * buildCompassWheelRecipe — 进度罗盘轮盘的代码级配方生成器。
 *
 * 轮盘「不浮于表面」的四条设计约束，全部在这里落成几何与数据，
 * 由 deck_motion_audit 的 motion-design 规则在事后复核：
 *
 *  1. 扇叶 = 章节，轮盘表达「读到哪」。当前章扇叶用强调色，已读降为中调，
 *     未读压到浅调；封面全浅，结尾全「已读」。
 *  2. 指针固定在正上方，轮盘每次只转「扇叶角的整数倍」，于是指针永远
 *     指着当前章——指针因此有指向对象，不是装饰。
 *  3. 进入新章的那一页，轮缘放大 12%，下一页回弹（Morph 插值出一次脉冲），
 *     章节切换因此在画面上有事件，而不只是换个角度。
 *  4. 正文安全区由配方算出（textZone），正文起点与轮盘外沿留 ≥ 40pt；
 *     传入 texts 即逐条校验。
 *
 * 纯函数：不读写工程、不依赖 store。
 */

export type CompassMode = 'cover' | 'chapter' | 'end'
export type CompassPlacement = 'sidebar' | 'compact' | 'hero' | 'backdrop' | 'custom'
export type CompassTheme = 'light' | 'dark'

export interface CompassTextBox {
  id: string
  bounds: [number, number, number, number]
}

export interface CompassWheelOptions {
  /** 章节名，顺序即扇叶顺序；2–8 个。 */
  chapters: string[]
  /** cover=封面（全浅，hubMark 生效）；chapter=正文（activeIndex 生效）；end=结尾（全已读）。 */
  mode?: CompassMode
  /** 当前章下标，0 起；chapter 模式必填。 */
  activeIndex?: number
  /** sidebar=左栏 280；compact=左栏 200；hero=封面 400；backdrop=右下出血 560；custom 需另给 bounds。 */
  placement?: CompassPlacement
  /** custom 的轮盘正方形 [x, y, w, h]。 */
  bounds?: [number, number, number, number]
  canvas?: [number, number]
  /** 强调色（当前章扇叶、轮缘、光晕），6 位 HEX。 */
  accent?: string
  theme?: CompassTheme
  /** hub 主字；缺省为两位章号（chapter/end）或首章名前 4 字（cover）。 */
  hubMark?: string
  /** hub 主字/副行颜色；缺省 dial 用深墨（盘面是纸白）、其余用纸白（轮毂是深色）。 */
  hubMarkColor?: string
  /** hub 副行是否显示章名，默认 true。 */
  showName?: boolean
  /** 轮缘脉冲（进入新章的那一页置 true）。 */
  pulse?: boolean
  /** 扇叶间缝隙（度），默认 3。 */
  gapDeg?: number
  /** 是否生成指针，默认 true。 */
  pointer?: boolean
  /**
   * 视觉风格。compass（默认）= 单色扇面 + 空心轮缘；
   * mechanical = 机械表盘：四色扇面、更厚的扇面（内径 0.22d）、实心表圈、内嵌三角指针。
   * 两种风格的元素 id 与语义一致（指针仍指向当前章），只是观感不同。
   */
  style?: 'compass' | 'mechanical' | 'dial'
  /** mechanical 的四色扇面调色板（6 位 HEX），按扇叶序号循环；缺省为四档冷钢色。 */
  palette?: string[]
  /** 配色主题包：academic（默认，黄铜+青灰）/ tech（青蓝）/ civic（政务红）。显式 accent/palette 优先于主题包。 */
  themePack?: 'academic' | 'tech' | 'civic'
  /** 章内微转角度（度）：只在 chapter 模式生效，夹逼到 ±扇面角×35%；指针同步转同样的角度，指向关系不变。 */
  intraStepDeg?: number
  /** 待安全校验的正文文本框。 */
  texts?: CompassTextBox[]
  fontFamily?: string
}

export interface CompassWheelRecipe {
  mode: CompassMode
  chapterCount: number
  activeIndex: number
  rotation: number
  pulse: boolean
  center: [number, number]
  diameter: number
  bounds: [number, number, number, number]
  placement: CompassPlacement
  /** 正文安全区 [x, y, w, h]。 */
  textZone: [number, number, number, number]
  elementIds: string[]
  elements: Array<Record<string, unknown>>
  textWarnings: Array<{ id: string; gap: number; message: string }>
  morph: { sharedElementIds: string[]; transitionMs: [number, number]; note: string }
  warnings: string[]
}

export class CompassWheelRecipeError extends Error {
  readonly code = 'CompassWheelRecipeError'
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new CompassWheelRecipeError(message)
}

const round = (value: number): number => Math.round(value * 100) / 100

export function normalize360(deg: number): number {
  const value = deg % 360
  const normalized = value < 0 ? value + 360 : value
  return normalized === 0 ? 0 : normalized
}

/** 配色主题包：accent / 扇面循环色 / dial 弧尾色 / 渐变收尾色。显式 accent、palette 优先。 */
const THEME_PACKS = {
  academic: {
    accent: '#C9A24A',
    palette: ['#6F8DA8', '#5E9A94', '#A0855F', '#8E8FB4'],
    arcTail: ['#5E9A94', '#6F8DA8', '#8E8FB4', '#A0855F', '#7E8B98', '#9A7FA8', '#6E9A6E'],
    gradEnd: '#8E6B14'
  },
  tech: {
    accent: '#38BDC8',
    palette: ['#2E6E8E', '#3E8E7E', '#4A6FA5', '#5E7EA8'],
    arcTail: ['#3E8E7E', '#2E6E8E', '#5E7EA8', '#4A6FA5', '#4E8E9E', '#6E7EA8', '#3E9E8E'],
    gradEnd: '#1E7F8C'
  },
  civic: {
    accent: '#C4453C',
    palette: ['#8E4A44', '#A8655E', '#7E5A56', '#9A7068'],
    arcTail: ['#A8655E', '#8E4A44', '#9A7068', '#7E5A56', '#8E6A62', '#A87E76', '#9E5A52'],
    gradEnd: '#8E2F28'
  }
} as const

export function compassSectorAngle(chapterCount: number): number {
  assert(Number.isInteger(chapterCount) && chapterCount >= 2 && chapterCount <= 8, 'chapters 数量须为 2–8')
  return 360 / chapterCount
}

/**
 * 第 activeIndex 章的轮盘角度：把该章扇叶转到正上方指针下。
 * 恒为扇叶角的整数倍——这是「指针有指向对象」的充要条件。
 */
export function compassWheelRotation(chapterCount: number, activeIndex: number): number {
  assert(Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < chapterCount, 'activeIndex 越界')
  return normalize360(-compassSectorAngle(chapterCount) * activeIndex)
}

function pointAt(cx: number, cy: number, radius: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180
  return [round(cx + radius * Math.cos(rad)), round(cy + radius * Math.sin(rad))]
}

/**
 * 环形扇叶：外弧顺时针 + 内弧逆时针，两端各留 gapDeg/2。
 * viewBox 与 bounds 同尺寸，centerDeg 为屏幕角（0°=右，90°=下）。
 */
export function compassSectorPath(
  diameter: number,
  outerR: number,
  innerR: number,
  centerDeg: number,
  spanDeg: number,
  gapDeg: number
): string {
  const c = diameter / 2
  const half = spanDeg / 2 - gapDeg / 2
  assert(half > 2, 'gapDeg 过大，扇叶没有可视面积')
  const a1 = centerDeg - half
  const a2 = centerDeg + half
  const o1 = pointAt(c, c, outerR, a1)
  const o2 = pointAt(c, c, outerR, a2)
  const i2 = pointAt(c, c, innerR, a2)
  const i1 = pointAt(c, c, innerR, a1)
  return `M${o1[0]},${o1[1]} A${outerR},${outerR} 0 0 1 ${o2[0]},${o2[1]} L${i2[0]},${i2[1]} A${innerR},${innerR} 0 0 0 ${i1[0]},${i1[1]} Z`
}

const PLACEMENTS: Record<Exclude<CompassPlacement, 'custom'>, { diameter: number; cx: number; cy: number; gap: number; zoneX: number; zoneW: number; overflow: boolean }> = {
  sidebar: { diameter: 280, cx: 164, cy: 270, gap: 44, zoneX: 0, zoneW: 0, overflow: false },
  compact: { diameter: 200, cx: 124, cy: 270, gap: 44, zoneX: 0, zoneW: 0, overflow: false },
  hero: { diameter: 400, cx: 224, cy: 270, gap: 44, zoneX: 0, zoneW: 0, overflow: false },
  backdrop: { diameter: 560, cx: 760, cy: 380, gap: 40, zoneX: 48, zoneW: 392, overflow: true }
}

function rectCircleGap(
  rect: [number, number, number, number],
  cx: number,
  cy: number,
  radius: number
): number {
  const nearX = Math.max(rect[0], Math.min(cx, rect[0] + rect[2]))
  const nearY = Math.max(rect[1], Math.min(cy, rect[1] + rect[3]))
  return Math.hypot(nearX - cx, nearY - cy) - radius
}

function cornersInsideHub(rect: [number, number, number, number], cx: number, cy: number, hubR: number): boolean {
  const xs = [rect[0], rect[0] + rect[2]]
  const ys = [rect[1], rect[1] + rect[3]]
  for (const x of xs) {
    for (const y of ys) {
      if (Math.hypot(x - cx, y - cy) > hubR) return false
    }
  }
  return true
}

/**
 * 圆环（表圈）：外圈顺时针 + 内圈逆时针，单条闭合路径，避免多子路径在
 * PowerPoint 的非零填充下被取并集而填实。
 */
export function compassRingPath(diameter: number, outerR: number, innerR: number): string {
  const c = diameter / 2
  return [
    `M${round(c + outerR)},${round(c)}`,
    `A${outerR},${outerR} 0 1 1 ${round(c - outerR)},${round(c)}`,
    `A${outerR},${outerR} 0 1 1 ${round(c + outerR)},${round(c)}`,
    `L${round(c + innerR)},${round(c)}`,
    `A${innerR},${innerR} 0 1 0 ${round(c - innerR)},${round(c)}`,
    `A${innerR},${innerR} 0 1 0 ${round(c + innerR)},${round(c)}`,
    'Z'
  ].join(' ')
}

/**
 * 生成单页罗盘轮盘元素。生成顺序即 z-order：光晕 → 扇叶 → 轮毂 → 轮缘 → 指针 → hub 字。
 */
export function buildCompassWheelRecipe(options: CompassWheelOptions): CompassWheelRecipe {
  const chapters = options.chapters
  assert(Array.isArray(chapters) && chapters.length >= 2 && chapters.length <= 8, 'chapters 须为 2–8 个字符串')
  assert(chapters.every((c) => typeof c === 'string' && c.trim() !== ''), 'chapters 不能为空字符串')
  const n = chapters.length
  const mode: CompassMode = options.mode ?? 'chapter'
  assert(mode === 'cover' || mode === 'chapter' || mode === 'end', 'mode 须为 cover / chapter / end')
  const activeIndex = mode === 'cover' ? 0 : (options.activeIndex ?? 0)
  assert(Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < n, `activeIndex 须为 0–${n - 1}`)
  const theme: CompassTheme = options.theme ?? 'light'
  assert(theme === 'light' || theme === 'dark', 'theme 须为 light 或 dark')
  const packName = options.themePack ?? 'academic'
  assert(packName === 'academic' || packName === 'tech' || packName === 'civic', "themePack 须为 'academic'、'tech' 或 'civic'")
  const pack = THEME_PACKS[packName]
  const accent = options.accent ?? pack.accent
  assert(/^#[0-9A-Fa-f]{6}$/.test(accent), 'accent 须为 6 位 HEX（如 #C9A24A）')
  const gapDeg = options.gapDeg ?? 3
  assert(Number.isFinite(gapDeg) && gapDeg >= 0 && gapDeg < 360 / n - 4, 'gapDeg 须在 0 与扇叶角−4 之间')
  const fontFamily = options.fontFamily ?? 'Microsoft YaHei'
  const style = options.style ?? 'compass'
  assert(style === 'compass' || style === 'mechanical' || style === 'dial', "style 须为 'compass'、'mechanical' 或 'dial'")
  const isDial = style === 'dial'
  const palette = options.palette ?? [...pack.palette]
  if (style === 'mechanical') {
    assert(Array.isArray(palette) && palette.length >= 2 && palette.every((c) => /^#[0-9A-Fa-f]{6}$/.test(c)), 'palette 须为至少 2 个 6 位 HEX')
  }
  const warnings: string[] = []

  let placement: CompassPlacement = options.placement ?? 'sidebar'
  let diameter: number
  let cx: number
  let cy: number
  let gap: number
  let zone: [number, number, number, number]
  let overflow: boolean
  if (placement === 'custom') {
    const b = options.bounds
    assert(Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(v)), 'custom 预设须给 bounds [x, y, w, h]')
    assert(Math.abs(b[2] - b[3]) <= 1, '轮盘 bounds 须为正方形')
    diameter = b[2]
    cx = b[0] + b[2] / 2
    cy = b[1] + b[3] / 2
    gap = 44
    overflow = true
    const right = cx + diameter / 2
    zone = cx < (options.canvas ?? [960, 540])[0] / 2 ? [round(right + gap), 36, round((options.canvas ?? [960, 540])[0] - right - gap - 36), 468] : [48, 36, round(cx - diameter / 2 - gap - 48), 468]
    assert(zone[2] >= 200, `custom 轮盘占位后正文安全区只剩 ${zone[2]}pt 宽，不够放正文`)
  } else {
    const preset = PLACEMENTS[placement]
    diameter = preset.diameter
    cx = preset.cx
    cy = preset.cy
    gap = preset.gap
    overflow = preset.overflow
    const right = cx + diameter / 2
    zone = preset.zoneW > 0 ? [preset.zoneX, 36, preset.zoneW, 468] : [round(right + gap), 36, round(960 - right - gap - 36), 468]
  }

  const outerR = round(diameter * 0.46)
  const innerR = round(diameter * (style === 'mechanical' ? 0.22 : 0.27))
  const hubR = round(diameter * (isDial ? 0.262 : style === 'mechanical' ? 0.225 : 0.29))
  const span = compassSectorAngle(n)
  const baseRotation = isDial
    ? (mode === 'cover' ? 0 : (mode === 'end' ? n - 1 : activeIndex) * (360 / n))
    : mode === 'cover' ? 0 : mode === 'end' ? compassWheelRotation(n, n - 1) : compassWheelRotation(n, activeIndex)
  // 章内微转：让同一章的多页不死静。指针随轮盘一起转同样的角度，指向关系不变。
  const intraLimit = span * 0.35
  const intraRaw = options.intraStepDeg ?? 0
  assert(typeof intraRaw === 'number' && Number.isFinite(intraRaw), 'intraStepDeg 须为有限数字')
  const intra = mode === 'chapter' ? Math.max(-intraLimit, Math.min(intraLimit, intraRaw)) : 0
  if (options.intraStepDeg !== undefined && mode !== 'chapter') warnings.push('intraStepDeg 只在 chapter 模式生效，已忽略')
  if (options.intraStepDeg !== undefined && mode === 'chapter' && Math.abs(intraRaw) > intraLimit) warnings.push(`intraStepDeg 超出 ±${round(intraLimit)}°（扇面角的 35%），已夹逼`)
  const rotation = baseRotation + intra
  const spinPointer = (b: [number, number, number, number], rot: number): { bounds: [number, number, number, number]; rotation: number } => {
    if (!intra) return { bounds: b, rotation: rot }
    const rad = (intra * Math.PI) / 180
    const dx = b[0] + b[2] / 2 - cx
    const dy = b[1] + b[3] / 2 - cy
    const nx = cx + dx * Math.cos(rad) - dy * Math.sin(rad)
    const ny = cy + dx * Math.sin(rad) + dy * Math.cos(rad)
    return { bounds: [round(nx - b[2] / 2), round(ny - b[3] / 2), b[2], b[3]], rotation: rot + intra }
  }
  const pulse = options.pulse === true && mode === 'chapter' && activeIndex > 0
  if (options.pulse === true && mode !== 'chapter') warnings.push('pulse 只在 chapter 模式生效，已忽略')
  if (options.pulse === true && mode === 'chapter' && activeIndex === 0) warnings.push('首章没有「进入新章」事件，pulse 已忽略')

  const square: [number, number, number, number] = [round(cx - diameter / 2), round(cy - diameter / 2), diameter, diameter]
  const base = theme === 'light' ? '#16375F' : '#FFFFFF'
  const paper = '#F6F4EF'
  const hubFrom = '#274973'
  const hubTo = '#102745'

  const elements: Array<Record<string, unknown>> = []

  if (isDial) {
    // dial：刻度按章分成 n 段弧，**每段弧是一个自定义几何形状**（若干根刻度作为子路径）。
    // 整段弧绕轮心刚性旋转：Morph 只插值 xfrm 的 rotation；若逐根刻度各自成元素，
    // Morph 会把每根刻度的位置按直线（弦）插值，看起来是平移而不是转动。
    const stepDeg = 360 / n
    const ticksPerArc = Math.max(3, Math.round(36 / n))
    const tickStep = stepDeg / ticksPerArc
    const tickR = diameter * 0.433
    const tickW = Math.max(1.2, round(diameter * 0.0055))
    const tickL = round(diameter * 0.062)
    const dark = theme === 'dark'
    const rimColor = dark ? '#2C3B45' : '#B9C2CB'
    const hubLineColor = dark ? '#38454F' : '#9AA6B2'
    const hubRingColor = dark ? '#6B5A34' : '#A98C46'
    const arcColors = [accent, ...pack.arcTail]
    const dialRotation = rotation
    elements.push({
      elementId: 'wheel-halo-0',
      elementType: 'shape',
      shapeName: 'ellipse',
      bounds: [round(cx - diameter * 0.53), round(cy - diameter * 0.53), round(diameter * 1.06), round(diameter * 1.06)],
      rotation: 0,
      allowOverflow: overflow,
      fill: { type: 'solid', color: dark ? '#101B25' : '#EDF1F5' }
    })
    elements.push({
      elementId: 'wheel-halo-1',
      elementType: 'shape',
      shapeName: 'ellipse',
      bounds: [round(cx - diameter * 0.512), round(cy - diameter * 0.512), round(diameter * 1.024), round(diameter * 1.024)],
      rotation: 0,
      allowOverflow: overflow,
      fill: { type: 'solid', color: dark ? '#0D1721' : '#E4EAF0' }
    })
    elements.push({
      elementId: 'wheel-rim',
      elementType: 'shape',
      shapeName: 'ellipse',
      bounds: square,
      rotation: 0,
      allowOverflow: overflow,
      fill: { type: 'none' },
      border: { color: rimColor, width: 1 }
    })
    const c0 = diameter / 2
    const arcPath = (i: number): string => {
      let d = ''
      for (let j = 0; j < ticksPerArc; j += 1) {
        const deg = stepDeg / 2 - (j + 0.5) * tickStep - i * stepDeg
        const phi = ((deg - 90) * Math.PI) / 180
        const ux = Math.cos(phi)
        const uy = Math.sin(phi)
        const vx = -Math.sin(phi)
        const vy = Math.cos(phi)
        const px = c0 + tickR * ux
        const py = c0 + tickR * uy
        const hl = tickL / 2
        const hw = tickW / 2
        const pts: Array<[number, number]> = [
          [px + hl * ux + hw * vx, py + hl * uy + hw * vy],
          [px + hl * ux - hw * vx, py + hl * uy - hw * vy],
          [px - hl * ux - hw * vx, py - hl * uy - hw * vy],
          [px - hl * ux + hw * vx, py - hl * uy + hw * vy]
        ]
        d += `M${round(pts[0][0])},${round(pts[0][1])} L${round(pts[1][0])},${round(pts[1][1])} L${round(pts[2][0])},${round(pts[2][1])} L${round(pts[3][0])},${round(pts[3][1])} Z `
      }
      return d.trim()
    }
    for (let i = 0; i < n; i += 1) {
      const state = mode === 'cover' ? (i === 0 ? 'active' : 'upcoming') : mode === 'end' ? (i === n - 1 ? 'active' : 'done') : i === activeIndex ? 'active' : i < activeIndex ? 'done' : 'upcoming'
      elements.push({
        elementId: `wheel-arc-${i}`,
        elementType: 'shape',
        shapeName: 'custom',
        viewBox: [diameter, diameter],
        path: arcPath(i),
        bounds: square,
        rotation: dialRotation,
        allowOverflow: overflow,
        fill: { type: 'solid', color: arcColors[i % arcColors.length] },
        opacity: state === 'active' ? 1 : state === 'done' ? 0.62 : 0.34
      })
    }
    const dialHubR = round(diameter * 0.262)
    elements.push({
      elementId: 'wheel-hub',
      elementType: 'shape',
      shapeName: 'ellipse',
      bounds: [round(cx - dialHubR), round(cy - dialHubR), dialHubR * 2, dialHubR * 2],
      rotation: 0,
      allowOverflow: overflow,
      fill: { type: 'none' },
      border: { color: hubLineColor, width: 1 }
    })
    const dialRingR = round(diameter * 0.2437 * (pulse ? 1.12 : 1))
    elements.push({
      elementId: 'wheel-hub-ring',
      elementType: 'shape',
      shapeName: 'ellipse',
      bounds: [round(cx - dialRingR), round(cy - dialRingR), dialRingR * 2, dialRingR * 2],
      rotation: 0,
      allowOverflow: overflow,
      fill: { type: 'none' },
      border: { color: hubRingColor, width: pulse ? 1.5 : 0.75 }
    })
    if (options.pointer !== false) {
      const pw = round(diameter * 0.045)
      const ph = round(diameter * 0.028)
      const spun = spinPointer([round(cx - pw / 2), round(cy - diameter / 2 - 4), pw, ph], 180)
      elements.push({
        elementId: 'wheel-pointer',
        elementType: 'shape',
        shapeName: 'triangle',
        bounds: spun.bounds,
        rotation: spun.rotation,
        allowOverflow: overflow,
        fill: { type: 'solid', color: accent }
      })
    }
  }

  if (!isDial) {
  elements.push({
    elementId: 'wheel-halo',
    elementType: 'shape',
    shapeName: 'ellipse',
    bounds: [round(cx - diameter / 2 - 26), round(cy - diameter / 2 - 26), diameter + 52, diameter + 52],
    rotation: 0,
    // 光晕边缘 alpha 已归零，出血是设计意图：sidebar 贴左时 halo 必然伸出画布
    allowOverflow: true,
    fill: {
      type: 'gradient',
      gradientType: 'radial',
      angle: 0,
      stops: [
        { position: 0, color: `${accent}33` },
        { position: 0.62, color: `${accent}12` },
        { position: 1, color: `${accent}00` }
      ]
    }
  })

  for (let index = 0; index < n; index += 1) {
    const state = mode === 'cover' ? 'upcoming' : mode === 'end' ? 'done' : index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'upcoming'
    elements.push({
      elementId: `wheel-sector-${index}`,
      elementType: 'shape',
      shapeName: 'custom',
      viewBox: [diameter, diameter],
      path: compassSectorPath(diameter, outerR, innerR, 270 + span * index, span, gapDeg),
      bounds: square,
      rotation,
      allowOverflow: overflow,
      fill:
        style === 'mechanical'
          ? state === 'active'
            ? { type: 'gradient', angle: 135, stops: [{ position: 0, color: accent }, { position: 0.6, color: accent }, { position: 1, color: pack.gradEnd }] }
            : { type: 'solid', color: palette[index % palette.length] }
          : { type: 'solid', color: state === 'active' ? accent : base },
      opacity:
        style === 'mechanical'
          ? state === 'active'
            ? 1
            : state === 'done'
              ? 0.55
              : 0.9
          : state === 'active'
            ? 1
            : state === 'done'
              ? theme === 'light'
                ? 0.62
                : 0.5
              : theme === 'light'
                ? 0.2
                : 0.16,
      ...(style === 'mechanical'
        ? { stroke: { color: state === 'active' ? '#F6E4A8' : '#16293A', width: state === 'active' ? 0.9 : 0.6 } }
        : {}),
      shadow: { color: theme === 'light' ? '#0B1A2E40' : '#00000066', blur: round(diameter * 0.07), offset: [0, round(diameter * 0.035)] }
    })
  }

  if (style === 'mechanical') {
    const bezelOut = round(diameter * 0.5)
    const bezelIn = round(diameter * 0.452)
    elements.push({
      elementId: 'wheel-bezel',
      elementType: 'shape',
      shapeName: 'custom',
      viewBox: [diameter, diameter],
      path: compassRingPath(diameter, bezelOut, bezelIn),
      bounds: square,
      rotation: 0,
      allowOverflow: overflow,
      fill: { type: 'solid', color: '#22384B' },
      stroke: { color: '#54708A', width: 0.75 },
      opacity: 0.92,
      shadow: { color: '#000000AA', blur: round(diameter * 0.07), offset: [0, round(diameter * 0.035)] }
    })
  }

  elements.push({
    elementId: 'wheel-hub',
    elementType: 'shape',
    shapeName: 'ellipse',
    bounds: [round(cx - hubR), round(cy - hubR), hubR * 2, hubR * 2],
    rotation: 0,
    allowOverflow: overflow,
    fill: {
      type: 'gradient',
      gradientType: 'radial',
      angle: 0,
      stops: [
        { position: 0, color: hubFrom },
        { position: 1, color: hubTo }
      ]
    },
    shadow: { color: theme === 'light' ? '#0B1A2E66' : '#00000099', blur: round(diameter * 0.06), offset: [0, round(diameter * 0.03)] }
  })

  const ringR = round(diameter * 0.315 * (pulse ? 1.12 : 1))
  elements.push({
    elementId: 'wheel-hub-ring',
    elementType: 'shape',
    shapeName: 'ellipse',
    bounds: [round(cx - ringR), round(cy - ringR), ringR * 2, ringR * 2],
    rotation: 0,
    allowOverflow: overflow,
    fill: { type: 'none' },
    border: { color: accent, width: pulse ? 2 : 1.25 },
    opacity: pulse ? 1 : 0.75
  })

  if (options.pointer !== false) {
    const c = diameter / 2
    const half = round(diameter * 0.034)
    elements.push({
      elementId: 'wheel-pointer',
      elementType: 'shape',
      shapeName: 'custom',
      viewBox: [diameter, diameter],
      path: `M${c},${round(c - diameter * 0.44)} L${c + half},2 L${c - half},2 Z`,
      bounds: square,
      rotation: intra,
      allowOverflow: overflow,
      fill:
        style === 'mechanical'
          ? { type: 'gradient', angle: 90, stops: [{ position: 0, color: accent }, { position: 1, color: pack.gradEnd }] }
          : { type: 'solid', color: theme === 'light' ? '#102745' : '#F6F4EF' },
      shadow: { color: '#00000059', blur: round(diameter * 0.025), offset: [0, 2] }
    })
  }
  }

  const mark = options.hubMark ?? (mode === 'cover' ? Array.from(chapters[0] ?? '').slice(0, 4).join('') : mode === 'end' ? '结' : String(activeIndex + 1).padStart(2, '0'))
  const hubInk = options.hubMarkColor ?? (isDial ? '#2A3440' : paper)
  const markLength = Array.from(mark).length
  const markSize = markLength <= 2 ? 0.19 : markLength === 3 ? 0.15 : markLength === 4 ? 0.115 : 0.09
  if (markLength > 6) warnings.push(`hubMark「${mark}」超过 6 字，轮毂里会显得挤`)
  const showName = options.showName !== false
  // 主字框要容得下行高（字号 ×1.28），副行紧贴其下；整组（主字+副行）关于轮心上下对称，
  // 同时主字自身中心离轮心不超过 10pt（动效审计的居中判据）
  const markH = round(diameter * markSize * 1.45)
  const subFont = Math.max(8, Math.min(13, round(diameter * 0.045)))
  const subH = Math.min(20, round(subFont * 1.5))
  const hubGap = 0
  const groupH = markH + (showName ? hubGap + subH : 0)
  const markY = cy - groupH / 2
  elements.push({
    elementId: 'wheel-hub-mark',
    elementType: 'text',
    bounds: [round(cx - diameter * 0.3), markY, round(diameter * 0.6), markH],
    rotation: 0,
    allowOverflow: overflow,
    content: {
      text: mark,
      fontSize: round(diameter * markSize),
      bold: true,
      color: hubInk,
      fontFamily,
      padding: [0, 0, 0, 0],
      align: ['center', 'middle']
    }
  })

  if (options.showName !== false) {
    const name = mode === 'cover' ? '目录' : chapters[mode === 'end' ? n - 1 : activeIndex] ?? ''
    const shown = Array.from(name).slice(0, 10).join('')
    if (Array.from(name).length > 10) warnings.push(`章名「${name}」超过 10 字，轮毂副行已截断为「${shown}」`)
    elements.push({
      elementId: 'wheel-hub-sub',
      elementType: 'text',
      bounds: [round(cx - diameter * 0.3), cy + groupH / 2 - subH, round(diameter * 0.6), subH],
      rotation: 0,
      allowOverflow: overflow,
      content: {
        text: shown,
        fontSize: subFont,
        color: hubInk,
        fontFamily,
        padding: [0, 0, 0, 0],
        align: ['center', 'middle']
      }
    })
  }

  const textWarnings: CompassWheelRecipe['textWarnings'] = []
  for (const box of options.texts ?? []) {
    assert(Array.isArray(box.bounds) && box.bounds.length === 4 && box.bounds.every((v) => Number.isFinite(v)), `texts[${box.id}] 的 bounds 须为 4 个数字`)
    if (cornersInsideHub(box.bounds, cx, cy, hubR - 1)) continue
    const reach = rectCircleGap(box.bounds, cx, cy, diameter / 2)
    if (reach < 12) {
      textWarnings.push({
        id: box.id,
        gap: round(reach),
        message: `正文「${box.id}」距轮盘外沿 ${round(reach)}pt（< 12pt）${reach < 0 ? '，已与轮盘重叠' : ''}；请移进正文安全区 [${zone.join(', ')}]`
      })
    }
  }

  return {
    mode,
    chapterCount: n,
    activeIndex,
    rotation,
    pulse,
    center: [round(cx), round(cy)],
    diameter,
    bounds: square,
    placement,
    textZone: zone,
    elementIds: elements.map((element) => String(element.elementId)),
    elements,
    textWarnings,
    morph: {
      sharedElementIds: elements.map((element) => String(element.elementId)),
      transitionMs: [1200, 2000],
      note: `各页元素同名，Morph 按对象插值。轮盘只在换章时转 ${round(span)}° 的整数倍，指针始终指向当前章；目标页这些元素不要加入场动画。`
    },
    warnings
  }
}

export interface CompassPlanEntry {
  /** 页文件，如 pages/03.page。 */
  page: string
  /** cover / end，或章下标（0 起）。 */
  chapter: number | 'cover' | 'end'
  placement?: CompassPlacement
}

export interface CompassWheelSlot {
  page: string
  mode: CompassMode
  activeIndex: number
  rotation: number
  /** 该页是否进入新章（轮缘脉冲）。 */
  pulse: boolean
  /** 相对上一页的转角（度，−180..180]，首页为 null。 */
  delta: number | null
  placement: CompassPlacement
}

/**
 * 整册排程：按「每页属于哪一章」推导每页的轮盘角度与脉冲。
 * 换章才转、章内不动；跳章（0→2）与回卷（末章→更前）会给出提醒。
 */
export function buildCompassSchedule(chapters: string[], plan: CompassPlanEntry[]): { slots: CompassWheelSlot[]; warnings: string[] } {
  assert(Array.isArray(plan) && plan.length > 0, 'plan 不能为空')
  const span = compassSectorAngle(chapters.length)
  const warnings: string[] = []
  const seen = new Set<string>()
  const slots: CompassWheelSlot[] = []
  plan.forEach((entry, index) => {
    assert(typeof entry.page === 'string' && entry.page.trim() !== '', `plan[${index}].page 不能为空`)
    assert(!seen.has(entry.page), `plan 里页重复：${entry.page}`)
    seen.add(entry.page)
    const mode: CompassMode = entry.chapter === 'cover' ? 'cover' : entry.chapter === 'end' ? 'end' : 'chapter'
    const activeIndex = mode === 'cover' ? 0 : mode === 'end' ? chapters.length - 1 : (entry.chapter as number)
    assert(activeIndex >= 0 && activeIndex < chapters.length, `plan[${index}] 的章下标越界：${entry.chapter}`)
    const rotation = compassWheelRotation(chapters.length, activeIndex)
    const previous = slots[index - 1]
    let delta: number | null = null
    if (previous && previous.mode !== 'cover' && mode !== 'cover') {
      const raw = rotation - previous.rotation
      delta = round((((raw + 540) % 360) + 360) % 360 - 180)
      delta = delta === -180 ? 180 : delta
    }
    const entered = mode === 'chapter' && previous !== undefined && previous.mode !== 'cover' && previous.activeIndex !== activeIndex
    if (entered && activeIndex - previous.activeIndex > 1) {
      warnings.push(`${entry.page}：从第 ${previous.activeIndex + 1} 章直接跳到第 ${activeIndex + 1} 章，轮盘一次跨过 ${activeIndex - previous.activeIndex} 个扇叶（扇叶角 ${span}°）`)
    }
    if (entered && activeIndex < previous.activeIndex) {
      warnings.push(`${entry.page}：轮盘回卷（第 ${previous.activeIndex + 1} 章 → 第 ${activeIndex + 1} 章）；正向播放的演示里应只向前走`)
    }
    slots.push({ page: entry.page, mode, activeIndex, rotation, pulse: entered && activeIndex > 0, delta, placement: entry.placement ?? 'sidebar' })
  })
  const rotated = slots.slice(1).filter((slot) => slot.delta !== null && Math.abs(slot.delta as number) > 0.01)
  if (rotated.length === 0) warnings.push('整册轮盘一次都不转：所有页都在同一章，或全是封面/结尾页')
  return { slots, warnings }
}
