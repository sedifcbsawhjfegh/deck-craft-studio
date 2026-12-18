/**
 * 图片 fit 与中日韩排版属性的引擎回归。
 *
 * 走真实构建 → saveDeck → 解包读 slide XML，断言写的是 OOXML 结构。
 * 背景：fit:"cover" 曾经被当成 fill（拉伸），方形配图塞进竖框会拉成长条；
 * 中文段落没有 eaLnBrk/hangingPunct 时，标点会落到行首。
 */
import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { createOfficeKitEngine } from '../src/core/engine/officekit.js'
import type { BuildContext } from '../src/core/engine/types.js'
import type { Page, Presentation } from '../src/core/pptd/schema.js'

/** 1×1 透明 PNG：只验证裁切比例，不关心像素内容。 */
const TINY_PNG = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  )
)

function deck(): Presentation {
  return {
    profile: 'generate',
    size: [960, 540],
    theme: { colors: {}, textStyles: {} },
    export: { fontEmbed: 'off', transition: 'none', animations: 'off' },
    pages: ['pages/01.page']
  }
}

function ctx(): BuildContext {
  return { projectDir: '/tmp/deckcraft-image-fit', loadMedia: async () => TINY_PNG, warnings: [] }
}

async function slideXml(page: Page): Promise<{ xml: string; warnings: string[] }> {
  const engine = createOfficeKitEngine()
  const built = await engine.buildDeck({ deck: deck(), pages: [page] }, ctx())
  const files = unzipSync(await engine.saveDeck(built.native))
  const slide = files['ppt/slides/slide1.xml']
  if (!slide) throw new Error('slide1.xml 缺失')
  return { xml: strFromU8(slide), warnings: built.warnings }
}

function imagePage(extra: Record<string, unknown>): Page {
  return {
    elements: [
      {
        elementId: 'art',
        elementType: 'image',
        bounds: [0, 0, 200, 400],
        src: 'media/a.png',
        ...extra
      }
    ]
  } as unknown as Page
}

describe('图片 fit', () => {
  it('fit:"cover" 字符串写法按原图比例裁切（方形图进竖框 → 左右各裁 25%）', async () => {
    const { xml } = await slideXml(imagePage({ fit: 'cover' }))
    expect(xml).toMatch(/<a:srcRect[^>]*l="25000"/)
    expect(xml).toMatch(/<a:srcRect[^>]*r="25000"/)
  })

  it('fit:{mode:"cover"} 对象写法同样裁切', async () => {
    const { xml } = await slideXml(imagePage({ fit: { mode: 'cover' } }))
    expect(xml).toMatch(/<a:srcRect[^>]*l="25000"/)
  })

  it('不写 fit 时保持拉伸填充（向后兼容），但比例不对要给构建告警', async () => {
    const { xml, warnings } = await slideXml(imagePage({}))
    expect(xml).not.toContain('<a:srcRect')
    expect(warnings.some((w) => w.includes('未指定 fit') && w.includes('fit:"cover"'))).toBe(true)
  })

  it('fit:"fill" 不裁切、不告警（显式拉伸是作者的选择）', async () => {
    const { xml, warnings } = await slideXml(imagePage({ fit: 'fill' }))
    expect(xml).not.toContain('<a:srcRect')
    expect(warnings.some((w) => w.includes('未指定 fit'))).toBe(false)
  })

  it('fit:"cover" 不产生拉伸告警', async () => {
    const { warnings } = await slideXml(imagePage({ fit: 'cover' }))
    expect(warnings.some((w) => w.includes('未指定 fit'))).toBe(false)
  })

  it('显式 crop 优先于 fit:"cover"', async () => {
    const { xml } = await slideXml(imagePage({ fit: 'cover', crop: { left: 0.1, right: 0.1 } }))
    expect(xml).toMatch(/<a:srcRect[^>]*l="10000"/)
    expect(xml).not.toMatch(/<a:srcRect[^>]*l="25000"/)
  })

  it('宽框配方形图 → 裁上下', async () => {
    const { xml } = await slideXml({
      elements: [{ elementId: 'art', elementType: 'image', bounds: [0, 0, 400, 200], src: 'media/a.png', fit: 'cover' }]
    } as unknown as Page)
    expect(xml).toMatch(/<a:srcRect[^>]*t="25000"/)
    expect(xml).toMatch(/<a:srcRect[^>]*b="25000"/)
  })
})

describe('中日韩排版属性', () => {
  it('中文段落补 lang / eaLnBrk / hangingPunct', async () => {
    const { xml } = await slideXml({
      elements: [
        {
          elementId: 'lead',
          elementType: 'text',
          bounds: [0, 0, 300, 60],
          content: { text: '模型提供判断；Harness 把它接入文件、命令与时间。', fontSize: 14 }
        }
      ]
    } as unknown as Page)
    expect(xml).toContain('lang="zh-CN"')
    expect(xml).toContain('eaLnBrk="1"')
    expect(xml).toContain('hangingPunct="1"')
  })

  it('纯英文不写中文排版属性', async () => {
    const { xml } = await slideXml({
      elements: [
        {
          elementId: 'eq',
          elementType: 'text',
          bounds: [0, 0, 300, 60],
          content: { text: 'Agent = Model + Harness', fontSize: 14 }
        }
      ]
    } as unknown as Page)
    expect(xml).not.toContain('eaLnBrk="1"')
    expect(xml).not.toContain('lang="zh-CN"')
  })
})
