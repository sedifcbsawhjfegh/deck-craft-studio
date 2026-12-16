/**
 * 配图生成渠道的全局配置（API Key 等）。
 *
 * 形态：`$DSH_HOME/deck-craft-studio/config.json`（与工作台的 state.json 同级）
 *   { "image": { "provider": "auto",
 *                "siliconflow": { "apiKey": "sk-..." },
 *                "sensenova":   { "apiKey": "sk-..." } } }
 *
 * 设计要点（与 plugin/host/state-store.mjs 同一套纪律）：
 *   - 原子写（tmp + rename）：崩溃不会留半截 JSON。
 *   - 缺文件 / 损坏 / 权限问题一律按默认配置起步，不炸工具。
 *   - 不写进 state.json：state.json 按会话存意图，配置是全局的，生命周期不同。
 *   - apiKey 明文落本地文件；工具返回、日志、错误信息里一律不回显完整 key（只给前 4 位 + ***）。
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

/** 需要 API Key 的生成渠道（也是 configure 允许的 provider）。 */
export const KEYED_PROVIDERS = ['siliconflow', 'sensenova'] as const
export type KeyedProvider = (typeof KEYED_PROVIDERS)[number]

export interface ImageConfig {
  image: {
    provider: 'auto' | 'doubao-cli' | KeyedProvider | 'iconify'
    siliconflow: { apiKey?: string }
    sensenova: { apiKey?: string }
  }
}

function configDir(env: NodeJS.ProcessEnv): string {
  const base = env.DSH_HOME || path.join(homedir(), '.dsh')
  return path.join(base, 'deck-craft-studio')
}

export function configFile(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(configDir(env), 'config.json')
}

export function defaultImageConfig(): ImageConfig {
  return { image: { provider: 'auto', siliconflow: {}, sensenova: {} } }
}

function normalize(raw: unknown): ImageConfig {
  const cfg = defaultImageConfig()
  const image = (raw as { image?: unknown } | null | undefined)?.image
  if (!image || typeof image !== 'object') return cfg
  const img = image as Record<string, unknown>
  const provider = img.provider
  if (provider === 'auto' || provider === 'doubao-cli' || provider === 'iconify' || provider === 'siliconflow' || provider === 'sensenova') {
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

/** 读配置；缺文件 / 损坏 / 结构不符一律返回默认配置。 */
export function loadImageConfig(env: NodeJS.ProcessEnv = process.env): ImageConfig {
  try {
    return normalize(JSON.parse(readFileSync(configFile(env), 'utf8')))
  } catch {
    return defaultImageConfig()
  }
}

/** 原子落盘；失败抛给调用方。 */
export function saveImageConfig(config: ImageConfig, env: NodeJS.ProcessEnv = process.env): void {
  mkdirSync(configDir(env), { recursive: true })
  const file = configFile(env)
  const tmp = file + '.tmp'
  writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8')
  renameSync(tmp, file)
}

/**
 * 写入某渠道的 API Key（只接受需要 key 的两个渠道），返回更新后的配置。
 * 其他字段保持盘上原值。
 */
export function writeProviderKey(provider: KeyedProvider, apiKey: string, env: NodeJS.ProcessEnv = process.env): ImageConfig {
  const config = loadImageConfig(env)
  config.image[provider] = { apiKey: apiKey.trim() }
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