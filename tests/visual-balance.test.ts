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

  it('文字占位 >60% 报 density 警告', () => {
    const pages = pageMap({
      'pages/01.page': { elements: [text('a', 20, [0, 0, 900, 500])] } as Page
    })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.issues.some((i) => i.category === 'density')).toBe(true)
    expect(r.pages[0].textAreaRatio).toBeGreaterThan(0.6)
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

  it('连续 6 页高密度报 rhythm 警告', () => {
    const paths = Array.from({ length: 6 }, (_, i) => `pages/0${i + 1}.page`)
    const entries: Record<string, Page> = {}
    for (const p of paths) {
      entries[p] = { elements: [text('a', 20, [0, 0, 700, 400])] } as Page
    }
    const r = analyzeVisualBalance(deck(paths), pageMap(entries))
    expect(r.issues.some((i) => i.category === 'rhythm')).toBe(true)
  })

  it('缺页报 blocker', () => {
    const r = analyzeVisualBalance(deck(['pages/09.page']), pageMap({}))
    expect(r.summary.blockers).toBe(1)
  })

  it('limitations 明确说明不做像素分析', () => {
    const pages = pageMap({ 'pages/01.page': { elements: [text('a', 20)] } as unknown as Page })
    const r = analyzeVisualBalance(deck(['pages/01.page']), pages)
    expect(r.limitations.join(' ')).toContain('不做像素分析')
  })
})
