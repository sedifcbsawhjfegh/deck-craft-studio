/**
 * 把生成渠道下载回来的字节安全写进工程 media/。
 *
 * 发布纪律：
 *   1. 先在同目录写临时文件并完成格式校验，再 rename 到正式文件，避免半截文件被 PPT 引用。
 *   2. 默认不覆盖已有素材；同名时自动分配 -2/-3 文件名，只有 overwrite:true 才替换。
 *   3. 0 字节、无法识别的图片/SVG 不发布。
 */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, extname } from 'node:path'
import { inspectPng } from './png.js'
import { aiGeneratedLicense } from './license.js'
import type { GeneratedFile, ImageLicenseInfo, ImageProvider, ImageQuality } from './types.js'

export function splitFileName(name: string): { stem: string; ext: string } {
  const ext = extname(name)
  return ext ? { stem: name.slice(0, -ext.length), ext } : { stem: name, ext: '' }
}

/** 在 overwrite=false 时分配不存在的文件名；overwrite=true 时原样返回。 */
export function allocateFileName(mediaDir: string, saveAs: string, overwrite = false): string {
  if (overwrite || !existsSync(join(mediaDir, saveAs))) return saveAs
  const { stem, ext } = splitFileName(saveAs)
  for (let i = 2; i < 10000; i += 1) {
    const candidate = `${stem}-${i}${ext}`
    if (!existsSync(join(mediaDir, candidate))) return candidate
  }
  return `${stem}-${randomUUID().slice(0, 8)}${ext}`
}

/** 预分配最终路径（豆包 CLI 需要在启动前知道写入位置）。 */
export function planMediaPath(projectDir: string, saveAs: string, overwrite = false): { mediaDir: string; name: string; absolutePath: string } {
  const mediaDir = join(projectDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  const name = allocateFileName(mediaDir, saveAs, overwrite)
  return { mediaDir, name, absolutePath: join(mediaDir, name) }
}

export type RasterKind = 'png' | 'jpeg' | 'webp' | 'gif'

/** 识别常见位图签名；只用于拒绝错误/截断响应，不做格式转码。 */
export function sniffRaster(data: Uint8Array): RasterKind | null {
  if (data.byteLength < 12) return null
  const b = data
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg'
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'gif'
  if (
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return 'webp'
  }
  return null
}

function assertNonEmpty(data: Uint8Array, provider: string): void {
  if (!(data instanceof Uint8Array) || data.byteLength === 0) {
    throw new Error(`${provider} 返回了空文件（0 字节）`)
  }
}

/** 同目录临时文件 + rename；失败时清理临时文件，不碰正式目标。 */
function atomicPublish(absolutePath: string, data: Uint8Array): void {
  const tmp = `${absolutePath}.tmp-${randomUUID().slice(0, 8)}`
  try {
    writeFileSync(tmp, data)
    renameSync(tmp, absolutePath)
  } catch (err) {
    rmSync(tmp, { force: true })
    throw err
  }
}

export interface SaveImageOptions {
  projectDir: string
  provider: ImageProvider
  data: Uint8Array
  /** 期望文件名（含扩展名）。 */
  saveAs: string
  overwrite?: boolean
  quality?: ImageQuality
  degraded?: boolean
  license?: ImageLicenseInfo
  /** svg 时校验 SVG 文本；默认按位图校验。 */
  format?: 'raster' | 'svg'
  warnings?: string[]
}

/** 校验并原子发布一张图片，返回统一产物结构。 */
export function publishImageFile(opts: SaveImageOptions): GeneratedFile {
  const { projectDir, provider, data, overwrite = false, format = 'raster' } = opts
  assertNonEmpty(data, provider)

  let width: number | null = null
  let height: number | null = null
  if (format === 'svg') {
    const text = Buffer.from(data).toString('utf8').trimStart()
    if (!/<svg[\s>]/i.test(text)) throw new Error(`${provider} 返回内容不是合法 SVG`)
  } else {
    const kind = sniffRaster(data)
    if (kind === null) throw new Error(`${provider} 返回内容不是受支持的图片（PNG/JPEG/WebP/GIF）`)
    if (kind === 'png') {
      const info = inspectPng(data)
      width = info?.width ?? null
      height = info?.height ?? null
    }
  }

  const { mediaDir, name, absolutePath } = planMediaPath(projectDir, opts.saveAs, overwrite)
  atomicPublish(absolutePath, data)

  return {
    provider,
    path: `media/${name}`,
    absolutePath,
    bytes: data.byteLength,
    width,
    height,
    quality: opts.quality ?? 'generated',
    degraded: opts.degraded ?? false,
    license: opts.license ?? aiGeneratedLicense(provider),
    warnings: opts.warnings ?? []
  }
}

/** 兼容旧调用：保存位图。 */
export function saveMediaFile(
  projectDir: string,
  saveAs: string,
  data: Uint8Array,
  provider: ImageProvider,
  extra: Partial<Pick<SaveImageOptions, 'overwrite' | 'quality' | 'degraded' | 'license' | 'warnings'>> = {}
): GeneratedFile {
  return publishImageFile({ projectDir, saveAs, data, provider, format: 'raster', ...extra })
}

/** 统一把 HTTP 错误体裁短，避免把整页 HTML 塞进工具返回。 */
export function shortBody(text: string, max = 200): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}
