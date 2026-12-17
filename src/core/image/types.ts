/**
 * 配图生成渠道的公共类型。
 */

/** 生成型渠道（真正出图的）。 */
export type GenerationProvider = 'doubao-cli' | 'siliconflow' | 'sensenova'
/** 全部渠道（含图标兜底；本地纹理在后续阶段加入）。 */
export type ImageProvider = GenerationProvider | 'iconify'

export const GENERATION_PROVIDERS: readonly GenerationProvider[] = ['doubao-cli', 'siliconflow', 'sensenova']
export const ALL_PROVIDERS: readonly ImageProvider[] = [...GENERATION_PROVIDERS, 'iconify']

/** auto 模式的固定优先级。 */
export const AUTO_ORDER: readonly GenerationProvider[] = ['doubao-cli', 'siliconflow', 'sensenova']

/** 产物的实际内容等级；调用方不能把 icon/texture 当成 AI 生成插画。 */
export type ImageQuality = 'generated' | 'texture' | 'icon'

/** 第三方素材许可与署名信息。未知许可必须显式标 unknown，不能默认自由商用。 */
export interface ImageLicenseInfo {
  kind: 'ai-generated' | 'third-party-icon' | 'plugin-generated'
  /** 素材/服务名称。 */
  name: string
  /** SPDX 或许可证标题；AI 服务条款或无法识别时为 null。 */
  spdx: string | null
  /** 许可证或服务条款地址。 */
  url: string | null
  /** 作者/权利方。 */
  author: string | null
  /** 来源渠道或图标集。 */
  source: string
  /**
   * 是否需要署名/保留许可声明。
   * true/false 为已确认；null 表示当前元数据不足以判断，需要用户自行核对。
   */
  requiresAttribution: boolean | null
  note: string
}

/** fetch 的最小形状（方便测试注入）。 */
export type FetchLike = (input: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean
  status: number
  json(): Promise<unknown>
  text(): Promise<string>
  arrayBuffer(): Promise<ArrayBuffer>
}>

/** 探测状态码：工具/模型据此给出稳定引导，而不是只匹配中文文案。 */
export type ProviderStatusCode =
  | 'ready'
  | 'not_installed'
  | 'not_logged_in'
  | 'service_stopped'
  | 'unsupported_platform'
  | 'invalid_key'
  | 'missing_key'
  | 'unavailable'

/** 单渠道就绪探测结果。 */
export interface ProviderProbe {
  provider: ImageProvider
  ready: boolean
  code?: ProviderStatusCode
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
  quality: ImageQuality
  /** 相对“按提示词生成插画”是否降级；icon 必须为 true。 */
  degraded: boolean
  license: ImageLicenseInfo
  warnings: string[]
}

/** 就绪探测里的缺失项（needConfig 用）。 */
export interface MissingProvider {
  provider: ImageProvider
  code?: ProviderStatusCode
  reason: string
  fix: string
}

export function isImageProvider(value: unknown): value is ImageProvider {
  return typeof value === 'string' && (ALL_PROVIDERS as readonly string[]).includes(value)
}

export function isGenerationProvider(value: unknown): value is GenerationProvider {
  return typeof value === 'string' && (GENERATION_PROVIDERS as readonly string[]).includes(value)
}
