/**
 * 位图校验（零依赖）：PNG 签名 + IHDR 宽高；以及通用字节校验。
 */
export interface PngInfo {
  bytes: number
  width: number
  height: number
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/**
 * 校验 PNG：签名 8 字节 + 第一个 chunk 必须是 IHDR（长度 ≥ 13），读出宽高（大端 u32）。
 * 任何一项不符返回 null（不抛）。
 */
export function inspectPng(data: Uint8Array): PngInfo | null {
  if (!(data instanceof Uint8Array) || data.length < 24) return null
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (data[i] !== PNG_SIGNATURE[i]) return null
  }
  // 偏移 8：chunk 长度（4）| 类型（4）| 宽（4）| 高（4）
  const type = String.fromCharCode(data[12], data[13], data[14], data[15])
  if (type !== 'IHDR') return null
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const width = view.getUint32(16, false)
  const height = view.getUint32(20, false)
  if (width <= 0 || height <= 0) return null
  return { bytes: data.byteLength, width, height }
}

/** 只认文件头，不读像素；给「是不是 PNG」的快速判定。 */
export function isPng(data: Uint8Array): boolean {
  return data.length >= 8 && PNG_SIGNATURE.every((b, i) => data[i] === b)
}