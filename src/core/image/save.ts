/**
 * 把生成渠道下载回来的字节写进工程 media/ 并做最小校验。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inspectPng } from './png.js'
import type { GeneratedFile, ImageProvider } from './types.js'

export function saveMediaFile(projectDir: string, saveAs: string, data: Uint8Array, provider: ImageProvider): GeneratedFile {
  if (!(data instanceof Uint8Array) || data.byteLength === 0) {
    throw new Error(`${provider} 返回了空文件（0 字节）`)
  }
  const mediaDir = join(projectDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  const absolutePath = join(mediaDir, saveAs)
  writeFileSync(absolutePath, data)
  const png = inspectPng(data)
  return {
    provider,
    path: `media/${saveAs}`,
    absolutePath,
    bytes: data.byteLength,
    width: png?.width ?? null,
    height: png?.height ?? null,
    warnings: []
  }
}

/** 统一把 HTTP 错误体裁短，避免把整页 HTML 塞进工具返回。 */
export function shortBody(text: string, max = 200): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}