/**
 * deck_font_contract / buildFontContract 契约测试。
 *
 * 覆盖：
 *  - 已装中文字体：source=project|system、可嵌入、页码归属；
 *  - 不存在的字体：missing 计数 + decisions 替代/缺失提示；
 *  - fontEmbed=off：所有字面 allowed=true（不涉及嵌入许可）；
 *  - 九级链：theme.tableStyles 的 cellStyle.fontFamily 计入实际用量与页码；
 *  - 工程 assets/fonts 的 Restricted 字体：source=project、许可阻断；
 *  - 工具定义：注册名、参数、output.schema 值级校验、成功/失败信封。
 *
 * 字体候选不在位时按仓库惯例 skip 并打印缺项；不依赖 LibreOffice 渲染。
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Page, Presentation } from '../src/core/pptd/schema.js'
import { buildFontContract } from '../src/core/fonts/contract.js'
import { resolveTypeface } from '../src/core/fonts/resolver.js'
import { createProject, editProject, loadProject } from '../src/core/project/store.js'
import { registerFontContractTool } from '../src/tools/deck-font-contract.js'
import type { ToolDef } from '../src/tools/shared.js'
import { resultViolations } from './__fixtures__/schema-check.js'

const SESSION_ID = 'font-contract-session'
const FONT_CANDIDATES = ['微软雅黑', '等线', '黑体', 'Microsoft YaHei', 'DengXian', 'SimHei']
const MISSING_FAMILY = 'NoSuchFont-字体契约测试'

interface FontCandidate {
  name: string
  path: string
}

/** 逐个候选试解析；只接受可嵌入的 glyf 轮廓字体（CFF 会被契约按设计阻断）。 */
async function findCandidate(requireTtf: boolean): Promise<FontCandidate | null> {
  for (const name of FONT_CANDIDATES) {
    try {
      const face = await resolveTypeface(name, 'regular')
      if (!face || !face.license.embeddable || face.outline !== 'glyf') continue
      if (requireTtf && !face.path.toLowerCase().endsWith('.ttf')) continue
      return { name, path: face.path }
    } catch {
      /* 候选解析失败继续试下一个 */
    }
  }
  return null
}

const CFF_CANDIDATES = ['MiSans', 'Noto Sans SC', 'Noto Serif SC', '思源黑体 CN', '思源宋体 CN']

/** CFF（OTTO）候选：许可可嵌入，确保 CFF 闸是唯一阻断原因。 */
async function findCffCandidate(): Promise<FontCandidate | null> {
  for (const name of CFF_CANDIDATES) {
    try {
      const face = await resolveTypeface(name, 'regular')
      if (face && face.license.embeddable && face.outline === 'CFF') return { name, path: face.path }
    } catch {
      /* 候选解析失败继续试下一个 */
    }
  }
  return null
}

const candidate = await findCandidate(false)
const ttfCandidate = await findCandidate(true)
const cffCandidate = await findCffCandidate()
if (candidate === null) {
  console.warn(`[font-contract] 字体用例跳过：本机未找到可嵌入的中文字体（候选 ${FONT_CANDIDATES.join(' / ')}）`)
}
if (ttfCandidate === null) {
  console.warn('[font-contract] Restricted 字体用例跳过：本机未找到单文件 .ttf 中文字体')
}
if (cffCandidate === null) {
  console.warn(`[font-contract] CFF 用例跳过：本机未找到可嵌入的 CFF/OTTO 字体（候选 ${CFF_CANDIDATES.join(' / ')}）`)
}

let cwd: string

beforeEach(async () => {
  cwd = await mkdtemp(path.join(os.tmpdir(), 'deck-font-contract-'))
})

afterEach(async () => {
  await rm(cwd, { recursive: true, force: true })
})

async function makeProject(fontFamily: string, missingFamily: string): Promise<{ dir: string; deck: Presentation; pages: Page[] }> {
  const dir = 'deck'
  await createProject(cwd, { dir, title: '字体契约测试', sessionId: SESSION_ID })
  await editProject(cwd, {
    dir,
    baseRevision: 0,
    sessionId: SESSION_ID,
    ops: [
      {
        op: 'add_page',
        page: 'pages/01.page',
        content: {
          elements: [
            {
              elementId: 't1',
              elementType: 'text',
              bounds: [40, 40, 800, 60],
              content: { text: '标题 ABC', fontFamily, fontSize: 28 }
            },
            {
              elementId: 't2',
              elementType: 'text',
              bounds: [40, 120, 800, 60],
              content: { text: '缺失字体', fontFamily: missingFamily }
            }
          ]
        }
      }
    ]
  })
  const loaded = await loadProject(cwd, dir)
  return { dir, deck: loaded.deck, pages: [...loaded.pages.values()] }
}

/** 把单 face TTF 的 OS/2.fsType 改成指定值（测试 Restricted 许可闸）。 */
function patchFsType(bytes: Uint8Array, value: number): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const sfntTag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])
  if (sfntTag === 'ttcf') throw new Error('TTC 不支持 fsType 补丁测试')
  const numTables = view.getUint16(4, false)
  for (let index = 0; index < numTables; index += 1) {
    const record = 12 + index * 16
    const tag = String.fromCharCode(bytes[record], bytes[record + 1], bytes[record + 2], bytes[record + 3])
    if (tag !== 'OS/2') continue
    const offset = view.getUint32(record + 8, false)
    view.setUint16(offset + 8, value, false)
    return
  }
  throw new Error('字体缺少 OS/2 表')
}

describe('buildFontContract', () => {
  it.skipIf(candidate === null)('subset：已装字体可嵌入、缺失字体计入并给替代提示，summary 与 faces 自洽', async () => {
    const { deck, pages } = await makeProject(candidate!.name, MISSING_FAMILY)
    const contract = await buildFontContract({ deck, pages, projectDir: path.join(cwd, 'deck'), mode: 'subset' })

    const good = contract.faces.find((face) => face.typeface === candidate!.name && face.slot === 'regular')
    expect(good, `${candidate!.name} regular face`).toBeDefined()
    expect(['project', 'system']).toContain(good!.resolved.source)
    expect(good!.resolved.outline).toBe('glyf')
    expect(good!.license.embeddable).toBe(true)
    expect(good!.embed.allowed).toBe(true)
    expect(good!.usedByPages).toContain(1)

    const missingFaces = contract.faces.filter((face) => face.typeface === MISSING_FAMILY)
    expect(missingFaces.length).toBeGreaterThan(0)
    expect(missingFaces.every((face) => face.resolved.source === 'none')).toBe(true)
    expect(contract.summary.missing).toBeGreaterThanOrEqual(1)
    const decisions = contract.decisions.join('\n')
    expect(decisions).toContain(`${MISSING_FAMILY}：本机缺失`)
    expect(decisions).toContain('assets/fonts')
    expect(contract.families.find((family) => family.family === MISSING_FAMILY)?.issues.length).toBeGreaterThan(0)

    // summary 数字必须与 faces 完全一致（测试验收点）。
    expect(contract.summary.families).toBe(contract.families.length)
    expect(contract.summary.faces).toBe(contract.faces.length)
    expect(contract.summary.embeddable).toBe(contract.faces.filter((face) => face.embed.allowed).length)
    expect(contract.summary.blocked).toBe(contract.faces.filter((face) => !face.embed.allowed).length)
    expect(contract.summary.missing).toBe(contract.faces.filter((face) => face.resolved.source === 'none').length)
    expect(contract.summary.cff).toBe(contract.faces.filter((face) => face.resolved.outline === 'CFF').length)
  })

  it.skipIf(candidate === null)('fontEmbed=off：所有字面 allowed=true，reason 说明已关闭嵌入', async () => {
    const { deck, pages } = await makeProject(candidate!.name, MISSING_FAMILY)
    const contract = await buildFontContract({ deck, pages, projectDir: path.join(cwd, 'deck'), mode: 'off' })

    expect(contract.faces.length).toBeGreaterThan(0)
    expect(contract.faces.every((face) => face.embed.mode === 'off')).toBe(true)
    expect(contract.faces.every((face) => face.embed.allowed)).toBe(true)
    expect(contract.summary.blocked).toBe(0)
    expect(contract.summary.missing).toBeGreaterThanOrEqual(1)
    const missing = contract.faces.find((face) => face.typeface === MISSING_FAMILY)
    expect(missing?.embed.reason).toContain('fontEmbed=off')
    expect(contract.decisions.join('\n')).toContain('已关闭字体嵌入')
  })

  it.skipIf(cffCandidate === null)('CFF（OTTO）：subset/full 允许并说明近似转换，off 下不涉及', async () => {
    const { deck, pages } = await makeProject(cffCandidate!.name, MISSING_FAMILY)
    const subset = await buildFontContract({ deck, pages, projectDir: path.join(cwd, 'deck'), mode: 'subset' })
    const subsetFace = subset.faces.find((face) => face.typeface === cffCandidate!.name && face.slot === 'regular')
    expect(subsetFace).toBeDefined()
    expect(subsetFace!.resolved.outline).toBe('CFF')
    expect(subsetFace!.license.embeddable).toBe(true)
    expect(subsetFace!.embed.allowed).toBe(true)
    expect(subsetFace!.embed.reason).toMatch(/CFF|OTTO|近似转换/)
    expect(subsetFace!.embed.suggestion).toMatch(/TTF|fontEmbed=off/)
    expect(subset.summary.cff).toBeGreaterThanOrEqual(1)

    const full = await buildFontContract({ deck, pages, projectDir: path.join(cwd, 'deck'), mode: 'full' })
    const fullFace = full.faces.find((face) => face.typeface === cffCandidate!.name && face.slot === 'regular')
    expect(fullFace!.embed.allowed).toBe(true)

    const off = await buildFontContract({ deck, pages, projectDir: path.join(cwd, 'deck'), mode: 'off' })
    const offFace = off.faces.find((face) => face.typeface === cffCandidate!.name && face.slot === 'regular')
    expect(offFace!.embed.allowed).toBe(true)
    expect(offFace!.embed.reason).toContain('fontEmbed=off')
  })

  it('九级链：theme.tableStyles 的 cellStyle.fontFamily 按实际用量计入页码', async () => {
    const dir = 'table-deck'
    await createProject(cwd, {
      dir,
      title: '表格九级链',
      sessionId: SESSION_ID,
      deckTheme: { tableStyles: { body: { cellStyle: { fontFamily: 'TableOnlyFont' } } } }
    })
    await editProject(cwd, {
      dir,
      baseRevision: 0,
      sessionId: SESSION_ID,
      ops: [
        {
          op: 'add_page',
          page: 'pages/01.page',
          content: {
            elements: [
              {
                elementId: 'tb',
                elementType: 'table',
                bounds: [40, 80, 800, 300],
                columnWidths: [0.5, 0.5],
                rowHeights: [1],
                style: '$body',
                rows: [[{ text: '甲' }, { text: '乙' }]]
              }
            ]
          }
        }
      ]
    })
    const loaded = await loadProject(cwd, dir)
    const contract = await buildFontContract({
      deck: loaded.deck,
      pages: [...loaded.pages.values()],
      projectDir: loaded.dir,
      mode: 'subset'
    })

    const family = contract.families.find((entry) => entry.family === 'TableOnlyFont')
    expect(family, 'TableOnlyFont 应进入契约（usage.ts 不扫 theme.tableStyles）').toBeDefined()
    expect(family!.pages).toEqual([1])
    expect(family!.issues.join('')).toContain('assets/fonts')
    expect(contract.faces.some((face) => face.typeface === 'TableOnlyFont' && face.resolved.source === 'none')).toBe(true)
    expect(contract.summary.missing).toBeGreaterThanOrEqual(1)
  })

  it.skipIf(ttfCandidate === null)('工程 assets/fonts 的 Restricted 字体：source=project、许可阻断', async () => {
    const dir = 'restricted-deck'
    await createProject(cwd, { dir, title: 'Restricted 字体', sessionId: SESSION_ID })
    const assetsDir = path.join(cwd, dir, 'assets', 'fonts')
    await mkdir(assetsDir, { recursive: true })
    const bytes = new Uint8Array(await readFile(ttfCandidate!.path))
    patchFsType(bytes, 0x0002)
    await writeFile(path.join(assetsDir, 'restricted-test.ttf'), bytes)

    await editProject(cwd, {
      dir,
      baseRevision: 0,
      sessionId: SESSION_ID,
      ops: [
        {
          op: 'add_page',
          page: 'pages/01.page',
          content: {
            elements: [
              {
                elementId: 't1',
                elementType: 'text',
                bounds: [40, 40, 800, 60],
                content: { text: '受限字体', fontFamily: ttfCandidate!.name }
              }
            ]
          }
        }
      ]
    })
    const loaded = await loadProject(cwd, dir)
    const contract = await buildFontContract({
      deck: loaded.deck,
      pages: [...loaded.pages.values()],
      projectDir: loaded.dir,
      mode: 'subset'
    })

    const face = contract.faces.find((entry) => entry.typeface === ttfCandidate!.name)
    expect(face).toBeDefined()
    expect(face!.resolved.source).toBe('project')
    expect(face!.license.fsType).toBe(0x0002)
    expect(face!.license.embeddable).toBe(false)
    expect(face!.embed.allowed).toBe(false)
    expect(face!.embed.reason).toContain('Restricted')
    expect(contract.summary.blocked).toBeGreaterThanOrEqual(1)
  })
})

describe('deck_font_contract 工具契约', () => {
  it('注册名/参数正确，execute 返回成功信封且通过 output.schema 值级校验；空 dir 走统一错误', async () => {
    const captured: ToolDef[] = []
    const ctx = {
      tools: {
        register(def: ToolDef): () => void {
          captured.push(def)
          return () => {}
        }
      },
      sessions: {
        get: (id: string) => (id === SESSION_ID ? { header: { cwd } } : undefined)
      }
    }
    registerFontContractTool(ctx)
    expect(captured.map((def) => def.name)).toEqual(['deck_font_contract'])
    const def = captured[0]
    expect((def.parameters as { required?: string[] }).required).toContain('dir')

    const dir = 'tool-deck'
    await createProject(cwd, { dir, title: '工具用例', sessionId: SESSION_ID })
    await editProject(cwd, {
      dir,
      baseRevision: 0,
      sessionId: SESSION_ID,
      ops: [
        {
          op: 'add_page',
          page: 'pages/01.page',
          content: {
            elements: [
              {
                elementId: 't1',
                elementType: 'text',
                bounds: [40, 40, 800, 60],
                content: { text: '工具字体', fontFamily: 'ToolMissingFont' }
              }
            ]
          }
        }
      ]
    })

    const result = (await def.execute({ dir }, { agent: { session: { id: SESSION_ID } } })) as Record<string, unknown>
    expect(result.ok).toBe(true)
    expect(result.dir).toBe(dir)
    expect(result.mode).toBe('subset')
    expect(result.contract).toBeDefined()
    expect(Array.isArray(result.warnings)).toBe(true)
    expect(resultViolations(result, def.output.schema)).toEqual([])

    const rendered = def.output.render({}, result as never) as Array<{ type: string; text: string }>
    expect(Array.isArray(rendered)).toBe(true)
    expect(rendered[0].type).toBe('text')
    expect(rendered[0].text).toContain('字体契约')

    const failed = (await def.execute({}, { agent: { session: { id: SESSION_ID } } })) as {
      ok: false
      error: { code: string; message: string }
    }
    expect(failed.ok).toBe(false)
    expect(failed.error.code).toBe('InvalidArgument')
  })
})
