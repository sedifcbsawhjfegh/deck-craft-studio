/**
 * DeckCraft 0.2 引擎能力回归：径向渐变、段前距、多段/曲线 line、自定义裁剪形状、
 * 原生公式（LaTeX → OMML）与离线图标包。
 *
 * 全部走真实构建 → saveDeck → 解包读 slide XML；断言写的是 OOXML 结构而不是
 * 中间表示，避免「构建成功但产物没落地」的假通过。
 */
import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { createOfficeKitEngine } from '../src/core/engine/officekit.js'
import { buildArcWindowRecipe } from '../src/core/deckcraft/arc-window-recipe.js'
import type { BuildContext } from '../src/core/engine/types.js'
import type { Page, Presentation } from '../src/core/pptd/schema.js'

/** 1×1 透明 PNG：图片元素只验证几何/裁剪，不关心像素内容。 */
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
  return { projectDir: '/tmp/deckcraft-gaps', loadMedia: async () => TINY_PNG, warnings: [] }
}

async function slideXml(page: Page): Promise<{ xml: string; warnings: string[] }> {
  const engine = createOfficeKitEngine()
  const built = await engine.buildDeck({ deck: deck(), pages: [page] }, ctx())
  const files = unzipSync(await engine.saveDeck(built.native))
  const slide = files['ppt/slides/slide1.xml']
  if (!slide) throw new Error('slide1.xml 缺失')
  return { xml: strFromU8(slide), warnings: built.warnings }
}

describe('径向渐变', () => {
  it('形状的 gradientType=radial 写成 a:path circle + 中心 fillToRect', async () => {
    const page = {
      elements: [
        {
          elementId: 'grad',
          elementType: 'shape',
          shapeName: 'rect',
          bounds: [20, 20, 200, 120],
          fill: {
            type: 'gradient',
            gradientType: 'radial',
            stops: [
              { position: 0, color: '#FFFFFF' },
              { position: 1, color: '#2456C4' }
            ]
          }
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('<a:path path="circle">')
    expect(xml).toMatch(/<a:fillToRect[^>]*l="50000"[^>]*t="50000"/)
    expect(warnings.some((w) => w.includes('径向'))).toBe(false)
  })

  it('页面背景的径向渐变同样落 path，而不是静默降级', async () => {
    const page = {
      background: {
        type: 'gradient',
        gradientType: 'radial',
        stops: [
          { position: 0, color: '#FFFFFF' },
          { position: 1, color: '#0F172A' }
        ]
      },
      elements: []
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('<a:path path="circle">')
    expect(warnings.some((w) => w.includes('径向'))).toBe(false)
  })
})

describe('段前距 marginTop', () => {
  it('content.marginTop 写成 spcBef/spcPts，不再告警忽略', async () => {
    const page = {
      elements: [
        {
          elementId: 'body',
          elementType: 'text',
          bounds: [40, 40, 600, 200],
          content: { text: '第一段', fontSize: 20, color: '#111111', marginTop: 12 }
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toMatch(/<a:spcBef><a:spcPts val="1200"\s*\/><\/a:spcBef>/)
    expect(warnings.some((w) => w.includes('marginTop'))).toBe(false)
  })

  it('段落级 margin-top 覆盖 content 默认值', async () => {
    const page = {
      elements: [
        {
          elementId: 'body',
          elementType: 'text',
          bounds: [40, 40, 600, 200],
          content: { text: '<p style="margin-top:6px">段落</p>', fontSize: 20, color: '#111111' }
        }
      ]
    } as unknown as Page
    const { xml } = await slideXml(page)
    expect(xml).toMatch(/<a:spcPts val="600"\s*\/>/)
  })
})

describe('多段 / 曲线 line', () => {
  it('3 点 round 写成二次贝塞尔 + 无填充，不再首尾直线近似', async () => {
    const page = {
      elements: [
        {
          elementId: 'arcLine',
          elementType: 'line',
          viewBox: [100, 100],
          bounds: [0, 0, 200, 200],
          points: '10,90 50,10 90,90',
          curve: 'round'
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('<a:custGeom>')
    expect(xml).toContain('<a:quadBezTo>')
    expect(xml).toMatch(/<a:noFill\s*\/>/)
    // 默认边框（spec §6.3）：没写 border 的 line 也要可见。
    expect(xml).toContain('<a:ln')
    expect(warnings.some((w) => w.includes('首尾直线'))).toBe(false)
  })

  it('sharp 折线把每个点当顶点，5 点 smooth 生成 4 段三次贝塞尔', async () => {
    const sharp = {
      elements: [
        {
          elementId: 'poly',
          elementType: 'line',
          viewBox: [100, 100],
          bounds: [0, 0, 200, 200],
          points: '10,90 30,40 60,70 90,10',
          curve: 'sharp'
        }
      ]
    } as unknown as Page
    const sharpXml = (await slideXml(sharp)).xml
    expect(sharpXml.match(/<a:lnTo>/g)).toHaveLength(3)

    const smooth = {
      elements: [
        {
          elementId: 'wave',
          elementType: 'line',
          viewBox: [100, 100],
          bounds: [0, 0, 200, 200],
          points: '0,50 25,10 50,50 75,90 100,50',
          curve: 'smooth'
        }
      ]
    } as unknown as Page
    const smoothXml = (await slideXml(smooth)).xml
    expect(smoothXml.match(/<a:cubicBezTo>/g)).toHaveLength(4)
  })
})

describe('cropShape custom', () => {
  it('图片的自定义裁剪形状写成 p:pic 内 a:custGeom', async () => {
    const page = {
      elements: [
        {
          elementId: 'photo',
          elementType: 'image',
          src: 'media/photo.png',
          bounds: [40, 40, 200, 200],
          cropShape: { shapeName: 'custom', viewBox: [100, 100], path: 'M0,0 L100,0 L100,100 L50,50 Z' }
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('<p:pic')
    expect(xml).toContain('<a:custGeom>')
    expect(xml).not.toMatch(/<p:pic[\s\S]*?<a:prstGeom/)
    expect(warnings.some((w) => w.includes('cropShape custom'))).toBe(false)
  })

  it('缺 viewBox/path 的自定义裁剪按矩形告警，不抛错', async () => {
    const page = {
      elements: [
        {
          elementId: 'photo',
          elementType: 'image',
          src: 'media/photo.png',
          bounds: [40, 40, 200, 200],
          cropShape: { shapeName: 'custom' }
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('<p:pic')
    expect(warnings.some((w) => w.includes('cropShape custom'))).toBe(true)
  })
})

describe('LaTeX 原生公式', () => {
  it('独立成段的 \\(...\\) 写成 a14:m 内的 OMML 分式', async () => {
    const page = {
      elements: [
        {
          elementId: 'formula',
          elementType: 'text',
          bounds: [40, 40, 400, 120],
          content: { text: '\\(\\frac{a}{b}\\)', fontSize: 24, color: '#112233' }
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('<a14:m>')
    expect(xml).toContain('<m:oMath')
    expect(xml).toContain('<m:f>')
    expect(xml).toContain('<m:num>')
    expect(warnings.some((w) => w.includes('LaTeX') && w.includes('暂不支持'))).toBe(false)
  })

  it('行内公式与文字混排：文字保留、公式成为 equation run', async () => {
    const page = {
      elements: [
        {
          elementId: 'inline',
          elementType: 'text',
          bounds: [40, 40, 600, 80],
          content: { text: '占比 \\(\\frac{1}{2}\\) 的样本', fontSize: 18, color: '#111111' }
        }
      ]
    } as unknown as Page
    const { xml } = await slideXml(page)
    expect(xml).toContain('占比')
    expect(xml).toContain('<m:oMath')
    expect(xml).toContain('<m:f>')
  })

  it('坏公式保留原文并告警，不丢段落', async () => {
    const page = {
      elements: [
        {
          elementId: 'broken',
          elementType: 'text',
          bounds: [40, 40, 400, 80],
          content: { text: '\\(\\frac{a}{\\\)', fontSize: 18, color: '#111111' }
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('frac')
    expect(warnings.some((w) => w.includes('LaTeX 公式'))).toBe(true)
  })
})

describe('图标包', () => {
  it('fas:house 落成自定义几何，并按 contain 等比放进 bounds', async () => {
    const page = {
      elements: [
        {
          elementId: 'icon',
          elementType: 'icon',
          iconName: 'fas:house',
          bounds: [0, 0, 200, 100],
          fill: { type: 'solid', color: '#C8102E' }
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('<a:custGeom>')
    expect(xml).toMatch(/<a:path w="512000" h="512000">/)
    // 512×512 图标进 200×100 框：等比 100×100，水平居中 x=50 → 635000 EMU。
    expect(xml).toMatch(/<a:off x="635000" y="0"\s*\/>/)
    expect(xml).toMatch(/<a:ext cx="1270000" cy="1270000"\s*\/>/)
    expect(xml).toContain('C8102E')
    expect(warnings.some((w) => w.includes('不在离线图标包'))).toBe(false)
  })

  it('未知图标落占位并说明扩充方式', async () => {
    const page = {
      elements: [
        { elementId: 'icon', elementType: 'icon', iconName: 'fas:no-such-icon', bounds: [0, 0, 100, 100] }
      ]
    } as unknown as Page
    const { warnings } = await slideXml(page)
    expect(warnings.some((w) => w.includes('不在离线图标包') && w.includes('build-icon-pack'))).toBe(true)
  })
})

describe('页面背景图出血 + useBgFill（SS40 轮盘机制）', () => {
  const wheelPage = (background: unknown): Page =>
    ({
      background,
      elements: [
        {
          elementId: 'blade',
          elementType: 'shape',
          shapeName: 'custom',
          viewBox: [5522.696, 5516.805],
          path: 'M4141.571,2777.452 L5522.696,2777.452 L5511.051,3023.399 Z',
          bounds: [498.4, -331, 1161.2, 1160],
          rotation: 135,
          fill: { type: 'slideBackground' },
          shadow: { color: '#000000AB', blur: 43, offset: [0, 0] }
        }
      ]
    }) as unknown as Page

  it('background.fillRect 写进 a:stretch/a:fillRect，负值即出血', async () => {
    const { xml, warnings } = await slideXml(wheelPage({ type: 'image', src: 'media/bg.png', fillRect: [0, -0.09, 0, -0.09] }))
    expect(xml).toContain('<p:bg>')
    expect(xml).toMatch(/<a:fillRect l="0" t="-9000" r="0" b="-9000"\s*\/>/)
    expect(warnings.some((w) => w.includes('fillRect'))).toBe(false)
  })

  it('缺 fillRect 时保持默认铺满（不写 l/t/r/b）', async () => {
    const { xml } = await slideXml(wheelPage({ type: 'image', src: 'media/bg.png' }))
    expect(xml).toMatch(/<a:fillRect\s*\/>/)
  })

  it('非法 fillRect 告警并退回默认铺满，不炸构建', async () => {
    const { xml, warnings } = await slideXml(wheelPage({ type: 'image', src: 'media/bg.png', fillRect: [0, -9, 0] }))
    expect(xml).toMatch(/<a:fillRect\s*\/>/)
    expect(warnings.some((w) => w.includes('background.fillRect'))).toBe(true)
  })

  it('扇叶用 useBgFill 取页面背景，且 4 条子路径落进同一个 a:path', async () => {
    const page = wheelPage({ type: 'image', src: 'media/bg.png' })
    const blade = (page.elements as unknown as Record<string, unknown>[])[0]
    blade.path =
      'M4141.571,2777.452 L5522.696,2777.452 L5511.051,3023.399 Z M0,2777.452 L1381.125,2777.452 L1386.497,2890.901 Z'
    const { xml } = await slideXml(page)
    expect(xml).toContain('useBgFill="1"')
    expect(xml).toMatch(/<a:path w="5522696" h="5516805">/)
    expect((xml.match(/<a:path /g) ?? []).length).toBe(1)
    expect((xml.match(/<a:moveTo>/g) ?? []).length).toBe(2)
    expect(xml).toMatch(/<a:xfrm[^>]*rot="8100000"/)
    expect(xml).toContain('<a:outerShdw blurRad="546100"')
  })

  it('形状的 image 填充写 fillRect 只告警不生效', async () => {
    const page = {
      elements: [
        {
          elementId: 'p',
          elementType: 'shape',
          shapeName: 'rect',
          bounds: [0, 0, 100, 100],
          fill: { type: 'image', src: 'media/p.png', fillRect: [0, -0.09, 0, -0.09] }
        }
      ]
    } as unknown as Page
    const { warnings } = await slideXml(page)
    expect(warnings.some((w) => w.includes('fillRect 只对页面背景'))).toBe(true)
  })

  it('fill.type=none 落 a:noFill，描边与阴影照常保留（只有轮廓的扇叶）', async () => {
    const page = {
      elements: [
        {
          elementId: 'outline',
          elementType: 'shape',
          shapeName: 'custom',
          viewBox: [1000, 1000],
          path: 'M500,0 L1000,500 L500,1000 L0,500 Z',
          bounds: [400, 60, 440, 440],
          fill: { type: 'none' },
          border: { color: '#E0A24A', width: 2 },
          shadow: { color: '#000000AB', blur: 43, offset: [0, 0] }
        }
      ]
    } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(xml).toContain('<a:noFill/>')
    expect(xml).not.toContain('useBgFill="1"')
    expect(xml).toMatch(/<a:ln[^>]*>/)
    expect(xml).toContain('<a:outerShdw blurRad="546100"')
    expect(warnings.some((w) => w.includes('未知填充类型'))).toBe(false)
  })

  it('弧形亮窗配方产物可直接构建：背景出血 + 顶层图 + 压暗 + 4 扇叶 useBgFill + 旋转', async () => {
    const recipe = buildArcWindowRecipe({
      image: 'media/bg.png',
      preset: 'standard',
      rotation: 135,
      texts: [{ id: 'title', bounds: [72, 96, 380, 380] }]
    })
    const page = { background: recipe.background, elements: recipe.elements } as unknown as Page
    const { xml, warnings } = await slideXml(page)
    expect(warnings).toEqual([])
    expect(xml).toMatch(/<a:fillRect l="0" t="-9000" r="0" b="-9000"\s*\/>/)
    expect(xml).toContain('useBgFill="1"')
    expect((xml.match(/<a:moveTo>/g) ?? []).length).toBe(4)
    expect(xml).toMatch(/<a:xfrm[^>]*rot="8100000"/)
    expect(xml).toContain('<a:outerShdw blurRad="546100"')
    expect(recipe.textZones).toEqual([{ id: 'title', safe: true, region: 'outside' }])
  })
})

describe('softEdge 柔边羽化（多层渐变去台阶）', () => {
  const softPage = (softEdge: unknown): Page =>
    ({
      elements: [
        {
          elementId: 'glow',
          elementType: 'shape',
          shapeName: 'custom',
          viewBox: [200, 100],
          path: 'M0,0 L200,0 L200,100 L0,100 Z',
          bounds: [10, 10, 200, 100],
          rotation: 0,
          opacity: 1,
          softEdge,
          fill: { type: 'solid', color: '#F4F7FC' }
        }
      ]
    }) as unknown as Page

  it('softEdge 写成 a:softEdge rad（px→EMU）', async () => {
    const { xml, warnings } = await slideXml(softPage(6))
    expect(warnings).toEqual([])
    expect(xml).toContain('<a:softEdge rad="76200"')
  })

  it('不写 softEdge 就没有 a:softEdge', async () => {
    const { xml } = await slideXml(softPage(undefined))
    expect(xml).not.toContain('<a:softEdge')
  })

  it('非法 softEdge（负数/NaN）不写且不炸构建', async () => {
    const a = await slideXml(softPage(-3))
    expect(a.xml).not.toContain('<a:softEdge')
    const b = await slideXml(softPage(Number.NaN))
    expect(b.xml).not.toContain('<a:softEdge')
  })
})