/**
 * deck_image_generate — 给 PPTD 工程生成/获取配图（第 20 个工具）。
 *
 * action:
 *   generate（缺省）：auto 顺序 doubao-cli → siliconflow → sensenova → local-texture；
 *                Iconify 仅显式 provider=iconify 或 allowIconFallback=true 时使用。
 *   doctor：只读体检，不安装/不启动/不登录/不生图。
 *   setup：按体检结果给出最小待办步骤（只推荐一个渠道）。
 *   run：执行白名单动作；有副作用的动作必须 confirm:true。
 * 只往 <工程>/media/ 写文件，不改 deck.pptd / manifest / pages（不动 revision）。
 * 传 configure 时只写全局配置（$DSH_HOME/deck-craft-studio/config.json）并按可用接口验证，不生图。
 */
import { keyedProviderOf, validateApiKey, type KeyedProvider } from '../core/image/config.js'
import { runDoctor } from '../core/image/doctor.js'
import { describeConfig, generateImage, MANUAL_HINT, normalizeSaveAs, normalizeSize } from '../core/image/generate.js'
import { configureProvider } from '../core/image/key-verify.js'
import { TEXTURE_STYLES } from '../core/image/local-texture.js'
import { runSetup } from '../core/image/setup-flow.js'
import { isWhitelistedOperation, runSetupOperation } from '../core/image/run-operations.js'
import { isImageProvider, type SetupStep } from '../core/image/types.js'
import { loadProject, ProjectError } from '../core/project/store.js'
import { resultSchema, resolveSessionCwd, toolError, type PluginToolCtx } from './shared.js'

const PROVIDER_ENUM = ['auto', 'doubao-cli', 'siliconflow', 'sensenova', 'local-texture', 'iconify']

function renderSteps(steps: SetupStep[]): string[] {
  if (steps.length === 0) return []
  const lines: string[] = ['步骤：']
  steps.forEach((s, i) => {
    const tag = s.requiresConfirmation ? '（需确认）' : ''
    lines.push(`${i + 1}. [${s.kind}] ${s.title}${tag}：${s.detail}`)
    if (s.url) lines.push(`   链接：${s.url}`)
    if (s.commandPreview) lines.push(`   命令/操作：${s.commandPreview}`)
    if (s.impact) lines.push(`   影响：${s.impact}`)
  })
  return lines
}

function renderLicense(r: Record<string, unknown>): string | null {
  const license = r.license as
    | { kind?: string; name?: string; spdx?: string | null; url?: string | null; author?: string | null; requiresAttribution?: boolean | null; note?: string }
    | undefined
  if (!license || license.kind !== 'third-party-icon') return null
  const source = [license.name, license.spdx].filter(Boolean).join(' / ')
  if (license.requiresAttribution === true) {
    return `许可与署名：${source || '第三方图标'}；请按许可证保留作者、版权及许可声明${license.url ? `（${license.url}）` : ''}。`
  }
  return `许可待确认：${license.note ?? '请核对图标集许可证后再公开商用。'}`
}

function renderVerification(r: Record<string, unknown>): string {
  if (r.verified === true) return 'Key 已通过只读接口验证，可继续生图。'
  if (r.formatOnly === true) return '仅完成格式校验并已保存；尚未验证 Key 是否有效（不伪称已验证）。'
  return typeof r.verificationDetail === 'string' && r.verificationDetail !== '' ? r.verificationDetail : '已保存配置，但未能验证 Key 有效性。'
}

export function renderImageResult(_args: unknown, result: never): unknown {
  const r = (result ?? {}) as Record<string, unknown>
  const warnings = Array.isArray(r.warnings) ? (r.warnings as string[]) : []
  const tail = warnings.length > 0 ? `\n提示：\n${warnings.map((w) => `- ${w}`).join('\n')}` : ''
  if (r.ok === true) {
    if (r.configured === true) {
      const key = typeof r.keyMasked === 'string' ? r.keyMasked : '***'
      return [{ type: 'text', text: `已写入 ${String(r.provider ?? '')} 的 API Key（${key}），配置已保存到本机。${renderVerification(r)}${tail}` }]
    }
    if (r.action === 'doctor') {
      const checks = Array.isArray(r.checks) ? (r.checks as Array<{ id?: string; ok?: boolean; status?: string; detail?: string }>) : []
      const lines = ['只读体检完成（未安装、未启动服务、未生图）：']
      for (const c of checks) lines.push(`${c.ok ? '[就绪]' : '[未就绪]'} ${c.id ?? '?'}（${c.status ?? '?'}）：${c.detail ?? ''}`)
      if (typeof r.recommendedAction === 'string') lines.push(`建议：${r.recommendedAction}`)
      return [{ type: 'text', text: lines.join('\n') }]
    }
    if (r.action === 'setup') {
      const lines = [String(r.message ?? '')]
      if (Array.isArray(r.steps)) lines.push(...renderSteps(r.steps as SetupStep[]))
      if (Array.isArray(r.warnings) && r.warnings.length > 0) lines.push(`提示：\n${(r.warnings as string[]).map((w) => `- ${w}`).join('\n')}`)
      return [{ type: 'text', text: lines.filter(Boolean).join('\n') }]
    }
    if (r.action === 'run') {
      const lines: string[] = []
      if (r.needsConfirmation === true) {
        lines.push(`需要你先确认，尚未执行：${String(r.title ?? '')}`)
        lines.push(`操作：${String(r.commandPreview ?? '')}`)
        lines.push(`影响：${String(r.impact ?? '')}`)
        lines.push(`预计耗时：${String(r.estimatedSeconds ?? '')}`)
        lines.push('确认后由模型以同一 operation + confirm:true 再调用；登录步骤始终由你本人完成。')
      } else if (r.executed === true) {
        lines.push(`${String(r.title ?? '')} 已执行${r.ok === true ? '并重新探测为就绪' : '，但重新探测仍未就绪'}。`)
        const probe = r.probe as { code?: string; reason?: string; warnings?: string[] } | undefined
        if (probe) lines.push(`当前状态：${probe.code ?? '?'}${probe.reason ? `（${probe.reason}）` : ''}`)
        if (probe && Array.isArray(probe.warnings) && probe.warnings.length > 0) lines.push(`提示：\n${probe.warnings.map((w) => `- ${w}`).join('\n')}`)
        if (typeof r.outputTail === 'string' && r.outputTail !== '') lines.push(`输出摘要：${r.outputTail}`)
      }
      return [{ type: 'text', text: lines.join('\n') }]
    }
    const lines: string[] = []
    if (r.degraded === true && r.quality === 'texture') {
      lines.push('已使用本地纹理底图（非 AI 插画）；只适合背景/底纹，不能当照片或主题插画。')
    } else if (r.degraded === true) {
      const what = r.quality === 'icon' ? '单色图标（SVG），不是按提示词生成的插画' : '降级素材，不是完整 AI 生成插画'
      lines.push(`注意：本次产物为${what}；请只按其实际用途排版，不要当成照片/主题插画。`)
    }
    const size = r.width && r.height ? `${String(r.width)}×${String(r.height)}` : '矢量/未解析尺寸'
    lines.push(`已生成配图（渠道 ${String(r.provider ?? '?')}）：${String(r.path ?? '')}，${String(r.bytes ?? 0)} 字节，${size}`)
    const licenseLine = renderLicense(r)
    if (licenseLine) lines.push(licenseLine)
    if (tail) lines.push(tail.trimStart())
    return [{ type: 'text', text: lines.join('\n') }]
  }
  if (r.action === 'run' && typeof r.title === 'string') {
    const error = r.error as { code?: string; message?: string } | undefined
    const lines = [`${r.executed === true ? `${r.title} 未成功` : r.title}${error ? ` [${error.code ?? 'Error'}] ${error.message ?? ''}` : ''}`]
    if (r.needsConfirmation === true) lines.push('尚未执行；需要用户确认。')
    if (typeof r.outputTail === 'string' && r.outputTail !== '') lines.push(`输出摘要：${r.outputTail}`)
    return [{ type: 'text', text: lines.join('\n') }]
  }
  const error = r.error as { code?: string; message?: string } | undefined
  const head = error ? `失败 [${error.code ?? 'Error'}] ${error.message ?? ''}`.trim() : '完成，但需要先配置生图渠道'
  const need = r.needConfig as { missing?: Array<{ provider?: string; reason?: string; fix?: string; steps?: SetupStep[] }> } | undefined
  const lines = [head]
  for (const m of need?.missing ?? []) {
    lines.push(`- ${m.provider ?? '?'}：${m.reason ?? ''}${m.fix ? ` → ${m.fix}` : ''}`)
  }
  if (typeof r.manual === 'string' && r.manual !== '') lines.push(r.manual)
  return [{ type: 'text', text: `${lines.join('\n')}${tail}` }]
}

/** configure 参数解析：只接受 { provider: 'siliconflow' | 'sensenova', apiKey }。 */
export function parseConfigure(value: unknown): { provider: KeyedProvider; apiKey: string } {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProjectError('InvalidArgument', 'configure 必须是 { provider, apiKey } 对象', { status: 400 })
  }
  const raw = value as Record<string, unknown>
  const provider = keyedProviderOf(raw.provider)
  if (provider === null) {
    throw new ProjectError('InvalidArgument', 'configure.provider 只支持 siliconflow / sensenova（豆包 CLI 与 Iconify 不需要 API Key）', { status: 400 })
  }
  const checked = validateApiKey(provider, raw.apiKey)
  if (!checked.valid || !checked.value) {
    throw new ProjectError('InvalidArgument', checked.reason ?? 'API Key 格式不正确', { status: 400 })
  }
  return { provider, apiKey: checked.value }
}

export function registerImageGenerateTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'deck_image_generate',
    description:
      '给 PPTD 工程生成配图或做配置向导。action=generate（缺省）：auto 依次尝试豆包 CLI → 硅基流动 → 商汤，AI 不可用时降级为 local-texture 本地纹理底图（quality=texture/degraded=true，非 AI 插画）；Iconify 仅在显式 provider=iconify 或 allowIconFallback=true 时使用。' +
      'action=doctor 只读体检；action=setup 返回最小待办步骤；action=run 只执行白名单动作（install_doubao_cli / start_doubao_service 需 confirm:true，check_doubao_login 只读）。' +
      '参数 configure: { provider, apiKey } 只写本机配置并按可用接口验证，不生图；配置步骤里有需要用户本人完成的登录/创建 Key。只写 <dir>/media/，不改页面与 revision。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dir'],
      properties: {
        dir: { type: 'string', minLength: 1, description: 'PPTD 工程目录（相对于会话 cwd）' },
        action: {
          type: 'string',
          enum: ['generate', 'doctor', 'setup', 'run'],
          description: 'generate（缺省，生图）| doctor（只读体检）| setup（配置步骤）| run（执行白名单动作）'
        },
        prompt: { type: 'string', minLength: 1, description: '生图提示词（主体 + 风格 + 构图 + 配色）；仅 generate 需要' },
        saveAs: { type: 'string', description: 'media/ 下的文件名（缺省 img-<时间戳-随机>.png）；同名默认自动加 -2，Iconify 渠道存成 .svg' },
        size: { type: 'string', description: '尺寸如 1024x1024（缺省 1024x1024）；local-texture 上限 2048×2048 且总像素 ≤ 4,194,304；Iconify 忽略' },
        provider: { type: 'string', enum: PROVIDER_ENUM, description: 'auto（缺省）或显式指定渠道；显式指定时不回退；action=setup 时可指定只推荐某家（doubao-cli/siliconflow/sensenova）' },
        overwrite: { type: 'boolean', description: '是否覆盖同名素材；缺省 false，自动使用不冲突的新文件名' },
        allowIconFallback: { type: 'boolean', description: 'auto 模式下 AI 与本地纹理都不可用/失败后是否允许降级到 Iconify 图标；缺省 false' },
        textureStyle: { type: 'string', enum: ['auto', ...TEXTURE_STYLES], description: 'local-texture 风格；缺省 auto 按提示词选择' },
        operation: {
          type: 'string',
          enum: ['install_doubao_cli', 'start_doubao_service', 'check_doubao_login'],
          description: 'action=run 时的白名单动作；不接受任意命令/参数/URL/包名'
        },
        confirm: { type: 'boolean', description: '仅 action=run 使用；有副作用动作必须 true 才执行，默认只返回确认预览' },
        configure: {
          type: 'object',
          additionalProperties: false,
          required: ['provider', 'apiKey'],
          description: '只写配置并按可用接口验证（不生图）：{ provider: "siliconflow" | "sensenova", apiKey }',
          properties: {
            provider: { type: 'string', enum: ['siliconflow', 'sensenova'] },
            apiKey: { type: 'string', minLength: 1 }
          }
        }
      }
    },
    output: {
      schema: resultSchema({
        dir: { type: 'string' },
        action: { type: 'string', enum: ['generate', 'doctor', 'setup', 'run'] },
        provider: { type: 'string', enum: [...PROVIDER_ENUM.filter((p) => p !== 'auto')] },
        path: { type: 'string' },
        absolutePath: { type: 'string' },
        bytes: { type: 'integer' },
        width: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        height: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        quality: { type: 'string', enum: ['generated', 'texture', 'icon'] },
        degraded: { type: 'boolean' },
        license: { type: 'object', additionalProperties: true },
        configured: { type: 'boolean' },
        saved: { type: 'boolean' },
        verified: { type: 'boolean' },
        formatOnly: { type: 'boolean' },
        verificationStatus: { type: 'string' },
        verificationDetail: { type: 'string' },
        keyMasked: { oneOf: [{ type: 'string' }, { type: 'null' }] },
        configuredProviders: { type: 'object', additionalProperties: true },
        checks: { type: 'array', items: { type: 'object', additionalProperties: true } },
        recommendedAction: { type: 'string' },
        defaultProvider: { type: 'string' },
        recommendedProvider: { oneOf: [{ type: 'string' }, { type: 'null' }] },
        ready: { type: 'boolean' },
        message: { type: 'string' },
        steps: { type: 'array', items: { type: 'object', additionalProperties: true } },
        executed: { type: 'boolean' },
        requiresConfirmation: { type: 'boolean' },
        needsConfirmation: { type: 'boolean' },
        title: { type: 'string' },
        detail: { type: 'string' },
        commandPreview: { type: 'string' },
        impact: { type: 'string' },
        estimatedSeconds: { type: 'string' },
        exitCode: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        timedOut: { type: 'boolean' },
        outputTail: { type: 'string' },
        probe: { type: 'object', additionalProperties: true },
        details: { type: 'object', additionalProperties: true },
        warnings: { type: 'array', items: { type: 'string' } }
      }),
      render: renderImageResult as (args: unknown, result: never) => unknown
    },
    execute: async (args, exec) => {
      try {
        const cwd = resolveSessionCwd(exec, ctx.sessions)
        const dir = typeof args.dir === 'string' ? args.dir.trim() : ''
        if (dir === '') {
          throw new ProjectError('InvalidArgument', 'dir 必须是非空字符串（PPTD 工程目录，相对于会话 cwd）', { status: 400 })
        }
        const loaded = await loadProject(cwd, dir)
        const action = args.action === undefined ? 'generate' : args.action
        if (action !== 'generate' && action !== 'doctor' && action !== 'setup' && action !== 'run') {
          throw new ProjectError('InvalidArgument', 'action 只能是 generate / doctor / setup / run', { status: 400 })
        }

        if (action === 'doctor') {
          const report = await runDoctor(loaded.dir)
          return { ...report, dir }
        }
        if (action === 'setup') {
          const provider = args.provider === 'auto' || args.provider === undefined ? undefined : args.provider
          const report = await runSetup(loaded.dir, { provider })
          return { ...report, dir }
        }
        if (action === 'run') {
          if (!isWhitelistedOperation(args.operation)) {
            throw new ProjectError('InvalidArgument', 'operation 只支持 install_doubao_cli / start_doubao_service / check_doubao_login', { status: 400 })
          }
          const result = await runSetupOperation(args.operation, { confirm: args.confirm === true, cwd: loaded.dir })
          return { ...result, dir }
        }

        if (args.configure !== undefined) {
          const { provider, apiKey } = parseConfigure(args.configure)
          const configured = await configureProvider(provider, apiKey)
          return {
            ok: true,
            dir,
            configured: true,
            saved: configured.saved,
            provider,
            keyMasked: configured.keyMasked,
            verified: configured.verified,
            formatOnly: configured.formatOnly,
            verificationStatus: configured.status,
            verificationDetail: configured.detail,
            configuredProviders: describeConfig(configured.config),
            warnings: []
          }
        }

        const prompt = typeof args.prompt === 'string' ? args.prompt.trim() : ''
        if (prompt === '') {
          throw new ProjectError('InvalidArgument', 'prompt 必须是非空字符串（生图提示词）；只写配置请传 configure 参数', { status: 400 })
        }
        const provider = args.provider
        if (provider !== undefined && provider !== 'auto' && !isImageProvider(provider)) {
          throw new ProjectError('InvalidArgument', `provider 只能是 auto / doubao-cli / siliconflow / sensenova / local-texture / iconify`, { status: 400 })
        }
        const saveAs = typeof args.saveAs === 'string' ? args.saveAs : undefined
        if (saveAs !== undefined && normalizeSaveAs(saveAs, 0) === null) {
          throw new ProjectError('InvalidArgument', 'saveAs 只能是 media/ 下的简单文件名（不含路径分隔符 / .. / 特殊字符，≤80 字符）', { status: 400 })
        }
        const size = typeof args.size === 'string' ? args.size : undefined
        if (size !== undefined && normalizeSize(size) === null) {
          throw new ProjectError('InvalidArgument', 'size 必须形如 1024x1024', { status: 400 })
        }
        const textureStyle = typeof args.textureStyle === 'string' && args.textureStyle !== 'auto' ? args.textureStyle : undefined
        if (args.textureStyle !== undefined && args.textureStyle !== 'auto' && !(TEXTURE_STYLES as readonly string[]).includes(String(args.textureStyle))) {
          throw new ProjectError('InvalidArgument', 'textureStyle 只能是 auto / gradient / geometric / grain / ink', { status: 400 })
        }
        const overwrite = args.overwrite === true
        const allowIconFallback = args.allowIconFallback === true
        const result = await generateImage({
          projectDir: loaded.dir,
          prompt,
          saveAs,
          size,
          overwrite,
          allowIconFallback,
          textureStyle,
          provider: typeof provider === 'string' ? provider : undefined
        })
        if (result.ok) return { ...result, dir }
        return { ...result, dir, manual: result.manual ?? MANUAL_HINT }
      } catch (error) {
        return toolError(error)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}