/**
 * DeckCraft continuity audit.
 *
 * A deck can look continuous in PPTD while the exported presentation silently
 * loses the effect: PowerPoint only interpolates objects whose names match on
 * both slides, and an entrance animation on the destination object hides that
 * object before the transition can morph it. This module checks both sides:
 *
 * - `dir`: source intent — adjacent `elementId` reuse, declared transition and
 *   entrance animations.
 * - `pptx`: shipped structure — slide order from presentation relationships,
 *   shape names from `p:cNvPr`, `p159:morph option="byObject"`, entrance
 *   targets in the timing tree.
 *
 * It is read-only. No project revision or QA ledger is touched.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { DOMParser } from '@xmldom/xmldom'
import { strFromU8, unzipSync } from 'fflate'
import { exportConfigOf, type Page, type Presentation } from '../pptd/parse.js'
import { ANIMATION_ENTRANCE } from '../pptd/schema.js'
import { ProjectError, loadProject, resolveProjectDir } from '../project/store.js'

export type MotionSeverity = 'blocker' | 'warning'
export type MotionCategory =
  | 'shared-element'
  | 'morph-by-object'
  | 'duplicate-entrance'
  | 'timing'
  | 'input'
  /** 轮盘/表盘类动效的设计质量：指针指向、转角是否表达进度、正文是否贴轮盘、中心字是否居中。 */
  | 'motion-design'

export interface MotionAuditIssue {
  severity: MotionSeverity
  category: MotionCategory
  page?: number
  elementId?: string
  description: string
  suggestion: string
}

/** motion-design 规则用的形状事实；只在内部分析，不随报告输出。 */
export interface MotionShapeAudit {
  elementId: string
  rotation: number
  bounds: [number, number, number, number]
  text: boolean
  /** 同几何（同路径或同预设同尺寸）的形状共用一个键。 */
  geometryKey: string
  /** 填充 + 不透明度，用于判断扇叶之间是否「只有配色在变」。 */
  fillKey: string
  /** 自定义路径里的子路径数（moveTo 个数）。 */
  subpaths: number
  /** 水平/垂直对齐（PPTD 的 content.align；PPTX 的 algn/anchor）。 */
  alignKey: string
  /** 字号（pt）：区分轮毂大字与洞内正文。 */
  fontSize: number
}

type AuditPage = MotionPageAudit & { shapes: MotionShapeAudit[] }

export interface MotionPageAudit {
  page: number
  sourcePath?: string
  partName?: string
  elementIds: string[]
  morphDeclared: boolean | null
  morphPresent: boolean | null
  morphByObject: boolean | null
  timing: boolean | null
  entranceElementIds: string[]
}

export interface MotionPairAudit {
  from: number
  to: number
  sharedElementIds: string[]
  morphExpected: boolean
  morphByObject: boolean | null
  status: 'pass' | 'warning' | 'blocker' | 'unchecked'
}

export interface MotionAuditReport {
  ok: true
  pass: boolean
  input: { kind: 'pptd' | 'pptx'; path: string }
  pageCount: number
  pages: MotionPageAudit[]
  pairs: MotionPairAudit[]
  issues: MotionAuditIssue[]
  summary: {
    adjacentPairs: number
    sharedElementPairs: number
    morphByObjectPairs: number
    duplicateEntrances: number
    blockers: number
    warnings: number
  }
  limitations: string[]
}

const ENTRANCE = new Set<string>(ANIMATION_ENTRANCE)

function uniqueIds(values: Array<unknown>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    if (typeof value !== 'string' || value === '' || seen.has(value)) continue
    seen.add(value)
    out.push(value)
  }
  return out
}

function entranceIdsOf(page: Page): string[] {
  return uniqueIds(
    (Array.isArray(page.animations) ? page.animations : [])
      .filter((animation) => typeof animation?.effect === 'string' && ENTRANCE.has(animation.effect))
      .map((animation) => animation.elementId)
  )
}

function sourceMorphDeclared(deck: Presentation, page: Page): boolean {
  if (page.transition?.effect === 'morph') return true
  if (page.transition?.effect !== undefined) return false
  return exportConfigOf(deck).transition === 'morph'
}

/** 轮盘类元素的命名习惯；单形状多子路径的轮盘必须名字像轮盘才会被识别。 */
const WHEEL_NAME = /wheel|dial|compass|gauge|rotor/i
const POINTER_NAME = /pointer|needle|indicator/i
const HUB_MARK_NAME = /mark/i
const MIN_TEXT_GAP = 12

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function shapeBounds(value: unknown): [number, number, number, number] {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(finite)) return [0, 0, 0, 0]
  return [value[0], value[1], value[2], value[3]]
}

function sourceShapes(page: Page): MotionShapeAudit[] {
  const out: MotionShapeAudit[] = []
  for (const raw of Array.isArray(page.elements) ? page.elements : []) {
    const element = raw as Record<string, any> | undefined
    const id = element?.elementId
    if (typeof id !== 'string' || id === '') continue
    const bounds = shapeBounds(element?.bounds)
    const path = typeof element?.path === 'string' ? element.path : ''
    const geometryKey = path
      ? `custom|${JSON.stringify(element?.viewBox ?? null)}|${path}`
      : `${String(element?.shapeName ?? element?.elementType ?? '')}|${bounds[2]}x${bounds[3]}`
    const fill = element?.fill
    const fillType = fill && typeof fill === 'object' ? String((fill as Record<string, unknown>).type ?? '') : ''
    // PPTD 的 slideBackground 与 OOXML 的 useBgFill 是同一件事，统一记号，折射窗豁免才两边都生效
    const fillKey = fillType === 'slideBackground'
      ? 'useBgFill'
      : fill && typeof fill === 'object'
        ? `${fillType}:${String((fill as Record<string, unknown>).color ?? (fill as Record<string, unknown>).src ?? '')}`
        : 'default'
    const opacity = finite(element?.opacity) ? element.opacity : 1
    out.push({
      elementId: id,
      rotation: finite(element?.rotation) ? element.rotation : 0,
      bounds,
      text: element?.elementType === 'text' || (typeof element?.content?.text === 'string' && element.content.text.trim() !== ''),
      geometryKey,
      fillKey: `${fillKey}@${opacity}`,
      subpaths: (path.match(/M/g) ?? []).length,
      alignKey: Array.isArray(element?.content?.align) ? `${element.content.align[0]}/${element.content.align[1]}` : '',
      fontSize: finite(element?.content?.fontSize) ? element.content.fontSize : 0
    })
  }
  return out
}

function sourcePages(deck: Presentation, pages: Map<string, Page>): AuditPage[] {
  return deck.pages.map((sourcePath, index) => {
    const page = pages.get(sourcePath)
    if (page === undefined) {
      throw new ProjectError('MotionAuditPageMissing', `deck.pages 声明的页未解析：${sourcePath}`, { status: 409 })
    }
    return {
      page: index + 1,
      sourcePath,
      elementIds: uniqueIds((page.elements ?? []).map((element) => element?.elementId)),
      morphDeclared: sourceMorphDeclared(deck, page),
      morphPresent: null,
      morphByObject: null,
      timing: null,
      entranceElementIds: entranceIdsOf(page),
      shapes: sourceShapes(page)
    }
  })
}

function firstElement(node: any, localName: string): any | undefined {
  const list = node?.getElementsByTagName?.('*')
  if (list === undefined) return undefined
  for (let index = 0; index < list.length; index += 1) {
    if (list.item(index)?.localName === localName) return list.item(index)
  }
  return undefined
}

function hasElement(node: any, localName: string): boolean {
  return firstElement(node, localName) !== undefined
}

function relationshipTargets(xml: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const match of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(match[0])?.[1]
    const target = /\bTarget="([^"]+)"/.exec(match[0])?.[1]
    if (id && target) out.set(id, target)
  }
  return out
}

function packagePartPath(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const ownerDir = path.posix.dirname(base)
  // Relationship files live in `_rels/`; targets are relative to the owning
  // part's directory (its parent), not to the `_rels` directory itself.
  const resourceBase = path.posix.basename(ownerDir) === '_rels' ? path.posix.dirname(ownerDir) : ownerDir
  return path.posix.normalize(path.posix.join(resourceBase, target))
}

/** Slide order comes from presentation.xml's relationship ids, never from slideN filenames. */
function orderedSlideParts(files: Record<string, Uint8Array>): string[] {
  const presentation = files['ppt/presentation.xml']
  const rels = files['ppt/_rels/presentation.xml.rels']
  if (!presentation || !rels) return []
  const relationships = relationshipTargets(strFromU8(rels))
  const out: string[] = []
  for (const match of strFromU8(presentation).matchAll(/<p:sldId\b[^>]*>/g)) {
    const id = /\br:id="([^"]+)"/.exec(match[0])?.[1]
    const target = id ? relationships.get(id) : undefined
    if (target) out.push(packagePartPath('ppt/_rels/presentation.xml.rels', target))
  }
  return out
}

function directChild(node: any, localName: string): any | undefined {
  const list = node?.getElementsByTagName?.('*')
  if (list === undefined) return undefined
  for (let index = 0; index < list.length; index += 1) {
    const child = list.item(index)
    if (child?.localName === localName && child.parentNode?.localName === node.localName) return child
  }
  return undefined
}

function emuPoints(raw: string | undefined | null): number {
  const value = Number(raw)
  return Number.isFinite(value) ? Math.round((value / 12700) * 100) / 100 : 0
}

/** 从 p:sp / p:pic 取 motion-design 需要的事实：名字、旋转、包围盒、是否文字、几何键、填充键。 */
function pptxShape(node: any): MotionShapeAudit | null {
  const cNvPr = firstElement(node, 'cNvPr')
  const name = cNvPr?.getAttribute?.('name')
  if (typeof name !== 'string' || name === '') return null
  const spPr = directChild(node, 'spPr')
  const xfrm = spPr ? directChild(spPr, 'xfrm') : undefined
  const off = xfrm ? directChild(xfrm, 'off') : undefined
  const ext = xfrm ? directChild(xfrm, 'ext') : undefined
  const rot = Number(xfrm?.getAttribute?.('rot') ?? 0)
  const bounds: [number, number, number, number] = [emuPoints(off?.getAttribute?.('x')), emuPoints(off?.getAttribute?.('y')), emuPoints(ext?.getAttribute?.('cx')), emuPoints(ext?.getAttribute?.('cy'))]
  let text = false
  const txBody = directChild(node, 'txBody')
  if (txBody) {
    const runs = txBody.getElementsByTagName('*')
    for (let index = 0; index < runs.length && !text; index += 1) {
      const run = runs.item(index)
      if (run?.localName === 't' && String(run.firstChild?.nodeValue ?? run.textContent ?? '').trim() !== '') text = true
    }
  }
  const prst = spPr ? directChild(spPr, 'prstGeom') : undefined
  const cust = spPr ? directChild(spPr, 'custGeom') : undefined
  let geometryKey = `${prst?.getAttribute?.('prst') ?? node.localName}|${bounds[2]}x${bounds[3]}`
  let subpaths = 0
  if (cust) {
    const pathLst = directChild(cust, 'pathLst')
    const all = pathLst ? pathLst.getElementsByTagName('*') : []
    let size = ''
    for (let index = 0; index < all.length; index += 1) {
      const item = all.item(index)
      if (item?.localName === 'path' && item.parentNode?.localName === 'pathLst' && size === '') size = `${item.getAttribute?.('w') ?? ''}x${item.getAttribute?.('h') ?? ''}`
      if (item?.localName === 'moveTo' && item.parentNode?.localName === 'path') subpaths += 1
    }
    geometryKey = `custom|${size}|${subpaths}`
  }
  let fillKey = 'default'
  // p:pic 的 blipFill 是 p:spPr 的兄弟节点，不在 spPr 里：图片扇段必须从 pic 自身找填充
  const fillParent = node.localName === 'pic' ? node : spPr
  for (const localName of ['solidFill', 'gradFill', 'blipFill', 'noFill', 'pattFill']) {
    const fillNode = fillParent ? directChild(fillParent, localName) : undefined
    if (!fillNode) continue
    const color = firstElement(fillNode, 'srgbClr')?.getAttribute?.('val') ?? ''
    const alpha = firstElement(fillNode, 'alpha')?.getAttribute?.('val') ?? '100000'
    // 图片扇段的「颜色」是它嵌的那张图：不同 rId 就是不同扇面，不能算同色
    const embed = localName === 'blipFill' ? (firstElement(fillNode, 'blip')?.getAttribute?.('r:embed') ?? '') : ''
    fillKey = `${localName}:${color}:${embed}:${Math.round(Number(alpha) / 1000) / 100}`
    break
  }
  // useBgFill 是 p:sp 的属性而非填充节点：折射亮窗靠它取背景，四重对称是设计意图，不算「不表达进度」
  if (node.getAttribute?.('useBgFill') === '1') fillKey = 'useBgFill'
  const bodyPr = txBody ? directChild(txBody, 'bodyPr') : undefined
  const pPr = txBody ? firstElement(txBody, 'pPr') : undefined
  const alignKey = `${pPr?.getAttribute?.('algn') ?? ''}/${bodyPr?.getAttribute?.('anchor') ?? ''}`
  return { elementId: name, rotation: Number.isFinite(rot) ? rot / 60000 : 0, bounds, text, geometryKey, fillKey, subpaths, alignKey, fontSize: Number(firstElement(txBody, 'rPr')?.getAttribute?.('sz') ?? firstElement(txBody, 'defRPr')?.getAttribute?.('sz') ?? 0) / 100 }
}

function pptxPages(files: Record<string, Uint8Array>): AuditPage[] {
  const ordered = orderedSlideParts(files)
  const fallback = Object.keys(files)
    .filter((part) => /^ppt\/slides\/slide\d+\.xml$/.test(part))
    .sort((a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1] ?? 0) - Number(/(\d+)\.xml$/.exec(b)?.[1] ?? 0))
  const parts = ordered.length > 0 ? ordered : fallback
  return parts.map((part, index) => {
    const bytes = files[part]
    if (!bytes) {
      throw new ProjectError('MotionAuditSlideMissing', `PPTX 页关系指向不存在的部件：${part}`, { status: 409 })
    }
    const doc = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml')
    const root: any = doc.documentElement
    if (!root || root.localName !== 'sld') {
      throw new ProjectError('MotionAuditParseFailed', `无法解析幻灯片 XML：${part}`, { status: 409 })
    }

    const idToName = new Map<string, string>()
    const names = root.getElementsByTagName('*')
    for (let position = 0; position < names.length; position += 1) {
      const node = names.item(position)
      if (node?.localName !== 'cNvPr') continue
      const id = node.getAttribute?.('id')
      const name = node.getAttribute?.('name')
      if (typeof id === 'string' && typeof name === 'string' && name !== '') idToName.set(id, name)
    }

    const timingNode = firstElement(root, 'timing')
    const entranceIds: string[] = []
    const animations = root.getElementsByTagName('*')
    for (let position = 0; position < animations.length; position += 1) {
      const node = animations.item(position)
      if (node?.localName !== 'animEffect' || String(node.getAttribute?.('transition') ?? '').toLowerCase() !== 'in') continue
      const target = firstElement(node, 'spTgt')
      const shapeId = target?.getAttribute?.('spid')
      if (typeof shapeId === 'string') {
        const name = idToName.get(shapeId)
        if (name) entranceIds.push(name)
      }
    }

    const slidesMorph = root.getElementsByTagName('*')
    let morphPresent: boolean | null = false
    let morphByObject: boolean | null = false
    for (let position = 0; position < slidesMorph.length; position += 1) {
      const node = slidesMorph.item(position)
      if (node?.localName !== 'morph') continue
      morphPresent = true
      morphByObject = String(node.getAttribute?.('option') ?? '') === 'byObject'
      break
    }

    return {
      page: index + 1,
      partName: part,
      elementIds: uniqueIds([...idToName.values()]),
      morphDeclared: null,
      morphPresent,
      morphByObject,
      timing: timingNode !== undefined,
      entranceElementIds: uniqueIds(entranceIds),
      shapes: (() => {
        const out: MotionShapeAudit[] = []
        const all = root.getElementsByTagName('*')
        for (let position = 0; position < all.length; position += 1) {
          const node = all.item(position)
          if (node?.localName !== 'sp' && node?.localName !== 'pic') continue
          const shape = pptxShape(node)
          if (shape) out.push(shape)
        }
        return out
      })()
    }
  })
}

function comparePages(pages: MotionPageAudit[], inputKind: 'pptd' | 'pptx'): {
  pairs: MotionPairAudit[]
  issues: MotionAuditIssue[]
  limitations: string[]
} {
  const pairs: MotionPairAudit[] = []
  const issues: MotionAuditIssue[] = []
  const limitations: string[] = []
  if (inputKind === 'pptd') {
    limitations.push('PPTD 源只验证设计意图；morph option="byObject" 与 p:timing 必须再传导出后的 .pptx 复核。')
  }

  for (let index = 0; index < pages.length - 1; index += 1) {
    const from = pages[index]
    const to = pages[index + 1]
    const targetSet = new Set(to.elementIds)
    const shared = from.elementIds.filter((id) => targetSet.has(id))
    const morphExpected = inputKind === 'pptd'
      ? to.morphDeclared === true || from.morphDeclared === true
      : to.morphPresent === true || to.morphByObject === true

    if (morphExpected && shared.length === 0) {
      issues.push({
        severity: 'warning',
        category: 'shared-element',
        page: to.page,
        description: `第 ${from.page}→${to.page} 页声明了 Morph，但没有可跨页匹配的 elementId/对象名`,
        suggestion: '若两页属于同一连续场景，复用同一 elementId；否则明确这是刻意切场，不必强加 Morph。'
      })
    }

    for (const elementId of shared) {
      if (to.entranceElementIds.includes(elementId)) {
        issues.push({
          severity: 'blocker',
          category: 'duplicate-entrance',
          page: to.page,
          elementId,
          description: `第 ${to.page} 页的连续对象 ${elementId} 又设置了入场动画，会先隐藏再淡入，抹掉 Morph`,
          suggestion: '删除目标页该元素的入场动画；只给真正新增的对象做 build。'
        })
      }
    }

    if (inputKind === 'pptx' && to.morphPresent && to.morphByObject !== true) {
      issues.push({
        severity: 'blocker',
        category: 'morph-by-object',
        page: to.page,
        description: `第 ${to.page} 页存在 Morph，但 option 不是 byObject，无法按对象名插值`,
        suggestion: '把该页切换改为 Morph「按对象」；导出后重新运行 deck_motion_audit。'
      })
    }

    if (inputKind === 'pptd' && morphExpected && to.morphByObject === false) {
      issues.push({
        severity: 'blocker',
        category: 'morph-by-object',
        page: to.page,
        description: `第 ${to.page} 页的 Morph 未按对象（byObject）导出`,
        suggestion: '重新导出并检查 p159:morph option="byObject"。'
      })
    }

    if (to.timing === false && (inputKind === 'pptd' ? to.entranceElementIds.length > 0 : to.entranceElementIds.length > 0)) {
      issues.push({
        severity: 'blocker',
        category: 'timing',
        page: to.page,
        description: `第 ${to.page} 页设计了页内入场，但导出 XML 没有 p:timing`,
        suggestion: '确认 animations 未被关闭，并重新导出。'
      })
    }

    let status: MotionPairAudit['status']
    const pairIssues = issues.filter((issue) => issue.page === to.page && ['shared-element', 'morph-by-object', 'duplicate-entrance', 'timing'].includes(issue.category))
    if (pairIssues.some((issue) => issue.severity === 'blocker')) status = 'blocker'
    else if (pairIssues.some((issue) => issue.severity === 'warning')) status = 'warning'
    else if (inputKind === 'pptd' && morphExpected) status = 'unchecked'
    else status = 'pass'

    pairs.push({
      from: from.page,
      to: to.page,
      sharedElementIds: shared,
      morphExpected,
      morphByObject: to.morphByObject,
      status
    })
  }

  if (inputKind === 'pptx') {
    limitations.push('实际放映中的 Morph 位移/缩放仍需 PowerPoint 导出 MP4 后抽帧确认；本工具只证明 OOXML 结构。')
  }
  return { pairs, issues, limitations }
}

function normalizeDelta(deg: number): number {
  const value = (((deg + 540) % 360) + 360) % 360 - 180
  return value === -180 ? 180 : value
}

function isMultipleOf(delta: number, period: number): boolean {
  return Math.abs(delta - Math.round(delta / period) * period) < 0.5
}

function unionBounds(shapes: MotionShapeAudit[]): [number, number, number, number] {
  const x1 = Math.min(...shapes.map((shape) => shape.bounds[0]))
  const y1 = Math.min(...shapes.map((shape) => shape.bounds[1]))
  const x2 = Math.max(...shapes.map((shape) => shape.bounds[0] + shape.bounds[2]))
  const y2 = Math.max(...shapes.map((shape) => shape.bounds[1] + shape.bounds[3]))
  return [x1, y1, x2 - x1, y2 - y1]
}

function rectCircleGap(rect: [number, number, number, number], cx: number, cy: number, radius: number): number {
  const nearX = Math.max(rect[0], Math.min(cx, rect[0] + rect[2]))
  const nearY = Math.max(rect[1], Math.min(cy, rect[1] + rect[3]))
  return Math.hypot(nearX - cx, nearY - cy) - radius
}

function rectCenter(rect: [number, number, number, number]): [number, number] {
  return [rect[0] + rect[2] / 2, rect[1] + rect[3] / 2]
}

/**
 * 轮盘类动效的设计质量（只出 warning，结论需逐条处理或写明保留理由）：
 *
 * - wheel-no-progress：相邻页转角是对称周期的整数倍且各扇叶同色——静止画面与上一页
 *   完全相同，轮盘不表达任何进度，只剩「转一圈回到原位」。
 * - pointer-without-target：指针固定不动，轮盘却在转，且转角不是扇叶角的整数倍——
 *   指针没有稳定的指向对象。让当前章扇叶停在指针下，或者删掉指针。
 * - decor-text-crowding：正文文本框距轮盘外沿不足 12pt（轮毂内的字除外）。
 * - hub-mark-offcenter：轮毂主字偏离轮心。
 */
function designIssues(pages: AuditPage[]): MotionAuditIssue[] {
  const issues: MotionAuditIssue[] = []
  pages.forEach((to, index) => {
    const from = index > 0 ? pages[index - 1] : undefined

    // 扇叶识别两条路：
    // 1) 名字形如 <前缀>-sector-0/1/2…（也认 blade/segment/petal）的一组形状。
    //    各扇叶路径的角度不同，不能按路径全等分组，只能按「同前缀 + 同包围盒」分组。
    // 2) 单个多子路径形状且名字像轮盘（SS40 的 useBgFill 折射轮盘就是这种）。
    const groups = new Map<string, MotionShapeAudit[]>()
    for (const shape of to.shapes) {
      if (shape.text) continue
      const match = /^(.*(?:sector|blade|segment|petal|arc))[-_](\d+)$/i.exec(shape.elementId)
      if (!match) continue
      const key = `${match[1]}|${shape.bounds.join(',')}`
      groups.set(key, [...(groups.get(key) ?? []), shape])
    }
    for (const shape of to.shapes) {
      if (!shape.text && shape.subpaths >= 2 && WHEEL_NAME.test(shape.elementId)) groups.set(`solo:${shape.elementId}`, [shape])
    }
    let sectors: MotionShapeAudit[] = []
    let period = 360
    let bestRank = -1
    for (const members of groups.values()) {
      const order = members.length > 1 ? members.length : members[0]?.subpaths ?? 0
      if (order < 2) continue
      const area = members[0]?.bounds[2] ?? 0
      // 真正的扇叶组（多个同前缀形状）优先于「单个多子路径形状」：
      // dial 的一段弧自身就有 12 根刻度子路径，若按 solo 认成整轮，对称周期与配色都会算错
      const rank = members.length > 1 ? 1 : 0
      if (rank > bestRank || (rank === bestRank && area >= (sectors[0]?.bounds[2] ?? 0))) {
        sectors = members
        period = 360 / order
        bestRank = rank
      }
    }
    if (sectors.length === 0) return

    const wheelShapes = to.shapes.filter((shape) => !shape.text && (sectors.includes(shape) || WHEEL_NAME.test(shape.elementId)) && !/fade|mask/.test(shape.elementId))
    const wheel = unionBounds(wheelShapes)
    const [cx, cy] = rectCenter(wheel)
    const size = Math.min(wheel[2], wheel[3])
    const ringR = size / 2 - size * 0.04

    const deltas = sectors.map((sector) => {
      const before = from?.shapes.find((shape) => shape.elementId === sector.elementId)
      return before ? normalizeDelta(sector.rotation - before.rotation) : null
    })
    const rotated = deltas.some((delta) => delta !== null && Math.abs(delta) >= 0.5)
    const wholeSteps = rotated && deltas.every((delta) => delta === null || isMultipleOf(delta, period))
    const degrees = Math.max(...deltas.map((delta) => Math.abs(delta ?? 0)))
    const decimals = Math.round(degrees * 10) / 10

    if (from && wholeSteps) {
      const identical = new Set(sectors.map((sector) => sector.fillKey)).size === 1 && !String(sectors[0]?.fillKey ?? '').startsWith('useBgFill')
      if (identical) {
        issues.push({
          severity: 'warning',
          category: 'motion-design',
          page: to.page,
          elementId: sectors[0]?.elementId,
          description: `第 ${from.page}→${to.page} 页轮盘转了 ${decimals}°，是对称周期 ${Math.round(period * 10) / 10}° 的整数倍，且各扇叶同色：静止画面与上一页完全相同，轮盘不表达进度`,
          suggestion: '让扇叶对应章节并用明暗区分当前/已读/未读（ppt_compass_wheel_recipe），或改成非整数倍转角并接受指针失去指向；只是要转动感可保留，但需在交付说明里写明。'
        })
      }
    }

    if (from && rotated && !wholeSteps) {
      for (const pointer of to.shapes.filter((shape) => !shape.text && POINTER_NAME.test(shape.elementId))) {
        const before = from.shapes.find((shape) => shape.elementId === pointer.elementId)
        const still = before !== undefined && Math.abs(before.rotation - pointer.rotation) < 0.01 && before.bounds.every((value, position) => Math.abs(value - pointer.bounds[position]) < 0.01)
        if (!still) continue
        issues.push({
          severity: 'warning',
          category: 'motion-design',
          page: to.page,
          elementId: pointer.elementId,
          description: `指针 ${pointer.elementId} 固定不动，轮盘却在转（本次 ${decimals}°，不是扇叶角 ${Math.round(period * 10) / 10}° 的整数倍）：没有任何一片扇叶稳定地停在指针下，指针没有指向对象`,
          suggestion: '让转角取扇叶角的整数倍，使当前章扇叶每次都停在指针下（ppt_compass_wheel_recipe）；否则删掉指针。'
        })
      }
    }

    const insideHub = (shape: MotionShapeAudit): boolean => {
      const b = shape.bounds
      // 轮毂文字可以占满轮毂（配方轮毂直径约 0.45d），阈值取 0.40d 才不会把中心字误判成正文。
      return b[0] >= cx - size * 0.4 && b[0] + b[2] <= cx + size * 0.4 && b[1] >= cy - size * 0.4 && b[1] + b[3] <= cy + size * 0.4
    }
    // 环带上的章节字母（wheel-label-*）是导航环的标注，既不是正文也不是轮毂中心字
    const isRingLabel = (id: string): boolean => /^wheel-label-/.test(id)
    // 洞内大字才是轮毂中心字；洞内的小字正文是 giant 预设的合法安全区，不该被当成「中心字没居中」
    const hubTexts = to.shapes.filter((shape) => shape.text && insideHub(shape) && !isRingLabel(shape.elementId) && shape.fontSize >= size * 0.03)
    const hubSet = new Set(hubTexts.map((shape) => shape.elementId))
    for (const text of to.shapes.filter((shape) => shape.text)) {
      if (hubSet.has(text.elementId) || isRingLabel(text.elementId) || insideHub(text)) continue
      const gap = rectCircleGap(text.bounds, cx, cy, ringR)
      if (gap >= MIN_TEXT_GAP) continue
      issues.push({
        severity: 'warning',
        category: 'motion-design',
        page: to.page,
        elementId: text.elementId,
        description: `正文 ${text.elementId} 距轮盘外沿 ${Math.round(gap)}pt（< ${MIN_TEXT_GAP}pt）${gap < 0 ? '，已与轮盘重叠' : ''}`,
        suggestion: `正文起点退到轮盘外沿之外 ≥ ${MIN_TEXT_GAP}pt（配方默认留 40–44pt），或缩小轮盘档位；ppt_compass_wheel_recipe 会给出 textZone。`
      })
    }

    // 轮毂允许「大数字 + 章名副行」的组合：判定的是整个文字块的中心，而不是单行。
    // 另外直接检查对齐方式——PPTD 的 content.align 缺省是左上，这正是「中心字没居中」的根因。
    if (hubTexts.length > 0) {
      const union = unionBounds(hubTexts)
      const [tx, ty] = rectCenter(union)
      const offset = Math.hypot(tx - cx, ty - cy)
      const tolerance = Math.max(2, size * 0.03)
      if (offset > tolerance) {
        issues.push({
          severity: 'warning',
          category: 'motion-design',
          page: to.page,
          elementId: hubTexts[0]?.elementId,
          description: `轮毂文字块中心偏离轮心 ${Math.round(offset)}pt（容差 ${Math.round(tolerance)}pt）`,
          suggestion: '把轮毂里的文字块以轮心为中心摆放；若带章名副行，主数字应略上移、副行略下移，整块居中。'
        })
      }
      for (const mark of hubTexts) {
        if (mark.alignKey === '' || mark.alignKey === 'center/middle' || mark.alignKey === 'ctr/ctr') continue
        issues.push({
          severity: 'warning',
          category: 'motion-design',
          page: to.page,
          elementId: mark.elementId,
          description: `轮毂文字 ${mark.elementId} 的对齐是 ${mark.alignKey}，不是水平居中 + 垂直居中：字会贴在文本框一角，看起来「中心字没居中」`,
          suggestion: 'PPTD 里显式写 content.align: [center, middle]（缺省是左上对齐），并让文本框以轮心为中心。'
        })
      }
    }
  })
  return issues
}

function publicPage(page: AuditPage): MotionPageAudit {
  return {
    page: page.page,
    ...(page.sourcePath !== undefined ? { sourcePath: page.sourcePath } : {}),
    ...(page.partName !== undefined ? { partName: page.partName } : {}),
    elementIds: page.elementIds,
    morphDeclared: page.morphDeclared,
    morphPresent: page.morphPresent,
    morphByObject: page.morphByObject,
    timing: page.timing,
    entranceElementIds: page.entranceElementIds
  }
}

export async function auditMotionProject(
  cwd: string,
  options: { dir?: string; pptx?: string }
): Promise<MotionAuditReport> {
  const hasDir = typeof options.dir === 'string' && options.dir !== ''
  const hasPptx = typeof options.pptx === 'string' && options.pptx !== ''
  if (hasDir === hasPptx) {
    throw new ProjectError('InvalidArgument', 'deck_motion_audit 必须且只能提供 dir 或 pptx 其中一个', { status: 400 })
  }

  let pages: AuditPage[]
  let input: MotionAuditReport['input']
  if (hasDir) {
    const project = await loadProject(cwd, options.dir as string)
    pages = sourcePages(project.deck, project.pages)
    input = { kind: 'pptd', path: project.dir }
  } else {
    const raw = options.pptx as string
    if (!raw.toLowerCase().endsWith('.pptx')) {
      throw new ProjectError('InvalidArgument', 'pptx 必须是 .pptx 文件路径', { status: 400 })
    }
    const abs = resolveProjectDir(cwd, raw)
    let bytes: Uint8Array
    try {
      bytes = new Uint8Array(await readFile(abs))
    } catch (error) {
      throw new ProjectError('MotionAuditPptxMissing', `无法读取 PPTX：${abs}（${(error as Error).message}）`, { status: 404 })
    }
    let files: Record<string, Uint8Array>
    try {
      files = unzipSync(bytes)
    } catch (error) {
      throw new ProjectError('MotionAuditParseFailed', `PPTX 不是可读的 OOXML 包：${(error as Error).message}`, { status: 409 })
    }
    pages = pptxPages(files)
    input = { kind: 'pptx', path: abs }
  }

  if (pages.length === 0) {
    throw new ProjectError('MotionAuditEmpty', '演示文稿没有任何页面可审计', { status: 409 })
  }

  const compared = comparePages(pages, input.kind)
  const design = designIssues(pages)
  compared.issues.push(...design)
  if (design.length === 0 && pages.some((page) => page.shapes.some((shape) => !shape.text && WHEEL_NAME.test(shape.elementId)))) {
    compared.limitations.push('页面有轮盘类元素但未识别成扇叶组（需 ≥2 个同几何形状，或名字像轮盘的多子路径单形状），motion-design 规则未对其判定。')
  }
  const blockers = compared.issues.filter((issue) => issue.severity === 'blocker').length
  const warnings = compared.issues.filter((issue) => issue.severity === 'warning').length
  const passed = blockers === 0

  return {
    ok: true,
    pass: passed,
    input,
    pageCount: pages.length,
    pages: pages.map(publicPage),
    pairs: compared.pairs,
    issues: compared.issues,
    summary: {
      adjacentPairs: compared.pairs.length,
      sharedElementPairs: compared.pairs.filter((pair) => pair.sharedElementIds.length > 0).length,
      morphByObjectPairs: pages.filter((page) => page.morphByObject === true).length,
      duplicateEntrances: compared.issues.filter((issue) => issue.category === 'duplicate-entrance').length,
      blockers,
      warnings
    },
    limitations: compared.limitations
  }
}
