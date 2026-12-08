/**
 * deck_motion_audit — DeckCraft's continuity gate.
 *
 * Read-only: accepts a PPTD project (`dir`) or an exported (`pptx`) and reports
 * shared object names, morph byObject, duplicate entrances, timing presence,
 * and a bounded evidence trail. It never changes a project or QA ledger.
 */
import { auditMotionProject } from '../core/deckcraft/motion-audit.js'
import { renderSummary, resultSchema, resolveSessionCwd, toolError, type PluginToolCtx } from './shared.js'

export function registerMotionAuditTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'deck_motion_audit',
    description:
      '审计 DeckCraft 连续动效：同名对象跨页复用、Morph 是否按对象（p159:morph option="byObject"）、目标页连续对象是否被重复入场、p:timing 是否存在。' +
      '只读，不修改工程；dir 检查 PPTD 设计意图，pptx 检查导出后的真实 OOXML 结构，必须二选一。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        dir: { type: 'string', description: 'PPTD 工程目录（相对于会话 cwd）；与 pptx 二选一' },
        pptx: { type: 'string', description: '导出的 .pptx 路径（相对于会话 cwd）；与 dir 二选一' }
      }
    },
    output: {
      schema: resultSchema({
        pass: { type: 'boolean' },
        input: {
          type: 'object',
          additionalProperties: false,
          properties: { kind: { type: 'string' }, path: { type: 'string' } }
        },
        pageCount: { type: 'integer' },
        pages: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              page: { type: 'integer' },
              sourcePath: { type: 'string' },
              partName: { type: 'string' },
              elementIds: { type: 'array', items: { type: 'string' } },
              morphDeclared: { oneOf: [{ type: 'boolean' }, { type: 'null' }] },
              morphPresent: { oneOf: [{ type: 'boolean' }, { type: 'null' }] },
              morphByObject: { oneOf: [{ type: 'boolean' }, { type: 'null' }] },
              timing: { oneOf: [{ type: 'boolean' }, { type: 'null' }] },
              entranceElementIds: { type: 'array', items: { type: 'string' } }
            }
          }
        },
        pairs: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              from: { type: 'integer' },
              to: { type: 'integer' },
              sharedElementIds: { type: 'array', items: { type: 'string' } },
              morphExpected: { type: 'boolean' },
              morphByObject: { oneOf: [{ type: 'boolean' }, { type: 'null' }] },
              status: { type: 'string' }
            }
          }
        },
        issues: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              severity: { type: 'string' },
              category: { type: 'string' },
              page: { type: 'integer' },
              elementId: { type: 'string' },
              description: { type: 'string' },
              suggestion: { type: 'string' }
            }
          }
        },
        summary: {
          type: 'object',
          additionalProperties: false,
          properties: {
            adjacentPairs: { type: 'integer' },
            sharedElementPairs: { type: 'integer' },
            morphByObjectPairs: { type: 'integer' },
            duplicateEntrances: { type: 'integer' },
            blockers: { type: 'integer' },
            warnings: { type: 'integer' }
          }
        },
        limitations: { type: 'array', items: { type: 'string' } }
      }),
      render: renderSummary((result) => {
        const summary = result.summary as { blockers?: number; warnings?: number; sharedElementPairs?: number; morphByObjectPairs?: number } | undefined
        const input = result.input as { kind?: string; path?: string } | undefined
        const state = result.pass === true ? '通过' : `${summary?.blockers ?? 0} 个阻断`
        // `dir` 模式读的是 PPTD 设计源，里面没有 OOXML 节点，byObject 无从判断；
        // 印 0 会让人误读成"Morph 没生效"，所以按模式给不同措辞。
        const byObject =
          input?.kind === 'pptx'
            ? `${summary?.morphByObjectPairs ?? 0}`
            : 'n/a（dir 模式不含 OOXML，改用 pptx= 复核）'
        return `连续动效审计：${state}；${input?.kind ?? 'input'} ${input?.path ?? ''}；共享元素对 ${summary?.sharedElementPairs ?? 0}，Morph byObject ${byObject}，警告 ${summary?.warnings ?? 0}`
      })
    },
    execute: async (args, exec) => {
      try {
        const cwd = resolveSessionCwd(exec, ctx.sessions)
        return await auditMotionProject(cwd, {
          ...(typeof args.dir === 'string' ? { dir: args.dir } : {}),
          ...(typeof args.pptx === 'string' ? { pptx: args.pptx } : {})
        })
      } catch (error) {
        return toolError(error)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}
