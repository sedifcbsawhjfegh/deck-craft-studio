/**
 * 离线兜底渠道：local-texture。
 *
 * 纯 Node（node:zlib）编码 PNG，不联网、不需要 Key、不依赖原生二进制。
 * 只生成适合背景 / 轮盘 hub / 扇段底纹的抽象素材，不伪造主体插画。
 * 同一 prompt + size + style 得到完全相同的字节，便于复现与测试。
 */
import { createHash } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import { pluginGeneratedLicense } from './license.js'
import { publishImageFile } from './save.js'
import type { GeneratedFile } from './types.js'

export type TextureStyle = 'gradient' | 'geometric' | 'grain' | 'ink'

export const TEXTURE_STYLES: readonly TextureStyle[] = ['gradient', 'geometric', 'grain', 'ink']

/** 单边与总像素上限，避免误传超大尺寸拖垮内存/CPU。 */
export const TEXTURE_MAX_SIDE = 2048
export const TEXTURE_MAX_PIXELS = 2048 * 2048

export interface TextureSize {
  width: number
  height: number
}

/** 解析并校验纹理尺寸；超限/格式错误返回 null。 */
export function parseTextureSize(size: string): TextureSize | null {
  const m = /^(\d{2,4})x(\d{2,4})$/i.exec(typeof size === 'string' ? size.trim() : '')
  if (!m) return null
  const width = Number(m[1])
  const height = Number(m[2])
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 16) return null
  if (width > TEXTURE_MAX_SIDE || height > TEXTURE_MAX_SIDE) return null
  if (width * height > TEXTURE_MAX_PIXELS) return null
  return { width, height }
}

/** 根据 prompt 选风格（有关键词就听关键词，否则由稳定哈希挑选）。 */
export function pickTextureStyle(prompt: string, requested?: string): TextureStyle {
  if (requested && (TEXTURE_STYLES as readonly string[]).includes(requested)) return requested as TextureStyle
  const p = prompt.toLowerCase()
  if (/水墨|晕染|ink|wash|watercolor/.test(p)) return 'ink'
  if (/纸纹|颗粒|纸张|grain|paper|noise/.test(p)) return 'grain'
  if (/几何|geometric|graphic|构成/.test(p)) return 'geometric'
  if (/渐变|gradient|柔和|背景/.test(p)) return 'gradient'
  const digest = createHash('sha256').update(`style|${prompt}`).digest()
  return TEXTURE_STYLES[digest[0] % TEXTURE_STYLES.length]
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedOf(prompt: string, size: string, style: string): number {
  const digest = createHash('sha256').update(`${prompt}\n${size}\n${style}`).digest()
  return digest.readUInt32BE(0)
}

type RGB = [number, number, number]

function hsl(h: number, s: number, l: number): RGB {
  const hue = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0
  let g = 0
  let b = 0
  if (hue < 60) [r, g, b] = [c, x, 0]
  else if (hue < 120) [r, g, b] = [x, c, 0]
  else if (hue < 180) [r, g, b] = [0, c, x]
  else if (hue < 240) [r, g, b] = [0, x, c]
  else if (hue < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v)
}

function mix(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t))
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k
  ]
}

function noise2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** 生成 RGB 像素缓冲（width*height*3）。 */
export function renderTexturePixels(prompt: string, width: number, height: number, style: TextureStyle): Uint8Array {
  const rnd = mulberry32(seedOf(prompt, `${width}x${height}`, style))
  const baseHue = rnd() * 360
  const accentHue = (baseHue + 35 + rnd() * 80) % 360
  const c1 = hsl(baseHue, 0.32 + rnd() * 0.18, 0.78)
  const c2 = hsl(accentHue, 0.35 + rnd() * 0.2, 0.55)
  const c3 = hsl((accentHue + 150) % 360, 0.28, 0.42)
  const lights: Array<{ x: number; y: number; r: number; col: RGB }> = []
  if (style === 'geometric') {
    for (let i = 0; i < 7; i += 1) {
      lights.push({ x: rnd(), y: rnd(), r: 0.08 + rnd() * 0.22, col: hsl((baseHue + i * 41) % 360, 0.45, 0.5 + rnd() * 0.2) })
    }
  }
  if (style === 'ink') {
    for (let i = 0; i < 6; i += 1) {
      lights.push({ x: rnd(), y: rnd(), r: 0.16 + rnd() * 0.34, col: hsl((baseHue + i * 17) % 360, 0.22, 0.2 + rnd() * 0.18) })
    }
  }
  const pixels = new Uint8Array(width * height * 3)
  const invW = 1 / Math.max(1, width - 1)
  const invH = 1 / Math.max(1, height - 1)
  for (let y = 0; y < height; y += 1) {
    const v = y * invH
    for (let x = 0; x < width; x += 1) {
      const u = x * invW
      let col: RGB
      if (style === 'gradient') {
        const t = 0.55 * u + 0.45 * v + 0.12 * Math.sin((u + v) * 3.1)
        col = t < 0.5 ? mix(c1, c2, t * 2) : mix(c2, c3, (t - 0.5) * 2)
      } else if (style === 'grain') {
        const base = mix(c1, c2, 0.25 + 0.5 * v)
        const n = (noise2(x, y, 17) - 0.5) * 26 + (noise2(Math.floor(x / 3), y, 5) - 0.5) * 8
        col = [base[0] + n, base[1] + n, base[2] + n]
      } else if (style === 'geometric') {
        const base = mix(c1, c2, 0.3 + 0.4 * u)
        col = base
        for (const l of lights) {
          const dx = (u - l.x) * (width / Math.max(width, height))
          const dy = (v - l.y) * (height / Math.max(width, height))
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d < l.r) col = mix(col, l.col, 0.72)
        }
        const diag = Math.abs(u - v)
        if (diag < 0.018) col = mix(col, [245, 240, 228], 0.65)
      } else {
        let base: RGB = [232, 222, 204]
        for (const l of lights) {
          const dx = (u - l.x) * 1.15
          const dy = (v - l.y) * 1.15
          const d = Math.sqrt(dx * dx + dy * dy)
          const falloff = Math.exp(-(d * d) / (l.r * l.r * 0.55))
          base = mix(base, l.col, falloff * 0.72)
        }
        const paper = (noise2(x, y, 31) - 0.5) * 10
        col = [base[0] + paper, base[1] + paper, base[2] + paper]
      }
      const idx = (y * width + x) * 3
      pixels[idx] = clampByte(col[0])
      pixels[idx + 1] = clampByte(col[1])
      pixels[idx + 2] = clampByte(col[2])
    }
  }
  return pixels
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  Buffer.from(data).copy(out, 8)
  const crc = crc32(out.subarray(4, 8 + data.length))
  out.writeUInt32BE(crc, 8 + data.length)
  return out
}

/** 把 RGB 像素编码为合法 8-bit RGB PNG。 */
export function encodePngRgb(pixels: Uint8Array, width: number, height: number): Buffer {
  if (pixels.length !== width * height * 3) throw new Error('像素缓冲长度与宽高不匹配')
  const stride = width * 3
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0 // filter: None
    Buffer.from(pixels.buffer, pixels.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type: RGB
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', new Uint8Array(0))
  ])
}

export interface LocalTextureOptions {
  prompt: string
  projectDir: string
  saveAs: string
  size: string
  overwrite?: boolean
  /** 指定风格；缺省根据 prompt 选择。 */
  style?: string
}

export const TEXTURE_WARNING = '已使用本地纹理底图（非 AI 插画）：由插件内置算法在本机离线生成，只适合背景/底纹，不含按提示词绘制的具体主体'

export async function generateWithLocalTexture(opts: LocalTextureOptions): Promise<GeneratedFile> {
  const parsed = parseTextureSize(opts.size)
  if (!parsed) {
    throw new Error(`local-texture 尺寸超出限制：宽高需在 16–${TEXTURE_MAX_SIDE} 之间且总像素不超过 ${TEXTURE_MAX_PIXELS}（收到 ${opts.size}）`)
  }
  const style = pickTextureStyle(opts.prompt, opts.style)
  const pixels = renderTexturePixels(opts.prompt, parsed.width, parsed.height, style)
  const png = encodePngRgb(pixels, parsed.width, parsed.height)
  return publishImageFile({
    projectDir: opts.projectDir,
    saveAs: opts.saveAs,
    data: new Uint8Array(png),
    provider: 'local-texture',
    format: 'raster',
    overwrite: opts.overwrite === true,
    quality: 'texture',
    degraded: true,
    license: pluginGeneratedLicense(),
    warnings: [`${TEXTURE_WARNING}（风格：${style}）`]
  })
}