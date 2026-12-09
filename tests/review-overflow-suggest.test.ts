/** 实测报告三痛点回归：溢出建议带数字、ppt_check 摘要带明细。 */
import { describe, expect, it } from 'vitest'
import { addBlankSlide, addSlideTextBox, createPresentation, emu, setShapeParagraphs, setSlideBackground } from '@office-kit/pptx'
import { reviewDeck } from '../src/core/review/index.js'
import { formatCheckSummary } from '../src/tools/check.js'

const PT = 12700

describe('文字溢出建议给到可动手的数字', () => {
  it('垂直溢出 → 建议加高约 Npx（含溢出量 + 2px 余量）', () => {
    const pres = createPresentation({ size: '16:9' })
    const slide = addBlankSlide(pres)
    setSlideBackground(slide, '#FFFFFF')
    // 高 12pt 的框塞四行 20pt 文字：必垂直溢出
    const box = addSlideTextBox(slide, { x: emu(40 * PT), y: emu(40 * PT), w: emu(400 * PT), h: emu(12 * PT), text: '' })
    setShapeParagraphs(box, [
      { runs: [{ text: '第一行文字', format: { size: 20, color: '#111111' } }] },
      { runs: [{ text: '第二行文字', format: { size: 20, color: '#111111' } }] },
      { runs: [{ text: '第三行文字', format: { size: 20, color: '#111111' } }] },
      { runs: [{ text: '第四行文字', format: { size: 20, color: '#111111' } }] }
    ])
    const overflow = reviewDeck(pres).issues.filter((i) => i.category === 'text-overflow')
    expect(overflow.length).toBeGreaterThan(0)
    for (const issue of overflow) {
      expect(issue.suggestion).toMatch(/加高文本框约 \d+px，或缩短文字\/调小字号/)
    }
  })
})

describe('ppt_check 摘要带明细（不再只有计数一行）', () => {
  const issues = [
    { page: 3, severity: 'blocker', category: 'text-overflow', elementId: 'p3-title', description: '文字垂直溢出 9.2px', suggestion: '加高文本框约 12px，或缩短文字/调小字号' },
    { page: 7, severity: 'blocker', category: 'text-overflow', elementId: 'p7-note', description: '文字水平溢出 4.0px', suggestion: '加宽文本框约 6px，或缩短文字/调小字号' },
    { page: 1, severity: 'warning', category: 'overlap', elementId: 'foot', description: '与相邻元素重叠', suggestion: '确认是否为有意层叠；否则错开位置' }
  ]

  it('通过时只有一行；有 issue 时逐条列出 page/等级/元素/建议', () => {
    const passText = formatCheckSummary({ pass: true, issues: [] })
    expect(passText).toBe('质检：通过（共 0 条，全页覆盖）')
    expect(passText).not.toContain('\n')

    const text = formatCheckSummary({ pass: false, issues })
    const lines = text.split('\n')
    expect(lines[0]).toContain('2 个阻断')
    expect(lines[0]).toContain('共 3 条')
    expect(lines[1]).toBe('- [P3] blocker p3-title：文字垂直溢出 9.2px → 加高文本框约 12px，或缩短文字/调小字号')
    expect(lines[2]).toContain('p7-note')
    // 阻断排在 warning 前面
    expect(lines[3]).toContain('[P1] warning foot')
  })

  it('截断时提示去看 manifest 的 qaReport', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ page: i + 1, severity: 'blocker', description: `d${i}` }))
    const text = formatCheckSummary({ pass: false, issues: many })
    expect(text.split('\n').length).toBe(32) // 头 1 + 阻断 30 + 提示 1
    expect(text).toContain('…另有 10 条见工程 manifest.json 的 qaReport.issues')
  })

  it('只检部分页时如实写覆盖范围', () => {
    const text = formatCheckSummary({ pass: true, issues: [], pages: [1, 3] })
    expect(text).toContain('仅检第 1、3 页')
  })
})
