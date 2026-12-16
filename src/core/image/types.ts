/**
 * 配图生成渠道的公共类型。
 */

/** 生成型渠道（真正出图的）。 */
export type GenerationProvider = 'doubao-cli' | 'siliconflow' | 'sensenova'
/** 全部渠道（含图标兜底）。 */
export type ImageProvider = GenerationProvider | 'iconify'

export const GENERATION_PROVIDERS: readonly GenerationProvider[] = ['doubao-cli', 'siliconflow', 'sensenova']
export const ALL_PROVIDERS: readonly ImageProvider[] = [...GENERATION_PROVIDERS, 'iconify']

/** auto 模式的固定优先级。 */
export const AUTO_ORDER: readonly GenerationProvider[] = ['doubao-cli', 'siliconflow', 'sensenova']

/** fetch 的最小形状（方便测试注入）。 */
export type FetchLike = (input: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean
  status: number
  json(): Promise<unknown>
  text(): Promise<string>
  arrayBuffer(): Promise<ArrayBuffer>
}>

/** 单渠道就绪探测结果。 */
export interface ProviderProbe {
  provider: ImageProvider
  ready: boolean
  /** 不就绪时的短原因（例：缺 API Key / CLI 未安装 / CLI 未登录）。 */
  reason?: string
  /** 不就绪时用户可照做的修复步骤。 */
  fix?: string
}

/** 一次成功落盘的产物。 */
export interface GeneratedFile {
  provider: ImageProvider
  /** 相对工程根，如 media/img-xxx.png（Iconify 是 .svg）。 */
  path: string
  absolutePath: string
  bytes: number
  width: number | null
  height: number | null
  warnings: string[]
}

/** 就绪探测里的缺失项（needConfig 用）。 */
export interface MissingProvider {
  provider: ImageProvider
  reason: string
  fix: string
}

export function isImageProvider(value: unknown): value is ImageProvider {
  return typeof value === 'string' && (ALL_PROVIDERS as readonly string[]).includes(value)
}

export function isGenerationProvider(value: unknown): value is GenerationProvider {
  return typeof value === 'string' && (GENERATION_PROVIDERS as readonly string[]).includes(value)
}