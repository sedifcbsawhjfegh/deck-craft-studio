/**
 * 随包 SVG 环境准备脚本的守卫测试。
 *
 * 守两件事：
 * 1. 解释器挑选与版本闸——requirements.txt 的 uharfbuzz/Pillow 轮子要求 Python >= 3.11，
 *    脚本必须自己判定并给出可执行的报错，而不是把 pip 的
 *    "No matching distribution found" 抛给用户。
 * 2. 默认 pip 源必须是 pypi.org——公开分发的包不能默认走第三方镜像。
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  MIN_PYTHON,
  interpreterCandidates,
  parsePythonVersion,
  pickInterpreter,
  versionAtLeast,
} from '../scripts/prepare-vendor-env.mjs'

const SCRIPT = path.resolve(__dirname, '..', 'scripts', 'prepare-vendor-env.mjs')

describe('prepare-vendor-env 版本闸', () => {
  it('解析 python --version 输出', () => {
    expect(parsePythonVersion('Python 3.13.1')).toEqual([3, 13])
    expect(parsePythonVersion('Python 3.10.11\n')).toEqual([3, 10])
    expect(parsePythonVersion('3.11')).toEqual([3, 11])
    expect(parsePythonVersion('command not found')).toBeNull()
    expect(parsePythonVersion(undefined)).toBeNull()
  })

  it('最低版本是 3.11，边界判定正确', () => {
    expect(MIN_PYTHON).toEqual([3, 11])
    expect(versionAtLeast([3, 10])).toBe(false)
    expect(versionAtLeast([3, 11])).toBe(true)
    expect(versionAtLeast([3, 13])).toBe(true)
    expect(versionAtLeast([4, 0])).toBe(true)
    expect(versionAtLeast(null)).toBe(false)
  })

  it('跳过过旧解释器，挑第一个达标的', () => {
    const probe = (cmd: string, args: string[]) => {
      const key = [cmd, ...args].join(' ')
      if (key === 'py -3.13') return null // 未装 3.13
      if (key === 'py -3.12') return 'Python 3.12.7'
      if (key === 'python') return 'Python 3.10.11'
      return null
    }
    const picked = pickInterpreter(interpreterCandidates({}, 'win32'), probe)
    expect(picked.error).toBeUndefined()
    expect(picked.cmd).toBe('py')
    expect(picked.args).toEqual(['-3.12'])
    expect(picked.version).toEqual([3, 12])
  })

  it('全部过旧时给出可执行报错，而不是静默继续', () => {
    const picked = pickInterpreter([['python', []]], () => 'Python 3.10.11')
    expect(picked.cmd).toBeUndefined()
    expect(picked.error).toContain('3.11')
    expect(picked.error).toContain('PYTHON')
    expect(picked.tried).toEqual([{ cmd: 'python', version: '3.10' }])
  })

  it('PYTHON 覆盖优先且仍受版本闸约束', () => {
    const candidates = interpreterCandidates({ PYTHON: 'C:/py310/python.exe' }, 'win32')
    expect(candidates).toEqual([['C:/py310/python.exe', []]])
    const picked = pickInterpreter(candidates, () => 'Python 3.10.11')
    expect(picked.error).toContain('3.11')
  })
})

describe('prepare-vendor-env 分发默认值', () => {
  it('默认 pip 源是 pypi.org，镜像只能显式指定', () => {
    const text = readFileSync(SCRIPT, 'utf8')
    expect(text).toContain("process.env.PIP_INDEX || 'https://pypi.org/simple'")
    expect(text).not.toMatch(/\|\|\s*'https:\/\/pypi\.(tuna|aliyun|douban)/)
  })

  it('requirements 的钉版与版本闸一致（uharfbuzz 0.57 需要 3.11+）', () => {
    const req = readFileSync(path.resolve(__dirname, '..', 'skills', 'ppt-maker', 'vendor', 'requirements.txt'), 'utf8')
    expect(req).toMatch(/^uharfbuzz==0\.57\.\d+$/m)
    expect(MIN_PYTHON.join('.')).toBe('3.11')
  })
})