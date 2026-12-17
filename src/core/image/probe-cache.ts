/**
 * 只读探活的进程内短缓存（TTL 60 秒）与并发去重。
 *
 * - 只缓存探测结果/状态，不缓存 API Key 明文（key 探活使用 SHA-256 摘要作为缓存键）。
 * - 同一 key 的并发调用共享同一个 Promise，避免连续生图重复 spawn / 发请求。
 * - 不持久化登录态；真正生图不走缓存。
 */

export const PROBE_TTL_MS = 60_000

interface Entry<T> {
  value: T
  expiresAt: number
}

export class ProbeCache {
  private readonly entries = new Map<string, Entry<unknown>>()
  private readonly pending = new Map<string, Promise<unknown>>()

  constructor(
    private readonly ttlMs = PROBE_TTL_MS,
    private readonly now: () => number = Date.now
  ) {}

  async getOrSet<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key)
    if (hit && hit.expiresAt > this.now()) return hit.value as T
    if (hit) this.entries.delete(key)
    const inflight = this.pending.get(key)
    if (inflight) return inflight as Promise<T>
    const task = load()
      .then((value) => {
        this.entries.set(key, { value, expiresAt: this.now() + this.ttlMs })
        return value
      })
      .finally(() => {
        this.pending.delete(key)
      })
    this.pending.set(key, task)
    return task
  }

  clear(prefix?: string): void {
    if (prefix === undefined) {
      this.entries.clear()
      this.pending.clear()
      return
    }
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(prefix)) this.entries.delete(key)
    }
    for (const key of [...this.pending.keys()]) {
      if (key.startsWith(prefix)) this.pending.delete(key)
    }
  }

  size(): number {
    return this.entries.size
  }
}

/** 进程级默认缓存；测试可注入独立缓存或调用 clearAllProbeCache()。 */
export const defaultProbeCache = new ProbeCache()

export function clearAllProbeCache(): void {
  defaultProbeCache.clear()
}