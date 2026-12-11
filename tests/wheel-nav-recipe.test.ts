import { describe, expect, it } from 'vitest'
import {
  annularSectorPath,
  buildWheelNavRecipe,
  normalize360,
  wheelNavRotation,
  WheelNavRecipeError
} from '../src/core/deckcraft/wheel-nav-recipe.js'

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
  it('章节页：N 个 p:pic 扇段同 bounds/同 rot，中心 240,270', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const recipe = buildWheelNavRecipe({ chapters: chapters.slice(0, n), activeIndex: 1, mode: 'section' })
      expect(recipe.sectorCount).toBe(n)
      expect(recipe.center).toEqual([240, 270])
      expect(recipe.rotation).toBe(wheelNavRotation(n, 1))
      const sectors = recipe.elements.filter((e) => String(e.elementId).startsWith('wheel-sector-'))
      expect(sectors).toHaveLength(n)
      for (const sector of sectors) {
        expect(sector.elementType).toBe('image')
        expect(sector.bounds).toEqual([0, 30, 480, 480])
        expect(sector.rotation).toBe(recipe.rotation)
        expect((sector.cropShape as { shapeName: string }).shapeName).toBe('custom')
        expect((sector.cropShape as { path: string }).path).toContain('A240,240')
      }
      const mask = recipe.elements.find((e) => e.elementId === 'wheel-mask')
      expect(String(mask?.path)).toContain('M0.5,60 H280 V520')
      expect(recipe.elements.some((e) => e.elementId === 'wheel-pointer')).toBe(true)
      expect(recipe.elements.some((e) => e.elementId === 'wheel-hub')).toBe(true)
      expect(recipe.elements.some((e) => e.elementId === 'wheel-hub-mark')).toBe(true)
    }
  })

  it('首屏：完整环孔 + N 个标签，rotation=0', () => {
    const recipe = buildWheelNavRecipe({ chapters: chapters.slice(0, 4), mode: 'cover' })
    expect(recipe.rotation).toBe(0)
    expect(recipe.center).toEqual([480, 300])
    const labels = recipe.elements.filter((e) => String(e.elementId).startsWith('wheel-label-'))
    expect(labels).toHaveLength(4)
    const mask = recipe.elements.find((e) => e.elementId === 'wheel-mask')
    expect(String(mask?.path)).toContain('M330,150 H630 V450 H330')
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

  it('元素顺序：扇段 → 遮罩 → 指针 → hub → mark → 渐变 → 标签', () => {
    const recipe = buildWheelNavRecipe({ chapters: ['A', 'B', 'C'], mode: 'cover' })
    const ids = recipe.elementIds
    expect(ids[0]).toBe('wheel-sector-0')
    expect(ids.indexOf('wheel-mask')).toBe(3)
    expect(ids.indexOf('wheel-pointer')).toBe(4)
    expect(ids.indexOf('wheel-hub')).toBe(5)
    expect(ids.indexOf('wheel-hub-mark')).toBe(6)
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