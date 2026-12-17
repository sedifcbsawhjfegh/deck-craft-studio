import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runDoctor } from '../src/core/image/doctor.js'
import { generateImage } from '../src/core/image/generate.js'
import { encodePngRgb, generateWithLocalTexture, parseTextureSize, renderTexturePixels, TEXTURE_STYLES } from '../src/core/image/local-texture.js'
import { inspectPng } from '../src/core/image/png.js'
import { ProbeCache } from '../src/core/image/probe-cache.js'
import { cachedDoubaoProbe } from '../src/core/image/probe-service.js'
import type { CommandRunner } from '../src/core/image/run.js'
import type { FetchLike } from '../src/core/image/types.js'

let work: string
let projectDir: string
let home: string

beforeEach(() => {
  work = mkdtempSync(path.join(tmpdir(), 'deck-p1-'))
  projectDir = path.join(work, 'deck')
  mkdirSync(projectDir, { recursive: true })
  home = path.join(work, 'dsh-home')
})

afterEach(() => {
  rmSync(work, { recursive: true, force: true })
})

const notInstalled: CommandRunner = async () => ({ ok: false, code: null, stdout: '', stderr: '', error: 'spawn doubao ENOENT' })

describe('P1 local-texture', () => {
  it('离线生成确定性 PNG：同输入同字节、尺寸/许可/降级字段正确', async () => {
    const a = await generateWithLocalTexture({ prompt: '青绿山水底纹', projectDir, saveAs: 'a.png', size: '128x96', style: 'gradient' })
    const b = await generateWithLocalTexture({ prompt: '青绿山水底纹', projectDir, saveAs: 'b.png', size: '128x96', style: 'gradient' })
    const bufA = readFileSync(a.absolutePath)
    const bufB = readFileSync(b.absolutePath)
    expect(bufA.equals(bufB)).toBe(true)
    expect(inspectPng(new Uint8Array(bufA))).toMatchObject({ width: 128, height: 96 })
    expect(a.provider).toBe('local-texture')
    expect(a.quality).toBe('texture')
    expect(a.degraded).toBe(true)
    expect(a.license).toMatchObject({ kind: 'plugin-generated', source: 'local-texture', requiresAttribution: false })
    expect(a.warnings.join('')).toContain('非 AI 插画')
  })

  it('四种风格的 PNG 都合法，且不同输入会产生不同字节', () => {
    for (const style of TEXTURE_STYLES) {
      const pixels = renderTexturePixels('轮盘底纹', 64, 64, style)
      const png = encodePngRgb(pixels, 64, 64)
      expect(inspectPng(new Uint8Array(png))).toMatchObject({ width: 64, height: 64 })
    }
    const p1 = encodePngRgb(renderTexturePixels('a', 64, 64, 'ink'), 64, 64)
    const p2 = encodePngRgb(renderTexturePixels('b', 64, 64, 'ink'), 64, 64)
    expect(p1.equals(p2)).toBe(false)
  })

  it('尺寸上限：超过 2048 或总像素过大被拒绝', async () => {
    expect(parseTextureSize('2048x2048')).not.toBeNull()
    expect(parseTextureSize('4096x4096')).toBeNull()
    expect(parseTextureSize('100x100000')).toBeNull()
    await expect(generateWithLocalTexture({ prompt: 'x', projectDir, saveAs: 'big.png', size: '4096x4096' })).rejects.toThrow(/尺寸超出限制/)
  })
})

describe('P1 auto 降级到 local-texture', () => {
  it('三家 AI 都不可用 → 自动落地纹理 PNG，并带降级 warning', async () => {
    const fetch: FetchLike = async () => new Response('{}', { status: 500 })
    const result = await generateImage(
      { projectDir, prompt: '水墨底纹', saveAs: 'bg.png', size: '128x128' },
      { config: { image: { provider: 'auto', siliconflow: {}, sensenova: {} } }, run: notInstalled, fetch, platform: 'win32', arch: 'x64', cache: new ProbeCache() }
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('local-texture')
    expect(result.quality).toBe('texture')
    expect(result.degraded).toBe(true)
    expect(result.warnings.some((w) => w.includes('非 AI 插画'))).toBe(true)
  })

  it('AI 就绪但执行失败 → 记录 warning 后降级到纹理', async () => {
    const fetch: FetchLike = async (url) => {
      if (url.includes('siliconflow')) return new Response('bad gateway', { status: 502 })
      return new Response('{}', { status: 500 })
    }
    const result = await generateImage(
      { projectDir, prompt: '柔和渐变背景', saveAs: 'bg.png', size: '64x64' },
      { config: { image: { provider: 'auto', siliconflow: { apiKey: 'sk-test-12345678' }, sensenova: {} } }, run: notInstalled, fetch, platform: 'win32', arch: 'x64', cache: new ProbeCache() }
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.provider).toBe('local-texture')
    expect(result.warnings.some((w) => w.includes('siliconflow 生成失败'))).toBe(true)
  })

  it('显式 provider=siliconflow 失败时不回退到纹理', async () => {
    const fetch: FetchLike = async () => new Response('bad gateway', { status: 502 })
    const result = await generateImage(
      { projectDir, prompt: '背景', saveAs: 'bg.png', provider: 'siliconflow' },
      { config: { image: { provider: 'auto', siliconflow: { apiKey: 'sk-test-12345678' }, sensenova: {} } }, run: notInstalled, fetch, platform: 'win32', arch: 'x64', cache: new ProbeCache() }
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.message).toContain('siliconflow 生成失败')
  })
})

describe('P1 doctor 只读体检', () => {
  it('无副作用、字段齐全、推荐动作明确、key 不泄漏', async () => {
    const commands: string[] = []
    const runner: CommandRunner = async (argv) => {
      commands.push(argv.join(' '))
      if (argv.includes('--version') && argv[0] === 'node') return { ok: true, code: 0, stdout: '10.9.0\n', stderr: '' }
      if (argv.includes('--version')) return { ok: true, code: 0, stdout: '10.9.0\n', stderr: '' }
      return { ok: false, code: null, stdout: '', stderr: '', error: 'spawn doubao ENOENT' }
    }
    const fetch: FetchLike = async () => new Response(JSON.stringify({ mdi: { license: { spdx: 'Apache-2.0' } } }), { status: 200 })
    const config = { image: { provider: 'auto' as const, siliconflow: { apiKey: 'sk-very-secret-key-123456' }, sensenova: {} } }
    const fetchAuth: FetchLike = async (url) => {
      if (url.includes('api.siliconflow.cn')) return new Response('unauthorized', { status: 401 })
      return fetch(url)
    }
    const report = await runDoctor(projectDir, { env: { DSH_HOME: home }, platform: 'win32', arch: 'x64', run: runner, fetch: fetchAuth, config, cache: new ProbeCache() })
    expect(report.action).toBe('doctor')
    expect(report.checks.map((c) => c.id)).toEqual(['runtime', 'filesystem', 'npm', 'doubao-cli', 'siliconflow', 'sensenova', 'iconify', 'local-texture'])
    expect(report.checks.find((c) => c.id === 'doubao-cli')?.status).toBe('not_installed')
    expect(report.checks.find((c) => c.id === 'siliconflow')?.status).toBe('invalid_key')
    expect(report.checks.find((c) => c.id === 'sensenova')?.status).toBe('missing_key')
    expect(report.checks.find((c) => c.id === 'iconify')?.ok).toBe(true)
    expect(report.checks.find((c) => c.id === 'local-texture')?.ok).toBe(true)
    expect(report.recommendedAction).toContain('setup')
    expect(JSON.stringify(report)).not.toContain('sk-very-secret-key-123456')
    expect(commands.some((c) => c.includes('--service-start'))).toBe(false)
  })

  it('单家网络超时/异常不拖垮报告', async () => {
    const runner: CommandRunner = async () => ({ ok: true, code: 0, stdout: '10.0.0', stderr: '' })
    const fetch: FetchLike = async (url) => {
      if (url.includes('iconify')) throw new Error('timeout while fetching')
      if (url.includes('siliconflow')) throw new Error('timeout while fetching')
      return new Response('{}', { status: 500 })
    }
    const config = { image: { provider: 'auto' as const, siliconflow: { apiKey: 'sk-test-12345678' }, sensenova: {} } }
    const report = await runDoctor(projectDir, { env: { DSH_HOME: home }, platform: 'win32', arch: 'x64', run: runner, fetch, config, cache: new ProbeCache() })
    expect(report.checks.length).toBe(8)
    expect(report.checks.find((c) => c.id === 'siliconflow')?.status).toBe('timeout')
    expect(report.checks.find((c) => c.id === 'iconify')?.status).toBe('timeout')
    expect(report.ok).toBe(true)
  })
})

describe('P1 探活缓存', () => {
  it('TTL 内命中、并发去重、过期重探、clear 后立即重探', async () => {
    let now = 1_000_000
    const cache = new ProbeCache(60_000, () => now)
    let authCalls = 0
    const runner: CommandRunner = async (argv) => {
      const joined = argv.join(' ')
      if (joined.includes('auth status')) {
        authCalls += 1
        await new Promise((r) => setTimeout(r, 10))
        return { ok: true, code: 0, stdout: '登录成功', stderr: '' }
      }
      if (joined.includes('--version')) return { ok: true, code: 0, stdout: '1.2.3', stderr: '' }
      if (joined.includes('--service-status')) return { ok: true, code: 0, stdout: '后台服务已开启', stderr: '' }
      return { ok: false, code: 1, stdout: '', stderr: '' }
    }
    const opts = { run: runner, env: { APPDATA: path.join(work, 'none') }, platform: 'win32', arch: 'x64', cache }
    const results = await Promise.all([cachedDoubaoProbe(opts), cachedDoubaoProbe(opts), cachedDoubaoProbe(opts)])
    expect(results.every((r) => r.probe.ready)).toBe(true)
    expect(authCalls).toBe(1)
    await cachedDoubaoProbe(opts)
    expect(authCalls).toBe(1)
    now += 60_001
    await cachedDoubaoProbe(opts)
    expect(authCalls).toBe(2)
    cache.clear('doubao:')
    await cachedDoubaoProbe(opts)
    expect(authCalls).toBe(3)
  })
})