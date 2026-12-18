/**
 * 轮盘导航守卫回归：内容压轮毂 / 进视窗、hub 排序、hub 出视窗、同源配图。
 *
 * 原始故障（样张 02/10）：hub 排在遮罩之上（裁不掉）+ 章节配图左沿 302 压住
 * 轮毂右缘 330 + 配图与左扇段同图。这里按事实复现它，确认守卫能拦住。
 */
import { describe, expect, it } from 'vitest'
import { analyzeVisualBalance, type BalanceIssue } from '../src/core/deckcraft/visual-balance.js'
import { buildWheelNavRecipe } from '../src/core/deckcraft/wheel-nav-recipe.js'
import type { Page, Presentation } from '../src/core/pptd/schema.js'

function deck(): Presentation {
  return { schema: 2, size: [960, 540], pages: ['pages/01.page'] } as Presentation
}

function wheelIssues(elements: Array<Record<string, unknown>>): BalanceIssue[] {
  const pages = new Map<string, Page>([['pages/01.page', { elements } as unknown as Page]])
  return analyzeVisualBalance(deck(), pages).issues.filter((i) => i.category === 'wheel-nav')
}

function mask(path: string): Record<string, unknown> {
  return {
    elementId: 'wheel-mask',
    elementType: 'shape',
    shapeName: 'custom',
    viewBox: [960, 540],
    path,
    bounds: [0, 0, 960, 540],
    fill: { type: 'solid', color: '#F6F4EF' }
  }
}

function hub(bounds: [number, number, number, number]): Record<string, unknown> {
  return {
    elementId: 'wheel-hub',
    elementType: 'shape',
    shapeName: 'ellipse',
    bounds,
    fill: { type: 'image', src: 'media/hub.png' }
  }
}

describe('轮盘导航守卫', () => {
  it('复现原始故障：配图压轮毂 + hub 在遮罩之上 + 配图与扇段同源', () => {
    const issues = wheelIssues([
      { elementId: 'wheel-sector-0', elementType: 'image', bounds: [0, 30, 480, 480], src: 'media/ring-a.jpg' },
      mask('M0,0 H960 V540 H0 Z M0.5,60 H280.5 V520 H0.5 Z'),
      hub([150, 180, 180, 180]),
      { elementId: 'p02-art', elementType: 'image', bounds: [302, 84, 164, 398], src: 'media/ring-a.jpg', fit: 'cover' }
    ])
    const blocker = issues.find((i) => i.severity === 'blocker')
    expect(blocker?.elementId).toBe('p02-art')
    expect(blocker?.description).toContain('压住轮毂')
    expect(issues.some((i) => i.description.includes('排在遮罩之上'))).toBe(true)
    expect(issues.some((i) => i.description.includes('同源'))).toBe(true)
  })

  it('新配方章节页（带面板）不报任何轮盘问题', () => {
    const recipe = buildWheelNavRecipe({
      chapters: ['A', 'B', 'C', 'D'],
      activeIndex: 0,
      mode: 'section',
      panel: { numeral: '01', caption: 'CHAPTER A', image: 'media/hub.png' }
    })
    const elements = [
      ...recipe.elements,
      { elementId: 'title', elementType: 'text', bounds: [recipe.contentX, 84, 375, 116], content: { text: '模型是灵魂', fontSize: 40 } }
    ]
    expect(wheelIssues(elements)).toEqual([])
  })

  it('正文进入视窗但没压到轮毂 → 仍报 blocker', () => {
    const recipe = buildWheelNavRecipe({ chapters: ['A', 'B', 'C', 'D'], activeIndex: 0, mode: 'section' })
    const elements = [
      ...recipe.elements,
      { elementId: 'kicker', elementType: 'text', bounds: [250, 60, 100, 40], content: { text: 'A / 01', fontSize: 9 } }
    ]
    const issues = wheelIssues(elements)
    expect(issues.some((i) => i.severity === 'blocker' && i.description.includes('进入轮盘视窗'))).toBe(true)
  })

  it('轮毂伸出视窗 → 警告（会被遮罩切边）', () => {
    const issues = wheelIssues([
      hub([150, 180, 180, 180]),
      mask('M0,0 H960 V540 H0 Z M0.5,60 H280.5 V520 H0.5 Z')
    ])
    expect(issues.some((i) => i.description.includes('伸出视窗'))).toBe(true)
    expect(issues.some((i) => i.description.includes('排在遮罩之上'))).toBe(false)
  })

  it('非轮盘页不产生轮盘告警', () => {
    const issues = wheelIssues([
      { elementId: 'title', elementType: 'text', bounds: [100, 100, 300, 60], content: { text: 'x', fontSize: 24 } },
      { elementId: 'art', elementType: 'image', bounds: [100, 200, 200, 200], src: 'media/a.jpg' },
      { elementId: 'art2', elementType: 'image', bounds: [400, 200, 200, 200], src: 'media/a.jpg' }
    ])
    expect(issues).toEqual([])
  })

  it('低透明度纹理与扇段同源不算撞图', () => {
    const recipe = buildWheelNavRecipe({
      chapters: ['A', 'B', 'C', 'D'],
      activeIndex: 0,
      mode: 'section',
      panel: { numeral: '01', image: 'media/ring-0.png', imageOpacity: 0.3 }
    })
    expect(wheelIssues(recipe.elements)).toEqual([])
  })

  it('首屏：标题框贴着环外缘不误报（遮罩孔=整环时按外圆判）', () => {
    const recipe = buildWheelNavRecipe({ chapters: ['A', 'B', 'C', 'D'], mode: 'cover' })
    const elements = [
      ...recipe.elements,
      // 真实封面标题框：右沿 341 探进环包围盒（330–630），但离外圆还有 15pt
      { elementId: 'cover-title', elementType: 'text', bounds: [51, 86, 290, 124], content: { text: '标题', fontSize: 40 } }
    ]
    expect(wheelIssues(elements)).toEqual([])
  })

  it('首屏：元素真的压进环内 → blocker', () => {
    const recipe = buildWheelNavRecipe({ chapters: ['A', 'B', 'C', 'D'], mode: 'cover' })
    const elements = [
      ...recipe.elements,
      { elementId: 'cover-body', elementType: 'text', bounds: [300, 240, 120, 60], content: { text: '正文', fontSize: 14 } }
    ]
    const issues = wheelIssues(elements)
    expect(issues.some((i) => i.severity === 'blocker' && i.description.includes('压住首屏轮盘'))).toBe(true)
  })
})
