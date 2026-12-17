/**
 * 渠道三（优先）：商汤日日新 Token Plan —— SenseNova U1.5 Lite，OpenAI 图像接口兼容，要 API Key。
 *
 * 接口格式（2026-12-16 核对官方文档与官方新闻稿）：
 *   POST https://token.sensenova.cn/v1/images/generations   ← 注意主机是 token.sensenova.cn（不是 api.sensenova.cn）
 *   Authorization: Bearer <key>
 *   { "model": "sensenova-u1.5-lite", "prompt": "...", "n": 1, "size": "1024x1024",
 *     "output_format": "png", "response_format": "url", "watermark": false, "prompt_extend": true }
 *   返回 OpenAI 风格 { "data": [ { "url": "..." } ] }（response_format=b64_json 时为 b64_json；两种都兼容）
 * 约束：size 宽高须为 32 的倍数、512–4096、最大比例 3:1；公测期 watermark=false 免费，政策可能调整。
 */
import { saveMediaFile, shortBody } from './save.js'
import { redactSensitive } from './config.js'
import type { FetchLike, GeneratedFile } from './types.js'

export const SENSENOVA_ENDPOINT = 'https://token.sensenova.cn/v1/images/generations'
export const SENSENOVA_MODEL = 'sensenova-u1.5-lite'
export const SENSENOVA_CONSOLE = 'https://platform.sensenova.cn'
export const SENSENOVA_FIX = `到 ${SENSENOVA_CONSOLE} 注册并创建 API Key（sk- 开头，Free 档每模型每 5 小时 1,500 次），然后调用 deck_image_generate 时传 configure: { provider: "sensenova", apiKey: "<你的 key>" }（只写配置不生图）`
export const SENSENOVA_POLICY_WARNING = '商汤 sensenova-u1.5-lite 为公测期限时免费额度（每模型每 5 小时 1,500 次），官方已预告付费档，政策可能调整'

/**
 * 把 "WxH" 规整成 SenseNova 接受的尺寸：宽高取整到 32 的倍数、夹在 512–4096、比例不超过 3:1。
 * 解析失败返回 null。
 */
export function normalizeSensenovaSize(size: string): string | null {
  const m = /^(\d{2,4})x(\d{2,4})$/i.exec(size.trim())
  if (!m) return null
  let w = Number(m[1])
  let h = Number(m[2])
  if (!(w > 0 && h > 0)) return null
  const clamp = (v: number) => Math.min(4096, Math.max(512, Math.round(v / 32) * 32))
  w = clamp(w)
  h = clamp(h)
  // 最大比例 3:1
  if (w > h * 3) w = Math.floor((h * 3) / 32) * 32
  if (h > w * 3) h = Math.floor((w * 3) / 32) * 32
  return `${w}x${h}`
}

export function pickSensenovaImage(payload: unknown): { url?: string; b64?: string } {
  const obj = (payload ?? {}) as Record<string, unknown>
  const list = Array.isArray(obj.data) ? obj.data : Array.isArray(obj.images) ? obj.images : []
  const first = list[0] as Record<string, unknown> | undefined
  if (!first || typeof first !== 'object') return {}
  if (typeof first.url === 'string' && first.url !== '') return { url: first.url }
  if (typeof first.b64_json === 'string' && first.b64_json !== '') return { b64: first.b64_json }
  return {}
}

export interface SensenovaOptions {
  apiKey: string
  prompt: string
  size: string
  projectDir: string
  saveAs: string
  overwrite?: boolean
  fetch?: FetchLike
  timeoutMs?: number
}

export async function generateWithSensenova(opts: SensenovaOptions): Promise<GeneratedFile> {
  const { apiKey, prompt, size, projectDir, saveAs, overwrite = false, timeoutMs = 180_000 } = opts
  const doFetch = opts.fetch ?? (fetch as unknown as FetchLike)
  const normalizedSize = normalizeSensenovaSize(size) ?? '1024x1024'
  const body = JSON.stringify({
    model: SENSENOVA_MODEL,
    prompt,
    n: 1,
    size: normalizedSize,
    output_format: 'png',
    response_format: 'url',
    watermark: false,
    prompt_extend: true
  })
  const res = await doFetch(SENSENOVA_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) {
    const text = redactSensitive(await res.text().catch(() => ''), [apiKey])
    const hint = res.status === 401 || res.status === 403 ? '（API Key 无效或已过期，请重新 configure）' : ''
    throw new Error(`商汤返回 HTTP ${res.status}${hint}：${shortBody(text)}`)
  }
  const payload = await res.json()
  const picked = pickSensenovaImage(payload)
  let bytes: Uint8Array
  if (picked.b64) {
    bytes = new Uint8Array(Buffer.from(picked.b64, 'base64'))
  } else if (picked.url) {
    const dl = await doFetch(picked.url, { method: 'GET', signal: AbortSignal.timeout(120_000) })
    if (!dl.ok) throw new Error(`商汤图片下载失败：HTTP ${dl.status}`)
    bytes = new Uint8Array(await dl.arrayBuffer())
  } else {
    throw new Error('商汤返回里没有图片地址（既无 data[0].url 也无 data[0].b64_json）')
  }
  const file = saveMediaFile(projectDir, saveAs, bytes, 'sensenova', { overwrite })
  return { ...file, warnings: [...file.warnings, SENSENOVA_POLICY_WARNING] }
}