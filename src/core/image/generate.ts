/**
 * 配图生成的渠道编排（纯逻辑，网络/子进程全部可注入）。
 *
 * P0 行为：
 *   - auto 只在生成型渠道间选择：doubao-cli → siliconflow → sensenova。
 *   - Iconify 是需要明确选择的第三方图标渠道；只有显式 provider=iconify 或 allowIconFallback=true 才使用。
 *   - 从不抛业务异常给模型：渠道失败返回结构化 { ok:false, error, needConfig?, manual? }。
 *   - 产物带 quality/degraded/license，降级不能被包装成普通 AI 生成图。
 */
import { randomUUID } from 'node:crypto'
import { KEYED_PROVIDERS, loadImageConfig, maskKey, type ImageConfig } from './config.js'
import { errorClassOf, writeImageDebugLog } from './debug-log.js'
import { generateWithDoubao } from './doubao-cli.js'
import { generateWithLocalTexture } from './local-texture.js'
import { defaultProbeCache, type ProbeCache } from './probe-cache.js'
import { cachedDoubaoProbe } from './probe-service.js'
import { generateWithIconify, ICONIFY_FAILED_REASON, ICONIFY_FIX } from './iconify.js'
import { generateWithSensenova, SENSENOVA_FIX } from './sensenova.js'
import { generateWithSiliconflow, SILICONFLOW_FIX } from './siliconflow.js'
import { stepsForDoubao, stepsForKeyed, stepsForIconify, missingFromProbe } from './setup.js'
import type { SetupStep } from './types.js'
import type { CommandRunner } from './run.js'
import {
  AUTO_ORDER,
  ALL_PROVIDERS,
  isImageProvider,
  type FetchLike,
  type GeneratedFile,
  type GenerationProvider,
  type ImageLicenseInfo,
  type ImageProvider,
  type ImageQuality,
  type MissingProvider,
  type ProviderProbe,
  type ProviderStatusCode
} from './types.js'

export const MANUAL_HINT =
  '请手动把图片放到工程 media/ 目录后，用 ppt_edit 的 image 元素（src: media/xxx.png）或形状 fill: { type: "image", src } 引用。' +
  '若只需要可署名的小图标，可显式指定 provider: "iconify"；图标不是按提示词生成的插画。'
export const DOUBAO_SLOW_WARNING = '豆包 CLI 生图约需 1–3 分钟，工具会等它完成'

export const DEFAULT_SIZE = '1024x1024'

export interface GenerateImageRequest {
  /** 工程绝对路径。 */
  projectDir: string
  prompt: string
  saveAs?: string
  size?: string
  /** auto（缺省）或具体渠道名。 */
  provider?: string
  /** 覆盖同名素材；缺省 false，自动分配 -2/-3 文件名。 */
  overwrite?: boolean
  /** auto 模式是否允许降级到 Iconify；缺省 false。 */
  allowIconFallback?: boolean
  /** local-texture 风格（gradient/geometric/grain/ink）；缺省按提示词选择。 */
  textureStyle?: string
}

export interface GenerateDeps {
  env?: NodeJS.ProcessEnv
  platform?: string
  arch?: string
  fetch?: FetchLike
  run?: CommandRunner
  config?: ImageConfig
  now?: () => number
  cache?: ProbeCache
}

export interface NeedConfigPayload {
  tried: string[]
  missing: MissingProvider[]
  fallback: 'iconify' | null
}

export type GenerateImageResult =
  | {
      ok: true
      provider: ImageProvider
      path: string
      absolutePath: string
      bytes: number
      width: number | null
      height: number | null
      quality: ImageQuality
      degraded: boolean
      license: ImageLicenseInfo
      warnings: string[]
    }
  | {
      ok: false
      error: { code: string; message: string }
      needConfig?: NeedConfigPayload
      manual?: string
      warnings: string[]
    }

/** media/ 下的安全文件名；非法字符/路径穿越返回 null。 */
export function normalizeSaveAs(value: string | undefined, fallbackStamp: number): string | null {
  const raw = typeof value === 'string' && value.trim() !== '' ? value.trim() : `img-${fallbackStamp}.png`
  if (raw.length > 80) return null
  if (/[\\/:*?"<>|\s\u0000-\u001f]/.test(raw)) return null
  if (raw.includes('..') || raw === '.' || raw.startsWith('.')) return null
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(raw) ? raw : `${raw}.png`
}

/** 尺寸形如 1024x1024；不合法返回 null。 */
export function normalizeSize(value: string | undefined): string | null {
  if (value === undefined || value === null || value === '') return DEFAULT_SIZE
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return /^\d{2,4}x\d{2,4}$/i.test(trimmed) ? trimmed.toLowerCase() : null
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/** 探测三家 AI 生成渠道的就绪状态（不联网的渠道只看配置；豆包 CLI 走只读探测 + 短缓存）。 */
export async function probeGenerationProviders(config: ImageConfig, deps: GenerateDeps = {}): Promise<Record<GenerationProvider, ProviderProbe>> {
  const doubao = (await cachedDoubaoProbe({ run: deps.run, env: deps.env, platform: deps.platform, arch: deps.arch, cache: deps.cache ?? defaultProbeCache })).probe
  const keyed = (provider: 'siliconflow' | 'sensenova', fix: string): ProviderProbe => {
    const apiKey = config.image[provider]?.apiKey
    return typeof apiKey === 'string' && apiKey.trim() !== ''
      ? { provider, ready: true, code: 'ready' }
      : { provider, ready: false, code: 'missing_key', reason: '缺 API Key', fix }
  }
  return {
    'doubao-cli': doubao,
    siliconflow: keyed('siliconflow', SILICONFLOW_FIX),
    sensenova: keyed('sensenova', SENSENOVA_FIX)
  }
}

/** auto 模式选第一个就绪的 AI 生成渠道；都没就绪返回 null。 */
export function chooseAutoProvider(probes: Record<GenerationProvider, ProviderProbe>): GenerationProvider | null {
  for (const provider of AUTO_ORDER) {
    if (provider === 'local-texture' || provider === 'iconify') continue
    if (probes[provider as GenerationProvider]?.ready) return provider as GenerationProvider
  }
  return null
}

function stepsForProvider(provider: ImageProvider, code: ProviderStatusCode | undefined): SetupStep[] {
  if (provider === 'doubao-cli') return stepsForDoubao(code)
  if (provider === 'siliconflow' || provider === 'sensenova') return stepsForKeyed(provider)
  if (provider === 'iconify') return stepsForIconify()
  return []
}

function missingOf(probes: Partial<Record<ImageProvider, ProviderProbe>>, tried: readonly ImageProvider[]): MissingProvider[] {
  const out: MissingProvider[] = []
  for (const provider of tried) {
    const probe = probes[provider]
    if (probe && !probe.ready) {
      out.push(missingFromProbe(probe, stepsForProvider(provider, probe.code)))
    }
  }
  return out
}

interface RunOptions {
  prompt: string
  projectDir: string
  saveAs: string
  size: string
  overwrite: boolean
  textureStyle?: string
  config: ImageConfig
  deps: GenerateDeps
}

async function runProvider(provider: ImageProvider, opts: RunOptions): Promise<GeneratedFile> {
  const { prompt, projectDir, saveAs, size, overwrite, textureStyle, config, deps } = opts
  if (provider === 'doubao-cli') {
    const file = await generateWithDoubao({
      prompt,
      projectDir,
      saveAs,
      size,
      overwrite,
      run: deps.run,
      env: deps.env,
      platform: deps.platform
    })
    return { ...file, warnings: [...file.warnings, DOUBAO_SLOW_WARNING] }
  }
  if (provider === 'siliconflow') {
    const apiKey = config.image.siliconflow.apiKey ?? ''
    return generateWithSiliconflow({ apiKey, prompt, size, projectDir, saveAs, overwrite, fetch: deps.fetch })
  }
  if (provider === 'sensenova') {
    const apiKey = config.image.sensenova.apiKey ?? ''
    return generateWithSensenova({ apiKey, prompt, size, projectDir, saveAs, overwrite, fetch: deps.fetch })
  }
  if (provider === 'local-texture') {
    return generateWithLocalTexture({ prompt, projectDir, saveAs, size, overwrite, style: textureStyle })
  }
  return generateWithIconify({ prompt, projectDir, saveAs, overwrite, fetch: deps.fetch })
}

function toSuccess(file: GeneratedFile, warnings: string[]): GenerateImageResult {
  return {
    ok: true,
    provider: file.provider,
    path: file.path,
    absolutePath: file.absolutePath,
    bytes: file.bytes,
    width: file.width,
    height: file.height,
    quality: file.quality,
    degraded: file.degraded,
    license: file.license,
    warnings: [...new Set([...warnings, ...file.warnings])]
  }
}

function invalidProvider(provider: ImageProvider, probe: ProviderProbe | undefined): GenerateImageResult {
  return {
    ok: false,
    error: { code: 'ProviderNotReady', message: `${provider} 未就绪：${probe?.reason ?? '原因未知'}` },
    needConfig: {
      tried: [provider],
      missing: [{ provider, code: probe?.code, reason: probe?.reason ?? '未就绪', fix: probe?.fix ?? '', steps: stepsForProvider(provider, probe?.code) }],
      fallback: null
    },
    warnings: []
  }
}

/**
 * 生成一张配图。请求参数非法时抛 Error（由工具层转 InvalidArgument）；渠道失败不抛，返回结构化失败。
 */
export async function generateImage(req: GenerateImageRequest, deps: GenerateDeps = {}): Promise<GenerateImageResult> {
  const startedAt = Date.now()
  const env = deps.env ?? process.env
  try {
    const result = await generateImageImpl(req, deps)
    writeImageDebugLog(
      {
        stage: 'generate',
        provider: result.ok ? result.provider : undefined,
        quality: result.ok ? result.quality : undefined,
        ok: result.ok,
        status: result.ok ? 'ok' : result.error.code,
        durationMs: Date.now() - startedAt
      },
      env
    )
    return result
  } catch (err) {
    writeImageDebugLog(
      { stage: 'generate', ok: false, status: 'exception', errorClass: errorClassOf(err), durationMs: Date.now() - startedAt },
      env
    )
    throw err
  }
}

async function generateImageImpl(req: GenerateImageRequest, deps: GenerateDeps = {}): Promise<GenerateImageResult> {
  const prompt = typeof req.prompt === 'string' ? req.prompt.trim() : ''
  if (prompt === '') throw new Error('prompt 必须是非空字符串')
  const stamp = (deps.now ?? Date.now)()
  const normalized = normalizeSaveAs(req.saveAs, stamp)
  if (normalized === null) throw new Error('saveAs 只能是 media/ 下的简单文件名（不含路径分隔符 / .. / 特殊字符，≤80 字符）')
  const finalSaveAs =
    typeof req.saveAs === 'string' && req.saveAs.trim() !== ''
      ? normalized
      : `img-${stamp}-${randomUUID().slice(0, 8)}.png`
  const size = normalizeSize(req.size)
  if (size === null) throw new Error('size 必须形如 1024x1024')
  const overwrite = req.overwrite === true
  const allowIconFallback = req.allowIconFallback === true
  const providerArg = req.provider === undefined || req.provider === '' ? 'auto' : req.provider
  if (providerArg !== 'auto' && !isImageProvider(providerArg)) {
    throw new Error(`未知的 provider：${String(providerArg)}（可选 auto / ${ALL_PROVIDERS.join(' / ')}）`)
  }
  const config = deps.config ?? loadImageConfig(deps.env)
  // 兜底一重：config.image.provider 也可指定默认渠道（缺省 auto）。显式 iconify 属于用户明确选择。
  const effective = providerArg === 'auto' && config.image.provider !== 'auto' ? config.image.provider : providerArg
  const base: RunOptions = { prompt, projectDir: req.projectDir, saveAs: finalSaveAs, size, overwrite, textureStyle: req.textureStyle, config, deps }

  if (effective !== 'auto') {
    const provider = effective as ImageProvider
    if (provider === 'iconify') {
      try {
        return toSuccess(await runProvider('iconify', base), [])
      } catch (err) {
        return {
          ok: false,
          error: { code: 'ImageGenerationFailed', message: `iconify 图标获取失败：${errorMessage(err)}（${ICONIFY_FAILED_REASON}；${ICONIFY_FIX}）` },
          warnings: []
        }
      }
    }
    if (provider === 'local-texture') {
      try {
        return toSuccess(await runProvider('local-texture', base), [])
      } catch (err) {
        return { ok: false, error: { code: 'ImageGenerationFailed', message: `local-texture 生成失败：${errorMessage(err)}` }, warnings: [] }
      }
    }
    const probes = await probeGenerationProviders(config, deps)
    const probe = probes[provider as GenerationProvider]
    if (!probe.ready) return invalidProvider(provider, probe)
    try {
      const providerWarnings = provider === 'doubao-cli' ? probe.warnings ?? [] : []
      return toSuccess(await runProvider(provider, base), providerWarnings)
    } catch (err) {
      return { ok: false, error: { code: 'ImageGenerationFailed', message: `${provider} 生成失败：${errorMessage(err)}` }, warnings: [] }
    }
  }

  // auto：先按优先级尝试就绪的 AI 渠道，执行失败顺延；随后本地纹理兜底；
  // Iconify 必须被显式允许，避免静默降档成图标。
  const warnings: string[] = []
  const probes = await probeGenerationProviders(config, deps)
  const ready = AUTO_ORDER.filter((provider): provider is GenerationProvider => provider !== 'local-texture' && provider !== 'iconify' && Boolean(probes[provider as GenerationProvider]?.ready))
  for (const provider of ready) {
    const attemptStarted = Date.now()
    try {
      const providerWarnings = provider === 'doubao-cli' ? probes['doubao-cli']?.warnings ?? [] : []
      return toSuccess(await runProvider(provider, base), [...warnings, ...providerWarnings])
    } catch (err) {
      warnings.push(`${provider} 生成失败：${errorMessage(err)}`)
      writeImageDebugLog(
        { stage: 'generate.attempt', provider, ok: false, status: 'failed', errorClass: errorClassOf(err), durationMs: Date.now() - attemptStarted },
        deps.env ?? process.env
      )
    }
  }

  // 本地纹理：离线、确定性、无副作用；仍明确标记 degraded + texture。
  try {
    return toSuccess(await runProvider('local-texture', base), warnings)
  } catch (err) {
    warnings.push(`local-texture 兜底也失败：${errorMessage(err)}`)
  }

  if (allowIconFallback) {
    try {
      return toSuccess(await runProvider('iconify', base), warnings)
    } catch (err) {
      warnings.push(`iconify 兜底也失败：${errorMessage(err)}`)
    }
  }

  const tried = [...AUTO_ORDER]
  const fallback: 'iconify' | null = allowIconFallback ? 'iconify' : null
  return {
    ok: false,
    error: {
      code: 'AllProvidersFailed',
      message:
        ready.length === 0
          ? allowIconFallback
            ? '所有生成渠道都未就绪（豆包 CLI / 硅基流动 / 商汤）或失败，本地纹理底图也失败，Iconify 图标兜底也不可用'
            : '所有生成渠道都未就绪（豆包 CLI / 硅基流动 / 商汤）或失败，本地纹理底图也失败；未显式允许 Iconify 图标降级'
          : allowIconFallback
            ? '已就绪的生成渠道全部失败，本地纹理底图也失败，Iconify 图标兜底也不可用'
            : '已就绪的生成渠道全部失败，本地纹理底图也失败；未显式允许 Iconify 图标降级'
    },
    needConfig: { tried, missing: missingOf(probes, tried), fallback },
    manual: MANUAL_HINT,
    warnings
  }
}

/** 配置写入后给模型/用户看的各渠道就绪状态（不含任何完整 key）。 */
export function describeConfig(config: ImageConfig): { provider: string; providers: Record<string, { ready: boolean; apiKey: string | null }> } {
  const providers: Record<string, { ready: boolean; apiKey: string | null }> = {}
  for (const provider of KEYED_PROVIDERS) {
    const key = config.image[provider]?.apiKey
    providers[provider] = { ready: typeof key === 'string' && key.trim() !== '', apiKey: maskKey(key) }
  }
  return { provider: config.image.provider, providers }
}

