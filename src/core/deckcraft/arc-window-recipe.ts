/**
 * buildArcWindowRecipe — 弧形亮窗（折射窗轮盘）的代码级配方生成器。
 *
 * 纯函数：输入图片、预设与旋转，输出「页面背景 + 顶层满幅图 + 压暗 + 轮盘」
 * 的完整 PPTD 元素配方，可直接交给 `ppt_edit add_element`。
 * 常量（viewBox / path / 预设 / 阴影 / 压暗 / 出血）与
 * skills/ppt-maker/reference/deckcraft/arc-window-wheel.json 保持一致，
 * tests/arc-window-recipe.test.ts 有防漂移对拍；换几何用该文档的自绘生成器。
 *
 * 机制（2026-12-09 实测，wheel-fill-lab 32 页 + wheel-rot-test 网格）：
 *  - 轮盘 `fill: { type: 'slideBackground' }` 折射页面背景；背景 `fillRect`
 *    负出血让两层取景不同，扇叶才读成「弧形亮窗」而不是贴片。
 *  - 压暗层是亮窗感的主要来源（去掉后亮度反转 −20.6），必须在轮盘下层。
 *  - 阴影贡献浮起不贡献亮度（无阴影 lift +85.0 vs +84.1）。
 *  - 文本必须避开环带（innerR-4..outerR+4）：白字压亮扇叶不可读。
 *  - Morph 中窗内容随扇叶拧动、落定回正；相邻页 45–90° 步进最稳。
 */

export type ArcWindowFillVariant = 'refract' | 'refractWithBorder' | 'image' | 'frosted' | 'wireframe'
export type ArcWindowPreset = 'standard' | 'shrunk' | 'mid' | 'giant' | 'closing' | 'custom'

export interface ArcWindowTextBox {
  /** 文本元素 elementId，仅用于回报告警。 */
  id: string
  /** 文本框 [x, y, w, h]。 */
  bounds: [number, number, number, number]
}

export interface ArcWindowRecipeOptions {
  /** 工程内图片路径：同时用作页面背景（被折射层）与顶层满幅图。 */
  image: string
  preset?: ArcWindowPreset
  /** preset 为 custom 时必填：[x, y, w, h]，h 须 ≈ w × 0.9989333（path 的高宽比）。 */
  bounds?: [number, number, number, number]
  /** 轮盘旋转（度）。 */
  rotation?: number
  /** 填充变体，默认 refract（模板原样：useBgFill + 阴影）。 */
  variant?: ArcWindowFillVariant
  /** 背景出血 [l, t, r, b]，默认 [0, -0.09, 0, -0.09]；负值向外出血。 */
  bleed?: [number, number, number, number]
  /** 压暗层开关，默认 true。false 会退化成暗窗（b4 实测 −20.6），确认是设计意图再关。 */
  veil?: boolean
  /** 阴影开关，默认 true（blur 43pt / 黑 67%，与模板逐值一致）。 */
  shadow?: boolean
  /** 描边：wireframe 默认 2pt、refractWithBorder 默认 1.5pt（琥珀色），false 关闭。 */
  border?: { color?: string; width?: number } | false
  /** 待安全校验的文本框：落进环带会在 warnings 里逐条报出。 */
  texts?: ArcWindowTextBox[]
  /** 下一页的轮盘角度：转角差 > 90° 时提示 Morph 内容拧动风险。 */
  nextRotation?: number
  /** 画布 [w, h]，默认 [960, 540]；只支持 16:9，预设按 w/960 等比缩放。 */
  canvas?: [number, number]
}

export interface ArcWindowTextZone {
  id: string
  safe: boolean
  /** hole=轮盘内洞（安全）/ outside=轮盘外（安全）/ ring=环带（危险，白字压亮扇叶）。 */
  region: 'hole' | 'outside' | 'ring'
}

export interface ArcWindowRecipe {
  preset: ArcWindowPreset
  variant: ArcWindowFillVariant
  rotation: number
  canvas: [number, number]
  geometry: {
    bounds: [number, number, number, number]
    center: [number, number]
    outerR: number
    innerR: number
    /** 4 片扇叶 ⇒ 4 重对称，rot mod 90 外观一致。 */
    symmetryDeg: number
    viewBox: [number, number]
  }
  /** 页面背景 patch：交给 update_page { patch: { background } }。 */
  background: Record<string, unknown>
  elementIds: string[]
  /** 自下而上：page-pic → page-veil → wheel-1。 */
  elements: Array<Record<string, unknown>>
  textZones: ArcWindowTextZone[]
  /** 直接复制到 deck.pptd 的 export.transition 用 morph；目标页共用元素不得带入场动画。 */
  morph: { sharedElementIds: string[]; transition: string }
  /** 旋转读法：4 重对称 / Morph 内容取向。 */
  reading: string
  warnings: string[]
}

/** SS40 模板路径归一化产物（arc-window-wheel.json geometry，勿手改）。 */
export const ARC_WINDOW_VIEWBOX: [number, number] = [1000, 998.9333]
export const ARC_WINDOW_PATH =
  'M749.918 502.916 L1000 502.916 L997.891 547.45 C975.345 784.328 787.586 973.035 551.139 997.048 L516.097 998.817 L516.097 748.735 L525.569 748.257 C643.793 736.251 737.673 641.897 748.946 523.458 Z M0 502.916 L250.082 502.916 L251.054 523.458 C262.327 641.897 356.207 736.251 474.431 748.257 L486.202 748.851 L486.202 998.933 L448.861 997.048 C212.414 973.035 24.655 784.328 2.109 547.45 Z M516.097 0.116 L551.139 1.885 C787.586 25.898 975.345 214.606 997.891 451.483 L998.911 473.021 L748.595 473.021 L745.607 452.126 C725.047 344.822 635.912 261.882 525.569 250.676 L516.097 250.198 Z M486.202 0 L486.202 250.082 L474.431 250.676 C364.089 261.882 274.953 344.822 254.393 452.126 L251.405 473.021 L1.089 473.021 L2.109 451.483 C24.655 214.606 212.414 25.898 448.861 1.885 Z'
export const ARC_WINDOW_INNER_RATIO = 0.25
export const ARC_WINDOW_OUTER_RATIO = 0.5
export const ARC_WINDOW_SYMMETRY_DEG = 90
/** path 高宽比：bounds 的 h 须 = w × 此值。 */
export const ARC_WINDOW_ASPECT = 0.9989333

export const ARC_WINDOW_SHADOW = { color: '#000000AB', blur: 43, offset: [0, 0] } as const
export const ARC_WINDOW_VEIL = {
  angle: 180,
  stops: [
    { position: 0, color: '#00000024' },
    { position: 1, color: '#000000F0' }
  ]
} as const
export const ARC_WINDOW_BLEED: [number, number, number, number] = [0, -0.09, 0, -0.09]
export const ARC_WINDOW_TOP_PIC_BOUNDS: [number, number, number, number] = [-4.2, 0, 968.3, 540]
export const ARC_WINDOW_VEIL_BOUNDS: [number, number, number, number] = [-4.17, 0, 964.2, 540]
export const ARC_WINDOW_TOP_CROP = 0.06731

/** 5 档实测预设（canvas [960, 540]，来自 arc-window-wheel.json presets）。 */
export const ARC_WINDOW_PRESETS: Record<
  'standard' | 'shrunk' | 'mid' | 'giant' | 'closing',
  { bounds: [number, number, number, number]; effect: string }
> = {
  standard: {
    bounds: [498.4, -331, 1161.2, 1160],
    effect: '扇叶压在右半屏，内洞在画布外；左栏文字安全'
  },
  shrunk: {
    bounds: [263.5, 179.3, 455.3, 454.8],
    effect: '外径 < 画布半对角，四叶全见；左栏必须收窄到 x<263'
  },
  mid: {
    bounds: [528.4, -337, 1161.2, 1160],
    effect: '比 standard 右移 30pt，扇叶更靠右'
  },
  giant: {
    bounds: [-438.3, -647.3, 1836.5, 1834.6],
    effect: '内洞覆盖画布中部，四角露出亮弧；文本栏须整体在洞内'
  },
  closing: {
    bounds: [-407, -616, 1773.9, 1772],
    effect: '比 giant 小一圈；文本栏须右移到 x≥84 才完全在洞内'
  }
}

export class ArcWindowRecipeError extends Error {
  readonly code = 'ArcWindowRecipeError'
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new ArcWindowRecipeError(message)
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/** 两角之差归一到 (−180, 180]，用于读 Morph 转角。 */
export function arcWindowDeltaDeg(from: number, to: number): number {
  const raw = to - from
  const wrapped = ((raw % 360) + 540) % 360 - 180
  return wrapped === -180 ? 180 : wrapped
}

function samplePoints(bounds: [number, number, number, number], steps = 8): Array<[number, number]> {
  const [x, y, w, h] = bounds
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      pts.push([x + (w * i) / steps, y + (h * j) / steps])
    }
  }
  return pts
}

function classifyTextBox(
  box: ArcWindowTextBox,
  center: [number, number],
  innerR: number,
  outerR: number
): ArcWindowTextZone {
  const band: [number, number] = [innerR - 4, outerR + 4]
  let inHole = true
  let inOutside = true
  for (const [px, py] of samplePoints(box.bounds)) {
    const r = Math.hypot(px - center[0], py - center[1])
    if (r >= band[0]) inHole = false
    if (r <= band[1]) inOutside = false
    if (!inHole && !inOutside) break
  }
  const region: ArcWindowTextZone['region'] = inHole ? 'hole' : inOutside ? 'outside' : 'ring'
  return { id: box.id, safe: region !== 'ring', region }
}

function resolveGeometry(
  options: ArcWindowRecipeOptions,
  scale: number
): { bounds: [number, number, number, number]; center: [number, number]; outerR: number; innerR: number } {
  const preset = options.preset ?? 'standard'
  if (preset === 'custom') {
    const bounds = options.bounds
    assert(bounds !== undefined, 'preset 为 custom 时必须给 bounds [x, y, w, h]')
    const [x, y, w, h] = bounds
    assert(
      w > 0 && h > 0 && Number.isFinite(x) && Number.isFinite(y),
      'bounds 须为有限数字且 w/h > 0'
    )
    assert(
      Math.abs(h / w - ARC_WINDOW_ASPECT) <= 0.003,
      `custom bounds 的高宽比须 ≈ ${String(ARC_WINDOW_ASPECT)}（path 的高宽比），当前 ${String(h / w)}`
    )
    return { bounds, center: [x + w / 2, y + h / 2], outerR: w / 2, innerR: w / 4 }
  }
  const presetBounds = ARC_WINDOW_PRESETS[preset].bounds
  const bounds: [number, number, number, number] = [
    presetBounds[0] * scale,
    presetBounds[1] * scale,
    presetBounds[2] * scale,
    presetBounds[3] * scale
  ]
  return {
    bounds,
    center: [bounds[0] + bounds[2] / 2, bounds[1] + bounds[3] / 2],
    outerR: bounds[2] / 2,
    innerR: bounds[2] / 4
  }
}

function wheelFill(variant: ArcWindowFillVariant, image: string): Record<string, unknown> {
  switch (variant) {
    case 'refract':
    case 'refractWithBorder':
      return { type: 'slideBackground' }
    case 'image':
      return { type: 'image', src: image }
    case 'frosted':
      return { type: 'solid', color: '#FFFFFF' }
    case 'wireframe':
      return { type: 'none' }
  }
}

export function buildArcWindowRecipe(options: ArcWindowRecipeOptions): ArcWindowRecipe {
  assert(nonEmptyString(options.image), 'image 须为工程内非空图片路径')
  const canvas = options.canvas ?? [960, 540]
  assert(
    canvas.length === 2 && canvas[0] > 0 && canvas[1] > 0 && Number.isFinite(canvas[0]) && Number.isFinite(canvas[1]),
    'canvas 须为 [w, h] 正数'
  )
  assert(Math.abs(canvas[0] / canvas[1] - 960 / 540) <= 0.01, 'canvas 须为 16:9（预设按 960×540 等比缩放）')
  const scale = canvas[0] / 960

  const preset: ArcWindowPreset = options.preset ?? 'standard'
  assert(
    preset === 'custom' || Object.prototype.hasOwnProperty.call(ARC_WINDOW_PRESETS, preset),
    `未知预设 ${String(preset)}`
  )
  const variant: ArcWindowFillVariant = options.variant ?? 'refract'
  assert(
    ['refract', 'refractWithBorder', 'image', 'frosted', 'wireframe'].includes(variant),
    `未知填充变体 ${String(variant)}`
  )
  const rotation = options.rotation ?? 0
  assert(Number.isFinite(rotation), 'rotation 须为有限数字')
  const bleed = options.bleed ?? ARC_WINDOW_BLEED
  assert(
    bleed.length === 4 &&
      bleed.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1),
    'bleed 须为 4 个绝对值 < 1 的数字 [l, t, r, b]'
  )

  const { bounds, center, outerR, innerR } = resolveGeometry(options, scale)
  const warnings: string[] = []

  // 层 1：页面背景（被折射层，负出血让两层取景不同）
  const background = { type: 'image', src: options.image, fillRect: Array.from(bleed) }

  const elements: Array<Record<string, unknown>> = []
  const elementIds: string[] = []

  // 层 2：顶层满幅图（略大于画布 + 上下对称裁 6.7%，避开边缘采样带）
  elementIds.push('page-pic')
  elements.push({
    elementId: 'page-pic',
    elementType: 'image',
    src: options.image,
    bounds: [ARC_WINDOW_TOP_PIC_BOUNDS[0] * scale, 0, ARC_WINDOW_TOP_PIC_BOUNDS[2] * scale, canvas[1]],
    fit: { mode: 'cover' },
    crop: { top: ARC_WINDOW_TOP_CROP, bottom: ARC_WINDOW_TOP_CROP },
    rotation: 0,
    opacity: 1,
    allowOverflow: true
  })

  // 层 3：压暗层（亮窗感的主要来源，必须在轮盘下层）
  const useVeil = options.veil !== false
  if (useVeil) {
    elementIds.push('page-veil')
    elements.push({
      elementId: 'page-veil',
      elementType: 'shape',
      shapeName: 'rect',
      bounds: [ARC_WINDOW_VEIL_BOUNDS[0] * scale, 0, ARC_WINDOW_VEIL_BOUNDS[2] * scale, canvas[1]],
      fill: { type: 'gradient', angle: ARC_WINDOW_VEIL.angle, stops: Array.from(ARC_WINDOW_VEIL.stops) },
      rotation: 0,
      opacity: 1,
      allowOverflow: true
    })
  } else {
    warnings.push('压暗层已关闭：实测去掉压暗后亮窗反转成暗窗（lift −20.6），确认是设计意图再用')
  }

  // 层 4：轮盘（4 片环形扇叶，折射页面背景）
  const borderDefault: { color: string; width: number } | null =
    variant === 'wireframe'
      ? { color: '#E0A24A', width: 2 }
      : variant === 'refractWithBorder'
        ? { color: '#E0A24A', width: 1.5 }
        : null
  const borderSpec =
    options.border === false
      ? null
      : options.border !== undefined
        ? { color: options.border.color ?? '#E0A24A', width: options.border.width ?? borderDefault?.width ?? 1.5 }
        : borderDefault
  const wheel: Record<string, unknown> = {
    elementId: 'wheel-1',
    elementType: 'shape',
    shapeName: 'custom',
    viewBox: Array.from(ARC_WINDOW_VIEWBOX),
    path: ARC_WINDOW_PATH,
    bounds: Array.from(bounds),
    fill: wheelFill(variant, options.image),
    rotation,
    opacity: variant === 'frosted' ? 0.16 : 1,
    allowOverflow: true
  }
  if (borderSpec !== null) wheel.border = borderSpec
  if (options.shadow !== false) wheel.shadow = { color: ARC_WINDOW_SHADOW.color, blur: ARC_WINDOW_SHADOW.blur, offset: Array.from(ARC_WINDOW_SHADOW.offset) }
  elementIds.push('wheel-1')
  elements.push(wheel)

  if (variant === 'frosted') {
    warnings.push('磨砂变体提亮但洗掉内容（contS 0.63）：只用于环带内容无关紧要的氛围页')
  }
  if (Math.abs(bleed[1]) > 0.4 || Math.abs(bleed[3]) > 0.4) {
    warnings.push('出血量超过 0.4：两层取景差过大，扇叶里的画面会被拉得过狠（实测 0.25 为强折射上限）')
  }

  // 文本安全区：任一采样点落进环带（innerR-4..outerR+4）即危险
  const textZones: ArcWindowTextZone[] = []
  for (const box of options.texts ?? []) {
    const zone = classifyTextBox(box, center, innerR, outerR)
    textZones.push(zone)
    if (!zone.safe) {
      const hint =
        preset === 'giant' || preset === 'closing'
          ? '巨轮预设文本须整体在洞内（常需整栏右移到 x ≥ 84）'
          : '收窄或右移文本栏'
      warnings.push(
        `文本 ${box.id} 落入轮盘环带（r ∈ ${String(Math.round(innerR - 4))}..${String(Math.round(outerR + 4))}），白字压亮扇叶不可读；${hint}，判据 r < innerR - 4 或 r > outerR + 4`
      )
    }
  }

  // Morph 旋转读法
  if (options.nextRotation !== undefined) {
    assert(Number.isFinite(options.nextRotation), 'nextRotation 须为有限数字')
    const delta = arcWindowDeltaDeg(rotation, options.nextRotation)
    const abs = Math.abs(delta)
    if (abs > 90 && abs < 350) {
      warnings.push(
        `到下一页轮盘转角差 ${String(Math.round(delta))}° 偏大：折射窗 Morph 中窗内容会跟着拧动抢戏；建议 45–90° 步进，或让差值为 90 的整数倍（读成持续旋转）`
      )
    }
  }

  return {
    preset,
    variant,
    rotation,
    canvas: [canvas[0], canvas[1]],
    geometry: {
      bounds: [bounds[0], bounds[1], bounds[2], bounds[3]],
      center: [center[0], center[1]],
      outerR,
      innerR,
      symmetryDeg: ARC_WINDOW_SYMMETRY_DEG,
      viewBox: [ARC_WINDOW_VIEWBOX[0], ARC_WINDOW_VIEWBOX[1]]
    },
    background,
    elementIds,
    elements,
    textZones,
    morph: {
      sharedElementIds: elementIds.slice(),
      transition: 'morph'
    },
    reading:
      '4 片扇叶 ⇒ 4 重对称：相邻页 rot 差 90°×k 读成持续旋转、差 15–30° 读成姿态变化；Morph 中窗内容随扇叶拧动、落定回正（内容盘则始终随盘转——那是 ppt_wheel_recipe 的语义）',
    warnings
  }
}
