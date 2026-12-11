import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { auditMotionProject } from '../src/core/deckcraft/motion-audit.js'

let cwd: string

async function writeProject(): Promise<void> {
  await mkdir(path.join(cwd, 'pages'), { recursive: true })
  await writeFile(
    path.join(cwd, 'deck.pptd'),
    [
      'schema: 2',
      'profile: generate',
      'title: Motion audit fixture',
      'size: [960, 540]',
      'export:',
      '  transition: morph',
      '  animations: auto',
      'pages:',
      '  - pages/01.page',
      '  - pages/02.page',
      ''
    ].join('\n')
  )
  await writeFile(
    path.join(cwd, 'pages/01.page'),
    ['elements:', '  - elementId: rail', '    elementType: shape', '    shapeName: rect', '    bounds: [80, 80, 200, 2]', '    fill: {type: solid, color: "#0B6B78"}', ''].join('\n')
  )
  await writeFile(
    path.join(cwd, 'pages/02.page'),
    [
      'elements:',
      '  - elementId: rail',
      '    elementType: shape',
      '    shapeName: rect',
      '    bounds: [80, 420, 800, 2]',
      '    fill: {type: solid, color: "#0B6B78"}',
      'animations:',
      '  - elementId: rail',
      '    effect: fadeIn',
      '    durationMs: 300',
      ''
    ].join('\n')
  )
  await writeFile(path.join(cwd, 'manifest.json'), JSON.stringify({ revision: 0, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', designSystem: null, theme: null, checksum: 'fixture' }))
}

function writeFakePptx(target: string): void {
  const presentation = `<?xml version="1.0"?><p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>`
  const rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="slide" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="slide" Target="slides/slide2.xml"/></Relationships>`
  const slide1 = `<?xml version="1.0"?><p:sld xmlns:p="urn:p" xmlns:p159="urn:p159"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="rail"/><p:cNvSpPr/></p:nvSpPr></p:sp></p:spTree></p:cSld><p:transition><p159:morph option="byObject"/></p:transition></p:sld>`
  const slide2 = `<?xml version="1.0"?><p:sld xmlns:p="urn:p" xmlns:p159="urn:p159"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="rail"/><p:cNvSpPr/></p:nvSpPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="new-point"/><p:cNvSpPr/></p:nvSpPr></p:sp></p:spTree></p:cSld><p:transition><p159:morph option="byObject"/></p:transition><p:timing><p:tnLst><p:par><p:cTn><p:childTnLst><p:par><p:cTn><p:childTnLst><p:animEffect transition="in"><p:cBhvr><p:tgtEl><p:spTgt spid="2"/></p:tgtEl></p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing></p:sld>`
  const files = {
    'ppt/presentation.xml': strToU8(presentation),
    'ppt/_rels/presentation.xml.rels': strToU8(rels),
    'ppt/slides/slide1.xml': strToU8(slide1),
    'ppt/slides/slide2.xml': strToU8(slide2)
  }
  return writeFileSync(target, zipSync(files))
}

beforeEach(async () => {
  cwd = await mkdtemp(path.join(tmpdir(), 'deckcraft-motion-'))
})

afterEach(async () => {
  await rm(cwd, { recursive: true, force: true })
})

describe('deck_motion_audit', () => {
  it('PPTD 源能抓住同名对象上的重复入场，并把 Morph XML 留待导出后复核', async () => {
    await writeProject()
    const report = await auditMotionProject(cwd, { dir: '.' })
    expect(report.pass).toBe(false)
    expect(report.summary.duplicateEntrances).toBe(1)
    expect(report.pairs[0]).toMatchObject({
      from: 1,
      to: 2,
      sharedElementIds: ['rail'],
      status: 'blocker'
    })
    expect(report.issues).toContainEqual(expect.objectContaining({ category: 'duplicate-entrance', elementId: 'rail', severity: 'blocker' }))
    expect(report.limitations.join(' ')).toContain('morph option="byObject"')
  })

  it('修掉目标页重复入场后源审计通过；实际 PPTX 审计仍会继续检查 morph 与 timing', async () => {
    await writeProject()
    const page2 = path.join(cwd, 'pages/02.page')
    await writeFile(
      page2,
      ['elements:', '  - elementId: rail', '    elementType: shape', '    shapeName: rect', '    bounds: [80, 420, 800, 2]', '    fill: {type: solid, color: "#0B6B78"}', ''].join('\n')
    )
    const clean = await auditMotionProject(cwd, { dir: '.' })
    expect(clean.pass).toBe(true)
    expect(clean.pairs[0]).toMatchObject({ sharedElementIds: ['rail'], status: 'unchecked' })

    const pptx = path.join(cwd, 'deck.pptx')
    writeFakePptx(pptx)
    const actual = await auditMotionProject(cwd, { pptx: 'deck.pptx' })
    expect(actual.pass).toBe(false)
    expect(actual.summary.morphByObjectPairs).toBe(2)
    expect(actual.summary.duplicateEntrances).toBe(1)
    expect(actual.issues).toContainEqual(expect.objectContaining({ category: 'duplicate-entrance', page: 2, elementId: 'rail' }))
  })

  it('morph 存在但不是 byObject 时阻断，输入必须二选一', async () => {
    await writeProject()
    const pptx = path.join(cwd, 'bad-morph.pptx')
    const presentation = `<?xml version="1.0"?><p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>`
    const rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>`
    const slide = `<?xml version="1.0"?><p:sld xmlns:p="urn:p" xmlns:p159="urn:p159"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="rail"/></p:nvSpPr></p:sp></p:spTree></p:cSld><p:transition><p159:morph option="byWord"/></p:transition></p:sld>`
    writeFileSync(
      pptx,
      zipSync({
        'ppt/presentation.xml': strToU8(presentation),
        'ppt/_rels/presentation.xml.rels': strToU8(rels),
        'ppt/slides/slide1.xml': strToU8(slide),
        'ppt/slides/slide2.xml': strToU8(slide)
      })
    )
    const report = await auditMotionProject(cwd, { pptx: 'bad-morph.pptx' })
    expect(report.pass).toBe(false)
    expect(report.issues).toContainEqual(expect.objectContaining({ category: 'morph-by-object', page: 2, severity: 'blocker' }))

    await expect(auditMotionProject(cwd, { dir: '.', pptx: 'bad-morph.pptx' })).rejects.toMatchObject({ code: 'InvalidArgument' })
    await expect(auditMotionProject(cwd, {})).rejects.toMatchObject({ code: 'InvalidArgument' })
  })
})

describe('motion-design 轮盘设计规则（指针指向 / 转角语义 / 文字间距 / 中心字）', () => {
  const CHAPTERS = ['问题', '证据', '对策']

  async function recipeElements(options: Record<string, unknown>): Promise<any[]> {
    const { buildCompassWheelRecipe } = await import('../src/core/deckcraft/compass-wheel-recipe.js')
    return buildCompassWheelRecipe({ chapters: CHAPTERS, ...options }).elements as any[]
  }

  async function writeWheelProject(pageElements: any[][]): Promise<void> {
    const YAML = await import('yaml')
    await mkdir(path.join(cwd, 'pages'), { recursive: true })
    await writeFile(
      path.join(cwd, 'deck.pptd'),
      ['schema: 2', 'profile: generate', 'title: wheel', 'size: [960, 540]', 'export:', '  transition: morph', '  animations: auto', 'pages:', ...pageElements.map((_, index) => `  - pages/0${index + 1}.page`), ''].join('\n')
    )
    for (let index = 0; index < pageElements.length; index += 1) {
      await writeFile(path.join(cwd, `pages/0${index + 1}.page`), YAML.stringify({ elements: pageElements[index] }, { lineWidth: 0 }))
    }
    await writeFile(path.join(cwd, 'manifest.json'), JSON.stringify({ revision: 0, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', designSystem: null, theme: null, checksum: 'fixture' }))
  }

  function design(report: Awaited<ReturnType<typeof auditMotionProject>>): string[] {
    return report.issues.filter((issue) => issue.category === 'motion-design').map((issue) => `${issue.elementId}: ${issue.description}`)
  }

  it('同色扇叶转整数倍对称角 → 轮盘不表达进度', async () => {
    const first = await recipeElements({ mode: 'cover' })
    const second = (await recipeElements({ mode: 'cover' })).map((element) =>
      element.elementId.startsWith('wheel-sector-') ? { ...element, rotation: 120 } : element
    )
    await writeWheelProject([first, second])
    const report = await auditMotionProject(cwd, { dir: '.' })
    expect(design(report).join('\n')).toContain('不表达进度')
    expect(report.pass).toBe(true)
  })

  it('指针不动而轮盘转非整数倍角 → 指针没有指向对象', async () => {
    const first = await recipeElements({ activeIndex: 0 })
    const second = (await recipeElements({ activeIndex: 0 })).map((element) =>
      element.elementId.startsWith('wheel-sector-') ? { ...element, rotation: 50 } : element
    )
    await writeWheelProject([first, second])
    const report = await auditMotionProject(cwd, { dir: '.' })
    expect(design(report).join('\n')).toContain('没有指向对象')
  })

  it('配方排程（章章递进 + 正文在 textZone）不产生 motion-design 警告', async () => {
    const first = await recipeElements({ activeIndex: 0 })
    const second = await recipeElements({ activeIndex: 1 })
    const body = { elementId: 'body', elementType: 'text', bounds: [348, 60, 540, 380], content: { text: '正文', fontSize: 18 } }
    await writeWheelProject([[...first, body], [...second, body]])
    const report = await auditMotionProject(cwd, { dir: '.' })
    expect(design(report)).toEqual([])
    expect(report.pairs[0]?.sharedElementIds).toContain('wheel-pointer')
  })

  it('dial 整弧刚性旋转：弧组按 4 段算周期，配色各异 → 不误报「不表达进度」', async () => {
    const first = await recipeElements({ style: 'dial', activeIndex: 0, theme: 'dark' })
    const second = await recipeElements({ style: 'dial', activeIndex: 1, theme: 'dark' })
    const body = { elementId: 'body', elementType: 'text', bounds: [348, 60, 540, 380], content: { text: '正文', fontSize: 18 } }
    await writeWheelProject([[...first, body], [...second, body]])
    const report = await auditMotionProject(cwd, { dir: '.' })
    expect(design(report)).toEqual([])
    expect(report.pairs[0]?.sharedElementIds).toContain('wheel-arc-0')
  })

  it('章内微转（intraStepDeg）：指针随轮盘同转 → 不报「指针没有指向对象」', async () => {
    const first = await recipeElements({ activeIndex: 1, intraStepDeg: 0 })
    const second = await recipeElements({ activeIndex: 1, intraStepDeg: 6 })
    const body = { elementId: 'body', elementType: 'text', bounds: [348, 60, 540, 380], content: { text: '正文', fontSize: 18 } }
    await writeWheelProject([[...first, body], [...second, body]])
    const report = await auditMotionProject(cwd, { dir: '.' })
    expect(design(report)).toEqual([])
  })

  it('折射亮窗（useBgFill）转 90° 不报「不表达进度」：四重对称是设计意图', async () => {
    const { buildArcWindowRecipe } = await import('../src/core/deckcraft/arc-window-recipe.js')
    const first = buildArcWindowRecipe({ image: 'media/a.jpg', rotation: 0 }).elements as any[]
    const second = buildArcWindowRecipe({ image: 'media/a.jpg', rotation: 90 }).elements as any[]
    await writeWheelProject([first, second])
    const report = await auditMotionProject(cwd, { dir: '.' })
    expect(design(report)).toEqual([])
  })

  it('正文贴轮盘 + 轮毂主字偏心 → 两条独立警告', async () => {
    const elements = await recipeElements({ activeIndex: 0 })
    const shifted = elements.map((element) =>
      element.elementId === 'wheel-hub-mark' ? { ...element, bounds: [element.bounds[0] + 40, element.bounds[1], element.bounds[2], element.bounds[3]] } : element
    )
    shifted.push({ elementId: 'body', elementType: 'text', bounds: [240, 200, 200, 120], content: { text: '贴轮盘的正文', fontSize: 18 } })
    await writeWheelProject([shifted])
    const report = await auditMotionProject(cwd, { dir: '.' })
    const text = design(report).join('\n')
    expect(text).toContain('距轮盘外沿')
    expect(text).toContain('偏离轮心')
  })
})
