import { describe, expect, it } from 'vitest'
import { analyzeVisualBalance } from '../src/core/deckcraft/visual-balance.js'
import type { Page, Presentation } from '../src/core/pptd/schema.js'

function deck(pages: string[]): Presentation {
  return { schema: 2, size: [960, 540], pages } as Presentation
}

function pageMap(entries: Record<string, Page>): Map<string, Page> {
  return new Map(Object.entries(entries))
}

function text(id: string, fontSize?: number, bounds: [number, number, number, number] = [0, 0, 100, 40]): Record<string, unknown> {
  return { elementId: id, elementType: 'text', bounds, content: { text: 'x', ...(fontSize ? { fontSize } : {}) } }
}

function card(id: string, w: number, h: number, color = '#FFFFFF'): Record<string, unknown> {
  return { elementId: id, elementType: 'shape', shapeName: 'roundRect', bounds: [0, 0, w, h], fill: { type: 'solid', color } }
}

describe('visual-balance', () => {
  it('字号极差 <1.3 报 type-scale 警告', () => {
    const pages = pageMap({
      'pages/01.page': { elements: [text('a', 20), text('b', 22)] } as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'type-scale')).toBe(true)
  })

  it('字号极差 >=1.3 不报 type-scale', () => {
    const pages = pageMap({
      'pages/01.page': { elements: [text('a', 18), text('b', 48)] } as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'type-scale')).toBe(false)
    expect(r.pages[0].typeScaleRatio).toBeCloseTo(2.67, 2)
  })

  it('三个等宽卡片报 ai-cliche', () => {
    const pages = pageMap({
      'pages/01.page': { elements: [card('c1', 300, 120), card('c2', 300, 120), card('c3', 300, 120)] } as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'ai-cliche')).toBe(true)
  })

  it('两个卡片不报 ai-cliche（不为凑 3 而凑）', () => {
    const pages = pageMap({
      'pages/01.page': { elements: [card('c1', 300, 120), card('c2', 300, 120)] } as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'ai-cliche')).toBe(false)
  })

  it('文字块互相压叠报 density 警告', () => {
    const pages = pageMap({
      'pages/01.page': {
        elements: [
          { elementId: 'a', elementType: 'text', bounds: [100, 100, 300, 100], content: { text: 'A', fontSize: 20 } },
          { elementId: 'b', elementType: 'text', bounds: [200, 150, 300, 100], content: { text: 'B', fontSize: 20 } }
        ]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'density' && i.description.includes('压叠'))).toBe(true)
  })

  it('文字块分开就不报 density（面积占比不再参与判定）', () => {
    // 两块合起来占画布 60%+，但彼此分开 —— 旧规则会误报，新规则不报
    const pages = pageMap({
      'pages/01.page': {
        elements: [
          { elementId: 'a', elementType: 'text', bounds: [0, 0, 480, 400], content: { text: 'A', fontSize: 20 } },
          { elementId: 'b', elementType: 'text', bounds: [500, 0, 460, 400], content: { text: 'B', fontSize: 20 } }
        ]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.pages[0].textAreaRatio).toBeGreaterThan(0.6)
    expect(r.issues.some((i) => i.category === 'density' && i.description.includes('压叠'))).toBe(false)
  })

  it('单页 ≥7 行文字报 density 提示', () => {
    const many = Array.from({ length: 8 }, (_, i) => `第 ${i + 1} 条`).join('\n')
    const pages = pageMap({
      'pages/01.page': {
        elements: [{ elementId: 'a', elementType: 'text', bounds: [0, 0, 400, 400], content: { text: many, fontSize: 16 } }]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'density' && i.description.includes('行文字'))).toBe(true)
  })

  it('limitations 明确说明不判留白', () => {
    const pages = pageMap({ 'pages/01.page': { elements: [text('a', 20)] } as unknown as Page })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.limitations.join(' ')).toContain('不判「留白够不够」')
  })

  it('字体族 >3 报 font-family 警告', () => {
    const pages = pageMap({
      'pages/01.page': {
        elements: [
          { elementId: 'a', elementType: 'text', bounds: [0, 0, 100, 40], content: { text: 'x', fontFamily: 'F1' } },
          { elementId: 'b', elementType: 'text', bounds: [0, 0, 100, 40], content: { text: 'x', fontFamily: 'F2' } },
          { elementId: 'c', elementType: 'text', bounds: [0, 0, 100, 40], content: { text: 'x', fontFamily: 'F3' } },
          { elementId: 'd', elementType: 'text', bounds: [0, 0, 100, 40], content: { text: 'x', fontFamily: 'F4' } }
        ]
      } as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.summary.fontFamilyCount).toBe(4)
    expect(r.issues.some((i) => i.category === 'font-family')).toBe(true)
  })

  it('全篇色系 >5 报 color 警告（按色系聚类计数）', () => {
    // 6 个不同色相，聚类后仍是 6 个色系
    const hexes = ['#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF']
    const pages = pageMap({
      'pages/01.page': {
        elements: hexes.map((c, i) => card(`c${i}`, 200, 100, c))
      } as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.summary.colorCount).toBeGreaterThan(5)
    expect(r.issues.some((i) => i.category === 'color' && i.page === 0)).toBe(true)
  })

  it('同色系多阶不算多色（伪立体叠层不应误报）', () => {
    // 同一蓝色 6 个明度阶，聚类后应 ≤2 个色系
    const shades = ['#14293F', '#17324D', '#1D4266', '#255582', '#33699C', '#8FC2EC']
    const pages = pageMap({
      'pages/01.page': {
        elements: shades.map((c, i) => ({
          elementId: `l${i}`,
          elementType: 'text',
          bounds: [100, 100, 300, 300],
          content: { text: '4', fontSize: 200, color: c }
        }))
      } as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.pages[0].colors.length).toBeLessThanOrEqual(3)
    expect(r.issues.some((i) => i.category === 'color')).toBe(false)
  })

  it('叠层文字不重复计面积（网格并集）', () => {
    // 6 层完全重叠的 300x300 文字，占位率应接近单层而非 600%
    const layers = Array.from({ length: 6 }, (_, i) => ({
      elementId: `l${i}`,
      elementType: 'text',
      bounds: [100 + i, 100 + i, 300, 300],
      content: { text: '4', fontSize: 200 }
    }))
    const pages = pageMap({ 'pages/01.page': { elements: layers } as unknown as Page })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    // 300x300 / (960x540) ≈ 0.174，允许网格误差
    expect(r.pages[0].textAreaRatio).toBeLessThan(0.3)
  })

  it('全篇信息量无落差报 rhythm 提示', () => {
    // 6 页每页都是 1 个文字 + 0 图，信息量完全一致
    const paths = Array.from({ length: 6 }, (_, i) => `pages/0${i + 1}.page`)
    const entries: Record<string, Page> = {}
    for (const p of paths) {
      entries[p] = { elements: [text('a', 20)] } as unknown as Page
    }
    const r = analyzeVisualBalance(deck(paths), pageMap(entries))
    expect(r.issues.some((i) => i.category === 'rhythm')).toBe(true)
  })

  it('有疏密落差就不报 rhythm', () => {
    // 5 页单文字 + 1 页 6 个元素 → 落差明显
    const paths = Array.from({ length: 6 }, (_, i) => `pages/0${i + 1}.page`)
    const entries: Record<string, Page> = {}
    paths.forEach((p, idx) => {
      entries[p] =
        idx === 0
          ? ({ elements: Array.from({ length: 8 }, (_, k) => text(`t${k}`, 20)) } as unknown as Page)
          : ({ elements: [text('a', 20)] } as unknown as Page)
    })
    const r = analyzeVisualBalance(deck(paths), pageMap(entries))
    expect(r.issues.some((i) => i.category === 'rhythm')).toBe(false)
  })

  it('缺页报 blocker', () => {
    const r = analyzeVisualBalance(deck(['pages/09.page']), pageMap({}))
    expect(r.summary.blockers).toBe(1)
  })

  it('文字与背景对比度 <3 报 background 警告', () => {
    const pages = pageMap({
      'pages/01.page': {
        background: { type: 'solid', color: '#101A26' },
        elements: [
          { elementId: 't', elementType: 'text', bounds: [0, 0, 300, 40], content: { text: 'x', fontSize: 20, color: '#14293F' } }
        ]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'background' && i.page === 1)).toBe(true)
  })

  it('伪立体叠层装饰字不算低对比（不误报）', () => {
    const layers = [0.12, 0.26, 0.44, 0.62, 0.82, 1].map((op, i) => ({
      elementId: `l${i}`,
      elementType: 'text',
      bounds: [100 + i, 100 + i, 300, 300],
      opacity: op,
      content: { text: '4', fontSize: 200, color: i === 5 ? '#8FC2EC' : '#255582' }
    }))
    const pages = pageMap({
      'pages/01.page': { background: { type: 'solid', color: '#101A26' }, elements: layers } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'background' && i.page === 1)).toBe(false)
  })

  it('渐变方向不一致报 gradient 警告', () => {
    const grad = (id: string, angle: number) => ({
      elementId: id,
      elementType: 'shape',
      shapeName: 'rect',
      bounds: [0, 0, 960, 200],
      fill: {
        type: 'gradient',
        angle,
        stops: [
          { position: 0, color: '#000000FF' },
          { position: 1, color: '#00000000' }
        ]
      }
    })
    const pages = pageMap({
      'pages/01.page': { elements: [grad('g1', 0)] } as unknown as Page,
      'pages/02.page': { elements: [grad('g2', 90)] } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page', 'pages/02.page']), pages)
    expect(r.issues.some((i) => i.category === 'gradient')).toBe(true)
  })

  it('渐变方向一致不报 gradient', () => {
    const grad = (id: string) => ({
      elementId: id,
      elementType: 'shape',
      shapeName: 'rect',
      bounds: [0, 0, 960, 200],
      fill: {
        type: 'gradient',
        angle: 0,
        stops: [
          { position: 0, color: '#000000FF' },
          { position: 1, color: '#00000000' }
        ]
      }
    })
    const pages = pageMap({
      'pages/01.page': { elements: [grad('g1')] } as unknown as Page,
      'pages/02.page': { elements: [grad('g2')] } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page', 'pages/02.page']), pages)
    expect(r.issues.some((i) => i.category === 'gradient')).toBe(false)
  })

  it('图片宽高比偏离原图报 image-distort', () => {
    const pages = pageMap({
      'pages/01.page': {
        elements: [{ elementId: 'img', elementType: 'image', bounds: [0, 0, 400, 400], intrinsicSize: { width: 1200, height: 600 } }]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'image-distort')).toBe(true)
  })

  it('图片按原比例放置不报 image-distort', () => {
    const pages = pageMap({
      'pages/01.page': {
        elements: [{ elementId: 'img', elementType: 'image', bounds: [0, 0, 400, 200], intrinsicSize: { width: 1200, height: 600 } }]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'image-distort')).toBe(false)
  })

  it('深色页超过半数给 background 提示', () => {
    const paths = ['pages/01.page', 'pages/02.page', 'pages/03.page', 'pages/04.page']
    const entries: Record<string, Page> = {}
    for (const p of paths) {
      entries[p] = { background: { type: 'solid', color: '#101A26' }, elements: [text('a', 20)] } as unknown as Page
    }
    const r = analyzeVisualBalance(deck(paths), pageMap(entries))
    expect(r.issues.some((i) => i.category === 'background' && i.page === 0)).toBe(true)
  })

  it('饼图扇区 >5 报 chart 警告', () => {
    // 真实 PPTD 形态：data {cols, rows} + series[].type（chartKind 不是有效字段）
    const pages = pageMap({
      'pages/01.page': {
        elements: [
          {
            elementId: 'c',
            elementType: 'chart',
            bounds: [0, 0, 400, 300],
            data: {
              cols: ['类别', '占比'],
              rows: [
                ['A', 30],
                ['B', 22],
                ['C', 18],
                ['D', 12],
                ['E', 8],
                ['F', 6],
                ['G', 4]
              ]
            },
            series: [{ type: 'pie', encode: { category: '类别', value: '占比' } }]
          }
        ]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'chart' && i.description.includes('扇区'))).toBe(true)
  })

  it('饼图 5 类以内不报警', () => {
    const pages = pageMap({
      'pages/01.page': {
        elements: [
          {
            elementId: 'c',
            elementType: 'chart',
            bounds: [0, 0, 400, 300],
            data: {
              cols: ['类别', '占比'],
              rows: [
                ['A', 40],
                ['B', 30],
                ['C', 20],
                ['D', 10]
              ]
            },
            series: [{ type: 'pie', encode: { category: '类别', value: '占比' } }]
          }
        ]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'chart' && i.description.includes('扇区'))).toBe(false)
  })

  it('图表 3D 视图报 chart 警告', () => {
    const pages = pageMap({
      'pages/01.page': {
        elements: [
          {
            elementId: 'c',
            elementType: 'chart',
            bounds: [0, 0, 400, 300],
            data: {
              cols: ['类别', '值'],
              rows: [
                ['A', 1],
                ['B', 2]
              ]
            },
            view3D: true,
            series: [{ type: 'column', encode: { category: '类别', value: '值' } }]
          }
        ]
      } as unknown as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'chart' && i.description.includes('3D'))).toBe(true)
  })
})
