/**
 * action: doctor —— 只读体检。不安装、不启动服务、不登录、不真生图、不消耗生图额度。
 * 单家探测失败不拖垮整份报告；key 只返回脱敏状态。
 */
import { accessSync, constants, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { configFile, KEYED_PROVIDERS, loadImageConfig, maskKey, validateApiKey, type ImageConfig, type KeyedProvider } from './config.js'
import { writeImageDebugLog } from './debug-log.js'
import { parseTextureSize } from './local-texture.js'
import { defaultProbeCache, type ProbeCache } from './probe-cache.js'
import { cachedDoubaoProbe, cachedIconifyProbe, cachedKeyVerification } from './probe-service.js'
import { runCommand, type CommandRunner } from './run.js'
import { resolveNpmCommand } from './run-operations.js'
import { stepsForDoubao, stepsForKeyed, stepsForIconify } from './setup.js'
import type { FetchLike, ProviderProbe, SetupStep } from './types.js'

export interface DoctorCheck {
  id: string
  ok: boolean
  status: string
  detail: string
  steps?: SetupStep[]
  keyMasked?: string | null
}

export interface DoctorReport {
  ok: true
  action: 'doctor'
  checks: DoctorCheck[]
  recommendedAction: string
  defaultProvider: string
  /** 内部给 setup 复用；不直接泄露额外敏感信息。 */
  probes: Partial<Record<'doubao-cli' | KeyedProvider, ProviderProbe>>
}

export interface DoctorDeps {
  env?: NodeJS.ProcessEnv
  platform?: string
  arch?: string
  nodeVersion?: string
  fetch?: FetchLike
  run?: CommandRunner
  config?: ImageConfig
  cache?: ProbeCache
  now?: () => number
  /** 跳过网络只读验证（测试/极简体检可用）。 */
  offline?: boolean
}

function canWritePath(target: string, isDir: boolean): { ok: boolean; detail: string } {
  let probe = target
  if (!existsSync(probe)) {
    let cur = probe
    for (;;) {
      const parent = dirname(cur)
      if (parent === cur) break
      cur = parent
      if (existsSync(cur)) {
        probe = cur
        break
      }
    }
  }
  try {
    accessSync(probe, constants.W_OK)
    if (probe === target) return { ok: true, detail: isDir ? '目录存在且可写' : '路径可写' }
    return { ok: true, detail: `目标尚不存在，上级目录 ${probe} 可写` }
  } catch {
    return { ok: false, detail: `不可写：${target}` }
  }
}

export async function runDoctor(projectDir: string, deps: DoctorDeps = {}): Promise<DoctorReport> {
  const startedAt = Date.now()
  const env = deps.env ?? process.env
  const platform = deps.platform ?? process.platform
  const arch = deps.arch ?? process.arch
  const nodeVersion = deps.nodeVersion ?? process.versions.node
  const cache = deps.cache ?? defaultProbeCache
  const run = deps.run ?? runCommand
  const config = deps.config ?? loadImageConfig(env)
  const checks: DoctorCheck[] = []
  const probes: DoctorReport['probes'] = {}

  const major = Number(nodeVersion.split('.')[0])
  const runtimeOk = Number.isFinite(major) && major >= 18
  checks.push({
    id: 'runtime',
    ok: runtimeOk,
    status: runtimeOk ? 'ok' : 'unsupported',
    detail: `平台 ${platform}/${arch}，Node ${nodeVersion}${runtimeOk ? '' : '（需要 Node 18 及以上）'}`
  })

  const cfgFile = configFile(env)
  const cfgDir = dirname(cfgFile)
  const cfgWritable = canWritePath(cfgDir, true)
  const mediaDir = join(projectDir, 'media')
  const mediaCheck = existsSync(mediaDir) ? canWritePath(mediaDir, true) : canWritePath(projectDir, true)
  const fsOk = cfgWritable.ok && mediaCheck.ok
  checks.push({
    id: 'filesystem',
    ok: fsOk,
    status: fsOk ? 'ok' : 'not_writable',
    detail: `配置目录（${cfgDir}）：${cfgWritable.detail}；工程 media：${mediaCheck.detail}`
  })

  const npm = resolveNpmCommand(env, platform)
  if (npm === null) {
    checks.push({ id: 'npm', ok: false, status: 'not_found', detail: '未找到本机 npm；安装豆包 CLI 前需先安装 Node.js LTS（含 npm）。' })
  } else {
    const ver = await run([...npm, '--version'], { timeoutMs: 10_000 })
    const version = `${ver.stdout}\n${ver.stderr}`.trim().split(/\r?\n/)[0]
    checks.push({
      id: 'npm',
      ok: ver.ok,
      status: ver.ok ? 'ok' : ver.error && /timeout/i.test(ver.error) ? 'timeout' : 'unavailable',
      detail: ver.ok ? `npm 可用（版本 ${version || '未知'}）` : `npm 已找到但不可用（${ver.error ?? `退出码 ${String(ver.code ?? '?')}`}）`
    })
  }

  let doubaoProbe: ProviderProbe
  try {
    const detailed = await cachedDoubaoProbe({ run, env, platform, arch, cache })
    doubaoProbe = detailed.probe
    probes['doubao-cli'] = doubaoProbe
    const d = detailed.details
    const parts: string[] = []
    if (!d.platformSupported) parts.push('平台不受支持')
    else if (d.installed === false) parts.push('未安装')
    else {
      parts.push(`已安装${d.version ? `（${d.version}）` : ''}`)
      parts.push(d.loggedIn === true ? '已登录' : d.loggedIn === false ? '未登录' : '登录态未确认')
      parts.push(d.serviceOn === true ? '后台服务已开启' : d.serviceOn === false ? '后台服务未开启' : '后台服务状态未确认')
    }
    checks.push({
      id: 'doubao-cli',
      ok: doubaoProbe.ready,
      status: doubaoProbe.code ?? (doubaoProbe.ready ? 'ready' : 'unavailable'),
      detail: `${parts.join('，')}${doubaoProbe.reason ? `；${doubaoProbe.reason}` : ''}${d.versionWarning ? `；版本提示：${d.versionWarning}` : ''}`,
      steps: doubaoProbe.ready ? [] : stepsForDoubao(doubaoProbe.code)
    })
  } catch (err) {
    doubaoProbe = { provider: 'doubao-cli', ready: false, code: 'unavailable', reason: '探测异常' }
    probes['doubao-cli'] = doubaoProbe
    checks.push({
      id: 'doubao-cli',
      ok: false,
      status: 'error',
      detail: `豆包 CLI 探测异常：${err instanceof Error ? err.message : String(err)}`,
      steps: stepsForDoubao('unavailable')
    })
  }

  for (const provider of KEYED_PROVIDERS) {
    const apiKey = config.image[provider]?.apiKey
    const label = provider === 'siliconflow' ? '硅基流动' : '商汤'
    if (typeof apiKey !== 'string' || apiKey.trim() === '') {
      const probe: ProviderProbe = { provider, ready: false, code: 'missing_key', reason: '缺 API Key' }
      probes[provider] = probe
      checks.push({
        id: provider,
        ok: false,
        status: 'missing_key',
        detail: `未配置 ${label} API Key`,
        steps: stepsForKeyed(provider),
        keyMasked: null
      })
      continue
    }
    const checked = validateApiKey(provider, apiKey)
    if (!checked.valid || !checked.value) {
      const probe: ProviderProbe = { provider, ready: false, code: 'invalid_key', reason: 'API Key 格式不正确' }
      probes[provider] = probe
      checks.push({
        id: provider,
        ok: false,
        status: 'invalid_format',
        detail: `${label} API Key 格式不正确：${checked.reason ?? '请重新复制'}`,
        steps: stepsForKeyed(provider),
        keyMasked: maskKey(apiKey)
      })
      continue
    }
    if (deps.offline) {
      const probe: ProviderProbe = { provider, ready: false, code: 'unavailable', reason: '未验证' }
      probes[provider] = probe
      checks.push({
        id: provider,
        ok: false,
        status: 'unverified',
        detail: `${label} API Key 已配置（${maskKey(checked.value)}），已跳过网络验证。`,
        steps: stepsForKeyed(provider),
        keyMasked: maskKey(checked.value)
      })
      continue
    }
    const verification = await cachedKeyVerification(provider, checked.value, { fetch: deps.fetch, timeoutMs: 5000, cache, env })
    const ok = verification.verified || verification.formatOnly
    const probe: ProviderProbe = ok
      ? { provider, ready: true, code: 'ready' }
      : {
          provider,
          ready: false,
          code: verification.status === 'invalid_key' ? 'invalid_key' : 'unavailable',
          reason: verification.detail
        }
    probes[provider] = probe
    checks.push({
      id: provider,
      ok,
      status: verification.status,
      detail: `${label} API Key（${maskKey(checked.value)}）：${verification.detail}${provider === 'sensenova' ? ' 免费额度与政策以官方 Token Plan 页面为准，可能调整。' : ''}`,
      steps: ok ? [] : stepsForKeyed(provider),
      keyMasked: maskKey(checked.value)
    })
  }

  if (deps.offline) {
    checks.push({ id: 'iconify', ok: false, status: 'skipped', detail: '已跳过 Iconify 网络探测。', steps: stepsForIconify() })
  } else {
    const icon = await cachedIconifyProbe({ fetch: deps.fetch, timeoutMs: 5000, cache })
    checks.push({ id: 'iconify', ok: icon.ok, status: icon.status, detail: icon.detail, steps: icon.ok ? [] : stepsForIconify() })
  }

  const textureOk = parseTextureSize('64x64') !== null && mediaCheck.ok
  checks.push({
    id: 'local-texture',
    ok: textureOk,
    status: textureOk ? 'ready' : 'unavailable',
    detail: textureOk ? '本地纹理编码器可执行，工程 media 可写；AI 渠道都不可用时将自动改用纹理底图（会明确标注非 AI 插画）。' : '本地纹理不可用或工程 media 不可写。'
  })

  const aiReady = (['doubao-cli', 'siliconflow', 'sensenova'] as const).filter((p) => probes[p]?.ready)
  const defaultProvider = aiReady[0] ?? 'local-texture'
  let recommendedAction: string
  if (aiReady.length > 0) {
    const first = aiReady[0]
    const firstUnverified = first !== 'doubao-cli' && checks.find((c) => c.id === first)?.status === 'not_checked'
    recommendedAction = firstUnverified
      ? `${first} API Key 已配置但尚未验证；可尝试生图，若鉴权失败请重新 configure 或 doctor`
      : `可直接生图（优先 ${first}）`
  } else if (doubaoProbe.code === 'not_installed' || doubaoProbe.code === 'not_logged_in' || doubaoProbe.code === 'service_stopped') {
    recommendedAction = '当前无就绪 AI 渠道，将使用本地纹理底图；建议先运行 setup 按步骤配置豆包 CLI'
  } else {
    recommendedAction = '当前无就绪 AI 渠道，将使用本地纹理底图；可运行 setup 配置硅基流动/商汤 API Key 或豆包 CLI'
  }

  for (const check of checks) {
    writeImageDebugLog({ stage: 'doctor.check', provider: check.id, ok: check.ok, status: check.status }, env)
  }
  writeImageDebugLog({ stage: 'doctor', ok: true, status: defaultProvider, durationMs: Date.now() - startedAt }, env)
  return { ok: true, action: 'doctor', checks, recommendedAction, defaultProvider, probes }
}

/** 兼容导出：只读判断某路径是否可以写（测试/复用）。 */
export function doctorHomeDefault(): string {
  return homedir()
}