import { describe, expect, it } from 'vitest'
import {
  annularSectorPath,
  buildWheelNavRecipe,
  normalize360,
  wheelNavRotation,
  WheelNavRecipeError
} from '../src/core/deckcraft/wheel-nav-recipe.js'
import { registerWheelRecipeTool } from '../src/tools/wheel-recipe.js'

const chapters = ['A', 'B', 'C', 'D', 'E', 'F']

describe('wheelNavRotation', () => {
  it('N=2..6 的目标旋转符合 -360×i/N', () => {
    const cases: Array<[number, number, number]> = [
      [2, 0, 0], [2, 1, 180],
      [3, 1, 240], [3, 2, 120],
      [4, 1, 270], [4, 2, 180], [4, 3, 90],
      [5, 1, 288], [5, 2, 216], [5, 3, 144], [5, 4, 72],
      [6, 1, 300], [6, 2, 240], [6, 3, 180], [6, 4, 120], [6, 5, 60]
    ]
    for (const [n, i, expected] of cases) {
      expect(wheelNavRotation(n, i), `N=${n} i=${i}`).toBe(expected)
    }
  })

  it('归一化到 [0,360)', () => {
    expect(normalize360(-360)).toBe(0)
    expect(normalize360(-90)).toBe(270)
    expect(normalize360(720)).toBe(0)
  })

  it('非法 N / activeIndex 抛错', () => {
    expect(() => wheelNavRotation(1, 0)).toThrow(WheelNavRecipeError)
    expect(() => wheelNavRotation(9, 0)).toThrow(WheelNavRecipeError)
    expect(() => wheelNavRotation(4, 4)).toThrow(WheelNavRecipeError)
  })
})

describe('annularSectorPath', () => {
  it('生成外弧 + 内弧的闭合路径', () => {
    const path = annularSectorPath(480, 240, 130, 180, 90, 8)
    expect(path).toContain('A240,240 0 0 1')
    expect(path).toContain('A130,130 0 0 0')
    expect(path.endsWith('Z')).toBe(true)
  })
})

describe('buildWheelNavRecipe', () => {
  it('章节页：N 个 p:pic 扇段同 bounds/同 rot，中心 210,270', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const recipe = buildWheelNavRecipe({ chapters: chapters.slice(0, n), activeIndex: 1, mode: 'section' })
      expect(recipe.sectorCount).toBe(n)
      expect(recipe.center).toEqual([210, 270])
      expect(recipe.rotation).toBe(wheelNavRotation(n, 1))
      const sectors = recipe.elements.filter((e) => String(e.elementId).startsWith('wheel-sector-'))
      expect(sectors).toHaveLength(n)
      for (const sector of sectors) {
        expect(sector.elementType).toBe('image')
        expect(sector.bounds).toEqual([-30, 30, 480, 480])
        // 左缘 -30 伸出画布属刻意设计，必须显式 allowOverflow，否则 ppt_check 阻断导出
        expect(sector.allowOverflow).toBe(true)
        expect(sector.rotation).toBe(recipe.rotation)
        expect((sector.cropShape as { shapeName: string }).shapeName).toBe('custom')
        expect((sector.cropShape as { path: string }).path).toContain('A240,240')
      }
      const mask = recipe.elements.find((e) => e.elementId === 'wheel-mask')
      expect(String(mask?.path)).toContain('M0.5,60 H300 V520')
      expect(recipe.elements.some((e) => e.elementId === 'wheel-pointer')).toBe(true)
      expect(recipe.elements.some((e) => e.elementId === 'wheel-hub')).toBe(true)
      expect(recipe.elements.some((e) => e.elementId === 'wheel-hub-mark')).toBe(true)
      const rule = recipe.elements.find((e) => e.elementId === 'wheel-viewport-rule') as { bounds: number[] }
      expect(rule.bounds).toEqual([300, 60, 1, 460])
    }
  })

  it('章节页：轮毂完整落在视窗内，且排在遮罩之下（不会被正文配图压住）', () => {
    const recipe = buildWheelNavRecipe({ chapters: chapters.slice(0, 4), activeIndex: 0, mode: 'section' })
    const hub = recipe.elements.find((e) => e.elementId === 'wheel-hub') as { bounds: number[] }
    const viewportRight = recipe.viewport[0] + recipe.viewport[2]
    expect(hub.bounds[0] + hub.bounds[2]).toBeLessThanOrEqual(viewportRight - 4)
    expect(recipe.elementIds.indexOf('wheel-hub')).toBeLessThan(recipe.elementIds.indexOf('wheel-mask'))
    expect(recipe.elementIds.indexOf('wheel-hub-mark')).toBeLessThan(recipe.elementIds.indexOf('wheel-mask'))
  })

  it('章节页 N=4：右侧扇段内弧不探进视窗（不露残边）', () => {
    const recipe = buildWheelNavRecipe({ chapters: chapters.slice(0, 4), activeIndex: 0, mode: 'section' })
    expect(recipe.warnings.join('')).not.toContain('探进视窗')
  })

  it('正文安全区：contentX=345；带面板时右界收到面板左侧', () => {
    const plain = buildWheelNavRecipe({ chapters: chapters.slice(0, 4), activeIndex: 0, mode: 'section' })
    expect(plain.contentX).toBe(345)
    expect(plain.contentZone).toEqual([345, 60, 547, 460])

    const withPanel = buildWheelNavRecipe({
      chapters: chapters.slice(0, 4),
      activeIndex: 0,
      mode: 'section',
      panel: { numeral: '01', caption: 'CHAPTER A', image: 'media/hub.png' }
    })
    expect(withPanel.contentZone).toEqual([345, 60, 375, 460])
    expect(withPanel.elementIds).toContain('wheel-panel')
    expect(withPanel.elementIds).toContain('wheel-panel-art')
    expect(withPanel.elementIds).toContain('wheel-panel-numeral')
    expect(withPanel.elementIds).toContain('wheel-panel-caption')
    const art = withPanel.elements.find((e) => e.elementId === 'wheel-panel-art') as { fit: string; opacity: number }
    expect(art.fit).toBe('cover')
    expect(art.opacity).toBeCloseTo(0.32)
  })

  it('面板只在章节页生成；封面忽略 panel', () => {
    const cover = buildWheelNavRecipe({ chapters: chapters.slice(0, 4), mode: 'cover', panel: { numeral: '01' } })
    expect(cover.elementIds).not.toContain('wheel-panel')
    expect(cover.contentZone).toEqual([0, 0, 960, 540])
  })

  it('panel.numeral 为空抛错', () => {
    expect(() =>
      buildWheelNavRecipe({ chapters: chapters.slice(0, 4), mode: 'section', panel: { numeral: '  ' } })
    ).toThrow(WheelNavRecipeError)
  })

  it('首屏：完整环孔 + N 个标签，rotation=0', () => {
    const recipe = buildWheelNavRecipe({ chapters: chapters.slice(0, 4), mode: 'cover' })
    expect(recipe.rotation).toBe(0)
    expect(recipe.center).toEqual([480, 300])
    const labels = recipe.elements.filter((e) => String(e.elementId).startsWith('wheel-label-'))
    expect(labels).toHaveLength(4)
    const mask = recipe.elements.find((e) => e.elementId === 'wheel-mask')
    expect(String(mask?.path)).toContain('M330,150 H630 V450 H330')
    const hub = recipe.elements.find((e) => e.elementId === 'wheel-hub') as { bounds: number[] }
    expect(hub.bounds).toEqual([420, 240, 120, 120])
    const mark = recipe.elements.find((e) => e.elementId === 'wheel-hub-mark') as { bounds: number[] }
    expect(mark.bounds).toEqual([440, 280, 80, 40])
  })

  it('N=2 章节页给出相邻不可见警告', () => {
    const recipe = buildWheelNavRecipe({ chapters: ['A', 'B'], mode: 'section' })
    expect(recipe.warnings.join('')).toContain('N=2')
  })

  it('chapters / images / activeIndex 校验', () => {
    expect(() => buildWheelNavRecipe({ chapters: ['A'] })).toThrow(WheelNavRecipeError)
    expect(() => buildWheelNavRecipe({ chapters: chapters.slice(0, 4), activeIndex: 9, mode: 'section' })).toThrow(WheelNavRecipeError)
    expect(() => buildWheelNavRecipe({ chapters: chapters.slice(0, 3), sectorImages: ['a.png'], mode: 'section' })).toThrow(WheelNavRecipeError)
  })

  it('元素顺序：扇段 → hub → mark → 遮罩 → 指针 → 渐变 → 标签', () => {
    const recipe = buildWheelNavRecipe({ chapters: ['A', 'B', 'C'], mode: 'cover' })
    const ids = recipe.elementIds
    expect(ids[0]).toBe('wheel-sector-0')
    expect(ids.indexOf('wheel-hub')).toBe(3)
    expect(ids.indexOf('wheel-hub-mark')).toBe(4)
    expect(ids.indexOf('wheel-mask')).toBe(5)
    expect(ids.indexOf('wheel-pointer')).toBe(6)
    expect(ids.indexOf('wheel-fade-top')).toBe(7)
    expect(ids.indexOf('wheel-fade-bottom')).toBe(8)
  })

  it('hubMarkColor 透传到中心字；缺省奶油白', () => {
    const light = buildWheelNavRecipe({ chapters: ['A', 'B', 'C', 'D'], mode: 'section', activeIndex: 1, hubMarkColor: '#A9803A' })
    const mark = light.elements.find((e) => e.elementId === 'wheel-hub-mark') as any
    expect(mark.content.color).toBe('#A9803A')
    const def = buildWheelNavRecipe({ chapters: ['A', 'B', 'C', 'D'], mode: 'section', activeIndex: 1 })
    const defMark = def.elements.find((e) => e.elementId === 'wheel-hub-mark') as any
    expect(defMark.content.color).toBe('#F8F1E3')
  })
})

describe('ppt_wheel_recipe 的 host render：摘要 + JSON 载荷', () => {
  function defOf() {
    let captured: { output: { render: (args: unknown, result: never) => Array<{ type: string; text: string }> } } | undefined
    registerWheelRecipeTool({
      tools: {
        register(def: unknown) {
          captured = def as typeof captured
          return () => {}
        }
      }
    } as never)
    return captured!
  }

  it('第二块是完整载荷：elements / ops / contentX 都能被模型拿到', async () => {
    const def = defOf() as unknown as {
      output: { render: (args: unknown, result: never) => Array<{ type: string; text: string }> }
      execute: (args: unknown) => Promise<Record<string, unknown>>
    }
    const result = await def.execute({ chapters: ['A', 'B', 'C', 'D'], mode: 'section', activeIndex: 0, page: 'pages/02.page' })
    const recipe = buildWheelNavRecipe({ chapters: ['A', 'B', 'C', 'D'], mode: 'section', activeIndex: 0 })
    const blocks = def.output.render({}, result as never)
    expect(blocks.length).toBe(2)
    expect(blocks[0].text).toContain('正文起排 x=345')
    const payload = JSON.parse(blocks[1].text) as {
      elements: Array<Record<string, unknown>>
      ops: Array<Record<string, unknown>>
      contentX: number
    }
    expect(payload.contentX).toBe(345)
    expect(payload.elements.length).toBe(recipe.elementIds.length)
    expect(payload.ops.length).toBe(recipe.elementIds.length)
    // ops 必须带递增 index：轮盘整叠插在正文下层，否则 wheel-mask 会盖住正文
    expect(payload.ops[0]).toMatchObject({ op: 'add_element', page: 'pages/02.page', index: 0 })
    expect(payload.ops[payload.ops.length - 1].index).toBe(payload.ops.length - 1)
    // 章节页扇段 bounds 左缘 -30 伸出画布，必须声明 allowOverflow，否则 ppt_check 判阻断
    const sector = payload.elements.find((e) => e.elementId === 'wheel-sector-0')!
    expect(sector.allowOverflow).toBe(true)
  })

  it('失败信封只回一条错误摘要，不追加载荷', () => {
    const def = defOf()
    const blocks = def.output.render({}, { ok: false, error: { code: 'BadArg', message: 'boom' } } as never)
    expect(blocks.length).toBe(1)
    expect(blocks[0].text).toContain('失败 [BadArg] boom')
  })
})
