/**
 * 视觉平衡静态分析（只读，不渲染）。
 *
 * 直接读 PPTD 模型算可量化的视觉指标，把"看着有点平/有点花"变成可核对的数字。
 * 不做像素分析（引擎侧没有 PNG 解码依赖，且 LibreOffice 渲染受环境影响），
 * 只从工程数据推导：字号阶梯、色彩数、字体族数、页密度、卡片同构、AI 味骨架。
 *
 * 全部阈值来自 `skills/ppt-maker/reference/deckcraft/visual-quality-playbook.md`，
 * 改阈值先改那份文档。
 */
import type { Page, Presentation } from '../pptd/schema.js'

export type BalanceSeverity = 'blocker' | 'warning' | 'info'

export type BalanceCategory =
  | 'type-scale'
  | 'color'
  | 'font-family'
  | 'density'
  | 'card-pattern'
  | 'ai-cliche'
  | 'rhythm'
  | 'background'
  | 'gradient'
  | 'image-distort'
  | 'wheel-nav'
  | 'chart'
  | 'input'

export interface BalanceIssue {
  severity: BalanceSeverity
  category: BalanceCategory
  page: number
  elementId?: string
  description: string
  suggestion: string
}

export interface PageMetrics {
  page: number
  path: string
  elementCount: number
  textCount: number
  imageCount: number
  /** 文字元素 bounds 面积和 / 画布面积（不是像素留白，是文字占位率）。 */
  textAreaRatio: number
  fontSizes: number[]
  /** 页内字号极差：最大/最小（≥1.3 才算有层级）。 */
  typeScaleRatio: number | null
  colors: string[]
  fontFamilies: string[]
}

export interface VisualBalanceReport {
  ok: true
  pages: PageMetrics[]
  issues: BalanceIssue[]
  summary: {
    pageCount: number
    fontFamilyCount: number
    fontFamilies: string[]
    colorCount: number
    colors: string[]
    /** 全篇字号集合（去重升序）。 */
    fontSizeLevels: number[]
    blockers: number
    warnings: number
    infos: number
  }
  limitations: string[]
}

const CANVAS_FALLBACK: [number, number] = [960, 540]

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function collectColor(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') {
    if (/^#(?:[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(value)) out.add(value.slice(0, 7).toUpperCase())
    return
  }
  const rec = asRecord(value)
  if (!rec) return
  for (const [key, inner] of Object.entries(rec)) {
    if (/color|fill|stroke|background|border|shadow|gradient|stops/i.test(key) || typeof inner === 'object') {
      collectColor(inner, out)
    }
  }
}

function collectFontFamily(value: unknown, out: Set<string>): void {
  const rec = asRecord(value)
  if (!rec) return
  const family = rec.fontFamily
  if (typeof family === 'string' && family.trim() !== '') out.add(family.trim())
  for (const inner of Object.values(rec)) {
    if (typeof inner === 'object') collectFontFamily(inner, out)
  }
}

function fontSizeOf(element: Record<string, unknown>): number | null {
  const content = asRecord(element.content)
  const size = content?.fontSize ?? element.fontSize
  return typeof size === 'number' && Number.isFinite(size) && size > 0 ? size : null
}

/* ------------------------------------------------------------------ *
 * 颜色聚类：同色系多阶（伪立体叠层、同色系图表）不应算成多个颜色。
 * 按 HSL 的色相桶 + 明度档聚类，避免把 #14293F/#17324D/#1D4266 判成 3 色。
 * ------------------------------------------------------------------ */

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9A-Fa-f]{6})$/.exec(hex)
  if (!m) return null
  const v = parseInt(m[1], 16)
  return [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
  else if (max === gn) h = ((bn - rn) / d + 2) / 6
  else h = ((rn - gn) / d + 4) / 6
  return [h * 360, s, l]
}

/** 把颜色压成"色系桶"：低饱和（近灰）按明度分档，其余按色相 40° 一桶。 */
function colorBucket(hex: string): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  const [h, s, l] = rgbToHsl(...rgb)
  if (s < 0.12) return `neutral:${Math.round(l * 6)}`
  // 色相桶 + 明度粗分，同色系不同明度归一类
  return `hue:${Math.round(h / 40)}:${Math.round(l * 3)}`
}

/** 把原始颜色列表按色系聚类，返回代表色（每桶取第一个出现者）。 */
function clusterColors(colors: Iterable<string>): string[] {
  const seen = new Map<string, string>()
  for (const c of colors) {
    const bucket = colorBucket(c)
    if (!seen.has(bucket)) seen.set(bucket, c)
  }
  return [...seen.values()]
}

/**
 * 文字覆盖面积：网格并集法。
 * 叠层元素（伪立体 5–6 层几乎完全重叠）若直接累加 bounds 面积会超过画布 100%，
 * 这里把画布切成网格，标记被任一文字覆盖的格子，得到真实的覆盖比例。
 */
const GRID = 40

function textUnionRatio(rects: Array<[number, number, number, number]>, cw: number, ch: number): number {
  if (rects.length === 0) return 0
  const cellW = cw / GRID
  const cellH = ch / GRID
  let covered = 0
  for (let gy = 0; gy < GRID; gy += 1) {
    const cy = (gy + 0.5) * cellH
    for (let gx = 0; gx < GRID; gx += 1) {
      const cx = (gx + 0.5) * cellW
      let hit = false
      for (const [x, y, w, h] of rects) {
        if (cx >= x && cx <= x + w && cy >= y && cy <= y + h) {
          hit = true
          break
        }
      }
      if (hit) covered += 1
    }
  }
  return covered / (GRID * GRID)
}

function isCardLike(element: Record<string, unknown>): boolean {
  if (element.elementType !== 'shape') return false
  const fill = asRecord(element.fill)
  const bounds = element.bounds
  if (!Array.isArray(bounds) || bounds.length !== 4) return false
  const [, , w, h] = bounds as number[]
  // 卡片：有填充、尺寸像卡片块（宽 120–520pt、高 60–260pt）
  return fill !== null && typeof w === 'number' && typeof h === 'number' && w >= 120 && w <= 520 && h >= 60 && h <= 260
}

/**
 * 相对亮度（WCAG）。用于「背景不得比内容抢眼」的抽离测试。
 */
function luminance(hex: string): number | null {
  const rgb = hexToRgb(hex)
  if (!rgb) return null
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** 对比度 1–21。 */
function contrastRatio(a: string, b: string): number | null {
  const la = luminance(a)
  const lb = luminance(b)
  if (la === null || lb === null) return null
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

/** 页面背景的代表色（solid 取 color，gradient 取第一个 stop）。 */
function backgroundBaseColor(page: Page): string | null {
  const bg = asRecord(page.background)
  if (!bg) return null
  if (bg.type === 'solid' && typeof bg.color === 'string') return bg.color.slice(0, 7)
  if (bg.type === 'gradient' && Array.isArray(bg.stops)) {
    const first = asRecord(bg.stops[0])
    if (first && typeof first.color === 'string') return first.color.slice(0, 7)
  }
  return null
}

/** 背景是否为深色（L < 0.2）。深色页占比过高会在亮会场和打印时失效。 */
function isDarkBackground(page: Page): boolean {
  const base = backgroundBaseColor(page)
  if (!base) return false
  const l = luminance(base)
  return l !== null && l < 0.2
}

function gradientAngleOf(element: Record<string, unknown>): number | null {
  const fill = asRecord(element.fill)
  if (!fill || fill.type !== 'gradient') return null
  return typeof fill.angle === 'number' ? fill.angle : 0
}

/* ------------------------------------------------------------------ *
 * 图表选型规则（选图决策树）
 *
 * 五种表达关系 ↔ 五种图。最常见的失败不是做得不好，是配错了：
 * 销售额用饼图、构成用折线、趋势用柱状，读者得先在脑子里换算。
 * 这里只查「能一眼看出错」的硬伤，不猜作者的意图。
 * ------------------------------------------------------------------ */

/** 饼图/环形图的扇区上限：超过 5 类无法辨认。 */
const PIE_MAX_CATEGORIES = 5

interface ChartShape {
  kind: string
  categories: number
  series: number
  /** 3D 视图（bar3D / pie3D 等）会让读数失真。 */
  view3D: boolean
}

/**
 * 图表形态从 PPTD 真实字段读：`data: {cols, rows}` + `series[].type`。
 * 注意 `chartKind` 不是有效字段（图表类型由 series[].type 决定）。
 */
function chartShapeOf(element: Record<string, unknown>): ChartShape | null {
  const data = asRecord(element.data)
  if (!data) return null
  const series = Array.isArray(element.series) ? element.series : []
  if (series.length === 0) return null
  const first = asRecord(series[0])
  const kind = typeof first?.type === 'string' ? first.type : null
  if (!kind) return null
  // 类别数 = 行数（每行一个类别）
  const rows = Array.isArray(data.rows) ? data.rows : []
  const categories = rows.length
  const view3D = element.view3D === true || /3d/i.test(kind)
  return { kind, categories, series: series.length, view3D }
}

function checkChart(chart: ChartShape, pageNumber: number, elementId: string, issues: BalanceIssue[]): void {
  const { kind, categories, series, view3D } = chart

  // 3D 一律干扰读数
  if (view3D) {
    issues.push({
      severity: 'warning',
      category: 'chart',
      page: pageNumber,
      elementId,
      description: `图表用了 3D 视图（${kind}）`,
      suggestion: '去掉 3D：透视会让柱子前后遮挡，读数失真，且显廉价'
    })
  }

  // 饼图/环形图扇区过多
  if ((kind === 'pie' || kind === 'doughnut') && categories > PIE_MAX_CATEGORIES) {
    issues.push({
      severity: 'warning',
      category: 'chart',
      page: pageNumber,
      elementId,
      description: `饼图有 ${categories} 个扇区（阈值 ≤${PIE_MAX_CATEGORIES}）`,
      suggestion: '超过 5 类改用条形图，或把长尾合并为「其他」'
    })
  }

  // 饼图只表达「构成占比」，多系列饼图是把不同总量硬比
  if ((kind === 'pie' || kind === 'doughnut') && series > 1) {
    issues.push({
      severity: 'info',
      category: 'chart',
      page: pageNumber,
      elementId,
      description: `饼图有 ${series} 个系列`,
      suggestion: '饼图只表达一个整体的构成；多系列比较改用堆叠条或分组柱'
    })
  }

  // 单系列折线：如果类别很少且无时间语义，折线会暗示不存在的连续性
  if (kind === 'line' && categories > 0 && categories <= 3) {
    issues.push({
      severity: 'info',
      category: 'chart',
      page: pageNumber,
      elementId,
      description: `折线图只有 ${categories} 个点`,
      suggestion: '点太少时折线暗示的「趋势」不成立，改用柱状图比大小'
    })
  }
}

/* ------------------------------------------------------------------ *
 * 轮盘导航守卫（wheel-nav）
 *
 * 章节页的轮盘靠「遮罩只在视窗开孔 + hub 排在遮罩之下」保证不被正文压住。
 * 这两件事被手改破坏时页面不会报错，只会静默变丑——轮毂被配图吃掉一截、
 * 视窗边露出一条扇段残边、同图并排像复制粘贴。所以在这里按事实拦：
 *   1) 非轮盘元素压住轮毂圆 / 进入视窗（blocker）；首屏遮罩孔=整环时改按外圆判，避免误报
 *   2) hub 排在遮罩之上（warning：遮罩裁不掉它，配图一贴边就压住轮毂）
 *   3) hub 伸出视窗（warning：会被遮罩切边）
 *   4) 同页两张图同源（warning：章节配图与扇段撞图）
 * ------------------------------------------------------------------ */

const WHEEL_ID = /^wheel-/
const WHEEL_HUB_ID = 'wheel-hub'
const WHEEL_MASK_ID = 'wheel-mask'

type Rect = [number, number, number, number]

function rectOf(element: Record<string, unknown>): Rect | null {
  const b = element.bounds
  if (!Array.isArray(b) || b.length !== 4) return null
  const nums = b.map((n) => Number(n))
  return nums.every((n) => Number.isFinite(n)) ? (nums as Rect) : null
}

function rectsOverlap(a: Rect, b: Rect, slack = 0): boolean {
  const ix = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])
  const iy = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])
  return ix > slack && iy > slack
}

function rectContains(outer: Rect, inner: Rect, slack = 0.5): boolean {
  return (
    inner[0] >= outer[0] - slack &&
    inner[1] >= outer[1] - slack &&
    inner[0] + inner[2] <= outer[0] + outer[2] + slack &&
    inner[1] + inner[3] <= outer[1] + outer[3] + slack
  )
}

function rectHitsCircle(rect: Rect, cx: number, cy: number, r: number): boolean {
  const nx = Math.max(rect[0], Math.min(cx, rect[0] + rect[2]))
  const ny = Math.max(rect[1], Math.min(cy, rect[1] + rect[3]))
  const dx = cx - nx
  const dy = cy - ny
  return dx * dx + dy * dy < r * r
}

/**
 * 遮罩路径里最小的那个子矩形就是视窗孔。
 * 配方写的是 `M0,0 H960 V540 H0 Z M0.5,60 H300.5 V520 H0.5 Z`：
 * 第一段是整页纸色，第二段是开孔；封面模式的开孔等于整环包围盒。
 */
function viewportOf(maskPath: unknown): Rect | null {
  if (typeof maskPath !== 'string') return null
  const rects: Rect[] = []
  for (const segment of maskPath.split(/[Zz]/)) {
    const m = /M\s*(-?[\d.]+)[,\s]\s*(-?[\d.]+)\s+H\s*(-?[\d.]+)\s+V\s*(-?[\d.]+)/.exec(segment)
    if (!m) continue
    const x1 = Number(m[1])
    const y1 = Number(m[2])
    const x2 = Number(m[3])
    const y2 = Number(m[4])
    if (![x1, y1, x2, y2].every((n) => Number.isFinite(n))) continue
    rects.push([Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)])
  }
  if (rects.length < 2) return null
  return rects.reduce((a, b) => (a[2] * a[3] <= b[2] * b[3] ? a : b))
}

function checkWheelNav(pageNumber: number, elements: Array<Record<string, unknown>>, issues: BalanceIssue[]): void {
  if (!elements.some((e) => WHEEL_ID.test(String(e.elementId ?? '')))) return

  const hubIndex = elements.findIndex((e) => String(e.elementId ?? '') === WHEEL_HUB_ID)
  const maskIndex = elements.findIndex((e) => String(e.elementId ?? '') === WHEEL_MASK_ID)
  const hubBounds = hubIndex >= 0 ? rectOf(elements[hubIndex]!) : null
  const viewport = maskIndex >= 0 ? viewportOf(elements[maskIndex]!.path) : null
  const content = elements.filter((e) => !WHEEL_ID.test(String(e.elementId ?? '')))

  if (hubBounds) {
    const cx = hubBounds[0] + hubBounds[2] / 2
    const cy = hubBounds[1] + hubBounds[3] / 2
    const r = Math.min(hubBounds[2], hubBounds[3]) / 2
    // 首屏的遮罩孔 = 整环包围盒（孔心与轮毂同心），此时按外圆判，而不是按矩形判——
    // 否则贴着环外缘的标题框会被误报成"进入视窗"。
    const holeIsRing =
      viewport !== null &&
      Math.abs(viewport[0] + viewport[2] / 2 - cx) < 2 &&
      Math.abs(viewport[1] + viewport[3] / 2 - cy) < 2
    const ringR = viewport ? Math.min(viewport[2], viewport[3]) / 2 : 0
    for (const element of content) {
      const b = rectOf(element)
      if (!b) continue
      const id = String(element.elementId ?? '')
      if (rectHitsCircle(b, cx, cy, r)) {
        issues.push({
          severity: 'blocker',
          category: 'wheel-nav',
          page: pageNumber,
          elementId: id,
          description: `正文元素压住轮毂圆（轮心 ${Math.round(cx)},${Math.round(cy)}，半径 ${Math.round(r)}）`,
          suggestion: '正文一律从配方返回的 contentX 起排；轮毂被压住时章节导航就废了'
        })
      } else if (viewport && holeIsRing && rectHitsCircle(b, cx, cy, ringR)) {
        issues.push({
          severity: 'blocker',
          category: 'wheel-nav',
          page: pageNumber,
          elementId: id,
          description: `正文元素压住首屏轮盘（轮心 ${Math.round(cx)},${Math.round(cy)}，外半径 ${Math.round(ringR)}）`,
          suggestion: '首屏正文让开整环：贴着环外缘排，文字框右沿不要探进环内'
        })
      } else if (viewport && !holeIsRing && rectsOverlap(b, viewport, 1)) {
        issues.push({
          severity: 'blocker',
          category: 'wheel-nav',
          page: pageNumber,
          elementId: id,
          description: `正文元素进入轮盘视窗（视窗 ${viewport.map((n) => Math.round(n)).join(',')}）`,
          suggestion: '视窗里只放轮盘自己的元素；配图挪到 contentX 右侧，或放进章节面板当纹理'
        })
      }
    }
  }

  if (hubIndex >= 0 && maskIndex >= 0 && hubIndex > maskIndex) {
    issues.push({
      severity: 'warning',
      category: 'wheel-nav',
      page: pageNumber,
      elementId: WHEEL_HUB_ID,
      description: '轮毂排在遮罩之上，遮罩裁不掉它',
      suggestion: '把 wheel-hub 与 wheel-hub-mark 挪到 wheel-mask 之前：排在遮罩之上的元素永远不会被视窗裁掉，配图一贴边就会压住轮毂'
    })
  }

  if (hubBounds && viewport && !rectContains(viewport, hubBounds)) {
    issues.push({
      severity: 'warning',
      category: 'wheel-nav',
      page: pageNumber,
      elementId: WHEEL_HUB_ID,
      description: '轮毂伸出视窗，会被遮罩切掉一条边',
      suggestion: '把轮心左移或把视窗加宽，让轮毂完整落在视窗内并留 8–12pt 间隙'
    })
  }

  const bySrc = new Map<string, string[]>()
  for (const element of elements) {
    if (String(element.elementType ?? '') !== 'image') continue
    const src = typeof element.src === 'string' ? element.src.trim() : ''
    if (src === '') continue
    // 低透明度纹理是故意叠在底色上的，不算撞图
    if (typeof element.opacity === 'number' && element.opacity < 0.6) continue
    const ids = bySrc.get(src) ?? []
    ids.push(String(element.elementId ?? ''))
    bySrc.set(src, ids)
  }
  for (const [src, ids] of bySrc) {
    if (ids.length < 2) continue
    issues.push({
      severity: 'warning',
      category: 'wheel-nav',
      page: pageNumber,
      elementId: ids[1],
      description: `本页 ${ids.length} 张图同源（${src}）：${ids.join(' / ')}`,
      suggestion: '章节配图换一张与扇段不同的图；同图并排会被读成复制粘贴'
    })
  }
}

export function analyzeVisualBalance(deck: Presentation, pages: Map<string, Page>): VisualBalanceReport {
  const [cw, ch] = Array.isArray(deck.size) && deck.size.length === 2 ? deck.size : CANVAS_FALLBACK
  const canvasArea = Math.max(1, cw * ch)
  const issues: BalanceIssue[] = []

  const ordered = Array.isArray(deck.pages) ? deck.pages : [...pages.keys()]
  const metrics: PageMetrics[] = []
  const allFamilies = new Set<string>()
  const allColors = new Set<string>()
  const allFontSizes = new Set<number>()
  /** 全篇渐变方向（用于一致性检查）。 */
  const gradientAngles = new Map<number, number>()
  let darkPageCount = 0

  ordered.forEach((pagePath, index) => {
    const pageNumber = index + 1
    const page = pages.get(pagePath)
    if (!page) {
      issues.push({
        severity: 'blocker',
        category: 'input',
        page: pageNumber,
        description: `页文件缺失：${pagePath}`,
        suggestion: '检查 deck.pptd 的 pages 列表与 pages/ 目录是否一致'
      })
      return
    }

    const elements = (Array.isArray(page.elements) ? page.elements : []) as Array<Record<string, unknown>>
    const pageColors = new Set<string>()
    const pageFamilies = new Set<string>()
    const pageSizes: number[] = []
    let textCount = 0
    let imageCount = 0
    const textRects: Array<[number, number, number, number]> = []
    let cardCount = 0
    let cardWidths: number[] = []

    for (const element of elements) {
      if (!element || typeof element !== 'object') continue
      const type = String(element.elementType ?? '')
      if (type === 'text') {
        textCount += 1
        const size = fontSizeOf(element)
        if (size !== null) pageSizes.push(size)
      } else if (type === 'image') {
        imageCount += 1
        // 背景图不得拉伸：按 bounds 宽高比与原始像素比对照（有 intrinsicSize 时）
        const intrinsic = asRecord(element.intrinsicSize)
        const b = element.bounds
        if (intrinsic && Array.isArray(b) && b.length === 4) {
          const iw = Number(intrinsic.width)
          const ih = Number(intrinsic.height)
          const bw = Number(b[2])
          const bh = Number(b[3])
          if (iw > 0 && ih > 0 && bw > 0 && bh > 0) {
            const srcRatio = iw / ih
            const boxRatio = bw / bh
            const skew = Math.abs(boxRatio / srcRatio - 1)
            if (skew > 0.06) {
              issues.push({
                severity: 'warning',
                category: 'image-distort',
                page: pageNumber,
                elementId: String(element.elementId ?? ''),
                description: `图片宽高比偏离原图 ${(skew * 100).toFixed(0)}%（原图 ${iw}×${ih}，框 ${Math.round(bw)}×${Math.round(bh)}）`,
                suggestion: '改用 fit:"cover" 按比例裁切，不要拉伸——拉伸会让人脸和圆形变形'
              })
            }
          }
        }
      }
      const angle = gradientAngleOf(element)
      if (angle !== null && !gradientAngles.has(pageNumber)) gradientAngles.set(pageNumber, angle)
      if (type === 'chart') {
        const chart = chartShapeOf(element)
        if (chart) checkChart(chart, pageNumber, String(element.elementId ?? ''), issues)
      }
      if (isCardLike(element)) {
        cardCount += 1
        const b = element.bounds as number[]
        cardWidths.push(b[2])
      }
      const bounds = element.bounds
      if (type === 'text' && Array.isArray(bounds) && bounds.length === 4) {
        const x = Number(bounds[0])
        const y = Number(bounds[1])
        const w = Number(bounds[2])
        const h = Number(bounds[3])
        if ([x, y, w, h].every((n) => Number.isFinite(n))) {
          textRects.push([Math.max(0, x), Math.max(0, y), Math.max(0, w), Math.max(0, h)])
        }
      }
      collectColor(element.color, pageColors)
      collectColor(element.fill, pageColors)
      collectColor(element.border, pageColors)
      collectColor(element.shadow, pageColors)
      collectColor(element.content, pageColors)
      collectFontFamily(element.content, pageFamilies)
      collectFontFamily(element, pageFamilies)
    }

    // 背景色也算进全篇色板
    collectColor(page.background, pageColors)

    // 网格并集：叠层元素不重复计面积
    const textArea = textUnionRatio(textRects, cw, ch) * canvasArea

    for (const c of pageColors) allColors.add(c)
    for (const f of pageFamilies) allFamilies.add(f)
    for (const s of pageSizes) allFontSizes.add(s)

    const sortedSizes = [...pageSizes].sort((a, b) => a - b)
    const typeScaleRatio = sortedSizes.length >= 2 ? sortedSizes[sortedSizes.length - 1] / sortedSizes[0] : null
    const pageColorFamilies = clusterColors(pageColors)

    metrics.push({
      page: pageNumber,
      path: pagePath,
      elementCount: elements.length,
      textCount,
      imageCount,
      textAreaRatio: Number((textArea / canvasArea).toFixed(3)),
      fontSizes: sortedSizes,
      typeScaleRatio: typeScaleRatio === null ? null : Number(typeScaleRatio.toFixed(2)),
      colors: pageColorFamilies,
      fontFamilies: [...pageFamilies]
    })

    // --- 规则 ---

    // 轮盘导航：内容不得压轮毂 / 进视窗，hub 必须在遮罩之下
    checkWheelNav(pageNumber, elements, issues)

    // 字号阶梯：一页有 ≥2 个文字元素时，极差应 ≥1.3
    if (textCount >= 2 && typeScaleRatio !== null && typeScaleRatio < 1.3) {
      issues.push({
        severity: 'warning',
        category: 'type-scale',
        page: pageNumber,
        description: `字号极差仅 ${typeScaleRatio.toFixed(2)}×（阈值 ≥1.3×），层级不明显`,
        suggestion: '拉开主/次字号：正文 1×、小标题 1.5×、页标题 2.5–3×、主标 4–6×'
      })
    }

    // 页面是否「挤」——不靠空白面积占比，靠文字块之间的实际关系。
    //
    // 为什么不用面积占比：留白是视觉概念，不是几何概念。同样 25% 的空白，
    // 散在四角读起来还是乱，集中成一块呼吸带才叫留白。面积区分不了这两种，
    // 阈值调多少都是错的。所以这里只查「能确定是挤」的三件事：
    //   1) 同页文字块彼此压叠（bounds 相交）——真挤，不是留白少
    //   2) 单页要点条数过多（≥7 条）——信息量过载
    //   3) 文字块之间最近间距小于行高一半——没有分组呼吸
    const textBlocks = textRects.filter((r) => r[2] > 0 && r[3] > 0)
    let overlaps = 0
    for (let i = 0; i < textBlocks.length; i += 1) {
      for (let j = i + 1; j < textBlocks.length; j += 1) {
        const [ax, ay, aw, ah] = textBlocks[i]
        const [bx, by, bw, bh] = textBlocks[j]
        const ix = Math.min(ax + aw, bx + bw) - Math.max(ax, bx)
        const iy = Math.min(ay + ah, by + bh) - Math.max(ay, by)
        if (ix > 4 && iy > 4) {
          // 叠层装饰字（同字号同文本 ≥3 份）是故意重叠，不计
          overlaps += 1
        }
      }
    }
    if (overlaps > 0) {
      const decorativeGroups = new Map<string, number>()
      for (const element of elements) {
        if (String(element.elementType ?? '') !== 'text') continue
        const content = asRecord(element.content)
        const size = fontSizeOf(element)
        const t = typeof content?.text === 'string' ? content.text : ''
        if (size === null || t === '') continue
        const key = `${size}:${t}`
        decorativeGroups.set(key, (decorativeGroups.get(key) ?? 0) + 1)
      }
      const decorativeCount = [...decorativeGroups.values()].filter((n) => n >= 3).reduce((a, n) => a + (n * (n - 1)) / 2, 0)
      const realOverlaps = overlaps - decorativeCount
      if (realOverlaps > 0) {
        issues.push({
          severity: 'warning',
          category: 'density',
          page: pageNumber,
          description: `${realOverlaps} 处文字块互相压叠`,
          suggestion: '调整 bounds 让文字块分开；压叠会让两段文字都读不清'
        })
      }
    }

    // 要点条数：单页 ≥7 条视为信息过载
    const bulletLines = elements.reduce((sum, element) => {
      if (String(element.elementType ?? '') !== 'text') return sum
      const content = asRecord(element.content)
      const t = typeof content?.text === 'string' ? content.text : ''
      // 段落数 = 换行数 + 1，空文本不计
      return sum + (t.trim() === '' ? 0 : t.split('\n').filter((s) => s.trim() !== '').length)
    }, 0)
    if (bulletLines >= 7) {
      issues.push({
        severity: 'info',
        category: 'density',
        page: pageNumber,
        description: `本页 ${bulletLines} 行文字（建议 ≤6 行）`,
        suggestion: '单页要点 ≤5 条；超了就拆页或改图表，不要靠缩字号硬塞'
      })
    }

    // 同页色彩过多（按色系聚类后计数，同色系多阶不算多色）
    if (pageColorFamilies.length > 6) {
      issues.push({
        severity: 'warning',
        category: 'color',
        page: pageNumber,
        description: `本页出现 ${pageColorFamilies.length} 个色系（阈值 ≤6）`,
        suggestion: '收敛到 60/30/10：中性底 60%、主色 30%、强调色 10%'
      })
    }

    // 卡片同构：3 个等宽卡片 = 典型 AI 味三卡骨架
    if (cardCount === 3 && cardWidths.length === 3) {
      const max = Math.max(...cardWidths)
      const min = Math.min(...cardWidths)
      if (max > 0 && min / max > 0.96) {
        issues.push({
          severity: 'warning',
          category: 'ai-cliche',
          page: pageNumber,
          description: '三个等宽卡片 + 并列 = 典型「AI 味三卡」骨架',
          suggestion: '按内容权重改为 2/4 张、或改列表/对照/图表；每页至少一个具体事实（数字/名称/时间）'
        })
      }
    }

    // 背景「抽离测试」：背景不得比内容抢眼。
    // 做法：把页面内容全部删掉只看背景——若背景已很吸引目光就该退回。
    // 可计算代理：文字色与背景色的对比度必须足够（否则字读不清）；
    // 而背景自身若与页面主色系对比过强，则背景在抢戏。
    if (isDarkBackground(page)) darkPageCount += 1
    const bgBase = backgroundBaseColor(page)
    if (bgBase && textCount > 0) {
      // 排除叠层装饰字（伪立体的厚度层）：同一段文字出现 ≥3 次且部分副本
      // opacity < 0.85，整组视为刻意压暗的纹理，本来就不该高对比。
      const groups = new Map<string, number[]>()
      for (const element of elements) {
        if (String(element.elementType ?? '') !== 'text') continue
        const content = asRecord(element.content)
        const size = fontSizeOf(element)
        const text = typeof content?.text === 'string' ? content.text : ''
        if (size === null || text === '') continue
        const key = `${size}:${text}`
        const op = typeof element.opacity === 'number' ? element.opacity : 1
        const arr = groups.get(key) ?? []
        arr.push(op)
        groups.set(key, arr)
      }
      const decorative = new Set<string>()
      for (const [key, ops] of groups) {
        if (ops.length >= 3 && ops.some((o) => o < 0.85)) decorative.add(key)
      }

      const textColors: string[] = []
      for (const element of elements) {
        if (String(element.elementType ?? '') !== 'text') continue
        const op = typeof element.opacity === 'number' ? element.opacity : 1
        if (op < 0.5) continue
        const content = asRecord(element.content)
        const size = fontSizeOf(element)
        const text = typeof content?.text === 'string' ? content.text : ''
        if (size !== null && text !== '' && decorative.has(`${size}:${text}`)) continue
        const c = typeof content?.color === 'string' ? content.color.slice(0, 7) : null
        if (c) textColors.push(c)
      }
      if (textColors.length > 0) {
        const worst = textColors
          .map((c) => ({ c, r: contrastRatio(c, bgBase) }))
          .filter((x): x is { c: string; r: number } => x.r !== null)
          .sort((a, b) => a.r - b.r)[0]
        if (worst && worst.r < 3) {
          issues.push({
            severity: 'warning',
            category: 'background',
            page: pageNumber,
            description: `文字 ${worst.c} 与背景 ${bgBase} 对比度仅 ${worst.r.toFixed(2)}:1（阈值 ≥3）`,
            suggestion: '把背景调淡，或给文字区加渐变蒙版；不要靠给字加描边救'
          })
        }
      }
    }

    // 空页
    if (elements.length === 0) {
      issues.push({
        severity: 'info',
        category: 'density',
        page: pageNumber,
        description: '空页（无元素）',
        suggestion: '删除或补齐内容'
      })
    }
  })

  // 全篇级
  if (allFamilies.size > 3) {
    issues.push({
      severity: 'warning',
      category: 'font-family',
      page: 0,
      description: `全篇字体族 ${allFamilies.size} 个（阈值 ≤3）`,
      suggestion: `收敛字体：当前为 ${[...allFamilies].join(' / ')}`
    })
  }
  const globalColorFamilies = clusterColors(allColors)
  if (globalColorFamilies.length > 8) {
    issues.push({
      severity: 'warning',
      category: 'color',
      page: 0,
      description: `全篇色系 ${globalColorFamilies.length} 个（阈值 ≤8；同色系多阶已合并）`,
      suggestion: '建立固定色板：1 中性底 + 1 主色 + 1 强调色 + 2 灰阶'
    })
  } else if (globalColorFamilies.length > 5) {
    // 5–8 个色系对「方法演示 / 作品集」类 deck 属正常（本身在展示多种策略），
    // 对单一主题汇报则偏多，所以只给 info 不阻断。
    issues.push({
      severity: 'info',
      category: 'color',
      page: 0,
      description: `全篇色系 ${globalColorFamilies.length} 个（单一主题汇报建议 ≤5）`,
      suggestion: '若为同一主题汇报，收敛到 1 底 + 1 主 + 1 强调 + 2 灰阶；方法演示类可忽略'
    })
  }

  // 版式节奏：看「信息量落差」，不看面积占比。
  // 一页只放一句话、下一页放六条，这种落差本身就是节奏；
  // 若全篇每页信息量都差不多，观众没有重音可抓，才会累。
  if (metrics.length >= 6) {
    const loads = metrics.map((m) => m.textCount * 2 + m.imageCount)
    const maxLoad = Math.max(...loads)
    const minLoad = Math.min(...loads)
    // 落差 = 最重页 / 最轻页。≥3 说明有疏密对比
    const contrast = minLoad === 0 ? (maxLoad > 0 ? Infinity : 1) : maxLoad / minLoad
    if (contrast < 2) {
      issues.push({
        severity: 'info',
        category: 'rhythm',
        page: 0,
        description: `全篇每页信息量接近（最重 ${maxLoad} / 最轻 ${minLoad}），缺重音`,
        suggestion: '每 4–5 页插 1 页低密页（单句/单图/单数字），或让章节页明显更空'
      })
    }
  }

  // 渐变方向全篇一致：方向不一致会显得业余
  if (gradientAngles.size >= 2) {
    const angleSet = new Set([...gradientAngles.values()].map((a) => Math.round(a / 45) * 45))
    if (angleSet.size > 1) {
      const detail = [...gradientAngles.entries()].map(([p, a]) => `P${p}=${a}°`).join(' ')
      issues.push({
        severity: 'warning',
        category: 'gradient',
        page: 0,
        description: `渐变方向不一致（${angleSet.size} 种方向）：${detail}`,
        suggestion: '全篇统一一个方向（如统一 0° 从左到右，或统一 90° 从上到下）'
      })
    }
  }

  // 深色页占比：发布会/视频封面可高，普通汇报过高会在亮会场和打印时失效
  if (metrics.length >= 4 && darkPageCount / metrics.length > 0.5) {
    issues.push({
      severity: 'info',
      category: 'background',
      page: 0,
      description: `深色背景 ${darkPageCount}/${metrics.length} 页（${Math.round((darkPageCount / metrics.length) * 100)}%）`,
      suggestion: '深色只用于发布会/路演/视频封面/章节过渡；要打印或会场较亮时改浅色底'
    })
  }

  const blockers = issues.filter((i) => i.severity === 'blocker').length
  const warnings = issues.filter((i) => i.severity === 'warning').length
  const infos = issues.filter((i) => i.severity === 'info').length

  return {
    ok: true,
    pages: metrics,
    issues,
    summary: {
      pageCount: metrics.length,
      fontFamilyCount: allFamilies.size,
      fontFamilies: [...allFamilies],
      colorCount: globalColorFamilies.length,
      colors: globalColorFamilies,
      fontSizeLevels: [...allFontSizes].sort((a, b) => a - b),
      blockers,
      warnings,
      infos
    },
    limitations: [
      '本工具不判「留白够不够」。留白是视觉概念不是几何概念：同样 25% 的空白，散在四角仍乱，集中成呼吸带才叫留白，面积占比在原理上区分不了。',
      '「挤」只按可确定的事实判：文字块互相压叠、要点行数 ≥7、全篇信息量落差 <2。这三件事能确定是问题，不需要审美裁量。',
      'textAreaRatio 仍会输出，但仅作参考，不参与任何告警——它的作用是让你看出哪页文字块占地多，而不是判定好坏。',
      '真实视觉留白请用 ppt_render 出图后人工或 AI 视觉复核；本工具只做模型层可量化的部分。'
    ]
  }
}
