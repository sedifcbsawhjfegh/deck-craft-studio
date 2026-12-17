import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { configureProvider, verifyProviderKey } from '../src/core/image/key-verify.js'
import { ProbeCache } from '../src/core/image/probe-cache.js'
import { cachedDoubaoProbe } from '../src/core/image/probe-service.js'
import { runSetupOperation } from '../src/core/image/run-operations.js'
import { runSetup } from '../src/core/image/setup-flow.js'
import { stepsForDoubao, stepsForKeyed, DOUBAO_INSTALL_COMMAND } from '../src/core/image/setup.js'
import type { CommandRunner } from '../src/core/image/run.js'
import type { FetchLike, SetupStep } from '../src/core/image/types.js'
import { renderImageResult } from '../src/tools/deck-image-generate.js'

let work: string
let projectDir: string
let home: string
let appdata: string

beforeEach(() => {
  work = mkdtempSync(path.join(tmpdir(), 'deck-p2-'))
  projectDir = path.join(work, 'deck')
  home = path.join(work, 'dsh-home')
  appdata = path.join(work, 'appdata')
  mkdirSync(projectDir, { recursive: true })
  mkdirSync(appdata, { recursive: true })
})

afterEach(() => {
  rmSync(work, { recursive: true, force: true })
})

function makeDoubaoInstalled(): void {
  const runCjs = path.join(appdata, 'npm', 'node_modules', '@bytedance', 'doubao-cli', 'scripts', 'run.cjs')
  mkdirSync(path.dirname(runCjs), { recursive: true })
  writeFileSync(runCjs, '// stub')
}

const doubaoReadyRunner: CommandRunner = async (argv) => {
  const joined = argv.join(' ')
  if (joined.includes('auth status')) return { ok: true, code: 0, stdout: '登录成功', stderr: '' }
  if (joined.includes('--version')) return { ok: true, code: 0, stdout: '1.4.0', stderr: '' }
  if (joined.includes('--service-status')) return { ok: true, code: 0, stdout: '后台服务已开启', stderr: '' }
  if (joined.includes('--version') && argv[0] === 'node') return { ok: true, code: 0, stdout: '10.0.0', stderr: '' }
  if (joined.includes('--version')) return { ok: true, code: 0, stdout: '10.0.0', stderr: '' }
  return { ok: false, code: 1, stdout: '', stderr: '' }
}

const iconifyOkFetch: FetchLike = async () => new Response(JSON.stringify({ mdi: { license: { spdx: 'Apache-2.0' } } }), { status: 200 })

describe('P2 机器可读步骤', () => {
  it('豆包缺失步骤：固定顺序、去重、只有安装/启动需要确认，登录是人工步骤', () => {
    const steps = stepsForDoubao('not_installed')
    const ids = steps.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(['doubao.check-runtime', 'doubao.install', 'doubao.recheck-install', 'doubao.login', 'doubao.verify'])
    const install = steps.find((s) => s.id === 'doubao.install')!
    expect(install).toMatchObject({ kind: 'auto', operation: 'install_doubao_cli', requiresConfirmation: true, commandPreview: DOUBAO_INSTALL_COMMAND })
    expect(install.impact).toContain('全局')
    const login = steps.find((s) => s.id === 'doubao.login')!
    expect(login.kind).toBe('manual')
    expect(login.requiresConfirmation).toBe(false)
    expect(login.operation).toBeUndefined()
    expect(login.detail).toContain('不代跑交互式登录')
    expect(stepsForDoubao('ready')).toEqual([])
    expect(stepsForDoubao('service_stopped').map((s) => s.operation)).toEqual(['start_doubao_service', undefined])
  })

  it('硅基/商汤步骤包含打开控制台、人工创建 key、configure、验证', () => {
    for (const p of ['siliconflow', 'sensenova'] as const) {
      const steps = stepsForKeyed(p)
      expect(steps.map((s) => s.kind)).toEqual(['open', 'manual', 'configure', 'verify'])
      expect(new Set(steps.map((s) => s.id)).size).toBe(4)
      expect(steps[0].url).toMatch(/^https:\/\//)
      expect(steps[1].detail).not.toMatch(/1,500 次/)
    }
  })

  it('setup：有就绪渠道时返回已可生图且不制造步骤', async () => {
    makeDoubaoInstalled()
    const report = await runSetup(projectDir, {
      env: { DSH_HOME: home, APPDATA: appdata },
      platform: 'win32',
      arch: 'x64',
      run: doubaoReadyRunner,
      fetch: iconifyOkFetch,
      cache: new ProbeCache()
    })
    expect(report.ready).toBe(true)
    expect(report.recommendedProvider).toBe('doubao-cli')
    expect(report.steps).toEqual([])
    expect(report.message).toContain('已可生图')
  })

  it('setup：没有就绪渠道时只推荐豆包一条路径；明确指定硅基时只展示硅基', async () => {
    const runner: CommandRunner = async (argv) => {
      const joined = argv.join(' ')
      if (joined.includes('npm') || (argv[0] === 'node' && joined.includes('--version'))) return { ok: true, code: 0, stdout: '10.0.0', stderr: '' }
      return { ok: false, code: null, stdout: '', stderr: '', error: 'spawn doubao ENOENT' }
    }
    const opts = { env: { DSH_HOME: home, APPDATA: appdata }, platform: 'win32', arch: 'x64', run: runner, fetch: iconifyOkFetch, cache: new ProbeCache() }
    const report = await runSetup(projectDir, opts)
    expect(report.ready).toBe(false)
    expect(report.recommendedProvider).toBe('doubao-cli')
    expect(report.steps.some((s) => s.id === 'doubao.install')).toBe(true)
    expect(report.steps.some((s) => s.id.startsWith('siliconflow.'))).toBe(false)
    expect(report.steps.some((s) => s.id.startsWith('sensenova.'))).toBe(false)

    const sf = await runSetup(projectDir, { ...opts, provider: 'siliconflow' })
    expect(sf.recommendedProvider).toBe('siliconflow')
    expect(sf.steps.every((s) => s.id.startsWith('siliconflow.'))).toBe(true)
    expect(sf.steps.some((s) => s.id === 'doubao.install')).toBe(false)
  })
})

describe('P2 run 白名单与确认门禁', () => {
  it('不带 confirm：只返回预览，绝不调用 runner', async () => {
    let calls = 0
    const runner: CommandRunner = async () => {
      calls += 1
      return { ok: true, code: 0, stdout: '', stderr: '' }
    }
    const res = await runSetupOperation('install_doubao_cli', { confirm: false, run: runner, env: { APPDATA: appdata, PATH: '' }, platform: 'win32', cache: new ProbeCache() })
    expect(res.ok).toBe(true)
    expect(res.action).toBe('run')
    expect(res.executed).toBe(false)
    expect(res.needsConfirmation).toBe(true)
    const rendered = (renderImageResult({}, res as never) as Array<{ text: string }>).map((x) => x.text).join('\n')
    expect(rendered).toContain('需要你先确认')
    expect(rendered).toContain('尚未执行')
    expect(res.requiresConfirmation).toBe(true)
    expect(res.commandPreview).toContain('npm install -g @bytedance/doubao-cli --foreground-scripts')
    expect(res.impact).toContain('全局')
    expect(calls).toBe(0)
  })

  it('非白名单与注入输入被拒绝且不执行', async () => {
    let calls = 0
    const runner: CommandRunner = async () => {
      calls += 1
      return { ok: true, code: 0, stdout: '', stderr: '' }
    }
    for (const bad of ['rm -rf /', 'install_doubao_cli; whoami', 'doubao login', 'install_doubao_cli --registry http://evil']) {
      const res = await runSetupOperation(bad, { confirm: true, run: runner, env: { APPDATA: appdata }, platform: 'win32', cache: new ProbeCache() })
      expect(res.ok).toBe(false)
      expect(res.error?.code).toBe('OperationNotAllowed')
      expect(res.executed).toBe(false)
    }
    expect(calls).toBe(0)
  })

  it('confirm 后安装只执行固定 argv；重新探测按真实状态报告', async () => {
    const invoked: string[][] = []
    const runner: CommandRunner = async (argv) => {
      invoked.push(argv)
      const joined = argv.join(' ')
      if (joined.includes(' install ')) return { ok: true, code: 0, stdout: 'added 1 package', stderr: '' }
      if (joined.includes('auth status')) return { ok: false, code: null, stdout: '', stderr: '', error: 'spawn doubao ENOENT' }
      if (joined.includes('--service-status')) return { ok: true, code: 0, stdout: '后台服务已开启', stderr: '' }
      if (joined.includes('--version')) return { ok: true, code: 0, stdout: '1.0.0', stderr: '' }
      return { ok: false, code: 1, stdout: '', stderr: '' }
    }
    const cache = new ProbeCache()
    const res = await runSetupOperation('install_doubao_cli', {
      confirm: true,
      run: runner,
      env: { APPDATA: appdata, PATH: path.join(work, 'nodebin') },
      platform: 'win32',
      cache,
      exists: (p) => p.endsWith('npm-cli.js')
    })
    const installArgv = invoked.find((a) => a.join(' ').includes(' install '))!
    expect(installArgv.slice(-4)).toEqual(['install', '-g', '@bytedance/doubao-cli', '--foreground-scripts'])
    expect(installArgv.filter((a) => a === 'install').length).toBe(1)
    expect(installArgv).toContain('@bytedance/doubao-cli')
    expect(installArgv).toContain('--foreground-scripts')
    expect(installArgv.some((a) => a === 'login')).toBe(false)
    expect(invoked.some((a) => a.some((x) => /[;&|`$<>]/.test(x)))).toBe(false)
    // 环境里没有 run.cjs，仍然识别为未安装 → 不能因为退出码 0 就报成功
    expect(res.executed).toBe(true)
    expect(res.ok).toBe(false)
    expect(res.error?.message).toContain('仍未找到豆包 CLI')
    // 执行后缓存被清：后续缓存探测会重新执行探测并拿到真实状态，而不是旧缓存
    const cachedAfter = await cachedDoubaoProbe({ run: runner, env: { APPDATA: appdata, PATH: path.join(work, 'nodebin') }, platform: 'win32', arch: 'x64', cache })
    expect(cachedAfter.probe.code).toBe('not_installed')
    expect(invoked.filter((a) => a.join(' ').includes('auth status')).length).toBe(2)
  })

  it('服务未开时 confirm 后只执行固定 --service-start；登录由人完成，不调用交互式 login', async () => {
    makeDoubaoInstalled()
    let serviceOn = false
    const invoked: string[][] = []
    const runner: CommandRunner = async (argv) => {
      invoked.push(argv)
      const joined = argv.join(' ')
      if (joined.includes('--service-start')) {
        serviceOn = true
        return { ok: true, code: 0, stdout: 'started', stderr: '' }
      }
      if (joined.includes('auth status')) return { ok: true, code: 0, stdout: '登录成功', stderr: '' }
      if (joined.includes('--service-status')) return { ok: true, code: 0, stdout: serviceOn ? '后台服务已开启' : '未开启', stderr: '' }
      if (joined.includes('--version')) return { ok: true, code: 0, stdout: '1.0.0', stderr: '' }
      return { ok: true, code: 0, stdout: '', stderr: '' }
    }
    const cache = new ProbeCache()
    const res = await runSetupOperation('start_doubao_service', {
      confirm: true,
      run: runner,
      env: { APPDATA: appdata, PATH: '' },
      platform: 'win32',
      cache
    })
    expect(res.ok).toBe(true)
    expect(res.executed).toBe(true)
    expect(res.probe?.ready).toBe(true)
    const start = invoked.find((a) => a.includes('--service-start'))!
    expect(start.slice(-1)).toEqual(['--service-start'])
    expect(start.some((a) => a === 'login')).toBe(false)
    // 缓存中已是新状态；不清理的话会拿到之前的 service_stopped
    const again = await cachedDoubaoProbe({ run: runner, env: { APPDATA: appdata, PATH: '' }, platform: 'win32', arch: 'x64', cache })
    expect(again.probe.ready).toBe(true)
  })

  it('安装命令失败时不伪报成功', async () => {
    const runner: CommandRunner = async (argv) => {
      const joined = argv.join(' ')
      if (joined.includes(' install ')) return { ok: false, code: 1, stdout: '', stderr: 'EACCES permission denied' }
      if (joined.includes('auth status')) return { ok: false, code: null, stdout: '', stderr: '', error: 'spawn doubao ENOENT' }
      return { ok: false, code: 1, stdout: '', stderr: '' }
    }
    const res = await runSetupOperation('install_doubao_cli', {
      confirm: true,
      run: runner,
      env: { APPDATA: appdata, PATH: path.join(work, 'nodebin') },
      platform: 'win32',
      cache: new ProbeCache(),
      exists: (p) => p.endsWith('npm-cli.js')
    })
    expect(res.ok).toBe(false)
    expect(res.error?.message).toMatch(/仍未找到豆包 CLI/)
  })

  it('check_doubao_login 只读执行 auth status，不调用交互式 login', async () => {
    makeDoubaoInstalled()
    const invoked: string[][] = []
    const runner: CommandRunner = async (argv) => {
      invoked.push(argv)
      const joined = argv.join(' ')
      if (joined.includes('auth status')) return { ok: true, code: 0, stdout: '登录成功', stderr: '' }
      if (joined.includes('--version')) return { ok: true, code: 0, stdout: '1.0.0', stderr: '' }
      if (joined.includes('--service-status')) return { ok: true, code: 0, stdout: '后台服务已开启', stderr: '' }
      return { ok: false, code: 1, stdout: '', stderr: '' }
    }
    const res = await runSetupOperation('check_doubao_login', {
      run: runner,
      env: { APPDATA: appdata, PATH: '' },
      platform: 'win32',
      cache: new ProbeCache()
    })
    expect(res.ok).toBe(true)
    expect(res.requiresConfirmation).toBe(false)
    expect(res.executed).toBe(true)
    expect(invoked[0].slice(-2)).toEqual(['auth', 'status'])
    expect(invoked.some((a) => a.includes('login'))).toBe(false)
  })
})

describe('P2 configure 后验证', () => {
  it('硅基 200 → verified；401/403 → invalid_key；429/5xx/超时分类准确且 saved:true', async () => {
    const ok = await configureProvider('siliconflow', 'sk-valid-key-123456', {
      env: { DSH_HOME: home },
      fetch: async () => new Response(JSON.stringify({ data: [] }), { status: 200 })
    })
    expect(ok).toMatchObject({ saved: true, verified: true, formatOnly: false, status: 'verified', keyMasked: 'sk-v***' })
    expect(ok.config.image.siliconflow.apiKey).toBe('sk-valid-key-123456')

    const cases: Array<[number | 'timeout', string]> = [
      [401, 'invalid_key'],
      [403, 'invalid_key'],
      [429, 'rate_limited'],
      [503, 'server_error'],
      ['timeout', 'timeout']
    ]
    for (const [status, expected] of cases) {
      const v = await verifyProviderKey('siliconflow', 'sk-test-key-123456', {
        fetch: async () => {
          if (status === 'timeout') throw new Error('timeout after 15000ms')
          return new Response('err', { status })
        }
      })
      expect(v.saved).toBe(true)
      expect(v.verified).toBe(false)
      expect(v.status).toBe(expected)
      expect(JSON.stringify(v)).not.toContain('sk-test-key-123456')
    }
  })

  it('网络失败不误报 key 无效；商汤只做格式校验 formatOnly', async () => {
    const net = await verifyProviderKey('siliconflow', 'sk-test-key-123456', { fetch: async () => { throw new Error('ENOTFOUND api.siliconflow.cn') } })
    expect(net.status).toBe('network_error')
    expect(net.detail).toContain('不能据此判断 Key 无效')
    const sn = await verifyProviderKey('sensenova', 'sk-sense-key-123456', { fetch: async () => new Response('{}', { status: 200 }) })
    expect(sn).toMatchObject({ saved: true, verified: false, formatOnly: true, status: 'not_checked' })
    expect(sn.detail).toContain('仅完成格式校验')
  })

  it('格式非法时不写盘', async () => {
    await expect(configureProvider('siliconflow', 'Bearer sk-bad', { env: { DSH_HOME: home } })).rejects.toThrow(/apiKey/)
  })
})

describe('P2 render 与 SKILL 契约', () => {
  const textOf = (r: unknown): string => (r as Array<{ text: string }>).map((x) => x.text).join('\n')

  it('texture 首行明确写非 AI 插画', () => {
    const out = renderImageResult({}, { ok: true, provider: 'local-texture', path: 'media/a.png', bytes: 10, width: 2, height: 2, quality: 'texture', degraded: true, license: { kind: 'plugin-generated' }, warnings: [] } as never)
    expect(textOf(out).split('\n')[0]).toBe('已使用本地纹理底图（非 AI 插画）；只适合背景/底纹，不能当照片或主题插画。')
  })

  it('run 未确认时明说尚未执行/需要确认；setup 展示登录与需确认标记', () => {
    const pending = renderImageResult({}, {
      ok: true,
      action: 'run',
      executed: false,
      needsConfirmation: true,
      title: '全局安装豆包 CLI',
      commandPreview: DOUBAO_INSTALL_COMMAND,
      impact: '全局安装',
      estimatedSeconds: '约 1 分钟'
    } as never)
    expect(textOf(pending)).toContain('尚未执行')
    expect(textOf(pending)).toContain('确认')
    const steps: SetupStep[] = stepsForDoubao('not_installed')
    const setup = renderImageResult({}, { ok: true, action: 'setup', message: '推荐配置豆包 CLI', steps } as never)
    expect(textOf(setup)).toContain('由你本人登录')
    expect(textOf(setup)).toContain('需确认')
  })

  it('SKILL 配置章节固定 doctor → setup → 确认 run → 人工登录 → configure → doctor 顺序', () => {
    const full = readFileSync(path.resolve(process.cwd(), 'skills/ppt-maker/SKILL.md'), 'utf8')
    const skill = full.slice(full.indexOf('## 十、'))
    const iDoctor = skill.indexOf('action: "doctor"')
    const iSetup = skill.indexOf('action: "setup"')
    const iRun = skill.indexOf('action: "run"')
    const iLogin = skill.indexOf('doubao login')
    const iConfigure = skill.indexOf('configure')
    expect(iDoctor).toBeGreaterThanOrEqual(0)
    expect(iSetup).toBeGreaterThan(iDoctor)
    expect(iRun).toBeGreaterThan(iSetup)
    expect(iLogin).toBeGreaterThan(iRun)
    expect(iConfigure).toBeGreaterThan(iLogin)
    expect(skill).toContain('confirm: true')
    expect(skill).toContain('本地纹理底图（非 AI 插画）')
  })
})