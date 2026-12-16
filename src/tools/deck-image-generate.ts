/**
 * deck_image_generate — 给 PPTD 工程生成/获取配图（新增配图渠道入口）。
 *
 * 渠道优先级（provider: auto）：doubao-cli → siliconflow → sensenova → iconify（兜底 SVG 图标）。
 * 只往 <工程>/media/ 写文件，不改 deck.pptd / manifest / pages（不动 revision）。
 * 传 configure 时只写全局配置（$DSH_HOME/deck-craft-studio/config.json）不生图。
 */
import { keyedProviderOf, maskKey, writeProviderKey, type KeyedProvider } from '../core/image/config.js'
import { describeConfig, generateImage, MANUAL_HINT, normalizeSaveAs, normalizeSize } from '../core/image/generate.js'
import { isImageProvider } from '../core/image/types.js'
import { loadProject, ProjectError } from '../core/project/store.js'
import { resultSchema, resolveSessionCwd, toolError, type PluginToolCtx } from './shared.js'

const PROVIDER_ENUM = ['auto', 'doubao-cli', 'siliconflow', 'sensenova', 'iconify']

function renderResult(_args: unknown, result: never): unknown {
  const r = (result ?? {}) as Record<string, unknown>
  const warnings = Array.isArray(r.warnings) ? (r.warnings as string[]) : []
  const tail = warnings.length > 0 ? `\n提示：\n${warnings.map((w) => `- ${w}`).join('\n')}` : ''
  if (r.ok === true) {
    if (r.configured === true) {
      const key = typeof r.keyMasked === 'string' ? r.keyMasked : '***'
      return [{ type: 'text', text: `已写入 ${String(r.provider ?? '')} 的 API Key（${key}），配置已保存到本机；再调用 deck_image_generate 即可生图。${tail}` }]
    }
    const size = r.width && r.height ? `${String(r.width)}×${String(r.height)}` : '矢量/未解析尺寸'
    return [{ type: 'text', text: `已生成配图（渠道 ${String(r.provider ?? '?')}）：${String(r.path ?? '')}，${String(r.bytes ?? 0)} 字节，${size}${tail}` }]
  }
  const error = r.error as { code?: string; message?: string } | undefined
  const head = error ? `失败 [${error.code ?? 'Error'}] ${error.message ?? ''}`.trim() : '完成，但需要先配置生图渠道'
  const need = r.needConfig as { missing?: Array<{ provider?: string; reason?: string; fix?: string }> } | undefined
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
  const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey.trim() : ''
  if (apiKey === '') throw new ProjectError('InvalidArgument', 'configure.apiKey 必须是非空字符串（到对应平台控制台创建的 API Key）', { status: 400 })
  return { provider, apiKey }
}

export function registerImageGenerateTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'deck_image_generate',
    description:
      '给 PPTD 工程生成或获取配图：按优先级自动选渠道（豆包 CLI → 硅基流动 Kolors 免费模型 → 商汤 sensenova-u1.5-lite → Iconify 图标兜底），把图存进 <dir>/media/ 并返回可被 ppt_edit 引用的路径。' +
      '只写 media 文件，不改页面与 revision。传 configure: { provider, apiKey } 时只写本机配置不生图。' +
      '豆包 CLI 约需 1–3 分钟；全部渠道不可用时返回结构化失败与手动放图指引，不抛异常。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dir'],
      properties: {
        dir: { type: 'string', minLength: 1, description: 'PPTD 工程目录（相对于会话 cwd）' },
        prompt: { type: 'string', minLength: 1, description: '生图提示词（主体 + 风格 + 构图 + 配色）；仅 configure 时可不填' },
        saveAs: { type: 'string', description: 'media/ 下的文件名（缺省 img-<时间戳>.png）；Iconify 渠道会存成同名 .svg' },
        size: { type: 'string', description: '尺寸如 1024x1024（缺省 1024x1024）；Iconify 忽略' },
        provider: { type: 'string', enum: PROVIDER_ENUM, description: 'auto（缺省）或显式指定渠道；显式指定时不回退' },
        configure: {
          type: 'object',
          additionalProperties: false,
          required: ['provider', 'apiKey'],
          description: '只写配置不生图：{ provider: "siliconflow" | "sensenova", apiKey }',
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
        provider: { type: 'string', enum: [...PROVIDER_ENUM.filter((p) => p !== 'auto')] },
        path: { type: 'string' },
        absolutePath: { type: 'string' },
        bytes: { type: 'integer' },
        width: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        height: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        configured: { type: 'boolean' },
        keyMasked: { oneOf: [{ type: 'string' }, { type: 'null' }] },
        configuredProviders: { type: 'object', additionalProperties: true },
        warnings: { type: 'array', items: { type: 'string' } }
      }),
      render: renderResult as (args: unknown, result: never) => unknown
    },
    execute: async (args, exec) => {
      try {
        const cwd = resolveSessionCwd(exec, ctx.sessions)
        const dir = typeof args.dir === 'string' ? args.dir.trim() : ''
        if (dir === '') {
          throw new ProjectError('InvalidArgument', 'dir 必须是非空字符串（PPTD 工程目录，相对于会话 cwd）', { status: 400 })
        }
        const loaded = await loadProject(cwd, dir)

        if (args.configure !== undefined) {
          const { provider, apiKey } = parseConfigure(args.configure)
          const config = writeProviderKey(provider, apiKey)
          return {
            ok: true,
            dir,
            configured: true,
            provider,
            keyMasked: maskKey(apiKey),
            configuredProviders: describeConfig(config),
            warnings: []
          }
        }

        const prompt = typeof args.prompt === 'string' ? args.prompt.trim() : ''
        if (prompt === '') {
          throw new ProjectError('InvalidArgument', 'prompt 必须是非空字符串（生图提示词）；只写配置请传 configure 参数', { status: 400 })
        }
        const provider = args.provider
        if (provider !== undefined && provider !== 'auto' && !isImageProvider(provider)) {
          throw new ProjectError('InvalidArgument', `provider 只能是 auto / doubao-cli / siliconflow / sensenova / iconify`, { status: 400 })
        }
        const saveAs = typeof args.saveAs === 'string' ? args.saveAs : undefined
        if (saveAs !== undefined && normalizeSaveAs(saveAs, 0) === null) {
          throw new ProjectError('InvalidArgument', 'saveAs 只能是 media/ 下的简单文件名（不含路径分隔符 / .. / 特殊字符，≤80 字符）', { status: 400 })
        }
        const size = typeof args.size === 'string' ? args.size : undefined
        if (size !== undefined && normalizeSize(size) === null) {
          throw new ProjectError('InvalidArgument', 'size 必须形如 1024x1024', { status: 400 })
        }
        const result = await generateImage({
          projectDir: loaded.dir,
          prompt,
          saveAs,
          size,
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