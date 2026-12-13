import { describe, expect, it } from 'vitest'
import { planStoryboardPages, type StoryPage } from '../src/core/deckcraft/storyboard.js'

function text(id: string, value: string, extra: Record<string, unknown> = {}): Record<string, any> {
  return { elementId: id, elementType: 'text', bounds: [72, 100, 380, 60], content: { text: value }, ...extra }
}

function wheel(id: string, rotation: number, extra: Record<string, unknown> = {}): Record<string, any> {
  return {
    elementId: id,
    elementType: 'shape',
    shapeName: 'custom',
    bounds: [498.4, -331, 1161.2, 1160],
    rotation,
    allowOverflow: true,
    path: 'M0 0 L1 0 Z M2 0 L3 0 Z M4 0 L5 0 Z M6 0 L7 0 Z',
    ...extra
  }
}

describe('deck_storyboard 连续性分镜助手', () => {
  it('同主体换 id → 给出 reuse，并建议采用上一页的 elementId', () => {
    const report = planStoryboardPages([
      { elements: [text('p1-title', '愿意用的人不少')] },
      { elements: [text('p2-title', '愿意用的人不少')] }
    ])
    const decision = report.pairs[0].decisions.find((item) => item.verdict === 'reuse')
    expect(decision).toBeDefined()
    expect(decision!.action.newElementId).toBe('p1-title')
    expect(decision!.action.patch).toEqual({ elementId: 'p1-title' })
    expect(decision!.benefit).toContain('Morph')
    expect(report.summary.reuse).toBe(1)
  })

  it('同 id 同文本 → 判为 shared，不制造改名建议', () => {
    const report = planStoryboardPages([
      { elements: [text('page-title', '跨越转化鸿沟')] },
      { elements: [text('page-title', '跨越转化鸿沟')] }
    ])
    expect(report.pairs[0].alreadyShared).toEqual(['page-title'])
    expect(report.summary.rename).toBe(0)
    expect(report.pairs[0].decisions[0].risk).toContain('无已知风险')
  })

  it('同 id 但主体完全不同 → 判为 rename，改名落到目标页', () => {
    const report = planStoryboardPages([
      { elements: [text('shared-slot', '第一章：问题')] },
      { elements: [text('shared-slot', '谢谢聆听，恳请指正')] }
    ])
    const decision = report.pairs[0].decisions[0]
    expect(decision.verdict).toBe('rename')
    expect(decision.action.page).toBe(2)
    expect(decision.action.newElementId).toBe('shared-slot-p2')
    expect(decision.priority).toBe('high')
  })

  it('纯装饰同 id → 判为 break，避免无意义的 Morph 匹配', () => {
    const report = planStoryboardPages([
      { elements: [{ elementId: 'bg-veil', elementType: 'shape', bounds: [0, 0, 960, 540] }] },
      { elements: [{ elementId: 'bg-veil', elementType: 'shape', bounds: [0, 0, 960, 540] }] }
    ])
    expect(report.pairs[0].decisions[0].verdict).toBe('break')
    expect(report.pairs[0].decisions[0].role).toBe('decor')
  })

  it('轮盘零件在下一页消失 → 高优先级提醒 Morph 断链', () => {
    const report = planStoryboardPages([
      { elements: [wheel('wheel-1', 90)] },
      { elements: [text('p2-title', '第二页')] }
    ])
    const decision = report.pairs[0].decisions.find((item) => item.elementId === 'wheel-1')
    expect(decision?.verdict).toBe('break')
    expect(decision?.priority).toBe('high')
    expect(decision?.reason).toContain('Morph 会断链')
  })

  it('轮盘跨页同名不同转角 → 判为 shared，尊重四重对称的持续旋转', () => {
    const report = planStoryboardPages([
      { elements: [wheel('wheel-1', 90)] },
      { elements: [wheel('wheel-1', 180)] }
    ])
    expect(report.pairs[0].decisions[0].verdict).toBe('shared')
    expect(report.summary.rename).toBe(0)
  })

  it('目标页对共享元素加了入场动画 → risk 明确指出 Morph 被吃掉', () => {
    const report = planStoryboardPages([
      { elements: [text('page-title', '跨越转化鸿沟')] },
      {
        elements: [text('page-title', '跨越转化鸿沟')],
        animations: [{ elementId: 'page-title', effect: 'fadeIn' }]
      }
    ])
    const decision = report.pairs[0].decisions[0]
    expect(decision.risk).toContain('入场动画')
    expect(decision.priority).toBe('high')
    expect(decision.action.patch).toHaveProperty('animations')
  })

  it('文本只用标点/空格差异仍判为同一主体', () => {
    const report = planStoryboardPages([
      { elements: [text('a', '愿意用，真的用')] },
      { elements: [text('b', '愿意用 真的用')] }
    ])
    expect(report.pairs[0].decisions[0].verdict).toBe('reuse')
  })

  it('贯穿全册的主体进入 threadIds', () => {
    const pages: StoryPage[] = [
      { elements: [text('page-title', '跨越转化鸿沟')] },
      { elements: [text('page-title', '跨越转化鸿沟')] },
      { elements: [text('page-title', '跨越转化鸿沟')] }
    ]
    const report = planStoryboardPages(pages)
    expect(report.threadIds).toContain('page-title')
    expect(report.summary.adjacentPairs).toBe(2)
    expect(report.summary.shared).toBe(2)
  })

  it('单页工程不产生相邻页建议，仍返回合规结构', () => {
    const report = planStoryboardPages([{ elements: [text('only', '单页')] }])
    expect(report.ok).toBe(true)
    expect(report.pairs).toEqual([])
    expect(report.threadIds).toEqual([])
    expect(report.limitations.length).toBeGreaterThan(0)
  })

  it('两个轮盘零件的巨型出血对象在复用建议里给出压字风险', () => {
    const report = planStoryboardPages([
      { elements: [wheel('wheel-1', 45)] },
      { elements: [wheel('wheel-2', 135)] }
    ])
    const decision = report.pairs[0].decisions.find((item) => item.verdict === 'reuse')
    expect(decision).toBeDefined()
    expect(decision!.risk).toContain('allowOverflow')
    expect(decision!.priority).toBe('high')
  })
})
