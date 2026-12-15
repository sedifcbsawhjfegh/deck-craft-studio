/**
 * deck-intent/v1 纯逻辑：快照采集（只取相关字段、文本去标记截断、页级动画按元素过滤）、
 * reference 意图构建（1-based 页号、空 note 不写）、序列化（fenced JSON、剔除本地 id）、
 * 摘要芯片（条数标题、首条意图句正文）。
 */
import { describe, expect, it } from 'vitest'
import {
  collectSnapshot,
  intentLabel,
  intentSummary,
  motionPathIntent,
  MOTION_PATH_MAX_POINTS,
  moveIntent,
  rdp,
  referenceIntent,
  resampleByArcLength,
  screenDeltaToPt,
  serializeIntents,
  type IntentEntry,
} from '../client/intent'

const EL = {
  elementId: 'title',
  elementType: 'text',
  bounds: [100, 200, 760, 80] as [number, number, number, number],
  content: { text: '第一章 <b>标题</b> 与一段很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长的正文', fontSize: 28, color: '#112233' },
}

describe('collectSnapshot', () => {
  it('只取相关字段：bounds/字号/颜色/文本摘录', () => {
    const snap = collectSnapshot(EL)
    expect(snap.elementType).toBe('text')
    expect(snap.bounds).toEqual([100, 200, 760, 80])
    expect(snap.fontSize).toBe(28)
    expect(snap.color).toBe('#112233')
    expect(snap.text!.length).toBeLessThanOrEqual(41) // 40 字 + 省略号
    expect(snap.text).not.toContain('<b>')
  })

  it('颜色回落 fill；页级动画按 elementId 过滤出 effect 名', () => {
    const snap = collectSnapshot(
      { elementId: 'box', elementType: 'shape', fill: { type: 'solid', color: '#aabbcc' } },
      [
        { elementId: 'box', effect: 'fade' },
        { elementId: 'other', effect: 'flyIn' },
        { elementId: 'box', effect: null },
      ],
    )
    expect(snap.color).toBe('#aabbcc')
    expect(snap.animations).toEqual(['fade'])
  })

  it('无文本/无动画时不写空字段', () => {
    const snap = collectSnapshot({ elementId: 'x', elementType: 'image' })
    expect(snap.text).toBeUndefined()
    expect(snap.animations).toBeUndefined()
    expect(snap.fontSize).toBeUndefined()
  })
})

describe('referenceIntent', () => {
  it('页号 1-based；note 去空白；无 elementId 返回 null', () => {
    const intent = referenceIntent(2, EL, '  改竖排  ')
    expect(intent).toMatchObject({ kind: 'reference', page: 3, elementId: 'title', note: '改竖排' })
    expect(referenceIntent(0, { elementType: 'text' })).toBeNull()
  })

  it('空 note 不写字段（纯引用）', () => {
    const intent = referenceIntent(0, EL, '   ')
    expect(intent!.note).toBeUndefined()
  })
})

describe('serializeIntents', () => {
  it('fenced JSON：v/project/size/intents；剔除本地 id', () => {
    const entries: IntentEntry[] = [
      { id: 7, kind: 'reference', page: 1, elementId: 'title', note: '改竖排' },
      { id: 8, kind: 'move', page: 2, elementId: 'logo', from: [800, 400, 100, 60], to: [40, 40, 100, 60] },
    ]
    const text = serializeIntents('k1', [960, 540], entries)
    expect(text.startsWith('```json\n')).toBe(true)
    expect(text.endsWith('\n```')).toBe(true)
    const payload = JSON.parse(text.slice(8, -4))
    expect(payload.v).toBe('deck-intent/v1')
    expect(payload.project).toBe('k1')
    expect(payload.size).toEqual([960, 540])
    expect(payload.intents).toHaveLength(2)
    expect(payload.intents[0].id).toBeUndefined()
    expect(payload.intents[1].to).toEqual([40, 40, 100, 60])
  })

  it('空白 note 序列化时剔除', () => {
    const text = serializeIntents('k1', [960, 540], [
      { kind: 'reference', page: 1, elementId: 'a', note: '  ' },
    ])
    const payload = JSON.parse(text.slice(8, -4))
    expect(payload.intents[0].note).toBeUndefined()
  })
})

describe('moveIntent', () => {
  const size: [number, number] = [960, 540]

  it('from 取当前 bounds，to 取整 x/y 且 w/h 不变，页号 1-based', () => {
    const intent = moveIntent(3, EL, [102.4, 208.6, 760, 80], size)
    expect(intent).toMatchObject({
      kind: 'move',
      page: 4,
      elementId: 'title',
      from: [100, 200, 760, 80],
      to: [102, 209, 760, 80],
    })
    expect(intent!.snapshot?.bounds).toEqual([100, 200, 760, 80])
  })

  it('目标整体越出页面（负坐标或超宽高）返回 null', () => {
    expect(moveIntent(0, EL, [-1, 200, 760, 80], size)).toBeNull()
    expect(moveIntent(0, EL, [100, 500, 760, 80], size)).toBeNull() // 底沿 580 > 540
    expect(moveIntent(0, EL, [300, 200, 760, 80], size)).toBeNull() // 右沿 1060 > 960
  })

  it('缺 elementId 或 bounds 返回 null', () => {
    expect(moveIntent(0, { elementType: 'text' }, [0, 0, 1, 1], size)).toBeNull()
    expect(moveIntent(0, { elementId: 'x' }, [0, 0, 1, 1], size)).toBeNull()
  })

  it('screenDeltaToPt 除以画布缩放比；非法 scale 兜底为原值', () => {
    expect(screenDeltaToPt(30, 2)).toBe(15)
    expect(screenDeltaToPt(30, 0)).toBe(30)
  })
})

describe('intentLabel', () => {
  it('reference 带 note / 纯引用、move、motion-path 各有人话文案', () => {
    expect(intentLabel({ kind: 'reference', page: 1, elementId: 'a', note: '改色' })).toBe('第1页 a：改色')
    expect(intentLabel({ kind: 'reference', page: 1, elementId: 'a' })).toBe('第1页 a')
    expect(
      intentLabel({ kind: 'move', page: 2, elementId: 'logo', from: [1, 2, 3, 4], to: [5, 6, 3, 4] }),
    ).toContain('移到 (5, 6)')
    expect(
      intentLabel({ kind: 'motion-path', page: 3, elementId: 'dot', points: [[0, 0], [1, 1], [2, 2]] }),
    ).toContain('3 个途经点')
  })
})

describe('intentSummary', () => {
  it('条数标题 + 首条意图句正文 + 工程 detail', () => {
    const summary = intentSummary('k1', [
      { kind: 'reference', page: 1, elementId: 'a' },
      { kind: 'reference', page: 2, elementId: 'b', note: '换个颜色' },
    ])
    expect(summary.title).toBe('2 条修改意图')
    expect(summary.detail).toBe('k1')
    expect(summary.body).toBe('换个颜色')
  })

  it('全空 note 时正文退化为页·元素清单', () => {
    const summary = intentSummary('k1', [{ kind: 'reference', page: 3, elementId: 'logo' }])
    expect(summary.title).toBe('1 条修改意图')
    expect(summary.body).toBe('第3页 logo')
  })
})

describe('rdp（折线简化）', () => {
  it('共线中间点被吃掉，只留首尾', () => {
    expect(rdp([[0, 0], [25, 0], [50, 0], [75, 0], [100, 0]])).toEqual([[0, 0], [100, 0]])
  })

  it('偏离弦线超过 tol 的折点被保留，小于等于 tol 的丢掉', () => {
    expect(rdp([[0, 0], [50, 40], [100, 0]])).toEqual([[0, 0], [50, 40], [100, 0]])
    // 恰等于 tol（4pt）不保留：判定是严格大于
    expect(rdp([[0, 0], [50, 4], [100, 0]], 4)).toEqual([[0, 0], [100, 0]])
    expect(rdp([[0, 0], [50, 4], [100, 0]], 3)).toEqual([[0, 0], [50, 4], [100, 0]])
  })

  it('0/1/2 个点原样返回拷贝；不改入参', () => {
    expect(rdp([])).toEqual([])
    expect(rdp([[1, 2]])).toEqual([[1, 2]])
    const two: Array<[number, number]> = [[1, 2], [3, 4]]
    const out = rdp(two)
    expect(out).toEqual(two)
    expect(out).not.toBe(two)
    expect(out[0]).not.toBe(two[0])

    const input: Array<[number, number]> = [[0, 0], [10, 0.5], [20, 0]]
    const snapshot = JSON.parse(JSON.stringify(input))
    rdp(input)
    expect(input).toEqual(snapshot)
  })
})

describe('resampleByArcLength（按弧长等距重采样）', () => {
  it('点数 ≤ n：原样取整返回', () => {
    expect(resampleByArcLength([[0.4, 0.6], [1.2, 2.7]], 5)).toEqual([[0, 1], [1, 3]])
  })

  it('点数 > n：恰好 n 个点，首尾与原首尾一致，相邻间距近似相等', () => {
    const line: Array<[number, number]> = Array.from({ length: 9 }, (_, i) => [i * 10, 0])
    const out = resampleByArcLength(line, 4)
    expect(out).toHaveLength(4)
    expect(out[0]).toEqual([0, 0])
    expect(out[3]).toEqual([80, 0])
    expect(out.map((p) => p[0])).toEqual([0, 27, 53, 80])
  })

  it('全部点重合（总弧长 0）：返回空数组', () => {
    expect(resampleByArcLength([[5, 5], [5, 5], [5, 5]], 2)).toEqual([])
  })
})

describe('motionPathIntent', () => {
  it('正常路径：1-based 页号、points 取整、snapshot 带 bounds 与类型', () => {
    const intent = motionPathIntent(2, EL, [[100, 200], [140.4, 180.6], [10, 10], [400, 120]])
    expect(intent).toMatchObject({ kind: 'motion-path', page: 3, elementId: 'title' })
    expect(intent!.points).toEqual([[100, 200], [140, 181], [10, 10], [400, 120]])
    expect(intent!.snapshot).toEqual({ elementType: 'text', bounds: [100, 200, 760, 80] })
    // 首末点保留、坐标取整
    expect(motionPathIntent(0, EL, [[10.4, 20.6], [300.5, 400.5]])!.points).toEqual([[10, 21], [301, 401]])
  })

  it('采样点 < 2 或缺 elementId → null', () => {
    expect(motionPathIntent(0, EL, [])).toBeNull()
    expect(motionPathIntent(0, EL, [[10, 10]])).toBeNull()
    expect(motionPathIntent(0, { elementType: 'text', bounds: [0, 0, 10, 10] }, [[0, 0], [5, 5]])).toBeNull()
  })

  it('超过上限的折线按弧长抽稀封顶 12 点，保首尾', () => {
    // 锯齿路线：每个点都偏离弦线 > tol，rdp 后仍超过上限
    const zig: Array<[number, number]> = Array.from({ length: 30 }, (_, i) => [i * 10, (i % 2) * 50])
    const intent = motionPathIntent(0, EL, zig)
    expect(intent!.points).toHaveLength(MOTION_PATH_MAX_POINTS)
    expect(intent!.points![0]).toEqual([0, 0])
    expect(intent!.points![MOTION_PATH_MAX_POINTS - 1]).toEqual([290, 50])
  })

  it('所有途经点全重合（零长度路线）→ null', () => {
    expect(motionPathIntent(0, EL, [[5, 5], [5, 5], [5, 5]])).toBeNull()
    const manySame: Array<[number, number]> = Array.from({ length: 30 }, () => [5, 5] as [number, number])
    expect(motionPathIntent(0, EL, manySame)).toBeNull()
    // 取整后才重合（5.2 与 5.4 都成 5）同样拒掉
    expect(motionPathIntent(0, EL, [[5.2, 5], [5.4, 5]])).toBeNull()
  })
})

describe('serializeIntents 含 motion-path', () => {
  it('motion-path + move + reference 混合：points/from/to 都在、id 被剔除', () => {
    const entries: IntentEntry[] = [
      { id: 1, kind: 'reference', page: 1, elementId: 'a', note: '改色' },
      { id: 2, kind: 'move', page: 1, elementId: 'a', from: [1, 2, 3, 4], to: [5, 6, 3, 4] },
      { id: 3, kind: 'motion-path', page: 2, elementId: 'dot', points: [[10, 10], [50, 80], [90, 10]] },
    ]
    const text = serializeIntents('k1', [960, 540], entries)
    const payload = JSON.parse(text.slice(8, -4))
    expect(payload.intents).toHaveLength(3)
    for (const it of payload.intents) expect(it.id).toBeUndefined()
    expect(payload.intents[1].from).toEqual([1, 2, 3, 4])
    expect(payload.intents[1].to).toEqual([5, 6, 3, 4])
    expect(payload.intents[2].points).toEqual([[10, 10], [50, 80], [90, 10]])
  })
})
