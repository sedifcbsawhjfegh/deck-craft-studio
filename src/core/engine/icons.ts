/**
 * PPT `icon` 元素的离线图标包查询与 DrawingML 几何转换。
 *
 * 图标数据由 `scripts/build-icon-pack.mjs` 从 Font Awesome Free 7.3.1 生成到
 * `icon-data.ts`（Icons CC BY 4.0，署名见生成文件头）。本模块只做纯函数查询，
 * 不依赖引擎实现，便于测试与复用。
 */
import type { CustomGeometryInput } from '@office-kit/pptx'
import { ICON_PACK } from './icon-data.js'
import { svgPathToGeometryPaths } from './svg-path.js'

export interface IconPackEntry {
  viewBox: [number, number]
  paths: string[]
}

const ICON_NAME_RE = /^([a-z]+):([a-z0-9-]+)$/
const ICON_STYLES = new Set(['fas', 'far', 'fab'])

/** 解析 `"style:name"`（如 `"fas:house"`）；style 只接受 fas/far/fab，非法返回 null。 */
export function parseIconName(iconName: string): { style: string; name: string } | null {
  const match = ICON_NAME_RE.exec(iconName)
  if (!match) return null
  const style = match[1]
  if (!ICON_STYLES.has(style)) return null
  return { style, name: match[2] }
}

/** 在离线图标包中查找图标；风格前缀或名字不合法、或包内没有该图标时返回 null。 */
export function lookupIcon(iconName: string): IconPackEntry | null {
  const parsed = parseIconName(iconName)
  if (!parsed) return null
  return ICON_PACK[`${parsed.style}:${parsed.name}`] ?? null
}

/**
 * 把一个图标条目转成 DrawingML 自定义几何：每个 SVG `d` 产出一条 a:path，
 * 多条 `d`（品牌图标常见）按顺序合并进同一个 `CustomGeometryInput.paths`。
 * 任一 `d` 解析失败时返回 null（调用方自行决定告警文案）。
 */
export function iconGeometry(entry: IconPackEntry): CustomGeometryInput | null {
  const paths: CustomGeometryInput['paths'][number][] = []
  for (const d of entry.paths) {
    const parsed = svgPathToGeometryPaths(d, entry.viewBox)
    if (!parsed) return null
    paths.push(...parsed)
  }
  if (paths.length === 0) return null
  return { paths }
}

/**
 * contain 等比缩放并居中：scale = min(w/vw, h/vh)，允许放大。
 * viewBox 任一维 <= 0 时无法计算比例，原样返回 bounds。
 */
export function fitIconIntoBounds(
  bounds: [number, number, number, number],
  viewBox: [number, number]
): { x: number; y: number; w: number; h: number } {
  const [x, y, w, h] = bounds
  const [vw, vh] = viewBox
  if (vw <= 0 || vh <= 0) return { x, y, w, h }
  const scale = Math.min(w / vw, h / vh)
  const fittedW = vw * scale
  const fittedH = vh * scale
  return {
    x: x + (w - fittedW) / 2,
    y: y + (h - fittedH) / 2,
    w: fittedW,
    h: fittedH
  }
}
