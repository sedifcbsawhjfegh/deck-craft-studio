/**
 * cff-to-ttf.ts — CFF/OTF 三次轮廓 → TrueType glyf 二次轮廓
 *
 * PowerPoint 的嵌入字体加载器只接受 EOT 内的 glyf TTF；裸 OTF 与 EOT-CFF 都不生效。
 * 这里不重排字符、不做 hinting，只保留原 SFNT 的字符映射/度量/许可表并重建 glyf/loca/maxp。
 * CFF 没有 TrueType 复合字形，fontkit 展开后的每个轮廓都可写成 simple glyph。
 */
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

type PathCommand = { command: string; args: number[] }
type Point = { x: number; y: number; on: boolean }
type FontkitGlyph = { path: { commands: PathCommand[] } }
type FontkitFont = { numGlyphs: number; getGlyph(id: number): FontkitGlyph }
type Table = { tag: string; bytes: Uint8Array }

const DROPPED_TABLES = new Set(['CFF ', 'CFF2', 'VORG', 'DSIG', 'fpgm', 'prep', 'cvt '])
const CUBIC_SPLITS = 4

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

function u16(bytes: Uint8Array, offset: number): number {
  return view(bytes).getUint16(offset)
}

function u32(bytes: Uint8Array, offset: number): number {
  return view(bytes).getUint32(offset)
}

function tablesOf(font: Uint8Array): Table[] {
  const dv = view(font)
  const out: Table[] = []
  for (let i = 0; i < dv.getUint16(4); i++) {
    const p = 12 + i * 16
    const offset = dv.getUint32(p + 8)
    const length = dv.getUint32(p + 12)
    if (offset + length > font.length) throw new Error('SFNT 表越界')
    out.push({
      tag: String.fromCharCode(font[p], font[p + 1], font[p + 2], font[p + 3]),
      bytes: font.slice(offset, offset + length)
    })
  }
  return out
}

function splitCubic(p0: Point, c1: Point, c2: Point, p3: Point, t: number): [Point, Point, Point, Point, Point, Point, Point] {
  const mix = (a: Point, b: Point): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, on: true })
  const p01 = mix(p0, c1)
  const p12 = mix(c1, c2)
  const p23 = mix(c2, p3)
  const p012 = mix(p01, p12)
  const p123 = mix(p12, p23)
  return [p0, p01, p012, mix(p012, p123), p123, p23, p3]
}

function cubicToQuadratics(start: Point, c1: Point, c2: Point, end: Point): Array<{ control: Point; end: Point }> {
  // 固定四段比直线折线更平滑，也避免字体间自适应阈值造成非确定性。
  const segments: Array<{ control: Point; end: Point }> = []
  let p0 = start
  let controls = [c1, c2]
  for (let i = 0; i < CUBIC_SPLITS; i++) {
    const last = i === CUBIC_SPLITS - 1
    const parts = last ? null : splitCubic(p0, controls[0], controls[1], end, 1 / (CUBIC_SPLITS - i))
    const a = parts?.[1] ?? controls[0]
    const b = parts?.[2] ?? controls[1]
    const p3 = parts?.[3] ?? end
    const control = {
      x: (-p0.x + 3 * a.x + 3 * b.x - p3.x) / 4,
      y: (-p0.y + 3 * a.y + 3 * b.y - p3.y) / 4,
      on: false
    }
    segments.push({ control, end: { ...p3, on: true } })
    if (parts) {
      p0 = parts[3]
      controls = [parts[4], parts[5]]
    }
  }
  return segments
}

function glyphContours(glyph: FontkitGlyph): Point[][] {
  const contours: Point[][] = []
  let contour: Point[] = []
  let current: Point = { x: 0, y: 0, on: true }
  let start = current
  const flush = () => {
    if (contour.length === 0) return
    const first = contour[0]
    const last = contour[contour.length - 1]
    if (Math.round(first.x) === Math.round(last.x) && Math.round(first.y) === Math.round(last.y) && last.on) contour.pop()
    const deduped = contour.filter((p, i) => {
      if (i === 0) return true
      const prev = contour[i - 1]
      return Math.round(p.x) !== Math.round(prev.x) || Math.round(p.y) !== Math.round(prev.y) || p.on !== prev.on
    })
    if (deduped.length > 0) contours.push(deduped.reverse()) // CFF 与 glyf 的外轮廓绕向相反
    contour = []
  }
  for (const { command, args } of glyph.path.commands) {
    if (command === 'moveTo') {
      flush()
      current = { x: args[0], y: args[1], on: true }
      start = current
      contour.push(current)
    } else if (command === 'lineTo') {
      current = { x: args[0], y: args[1], on: true }
      contour.push(current)
    } else if (command === 'quadraticCurveTo') {
      contour.push({ x: args[0], y: args[1], on: false })
      current = { x: args[2], y: args[3], on: true }
      contour.push(current)
    } else if (command === 'bezierCurveTo') {
      const c1 = { x: args[0], y: args[1], on: false }
      const c2 = { x: args[2], y: args[3], on: false }
      const end = { x: args[4], y: args[5], on: true }
      for (const segment of cubicToQuadratics(current, c1, c2, end)) contour.push(segment.control, segment.end)
      current = end
    } else if (command === 'closePath') {
      current = start
      flush()
    }
  }
  flush()
  return contours
}

function buildGlyf(contours: Point[][]): { bytes: Uint8Array; points: number } {
  if (contours.length === 0) return { bytes: new Uint8Array(), points: 0 }
  const points = contours.flat()
  if (contours.length > 0xffff || points.length > 0xffff) throw new Error('字形轮廓过大，无法写入 simple glyph')
  const xs = points.map((p) => Math.round(p.x))
  const ys = points.map((p) => Math.round(p.y))
  const size = 10 + contours.length * 2 + 2 + points.length + points.length * 4
  const out = new Uint8Array((size + 3) & ~3)
  const dv = view(out)
  dv.setInt16(0, contours.length)
  dv.setInt16(2, Math.min(...xs))
  dv.setInt16(4, Math.min(...ys))
  dv.setInt16(6, Math.max(...xs))
  dv.setInt16(8, Math.max(...ys))
  let p = 10
  let end = -1
  for (const contour of contours) {
    end += contour.length
    dv.setUint16(p, end)
    p += 2
  }
  dv.setUint16(p, 0) // instructionLength：CFF 无 TrueType instructions
  p += 2
  for (const point of points) out[p++] = point.on ? 1 : 0
  let previous = 0
  for (const x of xs) {
    dv.setInt16(p, x - previous)
    previous = x
    p += 2
  }
  previous = 0
  for (const y of ys) {
    dv.setInt16(p, y - previous)
    previous = y
    p += 2
  }
  return { bytes: out, points: points.length }
}

function buildMaxp(numGlyphs: number, glyphs: Array<{ points: number; contours: number }>): Uint8Array {
  const out = new Uint8Array(32)
  const dv = view(out)
  dv.setUint32(0, 0x00010000)
  dv.setUint16(4, numGlyphs)
  dv.setUint16(6, Math.max(0, ...glyphs.map((g) => g.points)))
  dv.setUint16(8, Math.max(0, ...glyphs.map((g) => g.contours)))
  dv.setUint16(14, 1) // maxZones：无 twilight instructions，按常规简单字体写 1
  return out
}

function checksum(bytes: Uint8Array): number {
  let sum = 0
  for (let i = 0; i < bytes.length; i += 4) {
    sum = (sum + (((bytes[i] ?? 0) << 24) | ((bytes[i + 1] ?? 0) << 16) | ((bytes[i + 2] ?? 0) << 8) | (bytes[i + 3] ?? 0))) >>> 0
  }
  return sum
}

function buildSfnt(tables: Table[]): Uint8Array {
  tables.sort((a, b) => a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0)
  const count = tables.length
  const entrySelector = Math.floor(Math.log2(count))
  const searchRange = 16 * (1 << entrySelector)
  const directorySize = 12 + count * 16
  const offsets: number[] = []
  let cursor = directorySize
  for (const table of tables) {
    offsets.push(cursor)
    cursor += (table.bytes.length + 3) & ~3
  }
  const out = new Uint8Array(cursor)
  const dv = view(out)
  dv.setUint32(0, 0x00010000)
  dv.setUint16(4, count)
  dv.setUint16(6, searchRange)
  dv.setUint16(8, entrySelector)
  dv.setUint16(10, count * 16 - searchRange)
  tables.forEach((table, i) => {
    const p = 12 + i * 16
    for (let j = 0; j < 4; j++) out[p + j] = table.tag.charCodeAt(j)
    dv.setUint32(p + 4, checksum(table.bytes))
    dv.setUint32(p + 8, offsets[i])
    dv.setUint32(p + 12, table.bytes.length)
    out.set(table.bytes, offsets[i])
  })
  const headIndex = tables.findIndex((t) => t.tag === 'head')
  if (headIndex < 0) throw new Error('缺少 head 表')
  const adjustment = (0xb1b0afba - checksum(out)) >>> 0
  dv.setUint32(offsets[headIndex] + 8, adjustment)
  // head 表目录 checksum 必须保持 checkSumAdjustment=0 时的值。
  return out
}

/** OTTO → glyf TTF；输入不是 OTTO 时抛错，调用方用 ensureTrueTypeOutlines 做无分支复用。 */
export function convertCffToTrueType(cffBytes: Uint8Array): Uint8Array {
  if (cffBytes.length < 12 || u32(cffBytes, 0) !== 0x4f54544f) throw new Error('输入不是 CFF/OTTO 字体')
  const source = tablesOf(cffBytes)
  if (source.some((table) => table.tag === 'fvar')) throw new Error('可变 CFF 字体请先固定字重实例，再执行嵌入')
  const sourceHead = source.find((t) => t.tag === 'head')?.bytes
  if (!sourceHead || sourceHead.length < 54) throw new Error('CFF 字体缺少有效 head 表')
  const fontkit = require('fontkit') as { create(bytes: Buffer): FontkitFont }
  const font = fontkit.create(Buffer.from(cffBytes))
  const glyfParts: Uint8Array[] = []
  const loca = new Uint8Array((font.numGlyphs + 1) * 4)
  const locaDv = view(loca)
  const stats: Array<{ points: number; contours: number }> = []
  let offset = 0
  for (let id = 0; id < font.numGlyphs; id++) {
    locaDv.setUint32(id * 4, offset)
    const contours = glyphContours(font.getGlyph(id))
    const glyph = buildGlyf(contours)
    glyfParts.push(glyph.bytes)
    stats.push({ points: glyph.points, contours: contours.length })
    offset += glyph.bytes.length
  }
  locaDv.setUint32(font.numGlyphs * 4, offset)
  const glyf = new Uint8Array(offset)
  offset = 0
  for (const part of glyfParts) {
    glyf.set(part, offset)
    offset += part.length
  }
  const head = sourceHead.slice()
  view(head).setUint32(8, 0)
  view(head).setInt16(50, 1) // long loca
  view(head).setInt16(52, 0)
  const replaced = source
    .filter((table) => !DROPPED_TABLES.has(table.tag) && !['glyf', 'loca', 'maxp', 'head'].includes(table.tag))
  replaced.push(
    { tag: 'head', bytes: head },
    { tag: 'maxp', bytes: buildMaxp(font.numGlyphs, stats) },
    { tag: 'glyf', bytes: glyf },
    { tag: 'loca', bytes: loca }
  )
  return buildSfnt(replaced)
}

/** TTF 原样返回；CFF 转 glyf 后返回新字节。 */
export function ensureTrueTypeOutlines(bytes: Uint8Array): { bytes: Uint8Array; converted: boolean } {
  if (bytes.length >= 4 && u32(bytes, 0) === 0x4f54544f) return { bytes: convertCffToTrueType(bytes), converted: true }
  return { bytes, converted: false }
}

/** 测试与诊断用：读取 SFNT 表目录。 */
export function hasGlyphOutlines(bytes: Uint8Array): boolean {
  if (bytes.length < 12 || u32(bytes, 0) !== 0x00010000) return false
  return tablesOf(bytes).some((table) => table.tag === 'glyf') && u16(bytes, 4) > 0
}
