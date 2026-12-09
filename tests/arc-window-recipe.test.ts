import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ARC_WINDOW_ASPECT,
  ARC_WINDOW_INNER_RATIO,
  ARC_WINDOW_OUTER_RATIO,
  ARC_WINDOW_PATH,
  ARC_WINDOW_PRESETS,
  ARC_WINDOW_SHADOW,
  ARC_WINDOW_VIEWBOX,
  ArcWindowRecipeError,
  arcWindowDeltaDeg,
  buildArcWindowRecipe
} from '../src/core/deckcraft/arc-window-recipe.js'

const IMAGE = 'media/hero-wrist.png'

describe('arc-window-recipe 与 arc-window-wheel.json 防漂移对拍', () => {
  const json = JSON.parse(
    readFileSync(new URL('../skills/ppt-maker/reference/deckcraft/arc-window-wheel.json', import.meta.url), 'utf8')
  ) as {
    geometry: { viewBox: number[]; path: string; innerRatio: number; outerRatio: number }
    presets: Record<string, { bounds: number[] }>
    params: { shadow: { color: string; blur: number; offset: number[] } }
  }

  it('viewBox / path / 内外径比逐字一致', () => {
    expect(json.geometry.viewBox).toEqual(ARC_WINDOW_VIEWBOX)
    expect(json.geometry.path).toBe(ARC_WINDOW_PATH)
    expect(json.geometry.innerRatio).toBe(ARC_WINDOW_INNER_RATIO)
    expect(json.geometry.outerRatio).toBe(ARC_WINDOW_OUTER_RATIO)
  })

  it('5 档预设 bounds 逐值一致', () => {
    for (const key of ['standard', 'shrunk', 'mid', 'giant', 'closing'] as const) {
      expect(json.presets[key].bounds, key).toEqual(ARC_WINDOW_PRESETS[key].bounds)
    }
  })

  it('阴影参数逐值一致（模板 blurRad 546100 EMU / alpha 67000）', () => {
    expect(json.params.shadow.color).toBe(ARC_WINDOW_SHADOW.color)
    expect(json.params.shadow.blur).toBe(ARC_WINDOW_SHADOW.blur)
    expect(json.params.shadow.offset).toEqual(Array.from(ARC_WINDOW_SHADOW.offset))
  })
})

describe('buildArcWindowRecipe 几何推导', () => {
  it('standard：中心 (1079, 249)、outerR = w/2、innerR = w/4', () => {
    const r = buildArcWindowRecipe({ image: IMAGE, preset: 'standard' })
    expect(r.geometry.center[0]).toBeCloseTo(1079, 1)
    expect(r.geometry.center[1]).toBeCloseTo(249, 1)
    expect(r.geometry.outerR).toBeCloseTo(580.6, 1)
    expect(r.geometry.innerR).toBeCloseTo(290.3, 1)
    expect(r.geometry.symmetryDeg).toBe(90)
    expect(r.geometry.viewBox).toEqual(ARC_WINDOW_VIEWBOX)
  })

  it('giant：中心≈画布正中（模板 bounds 真值 479.95, 270），内洞覆盖中部', () => {
    const r = buildArcWindowRecipe({ image: IMAGE, preset: 'giant' })
    expect(r.geometry.center[0]).toBeCloseTo(479.95, 2)
    expect(r.geometry.center[1]).toBeCloseTo(270, 2)
    expect(r.geometry.outerR).toBeCloseTo(918.25, 1)
    expect(r.geometry.innerR).toBeCloseTo(459.1, 1)
  })

  it('canvas 1280×720 等比缩放 1280/960', () => {
    const r = buildArcWindowRecipe({ image: IMAGE, preset: 'standard', canvas: [1280, 720] })
    expect(r.geometry.outerR).toBeCloseTo(580.6 * (1280 / 960), 1)
    expect(r.geometry.bounds[2]).toBeCloseTo(1161.2 * (1280 / 960), 1)
  })

  it('custom：中心由 bounds 推导，高宽比须符合 path', () => {
    const r = buildArcWindowRecipe({
      image: IMAGE,
      preset: 'custom',
      bounds: [100, 50, 500, 500 * ARC_WINDOW_ASPECT]
    })
    expect(r.geometry.center[0]).toBeCloseTo(350, 1)
    expect(r.geometry.center[1]).toBeCloseTo(50 + 250 * ARC_WINDOW_ASPECT, 3)
    expect(r.geometry.outerR).toBeCloseTo(250, 3)
    expect(r.geometry.innerR).toBeCloseTo(125, 3)
  })

  it('非法输入抛 ArcWindowRecipeError', () => {
    expect(() => buildArcWindowRecipe({ image: '' })).toThrow(ArcWindowRecipeError)
    expect(() => buildArcWindowRecipe({ image: IMAGE, canvas: [960, 480] })).toThrow(ArcWindowRecipeError)
    expect(() => buildArcWindowRecipe({ image: IMAGE, preset: 'custom' })).toThrow(ArcWindowRecipeError)
    expect(() =>
      buildArcWindowRecipe({ image: IMAGE, preset: 'custom', bounds: [0, 0, 500, 400] })
    ).toThrow(ArcWindowRecipeError)
  })
})

describe('buildArcWindowRecipe 层栈与填充变体', () => {
  it('层序 page-pic → page-veil → wheel-1；背景带默认出血', () => {
    const r = buildArcWindowRecipe({ image: IMAGE })
    expect(r.elementIds).toEqual(['page-pic', 'page-veil', 'wheel-1'])
    expect(r.background).toEqual({ type: 'image', src: IMAGE, fillRect: [0, -0.09, 0, -0.09] })
    expect(r.elements[0].fit).toEqual({ mode: 'cover' })
    expect(r.elements[0].crop).toEqual({ top: 0.06731, bottom: 0.06731 })
    expect(r.morph).toEqual({ sharedElementIds: ['page-pic', 'page-veil', 'wheel-1'], transition: 'morph' })
  })

  it('refract（默认）= useBgFill + 阴影，无描边', () => {
    const wheel = buildArcWindowRecipe({ image: IMAGE }).elements[2]
    expect(wheel.fill).toEqual({ type: 'slideBackground' })
    expect(wheel.shadow).toEqual({ color: '#000000AB', blur: 43, offset: [0, 0] })
    expect(wheel.border).toBeUndefined()
    expect(wheel.opacity).toBe(1)
  })

  it('refractWithBorder / wireframe 的描边默认值来自实验（1.5pt / 2pt 琥珀）', () => {
    const bordered = buildArcWindowRecipe({ image: IMAGE, variant: 'refractWithBorder' }).elements[2]
    expect(bordered.border).toEqual({ color: '#E0A24A', width: 1.5 })
    const wire = buildArcWindowRecipe({ image: IMAGE, variant: 'wireframe' }).elements[2]
    expect(wire.fill).toEqual({ type: 'none' })
    expect(wire.border).toEqual({ color: '#E0A24A', width: 2 })
  })

  it('frosted = 白 16%（元素级 opacity）；image = 图片填充', () => {
    const frosted = buildArcWindowRecipe({ image: IMAGE, variant: 'frosted' })
    expect(frosted.elements[2].fill).toEqual({ type: 'solid', color: '#FFFFFF' })
    expect(frosted.elements[2].opacity).toBe(0.16)
    expect(frosted.warnings.join(' ')).toContain('磨砂')
    const img = buildArcWindowRecipe({ image: IMAGE, variant: 'image' }).elements[2]
    expect(img.fill).toEqual({ type: 'image', src: IMAGE })
  })

  it('veil: false 退化成暗窗要告警；shadow: false / border: false 可关闭', () => {
    const bare = buildArcWindowRecipe({ image: IMAGE, veil: false, shadow: false, border: false })
    expect(bare.elementIds).toEqual(['page-pic', 'wheel-1'])
    expect(bare.elements[1].shadow).toBeUndefined()
    expect(bare.elements[1].border).toBeUndefined()
    expect(bare.warnings.join(' ')).toContain('暗窗')
  })

  it('bleed 透传；0.25 属强折射上限不告警、超 0.4 提示折射过狠', () => {
    const r = buildArcWindowRecipe({ image: IMAGE, bleed: [0, -0.25, 0, -0.25] })
    expect(r.background.fillRect).toEqual([0, -0.25, 0, -0.25])
    expect(r.warnings.join(' ')).not.toContain('出血量')
    const harsh = buildArcWindowRecipe({ image: IMAGE, bleed: [0, -0.5, 0, -0.5] })
    expect(harsh.warnings.join(' ')).toContain('出血量')
  })
})

describe('buildArcWindowRecipe 文本安全区', () => {
  it('standard 左栏（轮盘外）安全；压进环带报警', () => {
    const r = buildArcWindowRecipe({
      image: IMAGE,
      preset: 'standard',
      texts: [
        { id: 'safe-left', bounds: [72, 96, 380, 380] },
        { id: 'hit-band', bounds: [420, 150, 300, 300] }
      ]
    })
    expect(r.textZones).toEqual([
      { id: 'safe-left', safe: true, region: 'outside' },
      { id: 'hit-band', safe: false, region: 'ring' }
    ])
    const warn = r.warnings.join(' ')
    expect(warn).toContain('hit-band')
    expect(warn).not.toContain('safe-left')
  })

  it('giant 洞内文本安全（r < innerR - 4）', () => {
    const r = buildArcWindowRecipe({
      image: IMAGE,
      preset: 'giant',
      texts: [{ id: 'in-hole', bounds: [72, 96, 380, 348] }]
    })
    expect(r.textZones).toEqual([{ id: 'in-hole', safe: true, region: 'hole' }])
    expect(r.warnings).toEqual([])
  })
})

describe('arcWindowDeltaDeg 与 Morph 旋转读法', () => {
  it('转角差归一到 (−180, 180]', () => {
    expect(arcWindowDeltaDeg(0, 135)).toBe(135)
    expect(arcWindowDeltaDeg(350, 10)).toBe(20)
    expect(arcWindowDeltaDeg(10, 350)).toBe(-20)
  })

  it('相邻页 > 90° 快转提示拧动风险；90° 整倍不提示', () => {
    const fast = buildArcWindowRecipe({ image: IMAGE, rotation: 0, nextRotation: 135 })
    expect(fast.warnings.join(' ')).toContain('拧动')
    const calm = buildArcWindowRecipe({ image: IMAGE, rotation: 0, nextRotation: 90 })
    expect(calm.warnings.join(' ')).not.toContain('拧动')
  })
})
