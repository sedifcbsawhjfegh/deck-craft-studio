/**
 * 带 TTL 缓存与并发去重的只读探测入口。
 * 真正生图不走这里；configure / run 成功后清对应缓存立即重探。
 */
import { createHash } from 'node:crypto'
import type { KeyedProvider } from './config.js'
import { probeDoubaoCliDetailed, type DoubaoDetailedProbe } from './doubao-cli.js'
import { ICONIFY_COLLECTIONS } from './iconify.js'
import { verifyProviderKey, type KeyVerification } from './key-verify.js'
import { defaultProbeCache, type ProbeCache } from './probe-cache.js'
import type { CommandRunner } from './run.js'
import type { FetchLike } from './types.js'

export interface CachedDoubaoOptions {
  run?: CommandRunner
  env?: NodeJS.ProcessEnv
  platform?: string
  arch?: string
  cache?: ProbeCache
}

export async function cachedDoubaoProbe(opts: CachedDoubaoOptions = {}): Promise<DoubaoDetailedProbe> {
  const cache = opts.cache ?? defaultProbeCache
  const env = opts.env ?? process.env
  const platform = opts.platform ?? process.platform
  const arch = opts.arch ?? process.arch
  const key = `doubao:${platform}:${arch}`
  return cache.getOrSet(key, () => probeDoubaoCliDetailed({ run: opts.run, env, platform, arch }))
}

export function keyCacheKey(provider: KeyedProvider, apiKey: string): string {
  return `key:${provider}:${createHash('sha256').update(apiKey).digest('hex')}`
}

export async function cachedKeyVerification(
  provider: KeyedProvider,
  apiKey: string,
  opts: { fetch?: FetchLike; timeoutMs?: number; cache?: ProbeCache; env?: NodeJS.ProcessEnv } = {}
): Promise<KeyVerification> {
  const cache = opts.cache ?? defaultProbeCache
  return cache.getOrSet(keyCacheKey(provider, apiKey), () => verifyProviderKey(provider, apiKey, { fetch: opts.fetch, timeoutMs: opts.timeoutMs, env: opts.env }))
}

export interface IconifyProbeResult {
  ok: boolean
  status: string
  detail: string
}

export async function cachedIconifyProbe(opts: { fetch?: FetchLike; timeoutMs?: number; cache?: ProbeCache } = {}): Promise<IconifyProbeResult> {
  const cache = opts.cache ?? defaultProbeCache
  return cache.getOrSet('iconify:probe', async () => {
    const doFetch = opts.fetch ?? (fetch as unknown as FetchLike)
    const timeoutMs = opts.timeoutMs ?? 5000
    try {
      const res = await doFetch(`${ICONIFY_COLLECTIONS}?prefix=mdi`, { method: 'GET', signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) return { ok: false, status: 'unavailable', detail: `Iconify 元数据接口返回 HTTP ${res.status}；图标兜底暂不可用。` }
      const payload = (await res.json().catch(() => null)) as Record<string, { license?: unknown }> | null
      const meta = payload?.mdi
      if (!meta || typeof meta !== 'object' || !meta.license) {
        return { ok: false, status: 'license_unknown', detail: 'Iconify 可达，但许可元数据结构不符合预期；不会静默保存许可未知的图标。' }
      }
      return { ok: true, status: 'ready', detail: 'Iconify 网络可达且许可元数据可读取（只读检查，未下载图标）。' }
    } catch (err) {
      const timeout = err instanceof Error && /timeout|aborted/i.test(err.message)
      return { ok: false, status: timeout ? 'timeout' : 'unavailable', detail: timeout ? `Iconify 探测超时（${timeoutMs}ms）。` : 'Iconify 网络不可达。' }
    }
  })
}