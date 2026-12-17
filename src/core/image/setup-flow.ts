/**
 * action: setup —— 复用 doctor 结果，输出最小待办集合。
 * 只推荐一个最符合 auto 顺序的渠道，不把三家教程同时甩给用户；不执行任何有副作用动作。
 */
import { runDoctor, type DoctorDeps, type DoctorReport } from './doctor.js'
import type { SetupStep } from './types.js'

export type SetupProvider = 'doubao-cli' | 'siliconflow' | 'sensenova'
export const SETUP_PROVIDERS: readonly SetupProvider[] = ['doubao-cli', 'siliconflow', 'sensenova']

export interface SetupReport {
  ok: true
  action: 'setup'
  ready: boolean
  recommendedProvider: SetupProvider | null
  message: string
  steps: SetupStep[]
  warnings?: string[]
  doctor: DoctorReport
}

function dedupeSteps(steps: SetupStep[]): SetupStep[] {
  const seen = new Set<string>()
  const out: SetupStep[] = []
  for (const step of steps) {
    if (seen.has(step.id)) continue
    seen.add(step.id)
    out.push(step)
  }
  return out
}

export function isSetupProvider(value: unknown): value is SetupProvider {
  return typeof value === 'string' && (SETUP_PROVIDERS as readonly string[]).includes(value)
}

export async function runSetup(projectDir: string, opts: DoctorDeps & { provider?: unknown } = {}): Promise<SetupReport> {
  const doctor = await runDoctor(projectDir, opts)
  const requested = isSetupProvider(opts.provider) ? opts.provider : null
  const warningsFor = (provider: SetupProvider | null): string[] =>
    provider === 'doubao-cli' ? doctor.probes['doubao-cli']?.warnings ?? [] : []

  if (requested !== null) {
    const check = doctor.checks.find((c) => c.id === requested)
    if (requested === 'doubao-cli' && !doctor.probes['doubao-cli']?.ready) {
      return {
        ok: true,
        action: 'setup',
        ready: false,
        recommendedProvider: requested,
        message: '按以下步骤配置豆包 CLI；带确认标记的动作需你明确同意后才由 AI 执行，登录必须你本人完成。',
        steps: dedupeSteps(check?.steps ?? []),
        warnings: warningsFor('doubao-cli'),
        doctor
      }
    }
    if (requested !== 'doubao-cli' && !doctor.probes[requested]?.ready) {
      return {
        ok: true,
        action: 'setup',
        ready: false,
        recommendedProvider: requested,
        message: `按以下步骤配置 ${requested === 'siliconflow' ? '硅基流动' : '商汤'} API Key。`,
        steps: dedupeSteps(check?.steps ?? []),
        doctor
      }
    }
    return {
      ok: true,
      action: 'setup',
      ready: true,
      recommendedProvider: requested,
      message: `已可生图：${doctor.probes[requested]?.ready ? requested : '当前渠道'} 已就绪，无需重复配置。`,
      steps: [],
      warnings: warningsFor(requested),
      doctor
    }
  }

  const ready = (['doubao-cli', 'siliconflow', 'sensenova'] as const).find((p) => doctor.probes[p]?.ready)
  if (ready) {
    const unverified = ready !== 'doubao-cli' && doctor.checks.find((c) => c.id === ready)?.status === 'not_checked'
    return {
      ok: true,
      action: 'setup',
      ready: true,
      recommendedProvider: ready,
      message: unverified
        ? `${ready} API Key 已配置但尚未验证；可尝试生图，若鉴权失败请重新 configure 或 doctor，无需重复配置步骤。`
        : `已可生图：默认优先使用 ${ready}，无需配置；若想改用其他渠道可指定 provider 参数。`,
      steps: [],
      warnings: warningsFor(ready),
      doctor
    }
  }

  // 没有就绪 AI 渠道：按 auto 顺序选第一个「值得推荐」的渠道。
  // 豆包平台不支持时跳过，直接推荐硅基流动。
  const doubao = doctor.probes['doubao-cli']
  const pick: SetupProvider =
    doubao?.code === 'unsupported_platform' ? 'siliconflow' : 'doubao-cli'
  const check = doctor.checks.find((c) => c.id === pick)
  return {
    ok: true,
    action: 'setup',
    ready: false,
    recommendedProvider: pick,
    message:
      pick === 'doubao-cli'
        ? '当前没有就绪的 AI 生图渠道（auto 会先用本地纹理底图）。推荐优先配置豆包 CLI：完成下列最小步骤即可；登录需你本人操作，带确认标记的动作需你同意后才执行。'
        : '当前平台不支持豆包 CLI，且没有就绪的 AI 生图渠道（auto 会先用本地纹理底图）。推荐配置硅基流动 API Key。',
    steps: dedupeSteps(check?.steps ?? []),
    warnings: warningsFor(pick),
    doctor
  }
}