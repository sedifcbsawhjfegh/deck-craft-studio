/**
 * contract.ts — 字体契约（只读预检）
 *
 * 把「工程实际用到的字体」整理成一份可交付的契约：
 *  - 用量：family + slot + 使用页码。基础集合复用 usage.ts；表格单元格按
 *    docs/pptd-spec.md §1.3.2 的九级链解析后的实际 fontFamily 计入，
 *    文本框按 §1.3.1 的六级链回落 content.style 引用的主题样式。
 *  - 来源：工程 assets/fonts（resolver 优先命中）> 系统字体 > none。
 *  - 许可：OS/2.fsType 经 fsType.ts 的 licenseOf 判定。
 *  - 可嵌入性：fsType 闸 + CFF（OTTO）轮廓闸 + 请求槽位是否真实存在；
 *    fontEmbed=off 时一律视为「不涉及」。
 *  - 缺失：findAlternatives 给替代建议。
 *
 * 单字体解析异常只把该 face 降级为 source:'none'/outline:'unknown'，不中断整体契约。
 */
import path from 'node:path'
import type { Page, Presentation } from '../pptd/schema.js'
import { licenseOf } from './fsType.js'
import { findAlternatives, resolveTypeface, type FontSlot, type ResolvedFontFace } from './resolver.js'
import { collectFontUsage } from './usage.js'

/* ------------------------------------------------------------------ *
 * 公开类型
 * ------------------------------------------------------------------ */

export interface FontContractFace {
  typeface: string
  slot: FontSlot
  usedByPages: number[]
  resolved: {
    source: 'project' | 'system' | 'none'
    path?: string
    outline: 'glyf' | 'CFF' | 'unknown'
  }
  license: {
    fsType: number | null
    label: string
    embeddable: boolean
  }
  embed: {
    mode: 'subset' | 'full' | 'off'
    allowed: boolean
    reason?: string
    suggestion?: string
  }
}

export interface FontContract {
  mode: 'subset' | 'full' | 'off'
  families: Array<{
    family: string
    slots: FontSlot[]
    pages: number[]
    embeddable: boolean
    issues: string[]
  }>
  faces: FontContractFace[]
  summary: {
    families: number
    faces: number
    embeddable: number
    blocked: number
    missing: number
    cff: number
  }
  decisions: string[]
}

type ContractMode = FontContract['mode']
type Json = Record<string, unknown>
type SlotPages = Map<FontSlot, Set<number>>
type UsagePages = Map<string, SlotPages>

const SLOT_ORDER: FontSlot[] = ['regular', 'bold', 'italic', 'boldItalic']

/* ------------------------------------------------------------------ *
 * 基础工具
 * ------------------------------------------------------------------ */

function slotOf(bold: unknown, italic: unknown): FontSlot {
  if (bold === true && italic === true) return 'boldItalic'
  if (bold === true) return 'bold'
  if (italic === true) return 'italic'
  return 'regular'
}

/** 与引擎同口径：字符串按逗号拆字体栈；{latin, ea} 拆成两个族名。 */
function familyNamesOf(value: unknown): string[] {
  const out: string[] = []
  const add = (raw: string): void => {
    const name = raw.trim().replace(/^["']+|["']+$/g, '').trim()
    if (name !== '' && !out.includes(name)) out.push(name)
  }
  if (typeof value === 'string') {
    for (const part of value.split(',')) add(part)
  } else if (value !== null && typeof value === 'object') {
    const rec = value as { latin?: unknown; ea?: unknown }
    if (typeof rec.latin === 'string') add(rec.latin)
    if (typeof rec.ea === 'string') add(rec.ea)
  }
  return out
}

function addSlotPage(into: UsagePages, family: string, slot: FontSlot, page: number): void {
  let slots = into.get(family)
  if (!slots) {
    slots = new Map()
    into.set(family, slots)
  }
  const add = (target: FontSlot): void => {
    let pages = slots!.get(target)
    if (!pages) {
      pages = new Set()
      slots!.set(target, pages)
    }
    pages.add(page)
  }
  add(slot)
  // 与 usage.ts 同口径：非 regular 也保底 regular（PowerPoint 合成仿粗/仿斜的依据）。
  if (slot !== 'regular') add('regular')
}

function addStyleFamilies(into: UsagePages, style: Json, page: number): void {
  const slot = slotOf(style.bold, style.italic)
  for (const family of familyNamesOf(style.fontFamily)) addSlotPage(into, family, slot, page)
}

function themeStyleOf(deck: Presentation, ref: unknown): Json | null {
  if (typeof ref !== 'string' || !ref.startsWith('$')) return null
  const style = deck.theme?.textStyles?.[ref.slice(1)]
  return style !== null && typeof style === 'object' ? (style as Json) : null
}

/** §1.3.1 六级链的可落地子集：content 显式字段 > content.style 引用的主题样式。 */
function effectiveContentStyle(content: Json, deck: Presentation): Json {
  const ref = themeStyleOf(deck, content.style) ?? {}
  return {
    ...ref,
    ...content,
    fontFamily: content.fontFamily !== undefined ? content.fontFamily : ref.fontFamily,
    bold: content.bold !== undefined ? content.bold : ref.bold,
    italic: content.italic !== undefined ? content.italic : ref.italic
  }
}

const SPAN_TAG_RE = /<span\b[^>]*>/gi
const STYLE_ATTR_RE = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i

/** 富文本 span 的 font-family（无粗斜体语义，按 regular 记，与 usage.ts 同口径）。 */
function addRichTextFamilies(into: UsagePages, html: unknown, page: number): void {
  if (typeof html !== 'string' || !/font-family/i.test(html)) return
  for (const tag of html.match(SPAN_TAG_RE) ?? []) {
    const attr = STYLE_ATTR_RE.exec(tag)
    if (!attr) continue
    for (const decl of (attr[1] ?? attr[2] ?? '').split(';')) {
      const colon = decl.indexOf(':')
      if (colon < 0) continue
      if (decl.slice(0, colon).trim().toLowerCase() !== 'font-family') continue
      for (const family of familyNamesOf(decl.slice(colon + 1))) addSlotPage(into, family, 'regular', page)
    }
  }
}

/* ------------------------------------------------------------------ *
 * 表格：§1.3.2 九级链
 * ------------------------------------------------------------------ */

interface TableStyleConfig {
  firstRowStyle?: Record<string, unknown>
  lastRowStyle?: Record<string, unknown>
  firstColumnStyle?: Record<string, unknown>
  lastColumnStyle?: Record<string, unknown>
  bodyStyles?: Array<Record<string, unknown>>
  cellStyle?: Record<string, unknown>
  rowOverColumn?: boolean
  [key: string]: unknown
}

function resolveTableStyleOf(value: unknown, deck: Presentation): TableStyleConfig | null {
  if (typeof value === 'string' && value.startsWith('$')) {
    const hit = deck.theme?.tableStyles?.[value.slice(1)]
    return hit !== null && typeof hit === 'object' ? (hit as TableStyleConfig) : null
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) return value as TableStyleConfig
  return null
}

interface PlacedCell {
  r: number
  c: number
  cell: Json
}

/** 与引擎 placeTableCells 同口径：合并覆盖的格从 rows 省略。 */
function placeCells(rows: unknown[], cols: number): PlacedCell[] {
  const occupied = rows.map(() => new Array<boolean>(cols).fill(false))
  const out: PlacedCell[] = []
  rows.forEach((row, r) => {
    if (!Array.isArray(row)) return
    let c = 0
    for (const raw of row) {
      while (c < cols && occupied[r][c]) c += 1
      if (c >= cols) break
      const cell = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Json) : {}
      const rowSpan = Math.max(1, Math.min(typeof cell.rowSpan === 'number' ? cell.rowSpan : 1, rows.length - r))
      const colSpan = Math.max(1, Math.min(typeof cell.colSpan === 'number' ? cell.colSpan : 1, cols - c))
      for (let dr = 0; dr < rowSpan; dr += 1) {
        for (let dc = 0; dc < colSpan; dc += 1) {
          if (occupied[r + dr] !== undefined) occupied[r + dr][c + dc] = true
        }
      }
      out.push({ r, c, cell })
      c += colSpan
    }
  })
  return out
}

function categoryStyleOf(style: TableStyleConfig | null, r: number, c: number, lastRow: number, lastCol: number): Json | null {
  if (!style) return null
  const bodyStyles = Array.isArray(style.bodyStyles) ? style.bodyStyles : []
  const bodyStyle = r > 0 ? bodyStyles[(r - 1) % (bodyStyles.length || 1)] : undefined
  const rowStyle = r === 0 ? style.firstRowStyle : r === lastRow && style.lastRowStyle !== undefined ? style.lastRowStyle : bodyStyle
  const colStyle = c === 0 ? style.firstColumnStyle : c === lastCol ? style.lastColumnStyle : null
  const rowOverColumn = style.rowOverColumn !== false
  const row = (rowStyle ?? {}) as Json
  const col = (colStyle ?? {}) as Json
  const merged = rowOverColumn ? { ...col, ...row } : { ...row, ...col }
  return Object.keys(merged).length > 0 ? merged : null
}

function addTableFamilies(into: UsagePages, element: Json, deck: Presentation, page: number): void {
  const rows = Array.isArray(element.rows) ? element.rows : []
  if (rows.length === 0) return
  const columnWidths = Array.isArray(element.columnWidths) ? element.columnWidths : []
  const cols =
    columnWidths.length > 0 ? columnWidths.length : Math.max(...rows.map((row) => (Array.isArray(row) ? row.length : 0)))
  if (cols <= 0) return

  const style = resolveTableStyleOf(element.style, deck)
  const placed = placeCells(rows, cols)
  const lastRow = rows.length - 1
  const lastCol = cols - 1
  for (const { r, c, cell } of placed) {
    const base: Json = {
      ...((style?.cellStyle ?? {}) as Json),
      ...(categoryStyleOf(style, r, c, lastRow, lastCol) ?? {})
    }
    // §1.3.2：Cell.textStyle 引用只取文本字段（不含 fill/border/align）。
    const refRaw = cell.textStyle
    let textOnly: Json = {}
    if (typeof refRaw === 'string') {
      const hit = themeStyleOf(deck, refRaw)
      if (hit) {
        const { fill: _fill, border: _border, align: _align, ...rest } = hit
        textOnly = rest
      }
    } else if (refRaw !== null && typeof refRaw === 'object' && !Array.isArray(refRaw)) {
      textOnly = refRaw as Json
    }
    const merged: Json = { align: ['center', 'middle'], ...base, ...textOnly, ...cell }
    addStyleFamilies(into, merged, page)
    addRichTextFamilies(into, cell.text, page)
  }
}

/* ------------------------------------------------------------------ *
 * 页面 / 主题 / 母版扫描（只用于页码归属）
 * ------------------------------------------------------------------ */

function addChartFamilies(into: UsagePages, element: Json, page: number): void {
  const scan = (cfg: unknown): void => {
    if (cfg === null || typeof cfg !== 'object' || Array.isArray(cfg)) return
    const rec = cfg as Json
    addStyleFamilies(into, rec, page)
    if (rec.label !== null && typeof rec.label === 'object') scan(rec.label)
  }
  scan(element.title)
  scan(element.legend)
  scan(element.dataLabel)
  if (Array.isArray(element.axes)) element.axes.forEach(scan)
  scan(element.tooltip)
  // 图表元素级 fontFamily 是子组件未写字体时的回落层（spec §1.3.3）。
  if (element.fontFamily !== undefined) {
    addStyleFamilies(into, { fontFamily: element.fontFamily, bold: element.bold, italic: element.italic }, page)
  }
}

function addElementFamilies(into: UsagePages, raw: unknown, deck: Presentation, page: number): void {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return
  const element = raw as Json
  const content = element.content
  if (content !== null && typeof content === 'object' && !Array.isArray(content)) {
    const record = content as Json
    addStyleFamilies(into, effectiveContentStyle(record, deck), page)
    addRichTextFamilies(into, record.text, page)
    addRichTextFamilies(into, record.richText, page)
  }
  if (element.textStyle !== undefined) {
    if (element.textStyle !== null && typeof element.textStyle === 'object' && !Array.isArray(element.textStyle)) {
      addStyleFamilies(into, element.textStyle as Json, page)
    } else if (typeof element.textStyle === 'string') {
      const hit = themeStyleOf(deck, element.textStyle)
      if (hit) addStyleFamilies(into, hit, page)
    }
  }
  if (element.elementType === 'chart') addChartFamilies(into, element, page)
  if (element.elementType === 'table') addTableFamilies(into, element, deck, page)
}

function addThemeFamilies(into: UsagePages, deck: Presentation, pages: Page[]): void {
  const allPages = pages.map((_, index) => index + 1)
  for (const [key, style] of Object.entries(deck.theme?.textStyles ?? {})) {
    if (style === null || typeof style !== 'object' || Array.isArray(style)) continue
    // title/body 会写成 OOXML 主题字体方案，对整册生效；其余样式只在被引用时计。
    if (key === 'title' || key === 'body') {
      for (const page of allPages) addStyleFamilies(into, style as Json, page)
    }
  }
}

function addMasterFamilies(into: UsagePages, deck: Presentation, pages: Page[]): void {
  const allPages = pages.map((_, index) => index + 1)
  for (const master of deck.masters ?? []) {
    for (const shape of master.shapes ?? []) {
      for (const page of allPages) addElementFamilies(into, shape, deck, page)
    }
    for (const layout of master.layouts ?? []) {
      const targets = pages
        .map((page, index) => (page.layoutRef?.name === layout.name ? index + 1 : 0))
        .filter((page) => page > 0)
      if (targets.length === 0) continue
      for (const shape of layout.shapes ?? []) {
        for (const page of targets) addElementFamilies(into, shape, deck, page)
      }
    }
  }
}

/* ------------------------------------------------------------------ *
 * 单 face 解析与嵌入裁决
 * ------------------------------------------------------------------ */

function isInsideDir(parent: string, child: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}

function embedDecision(face: ResolvedFontFace, requestedSlot: FontSlot, mode: ContractMode): FontContractFace['embed'] {
  if (mode === 'off') {
    return { mode, allowed: true, reason: '已关闭字体嵌入（fontEmbed=off），不涉及嵌入许可' }
  }
  const license = face.license
  if (!license.embeddable) {
    const suggestion =
      license.fsType === null
        ? '换可靠渠道获取该字体，或设 deck.export.fontEmbed=off'
        : '改用可嵌入字体（fsType=0x0000/0x0008），或设 deck.export.fontEmbed=off'
    return { mode, allowed: false, reason: license.label, suggestion }
  }
  if (face.outline === 'CFF') {
    return {
      mode,
      allowed: false,
      reason: 'CFF（OTTO）轮廓：EOT 只能封装 glyf TTF，导出会跳过嵌入',
      suggestion: '改用同一字体的 TTF 版，或设 deck.export.fontEmbed=off'
    }
  }
  if (face.slot !== requestedSlot) {
    return {
      mode,
      allowed: false,
      reason: `本机只有 ${face.slot} 字重，缺少请求的 ${requestedSlot} 字重（导出会跳过该槽位）`,
      suggestion: '安装该字重，或把对应字重文件放进工程 assets/fonts'
    }
  }
  if (mode === 'subset' && license.noSubset) {
    return { mode, allowed: true, reason: '许可禁止子集化（No Subset），将整字体嵌入' }
  }
  if (license.readonly) {
    return { mode, allowed: true, reason: '只读嵌入（Preview & Print），目标机不能编辑嵌入字体' }
  }
  return { mode, allowed: true }
}

async function resolveFace(
  typeface: string,
  slot: FontSlot,
  projectDir: string,
  mode: ContractMode
): Promise<FontContractFace> {
  let face: ResolvedFontFace | null = null
  let failure: string | null = null
  try {
    face = await resolveTypeface(typeface, slot, { projectDir })
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error)
  }

  if (!face) {
    const alternatives = findAlternatives(typeface)
    const reason = failure
      ? `字体解析异常（${failure}），按缺失处理`
      : '工程 assets/fonts 与本机系统字体均未找到该字体'
    const suggestion =
      alternatives.length > 0
        ? `改用本机已装的 ${alternatives.join(' / ')}，或把字体文件放进 assets/fonts`
        : '安装该字体，或把字体文件放进工程 assets/fonts'
    return {
      typeface,
      slot,
      usedByPages: [],
      resolved: { source: 'none', outline: 'unknown' },
      license: {
        fsType: null,
        label: failure ? '字体解析异常，按缺失处理' : '字体文件缺失，无法读取 fsType 许可',
        embeddable: false
      },
      embed:
        mode === 'off'
          ? { mode, allowed: true, reason: '已关闭字体嵌入（fontEmbed=off），不涉及嵌入许可；字体缺失时目标机需安装或回落' }
          : { mode, allowed: false, reason, suggestion }
    }
  }

  const source: 'project' | 'system' = isInsideDir(path.join(projectDir, 'assets', 'fonts'), face.path) ? 'project' : 'system'
  const license = licenseOf(face.license.fsType)
  return {
    typeface,
    slot,
    usedByPages: [],
    resolved: { source, path: face.path, outline: face.outline },
    license: { fsType: license.fsType, label: license.label, embeddable: license.embeddable },
    embed: embedDecision(face, slot, mode)
  }
}

function issuesOfFace(face: FontContractFace): string[] {
  const issues: string[] = []
  if (face.resolved.source === 'none') issues.push('工程 assets/fonts 与系统字体均未找到')
  else if (!face.license.embeddable) issues.push(`许可不可嵌入：${face.license.label}`)
  if (face.resolved.outline === 'CFF') issues.push('CFF（OTTO）轮廓无法走 EOT 嵌入')
  if (face.embed.allowed === false && face.embed.reason !== undefined) issues.push(face.embed.reason)
  if (face.license.embeddable && face.embed.allowed && face.embed.reason !== undefined) issues.push(face.embed.reason)
  return [...new Set(issues)]
}

function decisionOf(family: string, faces: FontContractFace[], pages: number[], mode: ContractMode): string {
  const pageText = pages.length > 0 ? `${pages.length} 页使用` : '未在页面直接使用'
  const missing = faces.find((face) => face.resolved.source === 'none')
  if (missing) {
    const alternatives = findAlternatives(family)
    const alternativeText = alternatives.length > 0 ? `建议换 ${alternatives.join(' 或 ')}，` : '建议安装该字体，'
    return `${family}：本机缺失，${alternativeText}或把字体文件放进 assets/fonts（${pageText}）`
  }
  const sourceFace = faces.find((face) => face.resolved.source !== 'none')
  const sourceText = sourceFace?.resolved.source === 'project' ? '工程自带' : '系统已装'
  if (mode === 'off') {
    return `${family}：${sourceText}、已关闭字体嵌入（fontEmbed=off），不涉及嵌入许可、${pageText}`
  }
  const blocked = faces.filter((face) => !face.embed.allowed)
  if (blocked.length > 0) {
    const reasons = [...new Set(blocked.map((face) => face.embed.reason).filter((reason): reason is string => typeof reason === 'string'))]
    const suggestions = [...new Set(blocked.map((face) => face.embed.suggestion).filter((suggestion): suggestion is string => typeof suggestion === 'string'))]
    return `${family}：${sourceText}、不可嵌入（${reasons.join('；')}）${suggestions.length > 0 ? `，建议${suggestions.join('；')}` : ''}、${pageText}`
  }
  const notes = [...new Set(faces.map((face) => face.embed.reason).filter((reason): reason is string => typeof reason === 'string'))]
  return `${family}：${sourceText}、可嵌入${notes.length > 0 ? `（${notes.join('；')}）` : ''}、${pageText}`
}

/* ------------------------------------------------------------------ *
 * 主入口
 * ------------------------------------------------------------------ */

export async function buildFontContract(input: {
  deck: Presentation
  pages: Page[]
  projectDir: string
  mode: 'subset' | 'full' | 'off'
}): Promise<FontContract> {
  const { deck, pages, projectDir, mode } = input

  // 1) usage.ts 给出权威的 family + slot 集合；随后按其口径补页码归属，
  //    并把九级链（表格样式）解析出的实际字体补进集合。
  const usage = collectFontUsage(deck, pages)
  const usagePages: UsagePages = new Map()
  for (const [rawName, slots] of usage.typefaces) {
    for (const family of familyNamesOf(rawName)) {
      let slotMap = usagePages.get(family)
      if (!slotMap) {
        slotMap = new Map()
        usagePages.set(family, slotMap)
      }
      for (const slot of slots) if (!slotMap.has(slot)) slotMap.set(slot, new Set())
    }
  }

  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index]
    const pageNumber = index + 1
    for (const element of page.elements ?? []) addElementFamilies(usagePages, element, deck, pageNumber)
  }
  addThemeFamilies(usagePages, deck, pages)
  addMasterFamilies(usagePages, deck, pages)

  // 2) 逐 family × slot 解析成 face（单 face 异常不中断整体）。
  const families: FontContract['families'] = []
  const faces: FontContractFace[] = []
  const decisions: string[] = []
  const resolvedCache = new Map<string, FontContractFace>()

  for (const family of [...usagePages.keys()].sort((left, right) => left.localeCompare(right))) {
    const slotMap = usagePages.get(family)!
    const slots = SLOT_ORDER.filter((slot) => slotMap.has(slot))
    const familyPages = [...new Set(slots.flatMap((slot) => [...(slotMap.get(slot) ?? [])]))].sort((left, right) => left - right)
    const familyFaces: FontContractFace[] = []
    for (const slot of slots) {
      const cacheKey = `${family}\u0000${slot}`
      let face = resolvedCache.get(cacheKey)
      if (!face) {
        face = await resolveFace(family, slot, projectDir, mode)
        resolvedCache.set(cacheKey, face)
      }
      const withPages: FontContractFace = { ...face, usedByPages: [...(slotMap.get(slot) ?? [])].sort((left, right) => left - right) }
      familyFaces.push(withPages)
      faces.push(withPages)
    }
    families.push({
      family,
      slots,
      pages: familyPages,
      embeddable: familyFaces.every((face) => face.embed.allowed),
      issues: [...new Set(familyFaces.flatMap((face) => issuesOfFace(face)))]
    })
    decisions.push(decisionOf(family, familyFaces, familyPages, mode))
  }

  const summary: FontContract['summary'] = {
    families: families.length,
    faces: faces.length,
    embeddable: faces.filter((face) => face.embed.allowed).length,
    blocked: faces.filter((face) => !face.embed.allowed).length,
    missing: faces.filter((face) => face.resolved.source === 'none').length,
    cff: faces.filter((face) => face.resolved.outline === 'CFF').length
  }

  return { mode, families, faces, summary, decisions }
}
