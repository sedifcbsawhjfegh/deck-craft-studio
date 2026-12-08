/**
 * deck_visual_balance — 视觉平衡静态检查（只读）。
 *
 * 从 PPTD 模型推导可量化指标：字号阶梯、色彩数、字体族数、文字占位率、
 * 卡片同构（AI 味三卡）与版式节奏。不做像素分析，真实留白需渲染后另测。
 */
import { analyzeVisualBalance, type BalanceIssue, type PageMetrics } from '../core/deckcraft/visual-balance.js'
import { loadProject } from '../core/project/store.js'
import { renderSummary, resultSchema, resolveSessionCwd, toolError, type PluginToolCtx } from './shared.js'

const ISSUE_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  required: ['severity', 'category', 'page', 'description', 'suggestion'],
  properties: {
    severity: { type: 'string', enum: ['blocker', 'warning', 'info'] },
    category: { type: 'string' },
    page: { type: 'integer' },
    elementId: { type: 'string' },
    description: { type: 'string' },
    suggestion: { type: 'string' }
  }
}

const PAGE_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  properties: {
    page: { type: 'integer' },
    path: { type: 'string' },
    elementCount: { type: 'integer' },
    textCount: { type: 'integer' },
    imageCount: { type: 'integer' },
    textAreaRatio: { type: 'number' },
    typeScaleRatio: { oneOf: [{ type: 'number' }, { type: 'null' }] },
    fontSizes: { type: 'array', items: { type: 'number' } },
    colors: { type: 'array', items: { type: 'string' } },
    fontFamilies: { type: 'array', items: { type: 'string' } }
  }
}

export function registerVisualBalanceTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'deck_visual_balance',
    description:
      '只读视觉平衡检查：从 PPTD 模型算字号阶梯、色彩数、字体族数、文字占位率、卡片同构（AI 味三卡）、版式节奏。' +
      '返回 { ok, pages[], issues[], summary{fontFamilyCount,colorCount,fontSizeLevels,...}, limitations[] }。' +
      '不做像素分析——textAreaRatio 是文字框占位率而非画面留白率，真实留白需 ppt_render 后用图像工具复核。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dir'],
      properties: {
        dir: { type: 'string', minLength: 1, description: '工程目录（相对于会话 cwd）' }
      }
    },
    output: {
      schema: resultSchema({
        pages: { type: 'array', items: PAGE_SCHEMA },
        issues: { type: 'array', items: ISSUE_SCHEMA },
        summary: {
          type: 'object',
          additionalProperties: true,
          properties: {
            pageCount: { type: 'integer' },
            fontFamilyCount: { type: 'integer' },
            fontFamilies: { type: 'array', items: { type: 'string' } },
            colorCount: { type: 'integer' },
            colors: { type: 'array', items: { type: 'string' } },
            fontSizeLevels: { type: 'array', items: { type: 'number' } },
            blockers: { type: 'integer' },
            warnings: { type: 'integer' },
            infos: { type: 'integer' }
          }
        },
        limitations: { type: 'array', items: { type: 'string' } }
      }),
      render: renderSummary((result) => {
        const summary = result.summary as
          | { pageCount?: number; fontFamilyCount?: number; colorCount?: number; fontSizeLevels?: number[]; blockers?: number; warnings?: number; infos?: number }
          | undefined
        const issues = (result.issues as BalanceIssue[] | undefined) ?? []
        const head = `视觉平衡：${summary?.pageCount ?? 0} 页；字体 ${summary?.fontFamilyCount ?? 0} 族；颜色 ${summary?.colorCount ?? 0} 个；字号 ${(summary?.fontSizeLevels ?? []).join('/') || '—'}；阻断 ${summary?.blockers ?? 0} / 警告 ${summary?.warnings ?? 0} / 提示 ${summary?.infos ?? 0}`
        const top = issues
          .filter((i) => i.severity !== 'info')
          .slice(0, 6)
          .map((i) => `  · P${i.page} [${i.category}] ${i.description}`)
          .join('\n')
        return top ? `${head}\n${top}` : head
      })
    },
    execute: async (args, exec) => {
      try {
        const cwd = resolveSessionCwd(exec, ctx.sessions)
        const loaded = await loadProject(cwd, args.dir as string)
        const report = analyzeVisualBalance(loaded.deck, loaded.pages as unknown as Parameters<typeof analyzeVisualBalance>[1])
        return {
          ok: true,
          pages: report.pages as PageMetrics[],
          issues: report.issues,
          summary: report.summary,
          limitations: report.limitations
        }
      } catch (err) {
        return toolError(err)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}
