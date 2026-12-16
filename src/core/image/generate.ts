/**
 * 配图生成的渠道编排（纯逻辑，网络/子进程全部可注入）。
 *
 * auto 优先级：doubao-cli → siliconflow → sensenova → iconify（兜底，SVG 图标）。
 * 规则：
 *   - 生成型渠道按优先级探测，第一个就绪的执行；执行失败在 auto 模式下顺延到下一个就绪渠道，最后退 Iconify。
 *   - 显式指定 provider 时不回退，失败即报错。
 *   - 从不抛异常给模型：失败返回结构化 { ok:false, error, needConfig?, manual? }，模型还能继续排版。
 */
import { KEYED_PROVIDERS, loadImageConfig, maskKey, type ImageConfig } from './config.js'
import { generateWithDoubao, probeDoubaoCli } from './doubao-cli.js'
import { generateWithIconify, ICONIFY_FAILED_REASON, ICONIFY_FIX } from './iconify.js'
import { generateWithSensenova, SENSENOVA_FIX } from './sensenova.js'
import { generateWithSiliconflow, SILICONFLOW_FIX } from './siliconflow.js'
import type { CommandRunner } from './run.js'
import { AUTO_ORDER, ALL_PROVIDERS, isImageProvider, type FetchLike, type GeneratedFile, type GenerationProvider, type ImageProvider, type MissingProvider, type ProviderProbe } from './types.js'

export const MANUAL_HINT = '请手动把图片放到工程 media/ 目录后，用 ppt_edit 的 image 元素（src: media/xxx.png）或形状 fill: { type: "image", src } 引用'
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
}

export interface GenerateDeps {
  env?: NodeJS.ProcessEnv
  platform?: string
  arch?: string
  fetch?: FetchLike
  run?: CommandRunner
  config?: ImageConfig
  now?: () => number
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
  return /\.(png|jpe?g|webp|svg)$/i.test(raw) ? raw : `${raw}.png`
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

/** 探测三个生成渠道的就绪状态（不联网的渠道只看配置；豆包 CLI 会跑本地命令）。 */
export async function probeGenerationProviders(config: ImageConfig, deps: GenerateDeps = {}): Promise<Record<GenerationProvider, ProviderProbe>> {
  const doubao = await probeDoubaoCli({ run: deps.run, env: deps.env, platform: deps.platform, arch: deps.arch })
  const keyed = (provider: 'siliconflow' | 'sensenova', fix: string): ProviderProbe => {
    const apiKey = config.image[provider]?.apiKey
    return typeof apiKey === 'string' && apiKey.trim() !== ''
      ? { provider, ready: true }
      : { provider, ready: false, reason: '缺 API Key', fix }
  }
  return {
    'doubao-cli': doubao,
    siliconflow: keyed('siliconflow', SILICONFLOW_FIX),
    sensenova: keyed('sensenova', SENSENOVA_FIX)
  }
}

/** auto 模式选第一个就绪的生成渠道；都没就绪返回 null（由调用方退 Iconify）。 */
export function chooseAutoProvider(probes: Record<GenerationProvider, ProviderProbe>): GenerationProvider | null {
  for (const provider of AUTO_ORDER) {
    if (probes[provider]?.ready) return provider
  }
  return null
}

function missingOf(probes: Partial<Record<ImageProvider, ProviderProbe>>, tried: readonly ImageProvider[]): MissingProvider[] {
  const out: MissingProvider[] = []
  for (const provider of tried) {
    const probe = probes[provider]
    if (probe && !probe.ready) out.push({ provider, reason: probe.reason ?? '未就绪', fix: probe.fix ?? '' })
  }
  return out
}

async function runProvider(
  provider: ImageProvider,
  opts: { prompt: string; projectDir: string; saveAs: string; size: string; config: ImageConfig; deps: GenerateDeps }
): Promise<GeneratedFile> {
  const { prompt, projectDir, saveAs, size, config, deps } = opts
  if (provider === 'doubao-cli') {
    const file = await generateWithDoubao({
      prompt,
      projectDir,
      saveAs,
      size,
      run: deps.run,
      env: deps.env,
      platform: deps.platform
    })
    return { ...file, warnings: [...file.warnings, DOUBAO_SLOW_WARNING] }
  }
  if (provider === 'siliconflow') {
    const apiKey = config.image.siliconflow.apiKey ?? ''
    return generateWithSiliconflow({ apiKey, prompt, size, projectDir, saveAs, fetch: deps.fetch })
  }
  if (provider === 'sensenova') {
    const apiKey = config.image.sensenova.apiKey ?? ''
    return generateWithSensenova({ apiKey, prompt, size, projectDir, saveAs, fetch: deps.fetch })
  }
  return generateWithIconify({ prompt, projectDir, saveAs, fetch: deps.fetch })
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
    warnings: [...new Set([...warnings, ...file.warnings])]
  }
}

/**
 * 生成一张配图。请求参数非法时抛 Error（由工具层转 InvalidArgument）；渠道失败不抛，返回结构化失败。
 */
export async function generateImage(req: GenerateImageRequest, deps: GenerateDeps = {}): Promise<GenerateImageResult> {
  const prompt = typeof req.prompt === 'string' ? req.prompt.trim() : ''
  if (prompt === '') throw new Error('prompt 必须是非空字符串')
  const saveAs = normalizeSaveAs(req.saveAs, (deps.now ?? Date.now)())
  if (saveAs === null) throw new Error('saveAs 只能是 media/ 下的简单文件名（不含路径分隔符 / .. / 特殊字符，≤80 字符）')
  const size = normalizeSize(req.size)
  if (size === null) throw new Error('size 必须形如 1024x1024')
  const providerArg = req.provider === undefined || req.provider === '' ? 'auto' : req.provider
  if (providerArg !== 'auto' && !isImageProvider(providerArg)) {
    throw new Error(`未知的 provider：${String(providerArg)}（可选 auto / ${ALL_PROVIDERS.join(' / ')}）`)
  }
  const config = deps.config ?? loadImageConfig(deps.env)
  // 兜底一重：config.image.provider 也可指定默认渠道（缺省 auto）
  const effective = providerArg === 'auto' && config.image.provider !== 'auto' ? config.image.provider : providerArg
  const base = { prompt, projectDir: req.projectDir, saveAs, size, config, deps }

  if (effective !== 'auto') {
    const provider = effective as ImageProvider
    if (provider === 'iconify') {
      try {
        return toSuccess(await runProvider('iconify', base), [])
      } catch (err) {
        return {
          ok: false,
          error: { code: 'ImageGenerationFailed', message: `iconify 图标兜底失败：${errorMessage(err)}（${ICONIFY_FAILED_REASON}；${ICONIFY_FIX}）` },
          warnings: []
        }
      }
    }
    const probes = await probeGenerationProviders(config, deps)
    const probe = probes[provider]
    if (!probe.ready) {
      return {
        ok: false,
        error: { code: 'ProviderNotReady', message: `${provider} 未就绪：${probe.reason ?? '原因未知'}` },
        needConfig: { tried: [provider], missing: missingOf(probes, [provider]), fallback: null },
        warnings: []
      }
    }
    try {
      return toSuccess(await runProvider(provider, base), [])
    } catch (err) {
      return { ok: false, error: { code: 'ImageGenerationFailed', message: `${provider} 生成失败：${errorMessage(err)}` }, warnings: [] }
    }
  }

  // auto：按优先级挑第一个就绪的生成渠道；执行失败顺延；全不行退 Iconify
  const warnings: string[] = []
  const probes = await probeGenerationProviders(config, deps)
  const ready = AUTO_ORDER.filter((provider) => probes[provider].ready)
  for (const provider of ready) {
    try {
      return toSuccess(await runProvider(provider, base), warnings)
    } catch (err) {
      warnings.push(`${provider} 生成失败：${errorMessage(err)}`)
    }
  }
  try {
    return toSuccess(await runProvider('iconify', base), warnings)
  } catch (err) {
    warnings.push(`iconify 兜底也失败：${errorMessage(err)}`)
    const tried = [...AUTO_ORDER]
    return {
      ok: false,
      error: {
        code: 'AllProvidersFailed',
        message: ready.length === 0 ? '所有生成渠道都未就绪（豆包 CLI / 硅基流动 / 商汤），Iconify 图标兜底也不可用' : '已就绪的生成渠道全部失败，Iconify 图标兜底也不可用'
      },
      needConfig: { tried, missing: missingOf(probes, tried), fallback: 'iconify' },
      manual: MANUAL_HINT,
      warnings
    }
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