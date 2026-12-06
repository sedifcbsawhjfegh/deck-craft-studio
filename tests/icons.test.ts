import { describe, expect, it } from 'vitest'
import { ICON_PACK } from '../src/core/engine/icon-data.js'
import { fitIconIntoBounds, iconGeometry, lookupIcon, parseIconName } from '../src/core/engine/icons.js'

describe('ICON_PACK 数据完整性', () => {
  it('策展总量 120–160，solid 为主，regular / brands 各 20–30', () => {
    const keys = Object.keys(ICON_PACK)
    expect(keys.length).toBeGreaterThanOrEqual(120)
    expect(keys.length).toBeLessThanOrEqual(160)
    const styles = { fas: 0, far: 0, fab: 0 }
    for (const key of keys) styles[key.slice(0, 3) as keyof typeof styles] += 1
    expect(styles.fas).toBeGreaterThan(keys.length / 2)
    expect(styles.far).toBeGreaterThanOrEqual(20)
    expect(styles.far).toBeLessThanOrEqual(30)
    expect(styles.fab).toBeGreaterThanOrEqual(20)
    expect(styles.fab).toBeLessThanOrEqual(30)
  })

  it('每个条目 viewBox 两维 > 0、至少一条 path，且能转成自定义几何', () => {
    for (const [key, entry] of Object.entries(ICON_PACK)) {
      expect(entry.viewBox[0], `${key}: viewBox 宽`).toBeGreaterThan(0)
      expect(entry.viewBox[1], `${key}: viewBox 高`).toBeGreaterThan(0)
      expect(entry.paths.length, `${key}: paths 数量`).toBeGreaterThanOrEqual(1)
      const geometry = iconGeometry(entry)
      expect(geometry, `${key}: iconGeometry`).not.toBeNull()
      expect(geometry?.paths.length ?? 0, `${key}: 几何 path 数量`).toBeGreaterThanOrEqual(1)
    }
  })
})

describe('ICON_PACK 抽查', () => {
  it('fas:house：512×512 单 path 正常解析', () => {
    const entry = ICON_PACK['fas:house']
    expect(entry).toBeDefined()
    expect(entry.viewBox).toEqual([512, 512])
    expect(entry.paths).toHaveLength(1)
    expect(entry.paths[0].startsWith('M')).toBe(true)
    const geometry = iconGeometry(entry)
    expect(geometry).not.toBeNull()
    expect(geometry!.paths).toHaveLength(1)
    expect(geometry!.paths[0].w).toBe(512000)
    expect(geometry!.paths[0].h).toBe(512000)
  })

  it('fab:github：品牌图标路径按文档顺序全部保留', () => {
    const entry = ICON_PACK['fab:github']
    expect(entry).toBeDefined()
    expect(entry.viewBox).toEqual([512, 512])
    expect(entry.paths.length).toBeGreaterThanOrEqual(1)
    const geometry = iconGeometry(entry)
    expect(geometry).not.toBeNull()
    expect(geometry!.paths).toHaveLength(entry.paths.length)
  })

  it('多条 d 按顺序合进同一个 CustomGeometryInput（合成条目）', () => {
    const entry = {
      viewBox: [512, 512] as [number, number],
      paths: ['M0 0L100 0L100 100Z', 'M200 200L300 200L300 300Z']
    }
    const geometry = iconGeometry(entry)
    expect(geometry).not.toBeNull()
    expect(geometry!.paths).toHaveLength(2)
    expect(geometry!.paths[0].w).toBe(512000)
    expect(geometry!.paths[1].h).toBe(512000)
  })

  it('无法解析的 d 返回 null（不在此处告警）', () => {
    expect(iconGeometry({ viewBox: [512, 512], paths: ['not-a-path'] })).toBeNull()
  })
})

describe('parseIconName / lookupIcon', () => {
  it('解析合法 style 前缀', () => {
    expect(parseIconName('fas:house')).toEqual({ style: 'fas', name: 'house' })
    expect(parseIconName('far:circle-check')).toEqual({ style: 'far', name: 'circle-check' })
    expect(parseIconName('fab:x-twitter')).toEqual({ style: 'fab', name: 'x-twitter' })
    expect(parseIconName('fas:arrow-trend-up')).toEqual({ style: 'fas', name: 'arrow-trend-up' })
  })

  it('非法 style、缺冒号、大写均返回 null', () => {
    expect(parseIconName('fa:house')).toBeNull()
    expect(parseIconName('fasx:house')).toBeNull()
    expect(parseIconName('house')).toBeNull()
    expect(parseIconName('FAS:house')).toBeNull()
    expect(parseIconName('fas:House')).toBeNull()
    expect(parseIconName('fas:')).toBeNull()
    expect(parseIconName('fas:house extra')).toBeNull()
    expect(parseIconName('fas:house:extra')).toBeNull()
  })

  it('lookupIcon 命中已收录图标，未知返回 null', () => {
    expect(lookupIcon('fas:house')?.viewBox).toEqual([512, 512])
    expect(lookupIcon('fab:github')?.paths.length).toBeGreaterThanOrEqual(1)
    expect(lookupIcon('fas:no-such-icon')).toBeNull()
    expect(lookupIcon('far:rocket')).toBeNull()
    expect(lookupIcon('bad:house')).toBeNull()
  })
})

describe('fitIconIntoBounds', () => {
  it('512×512 放进 [0,0,200,100]：缩到 100×100 并水平居中', () => {
    expect(fitIconIntoBounds([0, 0, 200, 100], [512, 512])).toEqual({ x: 50, y: 0, w: 100, h: 100 })
  })

  it('448×512 放进 [0,0,512,512]：等比居中', () => {
    expect(fitIconIntoBounds([0, 0, 512, 512], [448, 512])).toEqual({ x: 32, y: 0, w: 448, h: 512 })
  })

  it('允许放大', () => {
    expect(fitIconIntoBounds([0, 0, 1024, 1024], [512, 512])).toEqual({ x: 0, y: 0, w: 1024, h: 1024 })
  })

  it('退化 viewBox 原样返回 bounds', () => {
    expect(fitIconIntoBounds([10, 20, 200, 100], [0, 512])).toEqual({ x: 10, y: 20, w: 200, h: 100 })
    expect(fitIconIntoBounds([10, 20, 200, 100], [512, -1])).toEqual({ x: 10, y: 20, w: 200, h: 100 })
    expect(fitIconIntoBounds([10, 20, 200, 100], [0, 0])).toEqual({ x: 10, y: 20, w: 200, h: 100 })
  })
})
