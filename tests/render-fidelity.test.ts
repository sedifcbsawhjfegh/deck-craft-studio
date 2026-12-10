import { describe, expect, it } from 'vitest'
import type { Page } from '../src/core/pptd/schema.js'
import { FIDELITY_FEATURES, scanRenderFidelity } from '../src/core/render/fidelity.js'

function page(elements: unknown[], background?: unknown): Page {
  return { elements: elements as Page['elements'], ...(background !== undefined ? { background } : {}) } as Page
}

describe('scanRenderFidelity — 预览失真扫描', () => {
  it('干净工程：ok=true、无风险、摘要说明两链一致', () => {
    const report = scanRenderFidelity([
      page([
        { elementId: 'box', elementType: 'shape', shapeName: 'rect', bounds: [0, 0, 10, 10], fill: { type: 'solid', color: '#FFFFFF' } },
        { elementId: 'txt', elementType: 'text', bounds: [0, 0, 10, 10], content: { text: 'hi', fontSize: 12 } }
      ])
    ])
    expect(report.ok).toBe(true)
    expect(report.risks).toHaveLength(0)
    expect(report.pagesNeedingExternalRender).toEqual([])
    expect(report.summary).toContain('一致')
  })

  it('pattern 填充（元素与页面背景）：high，需升级实渲', () => {
    const report = scanRenderFidelity([
      page(
        [{ elementId: 'pat', elementType: 'shape', shapeName: 'rect', fill: { type: 'pattern', preset: 'dkUpDiag', foreground: '#E0A24A', background: '#1B3149' } }],
        { type: 'pattern', preset: 'smGrid' }
      )
    ])
    const features = report.risks.map((r) => r.feature)
    expect(features.filter((f) => f === 'pattern-fill')).toHaveLength(2)
    expect(report.risks.every((r) => r.severity === 'high')).toBe(true)
    expect(report.pagesNeedingExternalRender).toEqual([1])
    expect(report.counts['pattern-fill']).toBe(2)
  })

  it('图片 cropShape 自定义轮廓：high', () => {
    const report = scanRenderFidelity([
      page([{ elementId: 'arc', elementType: 'image', src: 'media/a.jpg', cropShape: { shapeName: 'custom', viewBox: [10, 10], path: 'M0 0Z' } }])
    ])
    expect(report.risks[0].feature).toBe('image-crop-shape')
    expect(report.risks[0].severity).toBe('high')
  })

  it('softEdge 与 GIF：中风险，需升级实渲', () => {
    const report = scanRenderFidelity([
      page([
        { elementId: 'soft', elementType: 'shape', shapeName: 'ellipse', softEdge: 22 },
        { elementId: 'gif', elementType: 'image', src: 'media/dust.GIF' }
      ])
    ])
    expect(report.risks.map((r) => r.feature).sort()).toEqual(['animated-gif', 'soft-edge'])
    expect(report.pagesNeedingExternalRender).toEqual([1])
  })

  it('低风险（文字渐变/边框渐变/行高）：报风险但不升级实渲', () => {
    const report = scanRenderFidelity([
      page([
        { elementId: 'tg', elementType: 'text', content: { text: 'x', gradient: { type: 'gradient', stops: [{ position: 0, color: '#fff' }, { position: 1, color: '#000' }] } } },
        { elementId: 'bg', elementType: 'shape', shapeName: 'rect', border: { width: 4, gradient: { type: 'gradient', stops: [{ position: 0, color: '#fff' }, { position: 1, color: '#000' }] } } },
        { elementId: 'lh', elementType: 'text', content: { text: 'x', lineHeight: 1.9 } }
      ])
    ])
    expect(report.risks).toHaveLength(3)
    expect(report.risks.every((r) => r.severity === 'low')).toBe(true)
    expect(report.pagesNeedingExternalRender).toEqual([])
    expect(report.ok).toBe(false)
  })

  it('页号按页序从 1 起，摘要含页号与特性计数', () => {
    const report = scanRenderFidelity([
      page([]),
      page([{ elementId: 'p', elementType: 'shape', fill: { type: 'pattern', preset: 'dkUpDiag', foreground: '#000', background: '#fff' } }])
    ])
    expect(report.risks[0].page).toBe(2)
    expect(report.summary).toContain('第 2 页')
    expect(report.summary).toContain('pattern 图案填充×1')
  })

  it('实测表覆盖 7 类特性且都带实测差异值', () => {
    expect(Object.keys(FIDELITY_FEATURES)).toHaveLength(7)
    for (const meta of Object.values(FIDELITY_FEATURES)) {
      expect(meta.measured).toMatch(/%$/)
      expect(meta.detail.length).toBeGreaterThan(0)
    }
  })
})
