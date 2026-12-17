/**
 * configure 后的 Key 验证（只读、不耗生图额度）。
 *
 * 已核对：硅基流动官方文档提供 GET https://api.siliconflow.cn/v1/models（Bearer 鉴权）。
 * 未确认：商汤 Token Plan 当前没有可核对的只读鉴权/模型列表接口，只做格式校验并保存，
 * 明确返回 verified:false、formatOnly:true，不伪称 key 有效。
 */
import { maskKey, redactSensitive, validateApiKey, writeProviderKey, type ImageConfig, type KeyedProvider } from './config.js'
import { errorClassOf, writeImageDebugLog } from './debug-log.js'
import { defaultProbeCache } from './probe-cache.js'
import type { FetchLike } from './types.js'

export const SILICONFLOW_MODELS_ENDPOINT = 'https://api.siliconflow.cn/v1/models'
export const KEY_VERIFY_TIMEOUT_MS = 15_000

export type KeyVerifyStatus =
  | 'verified'
  | 'invalid_key'
  | 'rate_limited'
  | 'server_error'
  | 'network_error'
  | 'timeout'
  | 'not_checked'

export interface KeyVerification {
  saved: boolean
  verified: boolean
  formatOnly: boolean
  status: KeyVerifyStatus
  detail: string
}

function isTimeout(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | null
  return Boolean(e && (e.name === 'TimeoutError' || e.name === 'AbortError' || /timeout|aborted/i.test(e.message ?? '')))
}

export async function verifyProviderKey(
  provider: KeyedProvider,
  apiKey: string,
  opts: { fetch?: FetchLike; timeoutMs?: number; env?: NodeJS.ProcessEnv } = {}
): Promise<KeyVerification> {
  const startedAt = Date.now()
  const env = opts.env ?? process.env
  try {
    const result = await verifyProviderKeyInner(provider, apiKey, opts)
    writeImageDebugLog(
      { stage: 'key.verify', provider, ok: result.verified || result.formatOnly, status: result.status, durationMs: Date.now() - startedAt },
      env
    )
    return result
  } catch (err) {
    writeImageDebugLog(
      { stage: 'key.verify', provider, ok: false, status: 'exception', errorClass: errorClassOf(err), durationMs: Date.now() - startedAt },
      env
    )
    throw err
  }
}

async function verifyProviderKeyInner(
  provider: KeyedProvider,
  apiKey: string,
  opts: { fetch?: FetchLike; timeoutMs?: number } = {}
): Promise<KeyVerification> {
  if (provider === 'sensenova') {
    return {
      saved: true,
      verified: false,
      formatOnly: true,
      status: 'not_checked',
      detail: '商汤 Token Plan 暂无可核对的只读鉴权接口，本次仅完成格式校验并保存；未验证 key 是否有效，首次正式生图时才会实际鉴权。'
    }
  }
  const doFetch = opts.fetch ?? (fetch as unknown as FetchLike)
  const timeoutMs = opts.timeoutMs ?? KEY_VERIFY_TIMEOUT_MS
  try {
    const res = await doFetch(SILICONFLOW_MODELS_ENDPOINT, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (res.ok) {
      return { saved: true, verified: true, formatOnly: false, status: 'verified', detail: '硅基流动只读模型列表接口鉴权通过，Key 有效。' }
    }
    if (res.status === 401 || res.status === 403) {
      return { saved: true, verified: false, formatOnly: false, status: 'invalid_key', detail: `硅基流动鉴权失败（HTTP ${res.status}）：API Key 无效或已过期，请重新创建并 configure。` }
    }
    if (res.status === 429) {
      return { saved: true, verified: false, formatOnly: false, status: 'rate_limited', detail: '硅基流动返回 HTTP 429（请求过于频繁/限流）；已保存配置，暂不能确认 Key 无效，请稍后重新验证。' }
    }
    const body = redactSensitive(await res.text().catch(() => ''), [apiKey]).slice(0, 160)
    if (res.status >= 500) {
      return { saved: true, verified: false, formatOnly: false, status: 'server_error', detail: `硅基流动服务端异常（HTTP ${res.status}）；已保存配置，不能据此判断 Key 无效，请稍后重试。` }
    }
    return { saved: true, verified: false, formatOnly: false, status: 'server_error', detail: `硅基流动验证返回 HTTP ${res.status}${body ? `：${body}` : ''}；已保存配置，请稍后重新 doctor 验证。` }
  } catch (err) {
    if (isTimeout(err)) {
      return { saved: true, verified: false, formatOnly: false, status: 'timeout', detail: '验证硅基流动 Key 超时（网络不可达或响应过慢）；已保存配置，不能据此判断 Key 无效，请检查网络后重新 doctor。' }
    }
    const msg = redactSensitive(err instanceof Error ? err.message : String(err), [apiKey]).slice(0, 160)
    return { saved: true, verified: false, formatOnly: false, status: 'network_error', detail: `验证硅基流动 Key 时网络失败：${msg || '网络不可达'}；已保存配置，不能据此判断 Key 无效，请检查网络后重试。` }
  }
}

export interface ConfigureProviderResult extends KeyVerification {
  provider: KeyedProvider
  keyMasked: string | null
  config: ImageConfig
}

/**
 * 写 key → 清对应探活缓存 → 尝试只读验证。
 * 验证失败（含鉴权失败/网络失败）仍保留配置，返回 saved:true + verified:false；格式错误直接抛错不写盘。
 */
export async function configureProvider(
  provider: KeyedProvider,
  apiKey: string,
  opts: { env?: NodeJS.ProcessEnv; fetch?: FetchLike; timeoutMs?: number } = {}
): Promise<ConfigureProviderResult> {
  const startedAt = Date.now()
  try {
    const checked = validateApiKey(provider, apiKey)
    if (!checked.valid || !checked.value) throw new Error(checked.reason ?? 'API Key 格式不正确')
    const value = checked.value
    const config = writeProviderKey(provider, value, opts.env)
    defaultProbeCache.clear(`key:${provider}:`)
    const verification = await verifyProviderKey(provider, value, { fetch: opts.fetch, timeoutMs: opts.timeoutMs, env: opts.env })
    writeImageDebugLog(
      { stage: 'configure', provider, ok: true, status: verification.status, durationMs: Date.now() - startedAt },
      opts.env ?? process.env
    )
    return { ...verification, provider, keyMasked: maskKey(value), config }
  } catch (err) {
    writeImageDebugLog(
      { stage: 'configure', provider, ok: false, status: 'exception', errorClass: errorClassOf(err), durationMs: Date.now() - startedAt },
      opts.env ?? process.env
    )
    throw err
  }
}