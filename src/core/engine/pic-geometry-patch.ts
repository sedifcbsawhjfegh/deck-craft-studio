/**
 * 图片裁剪形状补丁：引擎库的 `setShapeCustomGeometry` 只接受 `p:sp`（图片是
 * `p:pic`），`cropShape custom` 因此落到保存后的 zip 里改写该图片的
 * `<p:spPr>`：把 `<a:prstGeom>` 换成 `<a:custGeom>`，PowerPoint / WPS 会把
 * 图片按自定义轮廓裁形（等价于「裁剪为形状」）。
 *
 * 补丁按「页对象 + 图形名（= elementId）」定位，与 chart-patch 同一套做法；
 * 定位失败或 XML 异常时跳过，产物仍是完整可读的图片（矩形裁剪）。
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { PATH_SCALE, svgPathToGeometryPaths } from './svg-path.js'
import type { GeomCommand } from '@office-kit/pptx'

export interface PicGeometryPatch {
  slide: object
  elementId: string
  viewBox: [number, number]
  path: string
}

const patches = new WeakMap<object, PicGeometryPatch[]>()

export function recordPicGeometryPatch(presentation: object, patch: PicGeometryPatch): void {
  const list = patches.get(presentation) ?? []
  list.push(patch)
  patches.set(presentation, list)
}

export function picGeometryPatchesOf(presentation: object): PicGeometryPatch[] {
  return patches.get(presentation) ?? []
}

function attr(tag: string, name: string): string | undefined {
  return new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(tag)?.[1]
}

function relationships(xml: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id')
    const target = attr(m[0], 'Target')
    if (id && target && !/TargetMode\s*=\s*"External"/i.test(m[0])) map.set(id, target)
  }
  return map
}

function relsNameOf(part: string): string {
  const slash = part.lastIndexOf('/')
  return `${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`
}

function resolveTarget(relsName: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const sourceDir = relsName.replace(/(^|\/)_rels\/[^/]*$/, '$1').replace(/\/$/, '')
  const parts = (sourceDir ? sourceDir.split('/') : []).concat(target.split('/'))
  const out: string[] = []
  for (const part of parts) {
    if (part === '..') out.pop()
    else if (part !== '.' && part !== '') out.push(part)
  }
  return out.join('/')
}

function orderedSlideParts(files: Record<string, Uint8Array>): string[] {
  const pres = files['ppt/presentation.xml']
  const rels = files['ppt/_rels/presentation.xml.rels']
  if (!pres || !rels) return []
  const map = relationships(strFromU8(rels))
  const out: string[] = []
  for (const m of strFromU8(pres).matchAll(/<p:sldId\b[^>]*>/g)) {
    const rid = attr(m[0], 'r:id')
    const target = rid ? map.get(rid) : undefined
    out.push(target ? resolveTarget('ppt/_rels/presentation.xml.rels', target) : '')
  }
  return out
}

function ptXml(p: { x: number; y: number }): string {
  return `<a:pt x="${p.x}" y="${p.y}"/>`
}

function commandXml(command: GeomCommand): string {
  switch (command.kind) {
    case 'moveTo':
      return `<a:moveTo>${ptXml(command.pt)}</a:moveTo>`
    case 'lnTo':
      return `<a:lnTo>${ptXml(command.pt)}</a:lnTo>`
    case 'quadBezTo':
      return `<a:quadBezTo>${command.pts.map(ptXml).join('')}</a:quadBezTo>`
    case 'cubicBezTo':
      return `<a:cubicBezTo>${command.pts.map(ptXml).join('')}</a:cubicBezTo>`
    case 'close':
      return '<a:close/>'
    case 'arcTo':
      // svgPathToGeometryPaths 已把弧线转成三次贝塞尔，这里不应出现。
      return ''
    default:
      return ''
  }
}

/** 生成 `<a:custGeom>`；路径不可解析时返回 null。 */
export function customGeometryXml(viewBox: [number, number], path: string): string | null {
  const paths = svgPathToGeometryPaths(path, viewBox)
  if (!paths) return null
  const body = paths
    .map((p) => {
      const w = p.w ?? Math.round(viewBox[0] * PATH_SCALE)
      const h = p.h ?? Math.round(viewBox[1] * PATH_SCALE)
      const commands = p.commands.map(commandXml).join('')
      return `<a:path w="${w}" h="${h}">${commands}</a:path>`
    })
    .join('')
  if (!body) return null
  return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:pathLst>${body}</a:pathLst></a:custGeom>`
}

const PRST_GEOM = /<a:prstGeom\b[^>]*?(?:\/>|>[\s\S]*?<\/a:prstGeom>)/

/** 在 slide XML 里按图形名找到 p:pic，并替换它的 spPr 几何。 */
export function patchSlidePicGeometry(slideXml: string, elementId: string, geometry: string): string | null {
  const escaped = elementId.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  for (const match of slideXml.matchAll(/<p:pic\b[\s\S]*?<\/p:pic>/g)) {
    const pic = match[0]
    const name = /<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(pic)?.[1]
    if (name !== escaped && name !== elementId) continue
    const spPr = /<p:spPr\b[^>]*>([\s\S]*?)<\/p:spPr>/.exec(pic)
    if (!spPr) continue
    const inner = spPr[1]
    const replaced = PRST_GEOM.test(inner) ? inner.replace(PRST_GEOM, geometry) : `${inner}${geometry}`
    const nextPic = pic.replace(spPr[0], `<p:spPr>${replaced}</p:spPr>`)
    const start = match.index ?? 0
    return slideXml.slice(0, start) + nextPic + slideXml.slice(start + pic.length)
  }
  return null
}

/** 按补丁清单改写已保存的 pptx 字节；定位/解析异常跳过该补丁。 */
export function applyPicGeometryPatches(
  bytes: Uint8Array,
  patchList: PicGeometryPatch[],
  slideIndexOf: (slide: object) => number
): Uint8Array {
  if (patchList.length === 0) return bytes
  try {
    const files = unzipSync(bytes)
    const slideParts = orderedSlideParts(files)
    let changed = false
    for (const patch of patchList) {
      const part = slideParts[slideIndexOf(patch.slide)]
      const slideBytes = part ? files[part] : undefined
      const geometry = customGeometryXml(patch.viewBox, patch.path)
      if (!part || !slideBytes || !geometry) continue
      const patched = patchSlidePicGeometry(strFromU8(slideBytes), patch.elementId, geometry)
      if (!patched) continue
      files[part] = strToU8(patched)
      changed = true
    }
    return changed ? zipSync(files as Zippable) : bytes
  } catch {
    return bytes
  }
}