/**
 * 子进程执行器（豆包 CLI 用）。单独抽出来是为了让测试注入假 runner，不打真进程。
 */
import { spawn } from 'node:child_process'

export interface RunOptions {
  timeoutMs: number
  cwd?: string
}

export interface RunResult {
  /** 进程正常退出且退出码为 0。 */
  ok: boolean
  /** 退出码；被信号杀掉或根本没起来时为 null。 */
  code: number | null
  stdout: string
  stderr: string
  /** 起不来（ENOENT）、超时等基础设施错误。 */
  error?: string
}

export type CommandRunner = (argv: string[], opts: RunOptions) => Promise<RunResult>

const MAX_OUTPUT_BYTES = 4 * 1024 * 1024

/** 默认 runner：spawn + 收集 stdout/stderr + 超时杀进程。Windows 隐藏窗口。 */
export const runCommand: CommandRunner = (argv, opts) =>
  new Promise<RunResult>((resolve) => {
    const [command, ...args] = argv
    if (!command) {
      resolve({ ok: false, code: null, stdout: '', stderr: '', error: 'empty command' })
      return
    }
    let stdout = ''
    let stderr = ''
    let settled = false
    let timedOut = false
    const finish = (result: RunResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(command, args, { cwd: opts.cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (err) {
      resolve({ ok: false, code: null, stdout: '', stderr: '', error: (err as Error).message })
      return
    }
    const timer = setTimeout(() => {
      timedOut = true
      try {
        child.kill()
      } catch {
        /* 已退出 */
      }
    }, Math.max(1000, opts.timeoutMs))
    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT_BYTES) stdout += chunk.toString('utf8')
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT_BYTES) stderr += chunk.toString('utf8')
    })
    child.on('error', (err: Error) => {
      finish({ ok: false, code: null, stdout, stderr, error: err.message })
    })
    child.on('close', (code) => {
      if (timedOut) {
        finish({ ok: false, code, stdout, stderr, error: `timeout after ${opts.timeoutMs}ms` })
        return
      }
      finish({ ok: code === 0, code, stdout, stderr })
    })
  })