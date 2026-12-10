/**
 * PowerPoint COM 实渲桥（Windows only）
 *
 * `ppt_render` 的 engine:"powerpoint" / "auto" 用它出「真图」：把引擎构建的
 * **未嵌字体** pptx 字节落到临时文件，交给本机 PowerPoint 逐页 Export 成 PNG。
 *
 * 为什么不在进程内直接画：PowerPoint 只有 COM 自动化一条路（Windows），
 * 且 LibreOffice 对 pattern / cropShape / softEdge / 渐变文字等特性会失真
 * （见 fidelity.ts 的实测表）。没有 PowerPoint 的环境必须显式降级，不能假装保真。
 *
 * 失败语义：任何不可用（非 Windows、没装 PowerPoint、被 WPS 抢注 COM、超时）
 * 都抛 `PowerPointUnavailableError`，由调用方降级回 LibreOffice 并如实告警。
 */
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export interface PowerPointRenderOptions {
  /** 引擎构建出的 pptx 字节（未嵌字体，与 LibreOffice 预览同源）。 */
  bytes: Uint8Array
  /** PNG 落盘目录。 */
  outDir: string
  /** 只渲染这些页（1 起）；缺省全部。 */
  pages?: number[]
  width?: number
  height?: number
  /** COM 整个过程的超时，默认 180s（PowerPoint 冷启动就要十几秒）。 */
  timeoutMs?: number
  /** 临时根目录（放临时 pptx）；缺省系统临时目录。 */
  tempRoot?: string
}

export interface PowerPointRenderedImage {
  page: number
  path: string
}

export class PowerPointUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PowerPointUnavailableError'
  }
}

/**
 * 内联 PowerShell 脚本：不依赖随包 .ps1 文件，避免打包路径与 EOL 漂移。
 * 参数全部经环境变量传入，规避引号转义问题。
 */
const POWERSHELL_SCRIPT = `
$ErrorActionPreference = 'Stop'
$app = $null
$pres = $null
try {
  $app = New-Object -ComObject PowerPoint.Application
  $pres = $app.Presentations.Open($env:DCS_COM_PPTX, $true, $false, $false)
  $count = $pres.Slides.Count
  $targets = @()
  if ($env:DCS_COM_PAGES -and $env:DCS_COM_PAGES.Trim() -ne '') {
    $targets = $env:DCS_COM_PAGES.Split(',') | ForEach-Object { [int]$_.Trim() }
  } else {
    $targets = 1..$count
  }
  $w = [int]$env:DCS_COM_W
  $h = [int]$env:DCS_COM_H
  foreach ($i in $targets) {
    if ($i -lt 1 -or $i -gt $count) { continue }
    $p = Join-Path $env:DCS_COM_OUT ('p{0:d2}.png' -f $i)
    $pres.Slides.Item($i).Export($p, 'PNG', $w, $h)
  }
  Write-Output ('OK ' + $count)
}
finally {
  if ($pres) { $pres.Close() }
  if ($app) { $app.Quit() }
}
`

function runPowerShell(script: string, env: Record<string, string>, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      {
        timeout: timeoutMs,
        windowsHide: true,
        env: { ...process.env, ...env },
        maxBuffer: 4 * 1024 * 1024
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = `${stderr || ''}${stdout || ''}`.trim() || error.message
          reject(new PowerPointUnavailableError(`PowerPoint COM 渲染失败：${detail}`))
          return
        }
        resolve(stdout)
      }
    )
    child.on('error', (err) => reject(new PowerPointUnavailableError(`无法启动 powershell.exe：${err.message}`)))
  })
}

/**
 * 用本机 PowerPoint 把 pptx 字节渲染成 PNG。成功返回每页图片路径。
 * 不可用时抛 PowerPointUnavailableError（调用方据此降级）。
 */
export async function renderPngWithPowerPoint(options: PowerPointRenderOptions): Promise<PowerPointRenderedImage[]> {
  if (process.platform !== 'win32') {
    throw new PowerPointUnavailableError('PowerPoint COM 实渲仅支持 Windows（当前平台 ' + process.platform + '）')
  }

  const tempRoot = options.tempRoot ?? os.tmpdir()
  await mkdir(tempRoot, { recursive: true })
  const workDir = await mkdtemp(path.join(tempRoot, 'dsh-com-'))
  const pptxPath = path.join(workDir, 'deck.pptx')
  await mkdir(options.outDir, { recursive: true })

  try {
    await writeFile(pptxPath, options.bytes)
    const stdout = await runPowerShell(
      POWERSHELL_SCRIPT,
      {
        DCS_COM_PPTX: pptxPath,
        DCS_COM_OUT: options.outDir,
        DCS_COM_PAGES: (options.pages ?? []).join(','),
        DCS_COM_W: String(options.width ?? 1280),
        DCS_COM_H: String(options.height ?? 720)
      },
      options.timeoutMs ?? 180_000
    )
    if (!stdout.includes('OK')) {
      throw new PowerPointUnavailableError('PowerPoint COM 未返回预期结果：' + stdout.trim())
    }
    const files = (await readdir(options.outDir)).filter((name) => /^p\d+\.png$/i.test(name)).sort()
    if (files.length === 0) {
      throw new PowerPointUnavailableError('PowerPoint COM 未产出任何 PNG')
    }
    return files.map((name) => ({
      page: Number(/^p(\d+)\.png$/i.exec(name)?.[1] ?? '0'),
      path: path.join(options.outDir, name)
    }))
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}
