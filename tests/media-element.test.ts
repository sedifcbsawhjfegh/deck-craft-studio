/**
 * media 元素（spec §6.9）：视频/音频播放控制的导出回归。
 *
 * 全部走真实构建 → saveDeck → 解包断言 OOXML：ppt/media 部件、页面 rels、
 * p:pic 里的 a:videoFile/a:audioFile、p:timing 触发与 p:cMediaNode 属性。
 * 素材是真实容器（ffmpeg 生成的 H.264 mp4 / mp3），不是假字节——
 * 「PPTD 里有字段而导出丢失」在这里会直接红。
 */
import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { createOfficeKitEngine } from '../src/core/engine/officekit.js'
import type { BuildContext } from '../src/core/engine/types.js'
import { validatePage } from '../src/core/pptd/parse.js'
import type { Page, Presentation } from '../src/core/pptd/schema.js'
import { TINY_MP4_BASE64 } from './__fixtures__/tiny-mp4.js'
import { TINY_MP3_BASE64 } from './__fixtures__/tiny-mp3.js'

const MP4 = new Uint8Array(Buffer.from(TINY_MP4_BASE64, 'base64'))
const MP3 = new Uint8Array(Buffer.from(TINY_MP3_BASE64, 'base64'))
const TINY_PNG = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  )
)

function deck(pageCount = 1): Presentation {
  return {
    profile: 'generate',
    size: [960, 540],
    theme: { colors: {}, textStyles: {} },
    export: { fontEmbed: 'off', transition: 'none', animations: 'off' },
    pages: Array.from({ length: pageCount }, (_, i) => `pages/${String(i + 1).padStart(2, '0')}.page`)
  } as unknown as Presentation
}

function mediaCtx(files: Record<string, Uint8Array>): BuildContext {
  return {
    projectDir: '/tmp/deckcraft-media',
    loadMedia: async (src: string) => {
      const bytes = files[src]
      if (!bytes) throw new Error(`素材不存在：${src}`)
      return bytes
    },
    warnings: []
  }
}

async function buildZip(pages: Page[], files: Record<string, Uint8Array>) {
  const engine = createOfficeKitEngine()
  const built = await engine.buildDeck({ deck: deck(pages.length), pages }, mediaCtx(files))
  const zip = unzipSync(await engine.saveDeck(built.native))
  return { zip, warnings: built.warnings }
}

function slideXml(zip: Record<string, Uint8Array>, n = 1): string {
  const part = zip[`ppt/slides/slide${n}.xml`]
  if (!part) throw new Error(`slide${n}.xml 缺失`)
  return strFromU8(part)
}

function slideRels(zip: Record<string, Uint8Array>, n = 1): string {
  const part = zip[`ppt/slides/_rels/slide${n}.xml.rels`]
  if (!part) throw new Error(`slide${n}.xml.rels 缺失`)
  return strFromU8(part)
}

function videoElement(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    elementId: 'clip',
    elementType: 'media',
    mediaType: 'video',
    src: 'media/clip.mp4',
    bounds: [40, 40, 320, 180],
    ...extra
  }
}

function pageOf(...elements: Record<string, unknown>[]): Page {
  return { elements } as unknown as Page
}

const VIDEO_FILES = { 'media/clip.mp4': MP4, 'media/poster.png': TINY_PNG }
const AUDIO_FILES = { 'media/tone.mp3': MP3 }

describe('media 导出：OOXML 结构真实落地', () => {
  it('视频：ppt/media 部件 + rels + a:videoFile + p:timing 全在，且裁剪后仍可达', async () => {
    const { zip } = await buildZip([pageOf(videoElement())], VIDEO_FILES)
    const mediaParts = Object.keys(zip).filter((name) => /^ppt\/media\/.*\.mp4$/.test(name))
    expect(mediaParts.length).toBe(1)
    // 部件字节就是源容器（ftyp box 开头），不是占位
    expect(strFromU8(zip[mediaParts[0]].slice(4, 8))).toBe('ftyp')

    const rels = slideRels(zip)
    expect(rels).toMatch(/Type="[^"]*\/video"/)
    expect(rels).toMatch(/Type="[^"]*\/media"/)
    expect(rels).toContain('../media/')

    const xml = slideXml(zip)
    expect(xml).toContain('<a:videoFile')
    expect(xml).toContain('<p:timing>')
    expect(xml).toContain('p:cMediaNode')
    // 元素名可寻址（applyCommonGeometry renameShape）
    expect(xml).toContain('name="clip"')

    const types = strFromU8(zip['[Content_Types].xml'])
    expect(types).toMatch(/Extension="mp4"/)
  })

  it('音频：a:audioFile + audio 关系 + p:timing', async () => {
    const el = { ...videoElement(), elementId: 'bgm', mediaType: 'audio', src: 'media/tone.mp3' }
    const { zip } = await buildZip([pageOf(el)], AUDIO_FILES)
    expect(Object.keys(zip).some((name) => /^ppt\/media\/.*\.mp3$/.test(name))).toBe(true)
    const rels = slideRels(zip)
    expect(rels).toMatch(/Type="[^"]*\/audio"/)
    const xml = slideXml(zip)
    expect(xml).toContain('<a:audioFile')
    expect(xml).toContain('<p:timing>')
    expect(xml).not.toContain('<a:videoFile')
  })

  it('默认 trigger=click：时间节点等点击（非自动）', async () => {
    const { zip } = await buildZip([pageOf(videoElement())], VIDEO_FILES)
    const xml = slideXml(zip)
    // click 触发的 cond delay="indefinite"；auto 是 delay="0"
    expect(xml).toMatch(/<p:cond[^>]*delay="indefinite"/)
  })

  it('trigger=auto + delayMs：自动播且带等待', async () => {
    const { zip } = await buildZip(
      [pageOf(videoElement({ trigger: 'auto', delayMs: 1500 }))],
      VIDEO_FILES
    )
    const xml = slideXml(zip)
    expect(xml).not.toMatch(/<p:cond[^>]*delay="indefinite"[^>]*\/>\s*<p:tgtEl>\s*<p:spTgt spid="\d+"/)
    expect(xml).toMatch(/delay="1500"/)
  })

  it('trimStart/trimEnd/fadeInMs/fadeOutMs 写进 p14:trim 与 p14:fade', async () => {
    const { zip } = await buildZip(
      [pageOf(videoElement({ trimStart: 0.5, trimEnd: 1, fadeInMs: 300, fadeOutMs: 800 }))],
      VIDEO_FILES
    )
    const xml = slideXml(zip)
    expect(xml).toMatch(/<p14:trim[^>]*st="500"[^>]*end="1000"/)
    expect(xml).toMatch(/<p14:fade[^>]*in="300"[^>]*out="800"/)
  })

  it('loop / muted / volume / onEnd / fullScreen 落到 p:cMediaNode 属性', async () => {
    const { zip } = await buildZip(
      [pageOf(videoElement({ loop: true, muted: true, volume: 0.5, onEnd: 'rewind', fullScreen: true }))],
      VIDEO_FILES
    )
    const xml = slideXml(zip)
    const node = /<p:cMediaNode[^>]*>/.exec(xml)?.[0] ?? ''
    expect(node).toContain('vol="50000"')
    expect(node).toContain('mute="1"')
    // fullScrn 是 CT_TLMediaNodeVideo（p:video）的属性，不在 p:cMediaNode 上
    expect(xml).toMatch(/<p:video[^>]*fullScrn="1"/)
    // loop → cTn repeatCount="indefinite"
    expect(xml).toMatch(/<p:cTn[^>]*repeatCount="indefinite"/)
    // rewind → fill="remove"（播完回到开头）
    expect(xml).toMatch(/<p:cTn[^>]*fill="remove"/)
  })

  it('onEnd=hide → showWhenStopped="0"', async () => {
    const { zip } = await buildZip([pageOf(videoElement({ onEnd: 'hide' }))], VIDEO_FILES)
    expect(slideXml(zip)).toContain('showWhenStopped="0"')
  })

  it('跨页背景音乐：playAcrossSlides 写 numSld，多页 deck 只嵌一份媒体', async () => {
    const bgm = {
      elementId: 'bgm',
      elementType: 'media',
      mediaType: 'audio',
      src: 'media/tone.mp3',
      bounds: [0, 0, 48, 48],
      trigger: 'auto',
      loop: true,
      playAcrossSlides: 3
    }
    const { zip } = await buildZip(
      [pageOf(bgm), pageOf({ elementId: 't2', elementType: 'text', bounds: [40, 40, 400, 60], content: { text: '第二页' } }), pageOf({ elementId: 't3', elementType: 'text', bounds: [40, 40, 400, 60], content: { text: '第三页' } })],
      AUDIO_FILES
    )
    const xml = slideXml(zip, 1)
    expect(xml).toMatch(/numSld="3"/)
    expect(Object.keys(zip).filter((name) => /^ppt\/media\/.*\.mp3$/.test(name)).length).toBe(1)
    // 后续页没有重复的媒体形状
    expect(slideXml(zip, 2)).not.toContain('<a:audioFile')
  })

  it('poster：封面图替换默认海报，媒体关系不受影响', async () => {
    const { zip } = await buildZip([pageOf(videoElement({ poster: 'media/poster.png' }))], VIDEO_FILES)
    const xml = slideXml(zip)
    expect(xml).toContain('<a:videoFile')
    expect(Object.keys(zip).some((name) => /^ppt\/media\/.*\.png$/.test(name))).toBe(true)
  })

  it('export.animations=off 不影响媒体播放控制（播放≠画面特效）', async () => {
    // deck() fixture 本来就是 animations:'off'
    const { zip } = await buildZip([pageOf(videoElement({ trigger: 'auto' }))], VIDEO_FILES)
    const xml = slideXml(zip)
    expect(xml).toContain('<p:timing>')
    expect(xml).toContain('p:cMediaNode')
  })
})

describe('media 素材契约：缺素材硬失败，不吞成 warning', () => {
  it('src 指向不存在的文件 → 构建抛错（与 image 元素同契约）', async () => {
    await expect(buildZip([pageOf(videoElement())], {})).rejects.toThrow(/素材不存在/)
  })

  it('缺 src → 硬失败并指出元素', async () => {
    const el = videoElement()
    delete el.src
    await expect(buildZip([pageOf(el)], VIDEO_FILES)).rejects.toThrow(/缺少素材路径/)
  })

  it('poster 缺失同样硬失败', async () => {
    await expect(
      buildZip([pageOf(videoElement({ poster: 'media/missing.png' }))], { 'media/clip.mp4': MP4 })
    ).rejects.toThrow(/素材不存在/)
  })

  it('mediaType 非法 → 硬失败，不静默跳过', async () => {
    await expect(
      buildZip([pageOf(videoElement({ mediaType: 'gif' }))], VIDEO_FILES)
    ).rejects.toThrow(/mediaType/)
  })
})

describe('media 字段校验：blocker 文案可操作', () => {
  function issuesOf(extra: Record<string, unknown>) {
    return validatePage(pageOf(videoElement(extra)), { profile: 'generate', path: 'pages/01.page' })
  }
  const blockers = (extra: Record<string, unknown>) => issuesOf(extra).filter((i) => i.level === 'blocker')

  it('合法元素零 blocker', () => {
    expect(blockers({ trigger: 'auto', delayMs: 500, loop: true, volume: 0.8, trimStart: 1, trimEnd: 2, fadeInMs: 100, fadeOutMs: 200, playAcrossSlides: 3, onEnd: 'hide', muted: false })).toEqual([])
  })

  it('缺 mediaType / src 各报一条', () => {
    const el = videoElement()
    delete el.mediaType
    delete el.src
    const issues = validatePage(pageOf(el), { profile: 'generate' }).filter((i) => i.level === 'blocker')
    expect(issues.some((i) => i.path?.endsWith('#mediaType'))).toBe(true)
    expect(issues.some((i) => i.path?.endsWith('#src'))).toBe(true)
  })

  it('trigger / onEnd 越域给出取值域', () => {
    const issues = blockers({ trigger: 'hover', onEnd: 'vanish' })
    expect(issues.find((i) => i.path?.endsWith('#trigger'))?.message).toContain('click / auto')
    expect(issues.find((i) => i.path?.endsWith('#onEnd'))?.message).toContain('stop / rewind / hide')
  })

  it('delayMs 写在 click 上 → blocker 提示改 auto', () => {
    const issues = blockers({ delayMs: 100 })
    expect(issues[0]?.message).toContain('trigger: "auto"')
  })

  it('负数 / 非数 / volume 越界 / playAcrossSlides 非正整数全挡', () => {
    expect(blockers({ trimStart: -1 }).length).toBeGreaterThan(0)
    expect(blockers({ trimEnd: 'x' }).length).toBeGreaterThan(0)
    expect(blockers({ fadeInMs: Number.NaN }).length).toBeGreaterThan(0)
    expect(blockers({ volume: 1.5 }).length).toBeGreaterThan(0)
    expect(blockers({ playAcrossSlides: 0 }).length).toBeGreaterThan(0)
    expect(blockers({ playAcrossSlides: 2.5 }).length).toBeGreaterThan(0)
  })

  it('fullScreen 写在 audio 上 → blocker；布尔字段非布尔 → blocker', () => {
    const audio = { ...videoElement(), mediaType: 'audio', src: 'media/tone.mp3', fullScreen: true }
    const issues = validatePage(pageOf(audio), { profile: 'generate' }).filter((i) => i.level === 'blocker')
    expect(issues.some((i) => i.path?.endsWith('#fullScreen'))).toBe(true)
    expect(blockers({ loop: 'yes' }).length).toBeGreaterThan(0)
    expect(blockers({ muted: 1 }).length).toBeGreaterThan(0)
  })

  it('逆向方言不产出 media：elementType 越域 blocker', () => {
    const issues = validatePage(pageOf(videoElement()), { profile: 'reverse' }).filter((i) => i.level === 'blocker')
    expect(issues.some((i) => i.code === 'SchemaError' && i.message.includes('media'))).toBe(true)
  })
})