/**
 * deck_image_generate 的纯逻辑单测（不打真实网络、不起真实进程）。
 * 覆盖方案书 B.7 的 9 条：优先级 / 显式不回退 / Iconify 降级 / 全失败 / configure / 豆包解析 / PNG 校验 / 配置读写 / 提示词模板。
 */
import { mkdtempSync, existsSync, readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { configFile, defaultImageConfig, loadImageConfig, maskKey, validateApiKey, writeProviderKey, type ImageConfig } from '../src/core/image/config.js'
import { buildDoubaoPrompt, extractAbsolutePath, minimalPng, parseDoubaoOutput, probeDoubaoCli } from '../src/core/image/doubao-cli.js'
import { describeConfig, generateImage, normalizeSaveAs, normalizeSize, type GenerateDeps, type GenerateImageResult } from '../src/core/image/generate.js'
import { extractIconKeywords, iconQueries, svgFileName } from '../src/core/image/iconify.js'
import { inspectPng } from '../src/core/image/png.js'
import { publishImageFile } from '../src/core/image/save.js'
import type { CommandRunner } from '../src/core/image/run.js'
import { normalizeSensenovaSize } from '../src/core/image/sensenova.js'
import { pickSiliconflowImage } from '../src/core/image/siliconflow.js'
import type { FetchLike } from '../src/core/image/types.js'
import { clearAllProbeCache } from '../src/core/image/probe-cache.js'

const PNG = minimalPng(48, 32)

/** 假 runner：模拟「CLI 未安装」。 */
const notInstalled: CommandRunner = async () => ({ ok: false, code: null, stdout: '', stderr: '', error: 'spawn doubao ENOENT' })

/** 假 runner：登录成功 + 服务已开启 + 按提示词里的保存路径写 PNG，并回实测同款 JSON。 */
function doubaoOkRunner(png: Buffer = PNG, writesToPromptPath = true): CommandRunner {
  return async (argv) => {
    const joined = argv.join(' ')
    if (joined.includes('auth status')) return { ok: true, code: 0, stdout: '登录成功，账号已通过验证', stderr: '' }
    if (joined.includes('--service-status')) return { ok: true, code: 0, stdout: '后台服务已开启', stderr: '' }
    const pIndex = argv.indexOf('-p')
    const prompt = argv[pIndex + 1] ?? ''
    const target = /保存到 (.+?)（PNG/.exec(prompt)?.[1] ?? ''
    if (writesToPromptPath && target) writeFileSync(target, png)
    return {
      ok: true,
      code: 0,
      stdout: JSON.stringify({
        type: 'result',
        subtype: 'success',
        is_error: false,
        session_id: 's-1',
        result: { type: 'text', content: target },
        tool_calls: [{ name: 'Bash', input: { command: 'Invoke-WebRequest ...' } }]
      }),
      stderr: ''
    }
  }
}

interface FetchCall {
  url: string
  init?: { method?: string; headers?: Record<string, string>; body?: string }
}

/** 假 fetch：按 URL 路由并记录调用。 */
function fakeFetch(routes: {
  siliconflow?: () => Response
  sensenova?: () => Response
  imageDownload?: () => Response
  iconifySearch?: () => Response
  iconifyCollection?: () => Response
  iconifySvg?: () => Response
}): { fetch: FetchLike; calls: FetchCall[] } {
  const calls: FetchCall[] = []
  const fn = async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
    calls.push({ url, init })
    if (url.startsWith('https://api.siliconflow.cn/v1/images/generations')) {
      return (routes.siliconflow ?? (() => new Response('sf down', { status: 500 })))()
    }
    if (url.startsWith('https://token.sensenova.cn/v1/images/generations')) {
      return (routes.sensenova ?? (() => new Response('sn down', { status: 500 })))()
    }
    if (url.startsWith('https://api.iconify.design/search')) {
      return (routes.iconifySearch ?? (() => new Response(JSON.stringify({ icons: [] }), { status: 200 })))()
    }
    if (url.startsWith('https://api.iconify.design/collections')) {
      return (
        routes.iconifyCollection ??
        (() =>
          new Response(
            JSON.stringify({
              mdi: {
                name: 'Material Design Icons',
                author: { name: 'Pictogrammers' },
                license: { title: 'Apache 2.0', spdx: 'Apache-2.0', url: 'https://example.test/license' }
              }
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          ))
      )()
    }
    if (url.startsWith('https://api.iconify.design/')) {
      return (routes.iconifySvg ?? (() => new Response('<svg xmlns="http://www.w3.org/2000/svg"></svg>', { status: 200 })))()
    }
    return (routes.imageDownload ?? (() => new Response('no image', { status: 404 })))()
  }
  return { fetch: fn as unknown as FetchLike, calls }
}

const jsonResponse = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const pngResponse = (bytes: Buffer = PNG) => () => new Response(new Uint8Array(bytes), { status: 200 })

function configWith(partial: Partial<ImageConfig['image']> = {}): ImageConfig {
  return { image: { provider: 'auto', siliconflow: {}, sensenova: {}, ...partial } }
}

let work: string
let projectDir: string
let home: string

beforeEach(() => {
  clearAllProbeCache()
  work = mkdtempSync(path.join(tmpdir(), 'deck-img-'))
  projectDir = path.join(work, 'deck')
  mkdirSync(projectDir, { recursive: true })
  home = path.join(work, 'dsh-home')
})

afterEach(() => {
  rmSync(work, { recursive: true, force: true })
})

describe('1. 优先级选择与「第一个就绪即用」', () => {
  it('只配了硅基流动 key、豆包 CLI 未安装 → 走 siliconflow，且请求体/鉴权符合官方文档', async () => {
    const { fetch, calls } = fakeFetch({
      siliconflow: jsonResponse({ images: [{ url: 'https://cdn.example.com/sf-1.png' }], seed: 1 }),
      imageDownload: pngResponse()
    })
    const result = await generateImage(
      { projectDir, prompt: 'a compass rose, flat illustration', saveAs: 'wheel.png', size: '1024x1024' },
      { config: configWith({ siliconflow: { apiKey: 'sk-sf-123456789' } }), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('siliconflow')
    expect(result.path).toBe('media/wheel.png')
    expect(result.width).toBe(48)
    expect(result.height).toBe(32)
    expect(readFileSync(path.join(projectDir, 'media', 'wheel.png')).subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    const post = calls.find((c) => c.url.includes('siliconflow'))
    expect(post?.init?.headers?.Authorization).toBe('Bearer sk-sf-123456789')
    const body = JSON.parse(post?.init?.body ?? '{}')
    expect(body).toMatchObject({ model: 'Kwai-Kolors/Kolors', prompt: 'a compass rose, flat illustration', image_size: '1024x1024', batch_size: 1 })
    expect(calls.some((c) => c.url.includes('sensenova'))).toBe(false)
  })

  it('硅基流动与商汤都配了 key → 只打 siliconflow（第一个就绪即用，不再往下探）', async () => {
    const { fetch, calls } = fakeFetch({
      siliconflow: jsonResponse({ images: [{ url: 'https://cdn.example.com/sf-1.png' }] }),
      imageDownload: pngResponse()
    })
    const result = await generateImage(
      { projectDir, prompt: 'cat', saveAs: 'a.png' },
      { config: configWith({ siliconflow: { apiKey: 'sk-sf-aaaaaaaa' }, sensenova: { apiKey: 'sk-sn-bbbbbbbb' } }), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok && result.provider).toBe('siliconflow')
    expect(calls.filter((c) => c.url.includes('images/generations')).map((c) => new URL(c.url).host)).toEqual(['api.siliconflow.cn'])
  })

  it('豆包 CLI 就绪时优先豆包；提示词里带绝对保存路径，落盘后校验 PNG', async () => {
    const { fetch, calls } = fakeFetch({})
    const result = await generateImage(
      { projectDir, prompt: '一轮中国风轮盘', saveAs: 'doubao.png' },
      { config: configWith({ siliconflow: { apiKey: 'sk-sf-aaaaaaaa' } }), fetch, run: doubaoOkRunner(), platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('doubao-cli')
    expect(result.width).toBe(48)
    expect(result.warnings.some((w) => w.includes('1–3 分钟'))).toBe(true)
    expect(calls.length).toBe(0)
  })

  it('豆包就绪但生成失败 → auto 模式顺延到 siliconflow', async () => {
    const failingGen: CommandRunner = async (argv) => {
      const joined = argv.join(' ')
      if (joined.includes('auth status')) return { ok: true, code: 0, stdout: '登录成功', stderr: '' }
      if (joined.includes('--service-status')) return { ok: true, code: 0, stdout: '已开启', stderr: '' }
      return { ok: false, code: 1, stdout: '', stderr: 'quota exceeded' }
    }
    const { fetch } = fakeFetch({
      siliconflow: jsonResponse({ images: [{ url: 'https://cdn.example.com/sf.png' }] }),
      imageDownload: pngResponse()
    })
    const result = await generateImage(
      { projectDir, prompt: 'x', saveAs: 'b.png' },
      { config: configWith({ siliconflow: { apiKey: 'sk-sf-aaaaaaaa' } }), fetch, run: failingGen, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('siliconflow')
    expect(result.warnings.some((w) => w.includes('doubao-cli 生成失败'))).toBe(true)
  })

  it('只有商汤 key → 走 sensenova，主机是 token.sensenova.cn，请求体带 watermark:false 与 size 规整', async () => {
    const { fetch, calls } = fakeFetch({
      sensenova: jsonResponse({ data: [{ url: 'https://cdn.example.com/sn.png' }] }),
      imageDownload: pngResponse()
    })
    const result = await generateImage(
      { projectDir, prompt: '水墨轮盘', saveAs: 'sn.png', size: '1000x501' },
      { config: configWith({ sensenova: { apiKey: 'sk-sn-12345678' } }), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('sensenova')
    expect(result.warnings.some((w) => w.includes('公测期'))).toBe(true)
    const post = calls.find((c) => c.url.includes('sensenova'))
    expect(post?.url).toBe('https://token.sensenova.cn/v1/images/generations')
    const body = JSON.parse(post?.init?.body ?? '{}')
    expect(body).toMatchObject({ model: 'sensenova-u1.5-lite', n: 1, size: '992x512', output_format: 'png', response_format: 'url', watermark: false })
  })
})

describe('2. 显式 provider 不回退', () => {
  it('provider=sensenova 失败即报错，不落到 siliconflow', async () => {
    const { fetch, calls } = fakeFetch({ siliconflow: jsonResponse({ images: [{ url: 'https://cdn.example.com/x.png' }] }), sensenova: () => new Response('bad request', { status: 400 }) })
    const result = await generateImage(
      { projectDir, prompt: 'x', saveAs: 'c.png', provider: 'sensenova' },
      { config: configWith({ siliconflow: { apiKey: 'sk-sf-aaaaaaaa' }, sensenova: { apiKey: 'sk-sn-bbbbbbbb' } }), fetch, run: doubaoOkRunner(), platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('ImageGenerationFailed')
    expect(result.error.message).toContain('sensenova')
    expect(calls.every((c) => c.url.includes('token.sensenova.cn'))).toBe(true)
  })

  it('provider=siliconflow 但没配 key → ProviderNotReady + needConfig（fallback:null）', async () => {
    const { fetch, calls } = fakeFetch({})
    const result = await generateImage(
      { projectDir, prompt: 'x', provider: 'siliconflow' },
      { config: configWith(), fetch, run: doubaoOkRunner(), platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('ProviderNotReady')
    expect(result.needConfig).toMatchObject({ tried: ['siliconflow'], fallback: null })
    expect(result.needConfig?.missing[0]).toMatchObject({ provider: 'siliconflow', reason: '缺 API Key' })
    expect(calls.length).toBe(0)
  })

  it('未知 provider 抛错', async () => {
    await expect(generateImage({ projectDir, prompt: 'x', provider: 'dalle' }, { config: configWith() })).rejects.toThrow(/未知的 provider/)
  })
})

describe('3. Iconify 不静默进入 auto；显式允许时带许可与降级标记', () => {
  it('auto：无 key、豆包未安装时默认降级到 local-texture，不偷偷降级成图标', async () => {
    const { fetch, calls } = fakeFetch({
      iconifySearch: () => new Response(JSON.stringify({ icons: ['mdi:compass'] }), { status: 200 })
    })
    const result = await generateImage(
      { projectDir, prompt: 'a compass for navigation', saveAs: 'compass.png' },
      { config: configWith(), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('local-texture')
    expect(result.quality).toBe('texture')
    expect(result.degraded).toBe(true)
    expect(calls.some((c) => c.url.includes('iconify.design'))).toBe(false)
  })

  it('allowIconFallback=true 且纹理不可用（尺寸超限）时才走 iconify，返回 quality/degraded/license 与署名提示', async () => {
    const { fetch } = fakeFetch({
      iconifySearch: () => new Response(JSON.stringify({ icons: ['mdi:compass', 'mdi:compass-outline'] }), { status: 200 }),
      iconifySvg: () => new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0"/></svg>', { status: 200 })
    })
    const result = await generateImage(
      { projectDir, prompt: 'a compass for navigation', saveAs: 'compass.png', allowIconFallback: true, size: '4096x4096' },
      { config: configWith(), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('iconify')
    expect(result.path).toBe('media/compass.svg')
    expect(result.quality).toBe('icon')
    expect(result.degraded).toBe(true)
    expect(result.license).toMatchObject({ kind: 'third-party-icon', spdx: 'Apache-2.0', requiresAttribution: true })
    expect(result.warnings.some((w) => w.includes('已降级为图标'))).toBe(true)
    expect(existsSync(path.join(projectDir, 'media', 'compass.svg'))).toBe(true)
  })

  it('显式 provider=iconify 时即使没有英文关键词也可搜索宽泛词', async () => {
    const queries: string[] = []
    const { fetch } = fakeFetch({
      iconifySearch: () => {
        queries.push('hit')
        return new Response(JSON.stringify({ icons: ['mdi:shape'] }), { status: 200 })
      }
    })
    const result = await generateImage(
      { projectDir, prompt: '水墨轮盘', saveAs: 'zh.png', provider: 'iconify' },
      { config: configWith(), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(true)
    expect(queries.length).toBe(1)
  })

  it('图标集许可无法确认时 fail-closed，不保存 SVG', async () => {
    const { fetch } = fakeFetch({
      iconifySearch: () => new Response(JSON.stringify({ icons: ['unknown:compass'] }), { status: 200 }),
      iconifyCollection: () => new Response(JSON.stringify({}), { status: 200 }),
      iconifySvg: () => new Response('<svg xmlns="http://www.w3.org/2000/svg"></svg>', { status: 200 })
    })
    const result = await generateImage(
      { projectDir, prompt: 'compass', saveAs: 'unknown.png', provider: 'iconify' },
      { config: configWith(), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.message).toContain('许可证无法确认')
    expect(existsSync(path.join(projectDir, 'media'))).toBe(false)
  })
})

describe('4. 允许 Iconify 兜底但图标也失败 → AllProvidersFailed，不抛异常', () => {
  it('返回结构化失败 + needConfig + manual 指引', async () => {
    const { fetch } = fakeFetch({
      iconifySearch: () => new Response(JSON.stringify({ icons: [] }), { status: 200 }),
      iconifySvg: () => new Response('nope', { status: 500 })
    })
    const result: GenerateImageResult = await generateImage(
      { projectDir, prompt: 'anything', saveAs: 'x.png', allowIconFallback: true, size: '4096x4096' },
      { config: configWith(), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('AllProvidersFailed')
    expect(result.needConfig?.tried).toEqual(['doubao-cli', 'siliconflow', 'sensenova', 'local-texture'])
    expect(result.needConfig?.fallback).toBe('iconify')
    expect(result.needConfig?.missing.map((m) => m.provider)).toEqual(['doubao-cli', 'siliconflow', 'sensenova'])
    expect(result.manual).toContain('media/')
    expect(result.warnings.some((w) => w.includes('iconify 兜底也失败'))).toBe(true)
  })
})

describe('5. configure 写入后状态变化，且不回显 key', () => {
  it('writeProviderKey 落盘；describeConfig 只露前 4 位；整个结果串里没有完整 key', () => {
    const key = 'sk-super-secret-value-123456'
    const cfg = writeProviderKey('siliconflow', key, { DSH_HOME: home })
    expect(cfg.image.siliconflow.apiKey).toBe(key)
    const reloaded = loadImageConfig({ DSH_HOME: home })
    expect(reloaded.image.siliconflow.apiKey).toBe(key)
    expect(reloaded.image.sensenova.apiKey).toBeUndefined()
    expect(describeConfig(reloaded).providers.siliconflow).toEqual({ ready: true, apiKey: 'sk-s***' })
    expect(describeConfig(reloaded).providers.sensenova).toEqual({ ready: false, apiKey: null })
    expect(JSON.stringify(describeConfig(reloaded))).not.toContain(key)
    expect(maskKey('short')).toBe('***')
    expect(maskKey(undefined)).toBeNull()
  })

  it('写入只改目标渠道，不冲掉另一个渠道的 key', () => {
    writeProviderKey('siliconflow', 'sk-sf-11111111', { DSH_HOME: home })
    const cfg = writeProviderKey('sensenova', 'sk-sn-22222222', { DSH_HOME: home })
    expect(cfg.image.siliconflow.apiKey).toBe('sk-sf-11111111')
    expect(cfg.image.sensenova.apiKey).toBe('sk-sn-22222222')
  })

  it('明显非法的 key 被拒绝，且不落盘', () => {
    expect(validateApiKey('siliconflow', 'sk short').valid).toBe(false)
    expect(validateApiKey('siliconflow', 'Bearer sk-12345678').valid).toBe(false)
    expect(() => writeProviderKey('siliconflow', 'short', { DSH_HOME: home })).toThrow(/长度/)
    expect(existsSync(configFile({ DSH_HOME: home }))).toBe(false)
  })
})

describe('6. 豆包 CLI 输出解析', () => {
  it('实测同款 JSON：取 result.content 绝对路径', () => {
    const stdout = JSON.stringify({
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: { type: 'text', content: 'D:\\Projects\\demo\\media\\wheel-01.png' },
      tool_calls: [{ name: 'Bash', input: { command: '...' } }]
    })
    const parsed = parseDoubaoOutput(stdout)
    expect(parsed.ok).toBe(true)
    expect(extractAbsolutePath(parsed.content)).toBe('D:\\Projects\\demo\\media\\wheel-01.png')
  })

  it('JSON 前混了日志行也能解析；POSIX 路径也能提', () => {
    const stdout = 'starting...\n' + JSON.stringify({ is_error: false, result: { content: 'saved to /home/u/deck/media/a.png' } })
    const parsed = parseDoubaoOutput(stdout)
    expect(parsed.ok).toBe(true)
    expect(extractAbsolutePath(parsed.content)).toBe('/home/u/deck/media/a.png')
  })

  it('is_error=true 或非 JSON → ok:false', () => {
    expect(parseDoubaoOutput(JSON.stringify({ is_error: true, result: { content: 'quota exceeded' } })).ok).toBe(false)
    expect(parseDoubaoOutput('plain text without json').ok).toBe(false)
  })

  it('CLI 报告成功但文件 0 字节 → 报错', async () => {
    const emptyRunner = doubaoOkRunner(Buffer.alloc(0))
    const result = await generateImage(
      { projectDir, prompt: 'x', saveAs: 'zero.png', provider: 'doubao-cli' },
      { config: configWith(), run: emptyRunner, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.message).toMatch(/空|0 字节/)
  })

  it('CLI 报告成功但落盘不是 PNG → 报错', async () => {
    const badRunner = doubaoOkRunner(Buffer.from('this is not a png file at all'))
    const result = await generateImage(
      { projectDir, prompt: 'x', saveAs: 'bad.png', provider: 'doubao-cli' },
      { config: configWith(), run: badRunner, platform: 'win32', arch: 'x64' }
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.message).toContain('PNG')
  })
})

describe('7. PNG 校验', () => {
  it('合法 PNG 头读出宽高', () => {
    expect(inspectPng(minimalPng(48, 32))).toEqual({ bytes: 33, width: 48, height: 32 })
  })
  it('非法头 / 零字节 / 非 IHDR 拒绝', () => {
    expect(inspectPng(new Uint8Array(0))).toBeNull()
    const bad = minimalPng(10, 10)
    bad[1] = 0x00
    expect(inspectPng(bad)).toBeNull()
    const notIhdr = minimalPng(10, 10)
    notIhdr.write('XXXX', 12, 'ascii')
    expect(inspectPng(notIhdr)).toBeNull()
  })
})

describe('8. 配置文件读写', () => {
  it('缺文件 → 默认配置', () => {
    expect(loadImageConfig({ DSH_HOME: home })).toEqual(defaultImageConfig())
  })
  it('损坏文件不崩 → 默认配置', () => {
    mkdirSync(path.dirname(configFile({ DSH_HOME: home })), { recursive: true })
    writeFileSync(configFile({ DSH_HOME: home }), '{ not json', 'utf8')
    expect(loadImageConfig({ DSH_HOME: home })).toEqual(defaultImageConfig())
  })
  it('结构不符（image 不是对象）→ 默认配置', () => {
    mkdirSync(path.dirname(configFile({ DSH_HOME: home })), { recursive: true })
    writeFileSync(configFile({ DSH_HOME: home }), JSON.stringify({ image: 'oops' }), 'utf8')
    expect(loadImageConfig({ DSH_HOME: home })).toEqual(defaultImageConfig())
  })
  it('原子写：写后无 .tmp 残留，文件内容可回读', () => {
    writeProviderKey('sensenova', 'sk-abcdefgh', { DSH_HOME: home })
    const file = configFile({ DSH_HOME: home })
    expect(existsSync(file)).toBe(true)
    expect(existsSync(file + '.tmp')).toBe(false)
    expect(JSON.parse(readFileSync(file, 'utf8')).image.sensenova.apiKey).toBe('sk-abcdefgh')
  })
})

describe('9. 提示词模板与参数规整', () => {
  it('豆包提示词包含绝对保存路径、原提示词与尺寸', () => {
    const text = buildDoubaoPrompt('a red compass', 'D:\\proj\\deck\\media\\a.png', '1024x1024')
    expect(text).toContain('D:\\proj\\deck\\media\\a.png')
    expect(text).toContain('a red compass')
    expect(text).toContain('1024x1024')
    expect(text).toContain('PNG')
  })
  it('saveAs 安全校验与默认值', () => {
    expect(normalizeSaveAs(undefined, 1700000000000)).toBe('img-1700000000000.png')
    expect(normalizeSaveAs('wheel', 1)).toBe('wheel.png')
    expect(normalizeSaveAs('../evil.png', 1)).toBeNull()
    expect(normalizeSaveAs('a/b.png', 1)).toBeNull()
    expect(normalizeSaveAs('a b.png', 1)).toBeNull()
  })
  it('size 规整', () => {
    expect(normalizeSize(undefined)).toBe('1024x1024')
    expect(normalizeSize('768X1024')).toBe('768x1024')
    expect(normalizeSize('big')).toBeNull()
  })
  it('商汤尺寸规整：32 的倍数、512–4096、比例 ≤3:1', () => {
    expect(normalizeSensenovaSize('1024x1024')).toBe('1024x1024')
    expect(normalizeSensenovaSize('100x100')).toBe('512x512')
    expect(normalizeSensenovaSize('4096x512')).toBe('1536x512')
    expect(normalizeSensenovaSize('5000x5000')).toBe('4096x4096')
    expect(normalizeSensenovaSize('abc')).toBeNull()
  })
  it('硅基流动返回兼容 images 与 data 两种键', () => {
    expect(pickSiliconflowImage({ images: [{ url: 'u1' }] })).toEqual({ url: 'u1' })
    expect(pickSiliconflowImage({ data: [{ url: 'u2' }] })).toEqual({ url: 'u2' })
    expect(pickSiliconflowImage({})).toEqual({})
  })
  it('Iconify 关键词与文件名', () => {
    expect(extractIconKeywords('a compass for navigation')).toBe('compass navigation')
    expect(iconQueries('水彩风格')).toEqual(['shape', 'circle'])
    expect(svgFileName('compass.png')).toBe('compass.svg')
  })
})

describe('10. 文件发布安全与豆包探测副作用', () => {
  it('同名文件默认自动改名，不覆盖用户素材；overwrite=true 才替换', () => {
    mkdirSync(path.join(projectDir, 'media'), { recursive: true })
    const first = publishImageFile({ projectDir, saveAs: 'a.png', data: PNG, provider: 'siliconflow' })
    expect(first.path).toBe('media/a.png')

    const second = publishImageFile({ projectDir, saveAs: 'a.png', data: PNG, provider: 'sensenova' })
    expect(second.path).toBe('media/a-2.png')
    expect(readFileSync(path.join(projectDir, 'media', 'a.png'))).toEqual(PNG)

    const replacement = minimalPng(12, 10)
    const overwritten = publishImageFile({ projectDir, saveAs: 'a.png', data: replacement, provider: 'siliconflow', overwrite: true })
    expect(overwritten.path).toBe('media/a.png')
    expect(readFileSync(path.join(projectDir, 'media', 'a.png'))).toEqual(replacement)
  })

  it('非法内容不发布，且不留下临时文件或目标文件', () => {
    expect(() =>
      publishImageFile({ projectDir, saveAs: 'broken.png', data: Buffer.from('not image'), provider: 'siliconflow' })
    ).toThrow(/受支持的图片/)
    const mediaDir = path.join(projectDir, 'media')
    expect(existsSync(path.join(mediaDir, 'broken.png'))).toBe(false)
    if (existsSync(mediaDir)) {
      expect(readdirSync(mediaDir).some((name) => name.includes('.tmp-'))).toBe(false)
    }
  })

  it('豆包已登录但服务未开启时只报告 service_stopped，不自动执行 service-start', async () => {
    const commands: string[] = []
    const runner: CommandRunner = async (argv) => {
      const joined = argv.join(' ')
      commands.push(joined)
      if (joined.includes('auth status')) return { ok: true, code: 0, stdout: '登录成功', stderr: '' }
      if (joined.includes('--service-status')) return { ok: false, code: 1, stdout: '后台服务未开启', stderr: '' }
      return { ok: true, code: 0, stdout: '', stderr: '' }
    }
    const probe = await probeDoubaoCli({ run: runner, platform: 'win32', arch: 'x64' })
    expect(probe.ready).toBe(false)
    expect(probe.code).toBe('service_stopped')
    expect(commands.some((c) => c.includes('--service-start'))).toBe(false)
  })
})

describe('配置默认渠道（config.image.provider）', () => {
  it('config.image.provider=iconify 时 auto 直接走图标兜底', async () => {
    const { fetch } = fakeFetch({ iconifySearch: () => new Response(JSON.stringify({ icons: ['mdi:compass'] }), { status: 200 }) })
    const deps: GenerateDeps = { config: configWith({ provider: 'iconify' }), fetch, run: notInstalled, platform: 'win32', arch: 'x64' }
    const result = await generateImage({ projectDir, prompt: 'compass', saveAs: 'cfg.png' }, deps)
    expect(result.ok && result.provider).toBe('iconify')
  })
})