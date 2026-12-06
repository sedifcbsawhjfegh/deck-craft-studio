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
export type MotionCategory = 'shared-element' | 'morph-by-object' | 'duplicate-entrance' | 'timing' | 'input'

export interface MotionAuditIssue {
  severity: MotionSeverity
  category: MotionCategory
  page?: number
  elementId?: string
  description: string
  suggestion: string
}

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

function sourcePages(deck: Presentation, pages: Map<string, Page>): MotionPageAudit[] {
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
      entranceElementIds: entranceIdsOf(page)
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

function pptxPages(files: Record<string, Uint8Array>): MotionPageAudit[] {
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
      entranceElementIds: uniqueIds(entranceIds)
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

export async function auditMotionProject(
  cwd: string,
  options: { dir?: string; pptx?: string }
): Promise<MotionAuditReport> {
  const hasDir = typeof options.dir === 'string' && options.dir !== ''
  const hasPptx = typeof options.pptx === 'string' && options.pptx !== ''
  if (hasDir === hasPptx) {
    throw new ProjectError('InvalidArgument', 'deck_motion_audit 必须且只能提供 dir 或 pptx 其中一个', { status: 400 })
  }

  let pages: MotionPageAudit[]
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
  const blockers = compared.issues.filter((issue) => issue.severity === 'blocker').length
  const warnings = compared.issues.filter((issue) => issue.severity === 'warning').length
  const passed = blockers === 0

  return {
    ok: true,
    pass: passed,
    input,
    pageCount: pages.length,
    pages,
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
