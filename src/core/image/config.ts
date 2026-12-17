/**
 * 配图生成渠道的全局配置（API Key 等）。
 *
 * 形态：`$DSH_HOME/deck-craft-studio/config.json`（与工作台的 state.json 同级）
 *   { "schemaVersion": 1,
 *     "image": { "provider": "auto",
 *                "siliconflow": { "apiKey": "sk-..." },
 *                "sensenova":   { "apiKey": "sk-..." } } }
 * 旧版无 schemaVersion 的配置按版本 0 读取并补齐默认值，下次写入时升级为当前版本。
 *
 * 设计要点（与 plugin/host/state-store.mjs 同一套纪律）：
 *   - 原子写（tmp + rename）：崩溃不会留半截 JSON。
 *   - 缺文件 / 损坏 / 权限问题一律按默认配置起步，不炸工具。
 *   - 不写进 state.json：state.json 按会话存意图，配置是全局的，生命周期不同。
 *   - apiKey 明文落本地文件；工具返回、日志、错误信息里一律不回显完整 key（只给前 4 位 + ***）。
 */
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

/** 需要 API Key 的生成渠道（也是 configure 允许的 provider）。 */
export const KEYED_PROVIDERS = ['siliconflow', 'sensenova'] as const
export type KeyedProvider = (typeof KEYED_PROVIDERS)[number]

/** 当前配置结构版本；旧版无该字段视为版本 0，读取时自动迁移。 */
export const IMAGE_CONFIG_SCHEMA_VERSION = 1

export interface ImageConfig {
  /** 写入时统一为 IMAGE_CONFIG_SCHEMA_VERSION；可选以兼容旧代码构造的配置对象。 */
  schemaVersion?: number
  image: {
    provider: 'auto' | 'doubao-cli' | KeyedProvider | 'local-texture' | 'iconify'
    siliconflow: { apiKey?: string }
    sensenova: { apiKey?: string }
  }
}

export interface ImageConfigMigration {
  config: ImageConfig
  fromVersion: number
  migrated: boolean
}

export function configDir(env: NodeJS.ProcessEnv): string {
  const base = env.DSH_HOME || path.join(homedir(), '.dsh')
  return path.join(base, 'deck-craft-studio')
}

export function configFile(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(configDir(env), 'config.json')
}

export function defaultImageConfig(): ImageConfig {
  return { schemaVersion: IMAGE_CONFIG_SCHEMA_VERSION, image: { provider: 'auto', siliconflow: {}, sensenova: {} } }
}

function readRawVersion(raw: unknown): number {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 0
  const version = (raw as Record<string, unknown>).schemaVersion
  return typeof version === 'number' && Number.isInteger(version) && version >= 0 ? version : 0
}

function normalize(raw: unknown): ImageConfig {
  const cfg = defaultImageConfig()
  const image = (raw as { image?: unknown } | null | undefined)?.image
  if (!image || typeof image !== 'object') return cfg
  const img = image as Record<string, unknown>
  const provider = img.provider
  if (provider === 'auto' || provider === 'doubao-cli' || provider === 'iconify' || provider === 'siliconflow' || provider === 'sensenova' || provider === 'local-texture') {
    cfg.image.provider = provider
  }
  for (const key of KEYED_PROVIDERS) {
    const slot = img[key]
    if (slot && typeof slot === 'object') {
      const apiKey = (slot as Record<string, unknown>).apiKey
      if (typeof apiKey === 'string' && apiKey.trim() !== '') cfg.image[key] = { apiKey: apiKey.trim() }
    }
  }
  return cfg
}

/**
 * 把任意版本的原始配置迁到当前结构。
 * - 版本 0（无 schemaVersion）→ 1：保留已知字段，补齐 provider 默认值与缺失的渠道槽位。
 * - 更高版本或非法版本：只读取当前认识的字段并补默认值，不因版本差异炸工具。
 * 迁移是纯函数，不写盘；写盘发生在 configure/writeProviderKey。
 */
export function migrateImageConfig(raw: unknown): ImageConfigMigration {
  const fromVersion = readRawVersion(raw)
  const config = normalize(raw)
  return { config, fromVersion, migrated: fromVersion !== IMAGE_CONFIG_SCHEMA_VERSION }
}

/** 读配置；缺文件 / 损坏 / 结构不符一律返回默认配置。 */
export function loadImageConfig(env: NodeJS.ProcessEnv = process.env): ImageConfig {
  try {
    return migrateImageConfig(JSON.parse(readFileSync(configFile(env), 'utf8'))).config
  } catch {
    return defaultImageConfig()
  }
}

/** 原子落盘；失败抛给调用方。非 Windows 尽量把仅当前用户读写权限落到文件上。 */
export function saveImageConfig(config: ImageConfig, env: NodeJS.ProcessEnv = process.env): void {
  mkdirSync(configDir(env), { recursive: true })
  const file = configFile(env)
  const tmp = file + '.tmp'
  // 统一以当前 schema 写出：即使调用方传入旧结构，也会补齐 schemaVersion 与缺失渠道槽位。
  const payload: ImageConfig = {
    schemaVersion: IMAGE_CONFIG_SCHEMA_VERSION,
    image: {
      provider: config.image?.provider ?? 'auto',
      siliconflow: config.image?.siliconflow ?? {},
      sensenova: config.image?.sensenova ?? {}
    }
  }
  writeFileSync(tmp, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
  if (process.platform !== 'win32') {
    try {
      chmodSync(file, 0o600)
    } catch {
      /* 某些文件系统不支持 POSIX 权限位；文件仍在用户目录内。 */
    }
  }
}

/** key 的最小格式校验。不臆造各平台固定长度，只拒绝空白、控制字符和明显粘贴污染。 */
export function validateApiKey(provider: KeyedProvider, apiKey: unknown): { valid: boolean; reason?: string; value?: string } {
  if (typeof apiKey !== 'string') return { valid: false, reason: `${provider} 的 apiKey 必须是字符串` }
  const value = apiKey.trim()
  if (value === '') return { valid: false, reason: `${provider} 的 apiKey 不能为空` }
  if (value.length < 8) return { valid: false, reason: `${provider} 的 apiKey 长度过短，请确认完整复制` }
  if (/\s/.test(value)) return { valid: false, reason: `${provider} 的 apiKey 不能包含空格或换行` }
  if (/[\u0000-\u001f\u007f]/.test(value)) return { valid: false, reason: `${provider} 的 apiKey 包含不可见控制字符` }
  if (/^(bearer|authorization)[:\s]/i.test(value)) {
    return { valid: false, reason: 'apiKey 只填 key 本身，不要带 Bearer 或 Authorization 前缀' }
  }
  return { valid: true, value }
}

/**
 * 写入某渠道的 API Key（只接受需要 key 的两个渠道），返回更新后的配置。
 * 其他字段保持盘上原值。
 */
export function writeProviderKey(provider: KeyedProvider, apiKey: string, env: NodeJS.ProcessEnv = process.env): ImageConfig {
  const checked = validateApiKey(provider, apiKey)
  if (!checked.valid || !checked.value) throw new Error(checked.reason ?? 'API Key 格式不正确')
  const config = loadImageConfig(env)
  config.image[provider] = { apiKey: checked.value }
  saveImageConfig(config, env)
  return config
}

/** 是否是需要 API Key 的渠道（硅基流动 / 商汤）。 */
export function keyedProviderOf(value: unknown): KeyedProvider | null {
  return typeof value === 'string' && (KEYED_PROVIDERS as readonly string[]).includes(value) ? (value as KeyedProvider) : null
}

/** key 脱敏：只露前 4 位；太短的 key 整体打码。 */
export function maskKey(apiKey: string | undefined | null): string | null {
  if (typeof apiKey !== 'string' || apiKey.trim() === '') return null
  const key = apiKey.trim()
  if (key.length <= 8) return '***'
  return `${key.slice(0, 4)}***`
}

/** 防止错误信息/日志里意外带出完整 key。 */
export function redactKey(text: string, apiKey: string | undefined | null): string {
  if (typeof apiKey !== 'string' || apiKey.trim() === '') return text
  return text.split(apiKey.trim()).join(maskKey(apiKey) ?? '***')
}

/**
 * 通用敏感信息脱敏：已知 key、Bearer 头，以及 URL/表单中的 token/signature 等参数。
 * 用于子进程输出、HTTP 错误体和未来的诊断日志。
 */
export function redactSensitive(text: string, knownKeys: Array<string | undefined | null> = []): string {
  if (typeof text !== 'string' || text === '') return text
  let out = text
  for (const key of knownKeys) out = redactKey(out, key)
  out = out
    .replace(/(authorization\s*[:=]\s*bearer\s+)[^\s"'，,;)]+/gi, '$1***')
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password|signature|sig)\s*[=:]\s*)[^\s&"'，,;)]+/gi, '$1***')
    .replace(/([?&](?:api_key|access_token|token|signature|sig|key)=)[^&\s"']+/gi, '$1***')
  return out
}