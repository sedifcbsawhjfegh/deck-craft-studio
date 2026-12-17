/**
 * 渠道二（优先）：硅基流动 SiliconFlow —— OpenAI 风格图片生成接口，Kolors 免费（0 元），要 API Key。
 *
 * 接口格式（2026-12-16 核对官方文档 docs.siliconflow.cn/docs/api/images-generations-post）：
 *   POST https://api.siliconflow.cn/v1/images/generations
 *   Authorization: Bearer <key>
 *   { "model": "Kwai-Kolors/Kolors", "prompt": "...", "image_size": "1024x1024",
 *     "batch_size": 1, "num_inference_steps": 20, "guidance_scale": 7.5 }
 *   返回 { "images": [ { "url": "..." } ], "timings": {...}, "seed": ... }
 *   ——注意：官方返回键是 images[0].url（不是 OpenAI 的 data[0].url）；两种都兼容。
 */
import { saveMediaFile, shortBody } from './save.js'
import { redactSensitive } from './config.js'
import type { FetchLike, GeneratedFile } from './types.js'

export const SILICONFLOW_ENDPOINT = 'https://api.siliconflow.cn/v1/images/generations'
export const SILICONFLOW_MODEL = 'Kwai-Kolors/Kolors'
export const SILICONFLOW_CONSOLE = 'https://cloud.siliconflow.cn'
export const SILICONFLOW_FIX = `到 ${SILICONFLOW_CONSOLE} 注册并创建 API Key（Kolors 模型免费），然后调用 deck_image_generate 时传 configure: { provider: "siliconflow", apiKey: "<你的 key>" }（只写配置不生图）`

/** 从官方返回里取图片 URL / base64（库内兼容 images 与 data 两种键）。 */
export function pickSiliconflowImage(payload: unknown): { url?: string; b64?: string } {
  const obj = (payload ?? {}) as Record<string, unknown>
  const list = Array.isArray(obj.images) ? obj.images : Array.isArray(obj.data) ? obj.data : []
  const first = list[0] as Record<string, unknown> | undefined
  if (!first || typeof first !== 'object') return {}
  if (typeof first.url === 'string' && first.url !== '') return { url: first.url }
  if (typeof first.b64_json === 'string' && first.b64_json !== '') return { b64: first.b64_json }
  return {}
}

export interface SiliconflowOptions {
  apiKey: string
  prompt: string
  size: string
  projectDir: string
  saveAs: string
  overwrite?: boolean
  fetch?: FetchLike
  timeoutMs?: number
}

export async function generateWithSiliconflow(opts: SiliconflowOptions): Promise<GeneratedFile> {
  const { apiKey, prompt, size, projectDir, saveAs, overwrite = false, timeoutMs = 180_000 } = opts
  const doFetch = opts.fetch ?? (fetch as unknown as FetchLike)
  const body = JSON.stringify({
    model: SILICONFLOW_MODEL,
    prompt,
    image_size: size,
    batch_size: 1,
    num_inference_steps: 20,
    guidance_scale: 7.5
  })
  const res = await doFetch(SILICONFLOW_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) {
    const text = redactSensitive(await res.text().catch(() => ''), [apiKey])
    const hint = res.status === 401 || res.status === 403 ? '（API Key 无效或已过期，请重新 configure）' : ''
    throw new Error(`硅基流动返回 HTTP ${res.status}${hint}：${shortBody(text)}`)
  }
  const payload = await res.json()
  const picked = pickSiliconflowImage(payload)
  let bytes: Uint8Array
  if (picked.b64) {
    bytes = new Uint8Array(Buffer.from(picked.b64, 'base64'))
  } else if (picked.url) {
    const dl = await doFetch(picked.url, { method: 'GET', signal: AbortSignal.timeout(120_000) })
    if (!dl.ok) throw new Error(`硅基流动图片下载失败：HTTP ${dl.status}`)
    bytes = new Uint8Array(await dl.arrayBuffer())
  } else {
    throw new Error('硅基流动返回里没有图片地址（既无 images[0].url 也无 data[0].url）')
  }
  return saveMediaFile(projectDir, saveAs, bytes, 'siliconflow', { overwrite })
}