/**
 * 兜底渠道：Iconify —— 免费、免 key，但只能拿到单色矢量图标（SVG），不是生成图。
 *
 * 实测（2026-12-16）：
 *   GET https://api.iconify.design/search?query=compass&limit=5  → { "icons": ["mdi:compass", ...] }
 *   GET https://api.iconify.design/mdi/compass.svg               → SVG 文本
 * 产物存为 media/<name>.svg，用途与位图配图不同（可在 PPTD 里按 SVG 源/图形用，不要当位图 src）。
 */
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import type { FetchLike, GeneratedFile } from './types.js'

export const ICONIFY_SEARCH = 'https://api.iconify.design/search'
export const ICONIFY_WARNING = '已降级为图标（Iconify SVG），不是生成图：只有单色矢量图标，适合做小图标/占位，不能当照片或插画用'
export const ICONIFY_FAILED_REASON = 'Iconify 搜索不到合适图标或网络不可达'
export const ICONIFY_FIX = '换更具体的英文关键词重试，或配置硅基流动 / 商汤 API Key（configure 参数），或手动把图片放到工程 media/ 目录'

const STOP_WORDS = new Set(['a', 'an', 'the', 'of', 'with', 'and', 'in', 'on', 'for', 'to', 'png', 'jpg', 'image', 'picture', 'photo'])

/** 从 prompt 里挑英文关键词（Iconify 搜索只认英文标签）；没有英文就返回空数组。 */
export function extractIconKeywords(prompt: string): string {
  const words = prompt.match(/[A-Za-z][A-Za-z-]{1,}/g) ?? []
  const kept = words.filter((w) => !STOP_WORDS.has(w.toLowerCase()))
  return kept.slice(0, 3).join(' ').trim()
}

/** 依次尝试的搜索词：prompt 里的英文词 → 宽泛词 shape → circle。 */
export function iconQueries(prompt: string): string[] {
  const list: string[] = []
  const fromPrompt = extractIconKeywords(prompt)
  if (fromPrompt) list.push(fromPrompt)
  for (const fallback of ['shape', 'circle']) if (!list.includes(fallback)) list.push(fallback)
  return list
}

/** 把 "mdi:compass" 与 saveAs 换算成 SVG 的 URL 与落盘文件名。 */
export function iconifySvgUrl(iconName: string): string | null {
  const m = /^([a-z0-9-]+):([a-z0-9-]+)$/i.exec(iconName.trim())
  if (!m) return null
  return `https://api.iconify.design/${m[1]}/${m[2]}.svg`
}

export function svgFileName(saveAs: string): string {
  const base = saveAs.replace(/\.(png|jpg|jpeg|webp)$/i, '')
  return `${base}.svg`
}

export interface IconifyOptions {
  prompt: string
  projectDir: string
  saveAs: string
  fetch?: FetchLike
  timeoutMs?: number
}

export async function generateWithIconify(opts: IconifyOptions): Promise<GeneratedFile> {
  const { prompt, projectDir, saveAs, timeoutMs = 20_000 } = opts
  const doFetch = opts.fetch ?? (fetch as unknown as FetchLike)
  let picked: string | null = null
  for (const query of iconQueries(prompt)) {
    const res = await doFetch(`${ICONIFY_SEARCH}?query=${encodeURIComponent(query)}&limit=5`, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (!res.ok) continue
    const payload = (await res.json().catch(() => null)) as { icons?: unknown } | null
    const icons = Array.isArray(payload?.icons) ? payload!.icons.filter((v): v is string => typeof v === 'string' && v !== '') : []
    if (icons.length > 0) {
      picked = icons[0]
      break
    }
  }
  if (picked === null) throw new Error(ICONIFY_FAILED_REASON)
  const url = iconifySvgUrl(picked)
  if (url === null) throw new Error(`Iconify 返回了无法识别的图标名：${picked}`)
  const svgRes = await doFetch(url, { method: 'GET', signal: AbortSignal.timeout(timeoutMs) })
  if (!svgRes.ok) throw new Error(`Iconify SVG 下载失败：HTTP ${svgRes.status}`)
  const svg = await svgRes.text()
  if (!/<svg[\s>]/i.test(svg)) throw new Error('Iconify 返回内容不是 SVG')
  const data = new Uint8Array(Buffer.from(svg, 'utf8'))
  const mediaDir = join(projectDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  const name = svgFileName(saveAs)
  const absolutePath = join(mediaDir, name)
  writeFileSync(absolutePath, data)
  return {
    provider: 'iconify',
    path: `media/${name}`,
    absolutePath,
    bytes: data.byteLength,
    width: null,
    height: null,
    warnings: [`${ICONIFY_WARNING}（图标：${picked}）`]
  }
}