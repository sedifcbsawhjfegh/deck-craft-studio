import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { configFile, defaultImageConfig, IMAGE_CONFIG_SCHEMA_VERSION, loadImageConfig, migrateImageConfig, writeProviderKey } from '../src/core/image/config.js'
import { errorClassOf, imageDebugLogFile, isImageDebugEnabled, writeImageDebugLog } from '../src/core/image/debug-log.js'
import { assessDoubaoVersion, DOUBAO_UPDATE_FIX, minimalPng, probeDoubaoCliDetailed } from '../src/core/image/doubao-cli.js'
import { runDoctor } from '../src/core/image/doctor.js'
import { generateImage } from '../src/core/image/generate.js'
import { configureProvider } from '../src/core/image/key-verify.js'
import { ProbeCache } from '../src/core/image/probe-cache.js'
import type { CommandRunner } from '../src/core/image/run.js'
import { runSetupOperation } from '../src/core/image/run-operations.js'
import type { FetchLike } from '../src/core/image/types.js'

let work: string
let projectDir: string
let home: string
let appdata: string

beforeEach(() => {
  work = mkdtempSync(path.join(tmpdir(), 'deck-p3-'))
  projectDir = path.join(work, 'deck')
  home = path.join(work, 'dsh-home')
  appdata = path.join(work, 'appdata')
  mkdirSync(projectDir, { recursive: true })
  mkdirSync(appdata, { recursive: true })
})

afterEach(() => {
  rmSync(work, { recursive: true, force: true })
})

function runnerWithVersion(versionOutput: string, loggedIn = true): CommandRunner {
  return async (argv) => {
    const joined = argv.join(' ')
    if (joined.includes('auth status')) return { ok: loggedIn, code: loggedIn ? 0 : 1, stdout: loggedIn ? '登录成功' : '未登录', stderr: '' }
    if (joined.includes('--version')) return { ok: true, code: 0, stdout: versionOutput, stderr: '' }
    if (joined.includes('--service-status')) return { ok: true, code: 0, stdout: '后台服务已开启', stderr: '' }
    const pIndex = argv.indexOf('-p')
    const prompt = pIndex >= 0 ? argv[pIndex + 1] ?? '' : ''
    const target = /保存到 (.+?)（PNG/.exec(prompt)?.[1] ?? ''
    if (target) {
      writeFileSync(target, minimalPng(32, 24))
      return { ok: true, code: 0, stdout: JSON.stringify({ is_error: false, result: { content: target } }), stderr: '' }
    }
    return { ok: false, code: 1, stdout: '', stderr: '' }
  }
}

describe('P3 豆包 CLI 版本兼容提示', () => {
  it('已知范围 2.0.0–2.38.4 无提示；范围外与未知版本给 warning 但不判死', () => {
    expect(assessDoubaoVersion('2.38.4')).toEqual({ status: 'verified', warning: null })
    expect(assessDoubaoVersion('2.0.0')).toEqual({ status: 'verified', warning: null })
    const newer = assessDoubaoVersion('2.39.0')
    expect(newer.status).toBe('newer_untested')
    expect(newer.warning).toContain('高于已实测版本 2.38.4')
    expect(newer.warning).toContain('仍会尝试使用')
    const major = assessDoubaoVersion('3.0.0')
    expect(major.status).toBe('newer_untested')
    expect(major.warning).toContain('行为兼容性未验证')
    const older = assessDoubaoVersion('1.9.0')
    expect(older.status).toBe('older_untested')
    expect(older.warning).toContain(DOUBAO_UPDATE_FIX)
    const unknown = assessDoubaoVersion(null)
    expect(unknown.status).toBe('unknown')
    expect(unknown.warning).toContain('仍会尝试使用')
    const garbage = assessDoubaoVersion('not-a-version')
    expect(garbage.status).toBe('unknown')
    expect(garbage.warning).toContain(DOUBAO_UPDATE_FIX)
  })

  it('探测：2.38.4 就绪无警告；高于范围或读取失败就绪且带 warning，不阻断 ready', async () => {
    const ok = await probeDoubaoCliDetailed({ run: runnerWithVersion('doubao 2.38.4'), env: { APPDATA: appdata }, platform: 'win32', arch: 'x64' })
    expect(ok.probe.ready).toBe(true)
    expect(ok.probe.warnings ?? []).toEqual([])
    expect(ok.details.version).toBe('2.38.4')
    expect(ok.details.versionStatus).toBe('verified')

    const newer = await probeDoubaoCliDetailed({ run: runnerWithVersion('doubao 3.1.0'), env: { APPDATA: appdata }, platform: 'win32', arch: 'x64' })
    expect(newer.probe.ready).toBe(true)
    expect(newer.details.versionStatus).toBe('newer_untested')
    expect(newer.probe.warnings?.[0]).toContain('高于已实测版本 2.38.4')

    const unknown = await probeDoubaoCliDetailed({ run: runnerWithVersion(''), env: { APPDATA: appdata }, platform: 'win32', arch: 'x64' })
    expect(unknown.probe.ready).toBe(true)
    expect(unknown.details.versionStatus).toBe('unknown')
    expect(unknown.probe.warnings?.[0]).toContain('无法读取豆包 CLI 版本')

    const stopped = await probeDoubaoCliDetailed({
      run: runnerWithVersion('doubao 3.1.0', false),
      env: { APPDATA: appdata },
      platform: 'win32',
      arch: 'x64'
    })
    expect(stopped.probe.ready).toBe(false)
    expect(stopped.probe.code).toBe('not_logged_in')
    expect(stopped.probe.warnings?.[0]).toContain('高于已实测版本')
  })

  it('doctor 与 setup 保留版本 warning，生图成功时把 warning 带进结果', async () => {
    const env = { DSH_HOME: home, APPDATA: appdata, DECK_CRAFT_IMAGE_DEBUG: '1' }
    const fetchOk: FetchLike = async () => new Response(JSON.stringify({ mdi: { license: { spdx: 'Apache-2.0' } } }), { status: 200 })
    const doctor = await runDoctor(projectDir, {
      env,
      platform: 'win32',
      arch: 'x64',
      run: runnerWithVersion('doubao 3.1.0'),
      fetch: fetchOk,
      offline: true,
      cache: new ProbeCache()
    })
    const check = doctor.checks.find((c) => c.id === 'doubao-cli')!
    expect(check.ok).toBe(true)
    expect(check.detail).toContain('版本提示')
    expect(check.detail).toContain('3.1.0')

    const generated = await generateImage(
      { projectDir, prompt: '一张轮盘底图', provider: 'doubao-cli', saveAs: 'p3.png' },
      { env, platform: 'win32', arch: 'x64', run: runnerWithVersion('doubao 3.1.0'), cache: new ProbeCache() }
    )
    expect(generated.ok).toBe(true)
    if (!generated.ok) return
    expect(generated.provider).toBe('doubao-cli')
    expect(generated.warnings.some((w) => w.includes('高于已实测版本 2.38.4'))).toBe(true)
    expect(generated.warnings.some((w) => w.includes('1–3 分钟'))).toBe(true)
  })
})

describe('P3 配置 schemaVersion 与迁移', () => {
  it('默认配置带当前 schemaVersion；旧版无版本配置可读并补齐默认值', () => {
    expect(defaultImageConfig().schemaVersion).toBe(IMAGE_CONFIG_SCHEMA_VERSION)
    const file = configFile({ DSH_HOME: home })
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify({ image: { provider: 'siliconflow', siliconflow: { apiKey: '  sk-legacy-12345678  ' } } }), 'utf8')
    const loaded = loadImageConfig({ DSH_HOME: home })
    expect(loaded.schemaVersion).toBe(1)
    expect(loaded.image.provider).toBe('siliconflow')
    expect(loaded.image.siliconflow.apiKey).toBe('sk-legacy-12345678')
    expect(loaded.image.sensenova).toEqual({})
    const migration = migrateImageConfig({ image: { provider: 'auto' } })
    expect(migration).toMatchObject({ fromVersion: 0, migrated: true })
    expect(migration.config.schemaVersion).toBe(1)
  })

  it('写入时统一落 schemaVersion 1；未来版本/非法版本不炸，损坏按默认', () => {
    writeProviderKey('siliconflow', 'sk-persist-12345678', { DSH_HOME: home })
    const raw = JSON.parse(readFileSync(configFile({ DSH_HOME: home }), 'utf8')) as Record<string, unknown>
    expect(raw.schemaVersion).toBe(1)
    expect((raw.image as Record<string, unknown>).siliconflow).toEqual({ apiKey: 'sk-persist-12345678' })
    const future = migrateImageConfig({ schemaVersion: 99, image: { provider: 'sensenova', sensenova: { apiKey: 'sk-future-12345678' } } })
    expect(future.fromVersion).toBe(99)
    expect(future.config.schemaVersion).toBe(1)
    expect(future.config.image.provider).toBe('sensenova')
    expect(future.config.image.sensenova.apiKey).toBe('sk-future-12345678')
    const badVersion = migrateImageConfig({ schemaVersion: 'oops', image: { provider: 'local-texture' } })
    expect(badVersion.fromVersion).toBe(0)
    expect(badVersion.config.schemaVersion).toBe(1)

    writeFileSync(configFile({ DSH_HOME: home }), '{broken', 'utf8')
    expect(loadImageConfig({ DSH_HOME: home })).toEqual(defaultImageConfig())
  })
})

describe('P3 opt-in 调试日志', () => {
  it('默认关闭不写文件；环境开关只认显式 1/true/yes/on', () => {
    const env = { DSH_HOME: home }
    expect(isImageDebugEnabled(env)).toBe(false)
    expect(isImageDebugEnabled({ DECK_CRAFT_IMAGE_DEBUG: '0' })).toBe(false)
    expect(isImageDebugEnabled({ DECK_CRAFT_IMAGE_DEBUG: '1' })).toBe(true)
    expect(isImageDebugEnabled({ DECK_CRAFT_IMAGE_DEBUG: 'TRUE' })).toBe(true)
    writeImageDebugLog({ stage: 'generate', ok: true, status: 'ok', durationMs: 1 }, env)
    expect(existsSync(imageDebugLogFile(env))).toBe(false)
  })

  it('开启后记录阶段/状态/耗时/平台，绝不包含提示词、完整 key 或签名参数', async () => {
    const secretPrompt = 'TOP-SECRET-PROMPT-不应该进日志'
    const secretKey = 'sk-very-secret-key-1234567890'
    const env = { DSH_HOME: home, DECK_CRAFT_IMAGE_DEBUG: '1' }
    writeImageDebugLog(
      { stage: 'test', ok: false, status: 'failed', detail: `Authorization: Bearer ${secretKey} https://example.test/a?token=tok123&signature=sig456`, durationMs: 12 },
      env
    )
    const generated = await generateImage(
      { projectDir, prompt: secretPrompt, provider: 'local-texture', saveAs: 'debug.png' },
      { env, platform: 'win32', arch: 'x64' }
    )
    expect(generated.ok).toBe(true)
    const fetchOk: FetchLike = async () => new Response('{}', { status: 200 })
    const configured = await configureProvider('siliconflow', secretKey, { env, fetch: fetchOk, timeoutMs: 1000 })
    expect(configured.verified).toBe(true)
    const run = await runSetupOperation('check_doubao_login', {
      env: { ...env, APPDATA: appdata },
      platform: 'win32',
      arch: 'x64',
      run: runnerWithVersion('doubao 2.38.4'),
      cache: new ProbeCache()
    })
    expect(run.ok).toBe(true)
    await runDoctor(projectDir, {
      env: { ...env, APPDATA: appdata },
      platform: 'win32',
      arch: 'x64',
      run: runnerWithVersion('doubao 2.38.4'),
      offline: true,
      cache: new ProbeCache(),
      config: { schemaVersion: 1, image: { provider: 'auto', siliconflow: { apiKey: secretKey }, sensenova: {} } }
    })

    const file = imageDebugLogFile(env)
    expect(existsSync(file)).toBe(true)
    const text = readFileSync(file, 'utf8')
    const lines = text.trim().split(/\r?\n/).map((l) => JSON.parse(l) as Record<string, unknown>)
    expect(lines.some((l) => l.stage === 'generate' && l.provider === 'local-texture' && l.ok === true && l.status === 'ok')).toBe(true)
    expect(lines.some((l) => l.stage === 'configure' && l.provider === 'siliconflow' && l.status === 'verified')).toBe(true)
    expect(lines.some((l) => l.stage === 'key.verify' && l.provider === 'siliconflow' && l.status === 'verified')).toBe(true)
    expect(lines.some((l) => l.stage === 'run' && l.operation === 'check_doubao_login' && l.status === 'ok')).toBe(true)
    expect(lines.some((l) => l.stage === 'doctor' && l.ok === true)).toBe(true)
    expect(lines.some((l) => l.stage === 'test' && typeof l.detail === 'string' && l.detail.includes('Bearer ***') && l.detail.includes('token=***') && l.detail.includes('signature=***'))).toBe(true)
    for (const l of lines) {
      expect(typeof l.platform).toBe('string')
      expect(l.stage).toBeTruthy()
    }
    expect(text).not.toContain(secretPrompt)
    expect(text).not.toContain(secretKey)
    expect(text).not.toContain('tok123')
    expect(text).not.toContain('sig456')
    expect(text).not.toContain('TOP-SECRET-PROMPT')
  })

  it('错误分类只记录错误类型，不记录可能带敏感信息的 message', () => {
    expect(errorClassOf(new TypeError('Bearer sk-leak-1234567890'))).toBe('TypeError')
    expect(errorClassOf('oops')).toBe('StringError')
  })
})