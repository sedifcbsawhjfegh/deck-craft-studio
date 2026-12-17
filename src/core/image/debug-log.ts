/**
 * opt-in 配图诊断日志（P3）。
 *
 * 默认完全关闭；只有显式设置环境变量 DECK_CRAFT_IMAGE_DEBUG=1/true 才写文件。
 * 日志只记录：阶段、渠道、耗时、状态/错误分类、平台与脱敏后的短摘要。
 * 绝不记录：完整 API Key、 Authorization 头、带签名的下载 URL、完整提示词或请求体。
 * 写日志失败一律吞掉，不能影响生图主流程。
 */
import { appendFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { configDir, redactSensitive } from './config.js'

export const IMAGE_DEBUG_ENV = 'DECK_CRAFT_IMAGE_DEBUG'
export const IMAGE_DEBUG_LOG_NAME = 'image-debug.log'

export interface ImageDebugFields {
  stage: string
  provider?: string
  operation?: string
  ok?: boolean
  status?: string
  code?: string
  quality?: string
  durationMs?: number
  errorClass?: string
  detail?: string
}

export function isImageDebugEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env[IMAGE_DEBUG_ENV]
  if (typeof value !== 'string') return false
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase())
}

export function imageDebugLogFile(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(configDir(env), IMAGE_DEBUG_LOG_NAME)
}

export function writeImageDebugLog(fields: ImageDebugFields, env: NodeJS.ProcessEnv = process.env): void {
  if (!isImageDebugEnabled(env)) return
  const record: Record<string, unknown> = {
    time: new Date().toISOString(),
    platform: process.platform,
    arch: process.arch,
    ...fields
  }
  if (typeof fields.detail === 'string') {
    record.detail = redactSensitive(fields.detail).slice(0, 240)
  }
  for (const key of Object.keys(record)) {
    if (record[key] === undefined) delete record[key]
  }
  try {
    mkdirSync(configDir(env), { recursive: true })
    appendFileSync(imageDebugLogFile(env), `${JSON.stringify(record)}\n`, 'utf8')
  } catch {
    /* 诊断日志失败绝不影响主流程。 */
  }
}

/** 只取错误类型，不取可能带敏感信息的 message。 */
export function errorClassOf(err: unknown): string {
  if (err instanceof Error) return err.name || 'Error'
  return typeof err === 'string' ? 'StringError' : typeof err
}