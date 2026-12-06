/**
 * deck_font_contract — DeckCraft font contract preflight.
 *
 * Read-only: loads a PPTD project, reads `deck.export.fontEmbed`, and reports
 * every face actually used by the deck (usage / source / fsType license /
 * embeddability / missing + alternatives). It never writes the project and
 * never changes the export configuration.
 */
import { buildFontContract, type FontContract } from '../core/fonts/contract.js'
import { modeOfExportConfig } from '../core/fonts/embed-pipeline.js'
import { loadProject, ProjectError } from '../core/project/store.js'
import { renderSummary, resultSchema, resolveSessionCwd, toolError, type PluginToolCtx } from './shared.js'

const FACE_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  required: ['typeface', 'slot', 'usedByPages', 'resolved', 'license', 'embed'],
  properties: {
    typeface: { type: 'string' },
    slot: { type: 'string', enum: ['regular', 'bold', 'italic', 'boldItalic'] },
    usedByPages: { type: 'array', items: { type: 'integer' } },
    resolved: {
      type: 'object',
      additionalProperties: true,
      required: ['source', 'outline'],
      properties: {
        source: { type: 'string', enum: ['project', 'system', 'none'] },
        path: { oneOf: [{ type: 'string' }, { type: 'null' }] },
        outline: { type: 'string', enum: ['glyf', 'CFF', 'unknown'] }
      }
    },
    license: {
      type: 'object',
      additionalProperties: true,
      required: ['fsType', 'label', 'embeddable'],
      properties: {
        fsType: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        label: { type: 'string' },
        embeddable: { type: 'boolean' }
      }
    },
    embed: {
      type: 'object',
      additionalProperties: true,
      required: ['mode', 'allowed'],
      properties: {
        mode: { type: 'string', enum: ['subset', 'full', 'off'] },
        allowed: { type: 'boolean' },
        reason: { oneOf: [{ type: 'string' }, { type: 'null' }] },
        suggestion: { oneOf: [{ type: 'string' }, { type: 'null' }] }
      }
    }
  }
}

const CONTRACT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  required: ['mode', 'families', 'faces', 'summary', 'decisions'],
  properties: {
    mode: { type: 'string', enum: ['subset', 'full', 'off'] },
    families: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: true,
        required: ['family', 'slots', 'pages', 'embeddable', 'issues'],
        properties: {
          family: { type: 'string' },
          slots: { type: 'array', items: { type: 'string', enum: ['regular', 'bold', 'italic', 'boldItalic'] } },
          pages: { type: 'array', items: { type: 'integer' } },
          embeddable: { type: 'boolean' },
          issues: { type: 'array', items: { type: 'string' } }
        }
      }
    },
    faces: { type: 'array', items: FACE_SCHEMA },
    summary: {
      type: 'object',
      additionalProperties: false,
      required: ['families', 'faces', 'embeddable', 'blocked', 'missing', 'cff'],
      properties: {
        families: { type: 'integer' },
        faces: { type: 'integer' },
        embeddable: { type: 'integer' },
        blocked: { type: 'integer' },
        missing: { type: 'integer' },
        cff: { type: 'integer' }
      }
    },
    decisions: { type: 'array', items: { type: 'string' } }
  }
}

export function registerFontContractTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'deck_font_contract',
    description:
      '只读；算字体契约（用量/来源/许可/可嵌入性/缺失与替代），不写工程、不改导出配置。' +
      '逐字面（family × slot）报告使用页码、解析来源（工程 assets/fonts / 系统 / 缺失）、fsType 许可、' +
      'CFF 与字重闸，并给出缺失字体的替代建议。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dir'],
      properties: {
        dir: { type: 'string', minLength: 1, description: 'PPTD 工程目录（相对于会话 cwd）' }
      }
    },
    output: {
      schema: resultSchema({
        dir: { type: 'string' },
        mode: { type: 'string', enum: ['subset', 'full', 'off'] },
        contract: CONTRACT_SCHEMA,
        warnings: { type: 'array', items: { type: 'string' } }
      }),
      render: renderSummary((result) => {
        const contract = result.contract as FontContract | undefined
        const summary = contract?.summary
        const head = `字体契约（${String(result.mode ?? contract?.mode ?? '?')}）：${summary?.families ?? 0} 个家族 / ${summary?.faces ?? 0} 个字面，可嵌入 ${summary?.embeddable ?? 0}，阻断 ${summary?.blocked ?? 0}，缺失 ${summary?.missing ?? 0}，CFF ${summary?.cff ?? 0}`
        const problemFaces = (contract?.faces ?? []).filter(
          (face) => face.embed.allowed === false || face.resolved.source === 'none'
        )
        const lines = problemFaces.map((face) => {
          const reason = face.embed.reason ?? (face.resolved.source === 'none' ? '字体缺失' : '不可嵌入')
          return `- ${face.typeface}（${face.slot}）：${reason}`
        })
        return [head, ...lines].join('\n')
      })
    },
    execute: async (args, exec) => {
      try {
        const cwd = resolveSessionCwd(exec, ctx.sessions)
        const dir = typeof args.dir === 'string' ? args.dir.trim() : ''
        if (dir === '') {
          throw new ProjectError('InvalidArgument', 'dir 必须是非空字符串（PPTD 工程目录，相对于会话 cwd）', { status: 400 })
        }
        const loaded = await loadProject(cwd, dir)
        const mode = modeOfExportConfig(loaded.deck)
        const contract = await buildFontContract({
          deck: loaded.deck,
          pages: [...loaded.pages.values()],
          projectDir: loaded.dir,
          mode
        })

        const warnings: string[] = []
        for (const issue of loaded.issues) {
          warnings.push(`[${issue.level}/${issue.code}] ${issue.path !== undefined ? `${issue.path} ` : ''}${issue.message}`)
        }
        for (const face of contract.faces) {
          if (face.resolved.source === 'none') warnings.push(`字体缺失：${face.typeface}（${face.slot}）`)
          else if (face.embed.allowed === false) {
            warnings.push(`字体不可嵌入：${face.typeface}（${face.slot}）— ${face.embed.reason ?? face.license.label}`)
          }
        }

        return { ok: true, dir, mode, contract, warnings: [...new Set(warnings)] }
      } catch (error) {
        return toolError(error)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}
