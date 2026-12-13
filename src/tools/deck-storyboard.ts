/**
 * deck_storyboard — DeckCraft 连续性分镜助手（只读）。
 *
 * 与 `deck_motion_audit`（检查已完成的工程）互补：本工具在分镜阶段就给出
 * 「哪一页的哪个对象该在下一页复用同一 elementId」，每条建议都带可解释理由、
 * 收益、风险与可直接落地的 patch 提示。不修改工程。
 */
import { planStoryboard } from '../core/deckcraft/storyboard.js'
import { renderSummary, resultSchema, resolveSessionCwd, toolError, type PluginToolCtx } from './shared.js'

function patchSchema(): Record<string, unknown> {
  return {
    type: 'object',
    additionalProperties: true,
    properties: {
      elementId: { type: 'string' },
      animations: { type: 'string' }
    }
  }
}

export function registerStoryboardTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'deck_storyboard',
    description:
      '连续性分镜助手：逐对相邻页给出该复用、该断开、已共享、该改名的 elementId 建议，每条带理由、收益、风险与 patch 提示。' +
      '只读，不修改工程；用于动效落地前的设计阶段，导出后的真实 Morph 请用 deck_motion_audit pptx= 复核。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        dir: { type: 'string', description: 'PPTD 工程目录（相对于会话 cwd）' }
      },
      required: ['dir']
    },
    output: {
      schema: resultSchema({
        input: {
          type: 'object',
          additionalProperties: false,
          properties: { kind: { type: 'string' }, path: { type: 'string' } }
        },
        pageCount: { type: 'integer' },
        threadIds: { type: 'array', items: { type: 'string' } },
        pairs: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              from: { type: 'integer' },
              to: { type: 'integer' },
              decisions: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    from: { type: 'integer' },
                    to: { type: 'integer' },
                    elementId: { type: 'string' },
                    verdict: { type: 'string' },
                    priority: { type: 'string' },
                    role: { type: 'string' },
                    reason: { type: 'string' },
                    benefit: { type: 'string' },
                    risk: { type: 'string' },
                    action: {
                      type: 'object',
                      additionalProperties: false,
                      properties: {
                        page: { type: 'integer' },
                        elementId: { type: 'string' },
                        newElementId: { type: 'string' },
                        patch: patchSchema()
                      }
                    }
                  }
                }
              },
              alreadyShared: { type: 'array', items: { type: 'string' } },
              reuseCount: { type: 'integer' },
              breakCount: { type: 'integer' },
              renameCount: { type: 'integer' }
            }
          }
        },
        summary: {
          type: 'object',
          additionalProperties: false,
          properties: {
            adjacentPairs: { type: 'integer' },
            reuse: { type: 'integer' },
            break: { type: 'integer' },
            shared: { type: 'integer' },
            rename: { type: 'integer' },
            highPriority: { type: 'integer' }
          }
        },
        limitations: { type: 'array', items: { type: 'string' } }
      }),
      render: renderSummary((result) => {
        const summary = result.summary as
          | { adjacentPairs?: number; reuse?: number; break?: number; shared?: number; rename?: number; highPriority?: number }
          | undefined
        return (
          `分镜建议：${summary?.adjacentPairs ?? 0} 对相邻页，` +
          `复用 ${summary?.reuse ?? 0} / 断开 ${summary?.break ?? 0} / 已共享 ${summary?.shared ?? 0} / 改名 ${summary?.rename ?? 0}，` +
          `高优先级 ${summary?.highPriority ?? 0}`
        )
      })
    },
    execute: async (args, exec) => {
      try {
        const cwd = resolveSessionCwd(exec, ctx.sessions)
        if (typeof args.dir !== 'string' || args.dir.trim() === '') {
          return toolError(new Error('deck_storyboard 需要 dir（PPTD 工程目录）'))
        }
        return await planStoryboard(cwd, { dir: args.dir })
      } catch (error) {
        return toolError(error)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}
