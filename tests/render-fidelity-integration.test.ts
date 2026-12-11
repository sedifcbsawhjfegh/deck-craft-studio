/**
 * ppt_render 端到端集成（opt-in：需真实工程 + 可能非常慢，默认 skip）
 *
 * 跑法：$env:DECK_RENDER_INTEGRATION='1'; npx vitest run tests/render-fidelity-integration.test.ts
 * 依赖 D:\Projects\fidelity-probe 工程（11 页保真探针）。
 * 目的：验证 fidelity 扫描接入 ppt_render、engine 分支不炸、auto 模式在无 PowerPoint 时
 * 如实降级并告警（有 PowerPoint 时升级实渲）。
 */
import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { registerRenderTool } from '../src/tools/render.js'

const RUN = process.env.DECK_RENDER_INTEGRATION === '1'
const PROJECT_CWD = 'D:/Projects'
const PROJECT = 'fidelity-probe'

function makeTool() {
  let def: {
    execute: (args: Record<string, unknown>, exec: unknown) => Promise<unknown>
    parameters: Record<string, unknown>
    output: { schema: Record<string, unknown> }
  } | null = null
  registerRenderTool({
    tools: {
      register: (d: unknown) => {
        def = d as typeof def
        return () => {}
      }
    },
    sessions: { get: () => ({ header: { cwd: PROJECT_CWD } }) }
  } as never)
  if (!def) throw new Error('registerRenderTool 未注册工具')
  // TS 不追踪回调里的赋值，def 被窄化成 null；这里已判空，显式还原类型。
  return def as { execute: (args: Record<string, unknown>, exec: unknown) => Promise<unknown>; parameters: Record<string, unknown>; output: { schema: Record<string, unknown> } }
}

describe.skipIf(!RUN || !existsSync(`${PROJECT_CWD}/${PROJECT}/manifest.json`))('ppt_render 集成（fidelity + engine）', () => {
  it(
    'engine:libreoffice 返回 fidelity 报告且图片带 renderer',
    async () => {
      const tool = makeTool()
      const res = (await tool.execute({ dir: PROJECT, engine: 'libreoffice' }, { agent: { session: { id: 'sid' } } })) as {
        ok: boolean
        engine: string
        images: Array<{ page: number; renderer: string }>
        fidelity: { ok: boolean; pagesNeedingExternalRender: number[]; risks: Array<{ feature: string }> }
      }
      expect(res.ok).toBe(true)
      expect(res.engine).toBe('libreoffice')
      expect(res.images).toHaveLength(11)
      expect(res.images.every((i) => i.renderer === 'libreoffice')).toBe(true)
      expect(res.fidelity.ok).toBe(false)
      const features = new Set(res.fidelity.risks.map((r) => r.feature))
      expect(features.has('pattern-fill')).toBe(true)
      expect(features.has('image-crop-shape')).toBe(true)
      expect(res.fidelity.pagesNeedingExternalRender).toContain(9)
    },
    600_000
  )

  it(
    'engine:auto 不炸：PowerPoint 可用则风险页 renderer=powerpoint，否则降级并告警',
    async () => {
      const tool = makeTool()
      const res = (await tool.execute({ dir: PROJECT, engine: 'auto' }, { agent: { session: { id: 'sid' } } })) as {
        ok: boolean
        engine: string
        images: Array<{ page: number; renderer: string }>
        warnings: string[]
        fidelity: { pagesNeedingExternalRender: number[] }
      }
      expect(res.ok).toBe(true)
      expect(res.images).toHaveLength(11)
      const risky = res.fidelity.pagesNeedingExternalRender
      const escalated = res.images.filter((i) => risky.includes(i.page))
      if (res.engine === 'auto' && escalated.every((i) => i.renderer === 'powerpoint')) {
        // PowerPoint 可用：风险页全部走实渲
        expect(escalated.length).toBe(risky.length)
      } else {
        // 降级：必须如实告警，不能假装保真
        expect(res.warnings.some((w) => w.includes('PowerPoint'))).toBe(true)
      }
    },
    600_000
  )
})
