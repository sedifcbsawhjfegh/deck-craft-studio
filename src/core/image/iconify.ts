/**
 * 兜底渠道：Iconify —— 免费、免 key，但只能拿到单色矢量图标（SVG），不是生成图。
 *
 * 实测（2026-12-16）：
 *   GET https://api.iconify.design/search?query=compass&limit=5  → { "icons": ["mdi:compass", ...] }
 *   GET https://api.iconify.design/collections?prefix=mdi        → { mdi: { name, author, license } }
 *   GET https://api.iconify.design/mdi/compass.svg               → SVG 文本
 * 产物存为 media/<name>.svg。第三方图标许可随产物返回；许可无法确认时不静默交付。
 */
import { publishImageFile } from './save.js'
import { iconLicense, isLicenseConfirmed, type IconCollectionMeta } from './license.js'
import type { FetchLike, GeneratedFile } from './types.js'

export const ICONIFY_SEARCH = 'https://api.iconify.design/search'
export const ICONIFY_COLLECTIONS = 'https://api.iconify.design/collections'
export const ICONIFY_WARNING = '已降级为图标（Iconify SVG），不是生成图：只有单色矢量图标，适合做小图标/占位，不能当照片或插画用'
export const ICONIFY_LICENSE_WARNING = '该图标来自第三方图标集，请按返回的许可信息保留作者、版权及许可证声明；许可不明确时不要直接用于公开商用交付'
export const ICONIFY_FAILED_REASON = 'Iconify 搜索不到合适图标、许可信息不可确认或网络不可达'
export const ICONIFY_FIX = '换更具体的英文关键词重试，显式使用 iconify 渠道，或配置硅基流动 / 商汤 API Key（configure 参数），也可手动把图片放到工程 media/ 目录'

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

/** 把 "mdi:compass" 拆成图标集与图标名。 */
export function parseIconName(iconName: string): { prefix: string; name: string } | null {
  const m = /^([a-z0-9-]+):([a-z0-9-]+)$/i.exec(iconName.trim())
  if (!m) return null
  return { prefix: m[1], name: m[2] }
}

/** 把 "mdi:compass" 换算成 SVG 的 URL。 */
export function iconifySvgUrl(iconName: string): string | null {
  const parsed = parseIconName(iconName)
  if (!parsed) return null
  return `https://api.iconify.design/${parsed.prefix}/${parsed.name}.svg`
}

export function iconifyCollectionUrl(prefix: string): string {
  return `${ICONIFY_COLLECTIONS}?prefix=${encodeURIComponent(prefix)}`
}

export function svgFileName(saveAs: string): string {
  const base = saveAs.replace(/\.(png|jpg|jpeg|webp|gif)$/i, '')
  return `${base}.svg`
}

export interface IconifyOptions {
  prompt: string
  projectDir: string
  saveAs: string
  overwrite?: boolean
  fetch?: FetchLike
  timeoutMs?: number
}

/** 读取图标集许可；网络或结构失败时返回 null，由调用方 fail-closed。 */
export async function fetchIconLicense(prefix: string, doFetch: FetchLike, timeoutMs: number) {
  const res = await doFetch(iconifyCollectionUrl(prefix), { method: 'GET', signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) return null
  const payload = (await res.json().catch(() => null)) as Record<string, IconCollectionMeta> | null
  const meta = payload?.[prefix]
  if (!meta || typeof meta !== 'object') return null
  return iconLicense(prefix, meta)
}

export async function generateWithIconify(opts: IconifyOptions): Promise<GeneratedFile> {
  const { prompt, projectDir, saveAs, overwrite = false, timeoutMs = 20_000 } = opts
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
  const parsedName = parseIconName(picked)
  const url = iconifySvgUrl(picked)
  if (!parsedName || url === null) throw new Error(`Iconify 返回了无法识别的图标名：${picked}`)

  const license = await fetchIconLicense(parsedName.prefix, doFetch, timeoutMs)
  if (!license || !isLicenseConfirmed(license)) {
    throw new Error(`Iconify 图标 ${picked} 的许可证无法确认；为避免第三方素材署名/商用风险，未保存该图标。请更换图标集、配置 AI 生图渠道或手动放入已授权素材。`)
  }

  const svgRes = await doFetch(url, { method: 'GET', signal: AbortSignal.timeout(timeoutMs) })
  if (!svgRes.ok) throw new Error(`Iconify SVG 下载失败：HTTP ${svgRes.status}`)
  const svg = await svgRes.text()
  if (!/<svg[\s>]/i.test(svg)) throw new Error('Iconify 返回内容不是 SVG')

  const name = svgFileName(saveAs)
  const file = publishImageFile({
    projectDir,
    saveAs: name,
    data: new Uint8Array(Buffer.from(svg, 'utf8')),
    provider: 'iconify',
    format: 'svg',
    overwrite,
    quality: 'icon',
    degraded: true,
    license,
    warnings: [`${ICONIFY_WARNING}（图标：${picked}）`, ICONIFY_LICENSE_WARNING]
  })
  return file
}
