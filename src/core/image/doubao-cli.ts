/**
 * 渠道一（优先）：豆包 CLI —— 免费、无需 API Key，需要本机装有 `doubao` CLI 且已用豆包账号登录。
 *
 * 实测用法（2026-12-16）：
 *   doubao auth status                      → 输出含「登录成功」= 已登录
 *   doubao --service-status / --service-start   → 后台服务未开时先起服务
 *   doubao -C <dir> -p "<提示词>" --output-format json --permission-mode always_allow
 * 返回 JSON 的 result.content 是落盘后的绝对路径；耗时约 1–3 分钟（超时放 300s）。
 *
 * 注意：npm 包 @bytedance/doubao-cli 的 LICENSE 为「北京春田知韵科技有限公司…All rights reserved」，
 * 没有再分发授权，所以本插件不内置它，只做探测与引导安装。
 */
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { delimiter, isAbsolute, join } from 'node:path'
import { redactSensitive } from './config.js'
import { aiGeneratedLicense } from './license.js'
import { publishImageFile } from './save.js'
import type { CommandRunner, RunResult } from './run.js'
import { runCommand } from './run.js'
import type { GeneratedFile, ProviderProbe } from './types.js'

export const DOUBAO_INSTALL_FIX = 'npm install -g @bytedance/doubao-cli --foreground-scripts'
export const DOUBAO_LOGIN_FIX = '在终端执行 doubao login（用豆包账号扫码/登录）后重试'
export const DOUBAO_SERVICE_FIX = '豆包已登录但后台服务未开启；经你确认后可执行 doubao --service-start，或由后续配置向导中的固定动作启动'
export const DOUBAO_PLATFORM_FIX = '豆包 CLI 仅支持 Windows x64 / macOS Apple Silicon / Linux x64'
/** 实测一次约 2 分 11 秒。 */
export const DOUBAO_GENERATE_TIMEOUT_MS = 300_000
export const DOUBAO_UPDATE_FIX = 'npm install -g @bytedance/doubao-cli --foreground-scripts'

/** 已知兼容范围：2.x，实测最高版本 2.38.4。范围外只给 warning，不直接判死。 */
export const DOUBAO_KNOWN_MIN_VERSION = '2.0.0'
export const DOUBAO_KNOWN_MAX_VERSION = '2.38.4'

export type DoubaoVersionStatus = 'verified' | 'newer_untested' | 'older_untested' | 'unknown'

export interface DoubaoVersionAssessment {
  status: DoubaoVersionStatus
  warning: string | null
}

function parseSemver(value: string): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:[-+][\w.-]+)?$/.exec(value.trim())
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

function compareSemver(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1
  }
  return 0
}

/**
 * 判断豆包 CLI 版本是否在已知兼容范围内。
 * - 2.0.0–2.38.4：verified，无提示；
 * - 高于 2.38.4（含 3.x）或低于 2.0.0：给 warning，仍允许尝试；
 * - 读不到或解析不了版本：unknown，同样只给 warning，不阻断探测。
 */
export function assessDoubaoVersion(version: string | null | undefined): DoubaoVersionAssessment {
  if (typeof version !== 'string' || version.trim() === '') {
    return {
      status: 'unknown',
      warning: `无法读取豆包 CLI 版本；仍会尝试使用，若探测或生图异常，请运行 ${DOUBAO_UPDATE_FIX} 更新后重试`
    }
  }
  const parsed = parseSemver(version)
  if (parsed === null) {
    return {
      status: 'unknown',
      warning: `无法解析豆包 CLI 版本（${version}）；仍会尝试使用，若探测或生图异常，请运行 ${DOUBAO_UPDATE_FIX} 更新后重试`
    }
  }
  const min = parseSemver(DOUBAO_KNOWN_MIN_VERSION)!
  const max = parseSemver(DOUBAO_KNOWN_MAX_VERSION)!
  if (compareSemver(parsed, min) < 0) {
    return {
      status: 'older_untested',
      warning: `豆包 CLI 版本 ${version} 低于已知兼容范围（${DOUBAO_KNOWN_MIN_VERSION}–${DOUBAO_KNOWN_MAX_VERSION}）；仍会尝试使用，若探测或生图异常，请运行 ${DOUBAO_UPDATE_FIX} 更新`
    }
  }
  if (compareSemver(parsed, max) > 0) {
    return {
      status: 'newer_untested',
      warning: `豆包 CLI 版本 ${version} 高于已实测版本 ${DOUBAO_KNOWN_MAX_VERSION}，行为兼容性未验证；仍会尝试使用，若异常请核对 CLI 更新说明或回退到已验证版本`
    }
  }
  return { status: 'verified', warning: null }
}

/** 豆包 CLI 支持 platform-arch 组合（与 npm 包真二进制下载矩阵一致）。 */
export function doubaoPlatformSupported(platform: string, arch: string): boolean {
  return (platform === 'win32' && arch === 'x64') || (platform === 'darwin' && arch === 'arm64') || (platform === 'linux' && arch === 'x64')
}

/**
 * 把 doubao 命令解析成具体 argv（照抄 doubao-cli.js 的逻辑，不 import 该包）。
 * Windows 优先走 `node <APPDATA>\npm\node_modules\@bytedance\doubao-cli\scripts\run.cjs`。
 */
export function resolveDoubaoCommand(env: NodeJS.ProcessEnv = process.env, platform: string = process.platform, exists: (p: string) => boolean = existsSync): string[] {
  if (platform === 'win32') {
    const runCjs = join(env.APPDATA || '', 'npm', 'node_modules', '@bytedance', 'doubao-cli', 'scripts', 'run.cjs')
    if (exists(runCjs)) return [process.execPath, runCjs]
    for (const dir of (env.PATH || env.Path || '').split(delimiter)) {
      if (!dir) continue
      const candidate = join(dir, 'node_modules', '@bytedance', 'doubao-cli', 'scripts', 'run.cjs')
      if (exists(candidate)) return [process.execPath, candidate]
    }
  }
  return ['doubao']
}

function combined(result: RunResult): string {
  return `${result.stdout}\n${result.stderr}`.trim()
}

export interface DoubaoProbeDetails {
  platformSupported: boolean
  commandPrefix: string[]
  installed: boolean | null
  version: string | null
  versionStatus: DoubaoVersionStatus | null
  versionWarning: string | null
  loggedIn: boolean | null
  serviceOn: boolean | null
}

export interface DoubaoDetailedProbe {
  probe: ProviderProbe
  details: DoubaoProbeDetails
}

/**
 * 探测豆包 CLI：平台 → 是否安装 → 版本 → 是否登录 → 后台服务（只读，不启动）。
 */
export async function probeDoubaoCliDetailed(opts: { run?: CommandRunner; env?: NodeJS.ProcessEnv; platform?: string; arch?: string } = {}): Promise<DoubaoDetailedProbe> {
  const { run = runCommand, env = process.env, platform = process.platform, arch = process.arch } = opts
  const prefix = resolveDoubaoCommand(env, platform)
  const details: DoubaoProbeDetails = {
    platformSupported: doubaoPlatformSupported(platform, arch),
    commandPrefix: prefix,
    installed: null,
    version: null,
    versionStatus: null,
    versionWarning: null,
    loggedIn: null,
    serviceOn: null
  }
  if (!details.platformSupported) {
    details.installed = false
    return { probe: { provider: 'doubao-cli', ready: false, code: 'unsupported_platform', reason: `平台不支持（${platform}-${arch}）`, fix: DOUBAO_PLATFORM_FIX }, details }
  }
  const auth = await run([...prefix, 'auth', 'status'], { timeoutMs: 20_000 })
  if (auth.error && !auth.code && /ENOENT|not found/i.test(auth.error)) {
    details.installed = false
    return { probe: { provider: 'doubao-cli', ready: false, code: 'not_installed', reason: 'CLI 未安装', fix: DOUBAO_INSTALL_FIX }, details }
  }
  details.installed = true
  const ver = await run([...prefix, '--version'], { timeoutMs: 10_000 })
  const verText = combined(ver)
  if (ver.ok || verText) {
    const m = /\d+\.\d+\.\d+(?:[-+][\w.-]+)?/.exec(verText)
    if (m) details.version = m[0]
  }
  const assessment = assessDoubaoVersion(details.version)
  details.versionStatus = assessment.status
  details.versionWarning = assessment.warning
  const versionWarnings = assessment.warning ? [assessment.warning] : []
  const authText = combined(auth)
  if (!authText.includes('登录成功')) {
    if (/未登录|请.*登录|登录.*(过期|失效)|login/i.test(authText)) {
      details.loggedIn = false
      return { probe: { provider: 'doubao-cli', ready: false, code: 'not_logged_in', reason: 'CLI 未登录或登录已失效', fix: DOUBAO_LOGIN_FIX, warnings: versionWarnings }, details }
    }
    return {
      probe: {
        provider: 'doubao-cli',
        ready: false,
        code: 'unavailable',
        reason: 'CLI 不可用（auth status 失败）',
        fix: `先确认已安装并登录：${DOUBAO_INSTALL_FIX}；${DOUBAO_LOGIN_FIX}`,
        warnings: versionWarnings
      },
      details
    }
  }
  details.loggedIn = true
  // 已登录只做服务状态只读探测；不在探测阶段擅自启动后台服务。
  const status = await run([...prefix, '--service-status'], { timeoutMs: 20_000 })
  if (!combined(status).includes('已开启')) {
    details.serviceOn = false
    return { probe: { provider: 'doubao-cli', ready: false, code: 'service_stopped', reason: 'CLI 已登录，但后台服务未开启', fix: DOUBAO_SERVICE_FIX, warnings: versionWarnings }, details }
  }
  details.serviceOn = true
  return { probe: { provider: 'doubao-cli', ready: true, code: 'ready', warnings: versionWarnings }, details }
}

/** 兼容入口：只返回就绪探测结果。 */
export async function probeDoubaoCli(opts: { run?: CommandRunner; env?: NodeJS.ProcessEnv; platform?: string; arch?: string } = {}): Promise<ProviderProbe> {
  return (await probeDoubaoCliDetailed(opts)).probe
}

/** 提示词模板：必须写明绝对保存路径（CLI 内部用 Bash 从 CDN 下载到该路径）。 */
export function buildDoubaoPrompt(prompt: string, absoluteSavePath: string, size?: string): string {
  const sizeHint = size ? `，画面尺寸 ${size}` : ''
  return `请生成一张图片：${prompt}${sizeHint}。把生成的图片保存到 ${absoluteSavePath}（PNG 格式）。完成后只回复文件路径。`
}

/** 解析 `--output-format json` 的输出：抽出 result.content 文本与 is_error。 */
export function parseDoubaoOutput(stdout: string): { ok: boolean; content: string; message?: string } {
  const text = stdout.trim()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) return { ok: false, content: '', message: '豆包 CLI 输出不是 JSON' }
    try {
      parsed = JSON.parse(text.slice(start, end + 1))
    } catch {
      return { ok: false, content: '', message: '豆包 CLI 输出不是 JSON' }
    }
  }
  const obj = (parsed ?? {}) as Record<string, unknown>
  const result = obj.result as Record<string, unknown> | undefined
  const content = typeof result?.content === 'string' ? result.content : typeof obj.content === 'string' ? obj.content : ''
  if (obj.is_error === true || obj.subtype === 'error') {
    return { ok: false, content, message: content || String(obj.subtype ?? '豆包 CLI 报告失败') }
  }
  return { ok: true, content }
}

/** 从文本里提取绝对路径（优先 Windows 盘符路径，其次 POSIX 路径）。 */
export function extractAbsolutePath(text: string): string | null {
  const win = /[A-Za-z]:\\[^\r\n"'<>|*?]+?\.(?:png|jpg|jpeg|webp)/i.exec(text)
  if (win) return win[0].trim()
  const posix = /\/(?:[^\s"'<>|*?]+\/)*[^\s"'<>|*?]+\.(?:png|jpg|jpeg|webp)/i.exec(text)
  if (posix) return posix[0].trim()
  return null
}

export interface DoubaoGenerateOptions {
  prompt: string
  /** 工程绝对路径。 */
  projectDir: string
  /** media/ 下的文件名。 */
  saveAs: string
  size?: string
  overwrite?: boolean
  run?: CommandRunner
  env?: NodeJS.ProcessEnv
  platform?: string
  timeoutMs?: number
}

/** 调豆包 CLI 生成一张图并校验落盘，返回 GeneratedFile；失败抛 Error（由编排层包装）。 */
export async function generateWithDoubao(opts: DoubaoGenerateOptions): Promise<GeneratedFile> {
  const { prompt, projectDir, saveAs, size, overwrite = false, env = process.env, platform = process.platform, timeoutMs = DOUBAO_GENERATE_TIMEOUT_MS } = opts
  const run = opts.run ?? runCommand
  const mediaDir = join(projectDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  // 先让 CLI 写隐藏临时文件；校验通过后再原子发布为正式素材，避免失败留下同名坏图。
  const tmpName = `.deck-image-${randomUUID().slice(0, 8)}.png`
  const expectPath = join(mediaDir, tmpName)
  const argv = [
    ...resolveDoubaoCommand(env, platform),
    '-C',
    projectDir,
    '-p',
    buildDoubaoPrompt(prompt, expectPath, size),
    '--output-format',
    'json',
    '--permission-mode',
    'always_allow'
  ]
  const result = await run(argv, { timeoutMs, cwd: projectDir })
  if (result.error && /timeout/i.test(result.error)) {
    rmSync(expectPath, { force: true })
    throw new Error(`豆包 CLI 超时（${Math.round(timeoutMs / 1000)} 秒未完成）；生图通常需 1–3 分钟，可重试或改用其他渠道`)
  }
  if (!result.ok) {
    rmSync(expectPath, { force: true })
    const tail = redactSensitive(combined(result).slice(-300))
    throw new Error(`豆包 CLI 执行失败（退出码 ${String(result.code ?? result.error ?? '?')}）：${tail || '无输出'}`)
  }
  const parsed = parseDoubaoOutput(result.stdout)
  if (!parsed.ok) {
    rmSync(expectPath, { force: true })
    throw new Error(`豆包 CLI 返回失败：${parsed.message ?? '未知原因'}`)
  }

  // 落盘位置：优先约定临时路径；CLI 存到了别处就取 result.content 里的绝对路径读取后发布。
  let sourcePath: string | null = null
  if (existsSync(expectPath)) sourcePath = expectPath
  else {
    const reported = extractAbsolutePath(parsed.content)
    if (reported && isAbsolute(reported) && existsSync(reported)) sourcePath = reported
  }
  if (sourcePath === null) {
    rmSync(expectPath, { force: true })
    throw new Error(`豆包 CLI 报告完成，但图片没有落到约定位置（result.content：${redactSensitive(parsed.content.slice(0, 200))}）`)
  }

  try {
    const data = readFileSync(sourcePath)
    const file = publishImageFile({
      projectDir,
      saveAs,
      data: new Uint8Array(data),
      provider: 'doubao-cli',
      format: 'raster',
      overwrite,
      quality: 'generated',
      degraded: false,
      license: aiGeneratedLicense('doubao-cli')
    })
    return file
  } catch (err) {
    throw new Error(`豆包 CLI 产物校验或发布失败：${err instanceof Error ? err.message : String(err)}`)
  } finally {
    // 约定临时文件一定清理；CLI 写到用户可见其他路径的外部产物不擅自删除。
    rmSync(expectPath, { force: true })
  }
}

/** 测试用：生成一个最小合法 PNG 头（33 字节，IHDR 带指定宽高），避免测试依赖真实生图。 */
export function minimalPng(width = 1, height = 1): Buffer {
  const buf = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0)
  buf.writeUInt32BE(13, 8)
  buf.write('IHDR', 12, 'ascii')
  buf.writeUInt32BE(width, 16)
  buf.writeUInt32BE(height, 20)
  return buf
}