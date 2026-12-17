/**
 * P2 白名单动作执行：install_doubao_cli / start_doubao_service / check_doubao_login。
 *
 * 安全边界：
 *   - argv 完全由代码固定生成，不接受模型/用户传命令、参数、URL 或包名。
 *   - 有副作用的动作必须 confirm:true；confirm 只对应当前一次 operation。
 *   - 不执行 doubao login（交互式登录交还用户），不使用 shell 拼接。
 *   - 执行后清探活缓存并重新探测，按真实状态报告，不把退出码 0 直接当成功。
 */
import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { redactSensitive } from './config.js'
import { errorClassOf, writeImageDebugLog } from './debug-log.js'
import { probeDoubaoCliDetailed, resolveDoubaoCommand, type DoubaoProbeDetails } from './doubao-cli.js'
import { defaultProbeCache, type ProbeCache } from './probe-cache.js'
import { runCommand, type CommandRunner } from './run.js'
import { DOUBAO_INSTALL_COMMAND, DOUBAO_SERVICE_COMMAND } from './setup.js'
import type { ProviderProbe, SetupOperation } from './types.js'

export const WHITELIST_OPERATIONS: readonly SetupOperation[] = ['install_doubao_cli', 'start_doubao_service', 'check_doubao_login']

export interface OperationSpec {
  operation: SetupOperation
  title: string
  detail: string
  commandPreview: string
  impact: string
  estimatedSeconds: string
  requiresConfirmation: boolean
}

export const OPERATION_SPECS: Record<SetupOperation, OperationSpec> = {
  install_doubao_cli: {
    operation: 'install_doubao_cli',
    title: '全局安装豆包 CLI',
    detail: '使用本机 npm 执行固定命令安装 @bytedance/doubao-cli；安装后重新探测是否真的可用。',
    commandPreview: DOUBAO_INSTALL_COMMAND,
    impact: '会在全局 npm 目录安装 @bytedance/doubao-cli 及其依赖，并可能下载平台二进制；不修改 npm 源或配置。',
    estimatedSeconds: '约 30–120 秒（取决于网络）',
    requiresConfirmation: true
  },
  start_doubao_service: {
    operation: 'start_doubao_service',
    title: '启动豆包后台服务',
    detail: '使用已解析的豆包命令执行固定启动动作 --service-start；只应在已登录且服务未开启时使用。',
    commandPreview: DOUBAO_SERVICE_COMMAND,
    impact: '在本机启动 doubao 后台服务进程；不修改账号、不安装软件。',
    estimatedSeconds: '约 5–30 秒',
    requiresConfirmation: true
  },
  check_doubao_login: {
    operation: 'check_doubao_login',
    title: '检查豆包登录状态',
    detail: '只读执行 doubao auth status，不登录、不修改状态；通常优先使用 doctor。',
    commandPreview: 'doubao auth status',
    impact: '只读检查，不改本机状态。',
    estimatedSeconds: '约 1–20 秒',
    requiresConfirmation: false
  }
}

export function isWhitelistedOperation(value: unknown): value is SetupOperation {
  return typeof value === 'string' && (WHITELIST_OPERATIONS as readonly string[]).includes(value)
}

/** 解析 npm：Windows 优先走同目录 npm-cli.js（避免 .cmd 经过 shell）。 */
export function resolveNpmCommand(env: NodeJS.ProcessEnv = process.env, platform: string = process.platform, exists: (p: string) => boolean = existsSync): string[] | null {
  const pathValue = env.PATH || env.Path || ''
  const dirs = pathValue.split(delimiter).filter(Boolean)
  if (platform === 'win32') {
    for (const dir of dirs) {
      const cli = join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js')
      if (exists(cli)) return [process.execPath, cli]
      const cmd = join(dir, 'npm.cmd')
      if (exists(cmd)) return [cmd]
    }
    return null
  }
  for (const dir of dirs) {
    const bin = join(dir, 'npm')
    if (exists(bin)) return [bin]
  }
  return ['npm']
}

export interface RunOperationDeps {
  run?: CommandRunner
  env?: NodeJS.ProcessEnv
  platform?: string
  arch?: string
  cwd?: string
  cache?: ProbeCache
  timeoutMs?: number
}

export interface RunOperationResult {
  ok: boolean
  action: 'run'
  executed: boolean
  operation: SetupOperation
  requiresConfirmation: boolean
  needsConfirmation?: boolean
  title: string
  detail: string
  commandPreview: string
  impact: string
  estimatedSeconds: string
  exitCode?: number | null
  timedOut?: boolean
  outputTail?: string
  probe?: ProviderProbe
  details?: DoubaoProbeDetails
  error?: { code: string; message: string }
}

function buildArgv(operation: SetupOperation, o: { env: NodeJS.ProcessEnv; platform: string; exists: (p: string) => boolean }): { argv: string[]; error?: { code: string; message: string } } {
  if (operation === 'install_doubao_cli') {
    const npm = resolveNpmCommand(o.env, o.platform, o.exists)
    if (npm === null) {
      return { argv: [], error: { code: 'NpmNotFound', message: '未找到本机 npm；请先安装 Node.js LTS（附 npm），再重新 doctor。' } }
    }
    return { argv: [...npm, 'install', '-g', '@bytedance/doubao-cli', '--foreground-scripts'] }
  }
  const prefix = resolveDoubaoCommand(o.env, o.platform, o.exists)
  if (operation === 'start_doubao_service') return { argv: [...prefix, '--service-start'] }
  return { argv: [...prefix, 'auth', 'status'] }
}

export async function runSetupOperation(
  operation: unknown,
  opts: RunOperationDeps & { confirm?: boolean; exists?: (p: string) => boolean } = {}
): Promise<RunOperationResult> {
  if (!isWhitelistedOperation(operation)) {
    return {
      ok: false,
      action: 'run',
      executed: false,
      operation: String(operation) as SetupOperation,
      requiresConfirmation: false,
      title: '不允许的操作',
      detail: '只支持 install_doubao_cli / start_doubao_service / check_doubao_login。',
      commandPreview: '',
      impact: '',
      estimatedSeconds: '',
      error: { code: 'OperationNotAllowed', message: 'operation 不在白名单中（不接受任意命令、参数、URL 或包名）' }
    }
  }
  const spec = OPERATION_SPECS[operation]
  const env = opts.env ?? process.env
  const platform = opts.platform ?? process.platform
  const arch = opts.arch ?? process.arch
  const run = opts.run ?? runCommand
  const cache = opts.cache ?? defaultProbeCache
  const exists = opts.exists ?? existsSync
  const base: RunOperationResult = {
    ok: false,
    action: 'run',
    executed: false,
    operation,
    requiresConfirmation: spec.requiresConfirmation,
    title: spec.title,
    detail: spec.detail,
    commandPreview: spec.commandPreview,
    impact: spec.impact,
    estimatedSeconds: spec.estimatedSeconds
  }
  if (spec.requiresConfirmation && opts.confirm !== true) {
    return { ...base, ok: true, needsConfirmation: true, detail: `${spec.detail} 尚未执行：需要用户明确确认后传 confirm:true。` }
  }

  const startedAt = Date.now()
  const built = buildArgv(operation, { env, platform, exists })
  if (built.error) {
    writeImageDebugLog({ stage: 'run', operation, ok: false, code: built.error.code, durationMs: Date.now() - startedAt }, env)
    return { ...base, error: built.error }
  }

  const timedOutDefault = operation === 'install_doubao_cli' ? 180_000 : 30_000
  const result = await run(built.argv, { timeoutMs: opts.timeoutMs ?? timedOutDefault, cwd: opts.cwd })
  const timedOut = Boolean(result.error && /timeout/i.test(result.error))
  const redacted = redactSensitive(`${result.stdout}\n${result.stderr}`.trim(), [])
  const outputTail = redacted.slice(-400)

  cache.clear('doubao:')
  const reprobed = await probeDoubaoCliDetailed({ run, env, platform, arch })
  const after = reprobed.probe
  let ok = false
  if (operation === 'install_doubao_cli') ok = reprobed.details.installed === true
  else if (operation === 'start_doubao_service') ok = reprobed.details.serviceOn === true
  else ok = after.ready === true

  const out: RunOperationResult = {
    ...base,
    ok,
    executed: true,
    commandPreview: built.argv.join(' '),
    exitCode: result.code,
    timedOut,
    outputTail,
    probe: after,
    details: reprobed.details
  }
  if (!ok) {
    const why = timedOut
      ? '命令超时，未确认成功'
      : operation === 'install_doubao_cli'
        ? reprobed.details.installed === false
          ? '命令已结束，但重新探测仍未找到豆包 CLI'
          : '命令已结束，但未能确认豆包 CLI 已安装'
        : operation === 'start_doubao_service'
          ? '命令已结束，但重新探测后台服务仍未开启'
          : `检查已完成，但豆包 CLI 当前不可用（${after.reason ?? after.code ?? '未知状态'}）`
    out.error = {
      code: timedOut ? 'OperationTimeout' : operation === 'check_doubao_login' ? 'NotReady' : 'OperationFailed',
      message: `${why}${result.error && !timedOut ? `：${redactSensitive(result.error, [])}` : ''}`
    }
  }
  writeImageDebugLog(
    {
      stage: 'run',
      operation,
      ok,
      status: out.error?.code ?? (ok ? 'ok' : 'failed'),
      errorClass: result.error ? errorClassOf(result.error) : undefined,
      durationMs: Date.now() - startedAt
    },
    env
  )
  return out
}