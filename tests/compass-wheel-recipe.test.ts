/**
 * 章节罗盘配方：把「轮盘 = 装饰」改成「轮盘 = 可读的状态指示」的硬约束。
 *
 * 守的是用户反复批评的三件事：指针没有指向对象、转角不表达进度、正文贴轮盘。
 * 纯几何/数据测试，不渲染；渲染验收由 proportionality-wheel-v3 样板与
 * deck_motion_audit 的 motion-design 规则负责。
 */
import { describe, expect, it } from 'vitest'
import {
  buildCompassWheelRecipe,
  buildCompassSchedule,
  compassSectorAngle,
  compassWheelRotation,
  CompassWheelRecipeError,
  normalize360
} from '../src/core/deckcraft/compass-wheel-recipe.js'

const CHAPTERS = ['问题', '证据', '对策', '结论']

describe('compass wheel 几何与排程', () => {
  it('当前章扇叶永远停在正上方的指针下（2–8 章全枚举）', () => {
    for (let n = 2; n <= 8; n += 1) {
      for (let active = 0; active < n; active += 1) {
        const rotation = compassWheelRotation(n, active)
        const span = compassSectorAngle(n)
        const sectorCenter = 270 + span * active
        expect(normalize360(sectorCenter + rotation)).toBe(270)
      }
    }
  })

  it('相邻同章只转一档，进入新章转到该章，回卷与跳章给 warning', () => {
    const { slots, warnings } = buildCompassSchedule(CHAPTERS, [
      { page: '01', chapter: 'cover' },
      { page: '02', chapter: 0 },
      { page: '03', chapter: 0 },
      { page: '04', chapter: 2 },
      { page: '05', chapter: 0 },
      { page: '06', chapter: 'end' }
    ])
    expect(slots.map((slot) => slot.rotation)).toEqual([0, 0, 0, 180, 0, 90])
    expect(slots.map((slot) => slot.pulse)).toEqual([false, false, false, true, false, false])
        expect(slots[3]?.delta).toBe(180)
    expect(warnings).toHaveLength(2)
    expect(warnings.join('\n')).toContain('直接跳到')
    expect(warnings.join('\n')).toContain('回卷')
  })

  it('扇叶数量 = 章节数，elementId 跨页稳定，轮毂字居中', () => {
    const recipe: any = buildCompassWheelRecipe({ chapters: CHAPTERS, mode: 'chapter', activeIndex: 1 })
    expect(recipe.chapterCount).toBe(4)
    expect(recipe.elements.filter((element) => element.elementId.startsWith('wheel-sector-')).map((element) => element.elementId)).toEqual([
      'wheel-sector-0',
      'wheel-sector-1',
      'wheel-sector-2',
      'wheel-sector-3'
    ])
    expect(recipe.elements.every((element) => typeof element.allowOverflow === 'boolean')).toBe(true)
    const hub = recipe.elements.find((element) => element.elementId === 'wheel-hub-mark')
    expect(hub?.content?.align).toEqual(['center', 'middle'])
    expect(hub?.content?.text).toBe('02')
    // 主数字在上、章名副行在下，整块以轮心为中心
    const sub = recipe.elements.find((element: any) => element.elementId === 'wheel-hub-sub')
    const top = Math.min(hub.bounds[1], sub.bounds[1])
    const bottom = Math.max(hub.bounds[1] + hub.bounds[3], sub.bounds[1] + sub.bounds[3])
    expect((hub.bounds[0] + hub.bounds[2] / 2)).toBeCloseTo(recipe.center[0], 6)
    expect((top + bottom) / 2).toBeCloseTo(recipe.center[1], 6)
    const pointer = recipe.elements.find((element) => element.elementId === 'wheel-pointer')
    expect(pointer?.rotation).toBe(0)
    expect(pointer?.bounds?.[2]).toBeCloseTo(recipe.bounds?.[2] ?? 0, 6)
  })

  it('当前/已读/未读三态明暗；封面全浅、结尾全已读', () => {
    const read = (mode: 'cover' | 'chapter' | 'end', activeIndex?: number): string[] => {
      const recipe: any = buildCompassWheelRecipe({ chapters: CHAPTERS, mode, ...(activeIndex !== undefined ? { activeIndex } : {}) })
      return recipe.elements
        .filter((element) => element.elementId.startsWith('wheel-sector-'))
        .map((element) => `${(element.fill as { color: string }).color}@${element.opacity}`)
    }
    const section = read('chapter', 1)
    expect(section[1]).not.toBe(section[0])
    expect(section[0]).not.toBe(section[2])
    expect(new Set(read('cover')).size).toBe(1)
    expect(new Set(read('end')).size).toBe(1)
  })

  it('pulse 放大轮缘、加亮描边，但不放大扇叶', () => {
    const plain: any = buildCompassWheelRecipe({ chapters: CHAPTERS, activeIndex: 1 })
    const pulse: any = buildCompassWheelRecipe({ chapters: CHAPTERS, activeIndex: 1, pulse: true })
    const ring = (recipe: typeof plain): number => recipe.elements.find((element) => element.elementId === 'wheel-hub-ring')?.bounds?.[2] ?? 0
    expect(ring(pulse)).toBeGreaterThan(ring(plain))
    expect(plain.elements.find((element) => element.elementId === 'wheel-sector-0')?.bounds).toEqual(
      pulse.elements.find((element) => element.elementId === 'wheel-sector-0')?.bounds
    )
  })

  it('textZone 避开轮盘并留 44pt；贴轮盘的正文进 textWarnings，轮毂内的字豁免', () => {
    const recipe: any = buildCompassWheelRecipe({ chapters: CHAPTERS, activeIndex: 0 })
    const zone = recipe.textZone as number[]
    expect(zone[0]! - (recipe.bounds[0] + recipe.bounds[2])).toBeCloseTo(44, 1)
    const withText: any = buildCompassWheelRecipe({
      chapters: CHAPTERS,
      mode: 'chapter' as const,
      activeIndex: 0,
      texts: [
        { id: 'body-ok', bounds: zone as [number, number, number, number] },
        { id: 'body-bad', bounds: [200, 200, 200, 120] },
        { id: 'hub-text', bounds: [recipe.center[0]! - 20, recipe.center[1]! - 20, 40, 40] }
      ]
    })
    expect(withText.textWarnings.map((warning) => warning.id)).toEqual(['body-bad'])
    expect(withText.textWarnings[0]?.gap).toBeLessThan(12)
  })

  it('backdrop 出血档位给大块文字区；custom 非正方形报错', () => {
    const recipe: any = buildCompassWheelRecipe({ chapters: CHAPTERS, placement: 'backdrop' })
    expect(recipe.bounds?.[2]).toBe(560)
    expect(recipe.textZone).toEqual([48, 36, 392, 468])
    expect(recipe.elements.find((element) => element.elementId === 'wheel-halo')?.bounds?.[1]).toBeLessThan(540)
    expect(() => buildCompassWheelRecipe({ chapters: CHAPTERS, placement: 'custom', bounds: [0, 0, 300, 200] })).toThrow(CompassWheelRecipeError)
    expect(() => buildCompassWheelRecipe({ chapters: ['a'], mode: 'chapter' })).toThrow(CompassWheelRecipeError)
  })
})

describe('mechanical 风格：默认参数即可落到深色稿', () => {
  const recipe: any = buildCompassWheelRecipe({ chapters: CHAPTERS, mode: 'chapter', activeIndex: 1, style: 'mechanical' })

  it('四色扇面 + 实心表圈 + 内嵌指针都在', () => {
    expect(recipe.elementIds).toContain('wheel-bezel')
    expect(recipe.elementIds).toContain('wheel-pointer')
    const sectors = recipe.elements.filter((element: any) => String(element.elementId).startsWith('wheel-sector-'))
    expect(sectors).toHaveLength(4)
    expect(sectors[0].fill).toEqual({ type: 'solid', color: '#6F8DA8' })
    expect(sectors[1].fill.type).toBe('gradient')
    const bezel = recipe.elements.find((element: any) => element.elementId === 'wheel-bezel')
    expect(bezel.path.split('A')).toHaveLength(5)
  })

  it('指针仍指向当前章：扇面中心角 + rotation 落在 270（正上方）', () => {
    const centerDeg = 270 + 90 * 1
    const landed = ((centerDeg + recipe.rotation) % 360 + 360) % 360
    expect(landed).toBe(270)
  })

  it('palette 非 6 位 HEX 时报错', () => {
    expect(() => buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'mechanical', palette: ['red', '#112233'] })).toThrow(CompassWheelRecipeError)
  })
})

describe('dial 风格：刻度按章分弧，整弧刚性旋转', () => {
  const dial = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 0, theme: 'dark' })
  const arcsOf = (r: any) => r.elements.filter((e: any) => String(e.elementId).startsWith('wheel-arc-')) as any[]

  it('每章一段弧（各自一个 custGeom），不生成逐根刻度元素', () => {
    expect(arcsOf(dial)).toHaveLength(4)
    expect(dial.elementIds.filter((id: string) => id.startsWith('wheel-tick-'))).toHaveLength(0)
    expect(dial.elementIds).toContain('wheel-rim')
    expect(dial.elementIds).toContain('wheel-pointer')
    expect(dial.elementIds.filter((id: string) => id.startsWith('wheel-sector-'))).toHaveLength(0)
    expect(dial.elementIds).not.toContain('wheel-bezel')
    // 一段弧里 9 根刻度 = 9 条子路径，全部落在同一个形状里 → Morph 只插值整体 rotation
    expect(arcsOf(dial)[0].path.split('M').length - 1).toBe(9)
    expect(arcsOf(dial).every((a: any) => a.shapeName === 'custom' && a.bounds[2] === a.bounds[3])).toBe(true)
  })

  it('章界顺时针退一格：rotation = activeIndex × 360/n，且四段弧共用同一 rotation', () => {
    const rots = [0, 1, 2, 3].map((i) => buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: i }).rotation)
    expect(rots).toEqual([0, 90, 180, 270])
    const r2 = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 2 })
    expect(arcsOf(r2).every((a: any) => a.rotation === 180)).toBe(true)
  })

  it('当前章那段弧不透明，已读次之，未读最淡；颜色按章固定（转动时颜色跟着走）', () => {
    const r = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 1 })
    const arcs = arcsOf(r)
    expect(arcs[1].opacity).toBe(1)
    expect(arcs[0].opacity).toBe(0.62)
    expect(arcs[2].opacity).toBe(0.34)
    const colors = arcs.map((a: any) => a.fill.color)
    expect(new Set(colors).size).toBe(4)
    const r0 = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 0 })
    expect(arcsOf(r0).map((a: any) => a.fill.color)).toEqual(colors)
  })

  it('dial 轮毂主字默认深墨（盘面纸白），hubMarkColor 可覆盖；mechanical 仍纸白', () => {
    const dial = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 0 })
    expect((dial.elements.find((e: any) => e.elementId === 'wheel-hub-mark') as any).content.color).toBe('#2A3440')
    const mech = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'mechanical', mode: 'chapter', activeIndex: 0 })
    expect((mech.elements.find((e: any) => e.elementId === 'wheel-hub-mark') as any).content.color).toBe('#F6F4EF')
    const over = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 0, hubMarkColor: '#A9803A' })
    expect((over.elements.find((e: any) => e.elementId === 'wheel-hub-mark') as any).content.color).toBe('#A9803A')
  })

  it('小盘（compact）也能出，弧路径非空', () => {
    const small = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 2, placement: 'compact' })
    expect(arcsOf(small).every((a: any) => String(a.path).length > 40)).toBe(true)
  })

  it('themePack 换配色；显式 accent 优先于主题包', () => {
    const tech = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'mechanical', mode: 'chapter', activeIndex: 0, themePack: 'tech' })
    const active = tech.elements.find((e: any) => e.elementId === 'wheel-sector-0') as any
    expect(active.fill.stops[0].color).toBe('#38BDC8')
    const civic = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 0, themePack: 'civic' })
    expect((civic.elements.find((e: any) => e.elementId === 'wheel-arc-0') as any).fill.color).toBe('#C4453C')
    const override = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'mechanical', mode: 'chapter', activeIndex: 0, themePack: 'tech', accent: '#123456' })
    expect((override.elements.find((e: any) => e.elementId === 'wheel-sector-0') as any).fill.stops[0].color).toBe('#123456')
  })

  it('intraStepDeg：扇面与指针同转一个角度；超界夹逼并告警；非 chapter 忽略', () => {
    const base = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'mechanical', mode: 'chapter', activeIndex: 1 })
    const micro = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'mechanical', mode: 'chapter', activeIndex: 1, intraStepDeg: 6 })
    const sectorBase = base.elements.find((e: any) => e.elementId === 'wheel-sector-1') as any
    const sectorMicro = micro.elements.find((e: any) => e.elementId === 'wheel-sector-1') as any
    expect(sectorMicro.rotation - sectorBase.rotation).toBeCloseTo(6, 6)
    const pointerBase = base.elements.find((e: any) => e.elementId === 'wheel-pointer') as any
    const pointerMicro = micro.elements.find((e: any) => e.elementId === 'wheel-pointer') as any
    expect(pointerMicro.rotation - pointerBase.rotation).toBeCloseTo(6, 6)
    const dialBase = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 1 })
    const dialMicro = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'dial', mode: 'chapter', activeIndex: 1, intraStepDeg: 6 })
    const dpBase = dialBase.elements.find((e: any) => e.elementId === 'wheel-pointer') as any
    const dpMicro = dialMicro.elements.find((e: any) => e.elementId === 'wheel-pointer') as any
    expect(dpMicro.rotation - dpBase.rotation).toBeCloseTo(6, 6)
    expect(dpMicro.bounds).not.toEqual(dpBase.bounds)
    const clamped = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'mechanical', mode: 'chapter', activeIndex: 1, intraStepDeg: 80 })
    expect(clamped.warnings.join('\n')).toContain('夹逼')
    const ignored = buildCompassWheelRecipe({ chapters: CHAPTERS, style: 'mechanical', mode: 'cover', intraStepDeg: 6 })
    expect(ignored.warnings.join('\n')).toContain('只在 chapter 模式生效')
  })
})
