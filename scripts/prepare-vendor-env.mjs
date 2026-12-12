#!/usr/bin/env node
/**
 * Prepare the vendored ppt-master Python environment.
 *
 * Creates skills/ppt-maker/vendor/.venv and installs the pinned requirements
 * (vendor/requirements.txt) into it. Idempotent: skips the install when the
 * marker file matches the current requirements hash.
 *
 * Usage: node scripts/prepare-vendor-env.mjs
 *
 * Environment overrides:
 *   PIP_INDEX  pip index URL (default: https://pypi.org/simple; set a mirror explicitly if needed)
 *   PYTHON     interpreter used to create the venv (must be >= MIN_PYTHON; otherwise auto-probed)
 *
 * The pinned wheels (uharfbuzz, Pillow) require Python >= 3.11, so the script
 * probes candidates and fails with an actionable message instead of letting pip
 * emit "No matching distribution found".
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VENDOR_DIR = path.join(PACKAGE_ROOT, 'skills', 'ppt-maker', 'vendor')
const VENV_DIR = path.join(VENDOR_DIR, '.venv')
const REQUIREMENTS = path.join(VENDOR_DIR, 'requirements.txt')
const MARKER = path.join(VENDOR_DIR, '.venv-ready.json')
const PIP_INDEX = process.env.PIP_INDEX || 'https://pypi.org/simple'

/** Minimum interpreter version required by vendor/requirements.txt pins. */
export const MIN_PYTHON = [3, 11]

/** Parse `Python 3.13.1` / `3.12` into [major, minor]; null when unparseable. */
export function parsePythonVersion(text) {
  const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(text ?? ''))
  if (!m) return null
  return [Number(m[1]), Number(m[2])]
}

export function versionAtLeast(version, min = MIN_PYTHON) {
  if (!version) return false
  return version[0] > min[0] || (version[0] === min[0] && version[1] >= min[1])
}

/**
 * Candidate interpreters, best first. `PYTHON` wins when set (and is then
 * version-checked rather than silently replaced).
 */
export function interpreterCandidates(env = process.env, platform = process.platform) {
  if (env.PYTHON) return [[env.PYTHON, []]]
  const win = platform === 'win32'
  const list = []
  if (win) for (const v of ['3.13', '3.12', '3.11']) list.push(['py', [`-${v}`]])
  for (const name of ['python3.13', 'python3.12', 'python3.11']) list.push([name, []])
  list.push([win ? 'python' : 'python3', []])
  if (win) list.push(['py', ['-3']])
  return list
}

/**
 * Pick the first candidate whose `--version` satisfies MIN_PYTHON.
 * `probe(cmd, args)` returns stdout+stderr text or null when the command is absent.
 * Returns { cmd, args, version } or { error, tried }.
 */
export function pickInterpreter(candidates, probe, min = MIN_PYTHON) {
  const tried = []
  for (const [cmd, args] of candidates) {
    const out = probe(cmd, args)
    const version = parsePythonVersion(out)
    tried.push({ cmd: [cmd, ...args].join(' '), version: version ? version.join('.') : null })
    if (versionAtLeast(version, min)) return { cmd, args, version }
  }
  return {
    error: `需要 Python >= ${min.join('.')}（vendor/requirements.txt 的 uharfbuzz/Pillow 轮子要求）。`
      + `已尝试：${tried.map((t) => `${t.cmd}=${t.version ?? '不可用'}`).join('、')}。`
      + `请安装 Python ${min.join('.')}+ 或用 PYTHON 环境变量指定解释器绝对路径后重跑。`,
    tried,
  }
}

function requirementsHash() {
  return createHash('sha256').update(readFileSync(REQUIREMENTS)).digest('hex')
}

function run(cmd, args, label) {
  const res = spawnSync(cmd, args, { stdio: 'inherit', cwd: VENDOR_DIR })
  if (res.status !== 0) {
    console.error(`[prepare-vendor-env] ${label} failed (exit ${res.status})`)
    process.exit(res.status ?? 1)
  }
}

function probeVersion(cmd, args) {
  const res = spawnSync(cmd, [...args, '--version'], { encoding: 'utf8' })
  if (res.error || res.status !== 0) return null
  return `${res.stdout ?? ''}${res.stderr ?? ''}`
}

function main() {
  const venvPython = process.platform === 'win32'
    ? path.join(VENV_DIR, 'Scripts', 'python.exe')
    : path.join(VENV_DIR, 'bin', 'python')

  const hash = requirementsHash()
  if (existsSync(venvPython) && existsSync(MARKER)) {
    try {
      const marker = JSON.parse(readFileSync(MARKER, 'utf8'))
      if (marker.requirementsSha256 === hash) {
        console.log('[prepare-vendor-env] venv already up to date')
        return
      }
    } catch {
      // fall through and rebuild
    }
  }

  if (!existsSync(venvPython)) {
    const picked = pickInterpreter(interpreterCandidates(), probeVersion)
    if (picked.error) {
      console.error(`[prepare-vendor-env] ${picked.error}`)
      process.exit(1)
    }
    console.log(`[prepare-vendor-env] using ${picked.cmd} ${picked.args.join(' ')} (Python ${picked.version.join('.')})`)
    run(picked.cmd, [...picked.args, '-m', 'venv', VENV_DIR], ' -m venv')
  } else {
    const v = parsePythonVersion(probeVersion(venvPython, []))
    if (!versionAtLeast(v)) {
      console.error(`[prepare-vendor-env] 现有 venv 的 Python 为 ${v ? v.join('.') : '未知'}，低于 ${MIN_PYTHON.join('.')}。`
        + `请删除 ${VENV_DIR} 后用 Python ${MIN_PYTHON.join('.')}+ 重跑。`)
      process.exit(1)
    }
  }

  console.log(`[prepare-vendor-env] installing pinned requirements (index: ${PIP_INDEX})`)
  const pip = spawnSync(venvPython, [
    '-m', 'pip', 'install', '--disable-pip-version-check',
    '--retries', '5', '--timeout', '60',
    '-i', PIP_INDEX, '-r', REQUIREMENTS,
  ], { stdio: 'inherit', cwd: VENDOR_DIR })
  if (pip.status !== 0) {
    console.error(`[prepare-vendor-env] pip install failed (exit ${pip.status})`)
    console.error('[prepare-vendor-env] 若报 ReadTimeoutError / No matching distribution found，多半是 wheel CDN 网络问题：'
      + '用 PIP_INDEX 指定可达镜像后重跑，例如 '
      + 'PIP_INDEX=https://pypi.tuna.tsinghua.edu.cn/simple node scripts/prepare-vendor-env.mjs')
    process.exit(pip.status ?? 1)
  }

  console.log('[prepare-vendor-env] verifying converter import')
  run(venvPython, ['-c', "import sys; sys.path.insert(0, r'" + path.join(VENDOR_DIR, 'ppt-master') + "'); from svg_to_pptx import create_pptx_with_native_svg; print('import ok')"], 'import check')

  const finalVersion = parsePythonVersion(probeVersion(venvPython, []))
  writeFileSync(MARKER, JSON.stringify({
    requirementsSha256: hash,
    pythonVersion: finalVersion ? finalVersion.join('.') : null,
    minPython: MIN_PYTHON.join('.'),
    pipIndex: PIP_INDEX,
    createdAt: new Date().toISOString(),
  }, null, 2) + '\n')
  console.log('[prepare-vendor-env] ready')
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invokedDirectly) main()