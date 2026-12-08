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

export function analyzeVisualBalance(deck: Presentation, pages: Map<string, Page>): VisualBalanceReport {
  const [cw, ch] = Array.isArray(deck.size) && deck.size.length === 2 ? deck.size : CANVAS_FALLBACK
  const canvasArea = Math.max(1, cw * ch)
  const issues: BalanceIssue[] = []

  const ordered = Array.isArray(deck.pages) ? deck.pages : [...pages.keys()]
  const metrics: PageMetrics[] = []
  const allFamilies = new Set<string>()
  const allColors = new Set<string>()
  const allFontSizes = new Set<number>()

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

    // 单页文字占位过高
    if (textArea / canvasArea > 0.6) {
      issues.push({
        severity: 'warning',
        category: 'density',
        page: pageNumber,
        description: `文字占位 ${Math.round((textArea / canvasArea) * 100)}%（阈值 ≤60%），页面偏挤`,
        suggestion: '删减要点（单页 ≤5 条），或改图表，或拆页'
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

  // 版式节奏：连续 4 页以上文字占比都 >0.45 且无低谷 → 缺呼吸
  const dense = metrics.filter((m) => m.textAreaRatio > 0.45)
  let longestRun = 0
  let run = 0
  for (const m of metrics) {
    if (m.textAreaRatio > 0.45) {
      run += 1
      longestRun = Math.max(longestRun, run)
    } else {
      run = 0
    }
  }
  if (longestRun >= 6) {
    issues.push({
      severity: 'warning',
      category: 'rhythm',
      page: 0,
      description: `连续 ${longestRun} 页文字占位都 >45%，缺疏密交替`,
      suggestion: '每 4–5 页插 1 页低密页（单句/单图/单数字，文字覆盖 ≤40%）'
    })
  }
  if (dense.length === 0 && metrics.length >= 6) {
    issues.push({
      severity: 'info',
      category: 'rhythm',
      page: 0,
      description: '全篇没有一页文字占位超过 45%，可能内容过薄',
      suggestion: '确认是否有信息量不足的页，或补充支撑事实'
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
      '本工具只读 PPTD 模型，不做像素分析：textAreaRatio 是「文字框占位率」，不等于画面留白率。',
      '真实留白需渲染后按边缘密度测量；引擎侧无 PNG 解码依赖，请在 ppt_render 后用外部图像工具复核。',
      '规则层只能发现可量化问题（字号/色彩/密度/三卡骨架），审美判断仍需人工与 AI 视觉复核。'
    ]
  }
}
