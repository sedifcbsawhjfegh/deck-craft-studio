/**
 * ppt_arc_window_recipe — 弧形亮窗（折射窗轮盘）的只读配方生成器。
 *
 * 不读写工程：输出页面背景 patch 与可直接交给 `ppt_edit add_element` 的
 * 元素数组（顶层满幅图 + 压暗 + 4 扇叶轮盘）。生成逻辑在
 * core/deckcraft/arc-window-recipe.ts，本工具只做参数/输出契约。
 */
import {
  buildArcWindowRecipe,
  ArcWindowRecipeError,
  type ArcWindowFillVariant,
  type ArcWindowPreset,
  type ArcWindowTextBox
} from '../core/deckcraft/arc-window-recipe.js'
import { renderSummaryWithPayload, resultSchema, toolError, type PluginToolCtx } from './shared.js'

export function registerArcWindowRecipeTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'ppt_arc_window_recipe',
    description:
      '生成弧形亮窗（折射窗轮盘）的 PPTD 配方：页面背景出血 + 顶层满幅图 + 压暗 + 4 扇叶 useBgFill 轮盘（SS40 模板几何），' +
      '含 5 档尺寸预设、填充变体（折射/描边/图片/磨砂/线框）、文本环带安全校验与 Morph 旋转读法。' +
      '只读；把返回的 background 交给 update_page、elements 逐条交给 ppt_edit add_element，或带 page 参数直接拿 ops。' +
      '用于整册 1–3 张图的页间连续感（Morph 跨页旋转）；不是章节导航环（那是 ppt_wheel_recipe）。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['image'],
      properties: {
        image: { type: 'string', description: '工程内图片路径；同时用作被折射的页面背景与顶层满幅图' },
        preset: {
          type: 'string',
          enum: ['standard', 'shrunk', 'mid', 'giant', 'closing', 'custom'],
          description: '尺寸预设（默认 standard：扇叶压右半屏、左栏文字安全）；custom 需另给 bounds'
        },
        bounds: {
          type: 'array',
          items: { type: 'number' },
          description: 'custom 预设的轮盘 [x, y, w, h]；h 须 ≈ w × 0.9989333'
        },
        rotation: { type: 'number', description: '轮盘旋转（度）；4 重对称，相邻页差 90 的倍数读成持续旋转' },
        variant: {
          type: 'string',
          enum: ['refract', 'refractWithBorder', 'image', 'frosted', 'wireframe'],
          description: '填充变体（默认 refract=模板原样 useBgFill+阴影）；纯色底页面只有 wireframe 可靠'
        },
        bleed: {
          type: 'array',
          items: { type: 'number' },
          description: '背景出血 [l,t,r,b]，默认 [0,-0.09,0,-0.09]；负值向外出血，出血量=折射强度旋钮'
        },
        veil: { type: 'boolean', description: '压暗层开关，默认加；关掉亮窗会反转成暗窗（实测 −20.6）' },
        shadow: { type: 'boolean', description: '轮盘阴影开关，默认加（blur 43pt / 黑 67%，与模板逐值一致）' },
        border: {
          type: 'boolean',
          description: '描边开关；不给则按变体默认（wireframe 2pt、refractWithBorder 1.5pt 琥珀色）'
        },
        texts: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'bounds'],
            properties: {
              id: { type: 'string' },
              bounds: { type: 'array', items: { type: 'number' } }
            }
          },
          description: '待安全校验的文本框；落进环带（innerR-4..outerR+4）会在 warnings 里逐条报出'
        },
        nextRotation: { type: 'number', description: '下一页轮盘角度；转角差 > 90° 时提示 Morph 内容拧动风险' },
        canvas: { type: 'array', items: { type: 'number' }, description: '画布 [w,h]，默认 [960,540]，只支持 16:9 等比缩放' },
        page: { type: 'string', description: '可选：页文件（如 pages/02.page），用于生成可交给 ppt_edit 的 ops' }
      }
    },
    output: {
      schema: resultSchema({
        preset: { type: 'string' },
        variant: { type: 'string' },
        rotation: { type: 'number' },
        canvas: { type: 'array', items: { type: 'number' } },
        geometry: { type: 'object', additionalProperties: true },
        background: { type: 'object', additionalProperties: true },
        elementIds: { type: 'array', items: { type: 'string' } },
        elements: { type: 'array', items: { type: 'object', additionalProperties: true } },
        ops: { type: 'array', items: { type: 'object', additionalProperties: true } },
        textZones: { type: 'array', items: { type: 'object', additionalProperties: true } },
        morph: { type: 'object', additionalProperties: true },
        reading: { type: 'string' },
        warnings: { type: 'array', items: { type: 'string' } }
      }),
      render: renderSummaryWithPayload(
        (r) =>
          `弧形亮窗配方：${String(r.preset)} / ${String(r.variant)} / rot=${String(r.rotation)}° / 中心 (${String(
            (r.geometry as { center?: number[] } | undefined)?.center?.[0] ?? '?'
          )}, ${String((r.geometry as { center?: number[] } | undefined)?.center?.[1] ?? '?')}) / outerR=${String(
            (r.geometry as { outerR?: number } | undefined)?.outerR ?? '?'
          )} / ${String((r.elementIds as string[] | undefined)?.length ?? 0)} 个元素`
      )
    },
    execute: async (args) => {
      try {
        const recipe = buildArcWindowRecipe({
          image: args.image as string,
          ...(args.preset !== undefined ? { preset: args.preset as ArcWindowPreset } : {}),
          ...(args.bounds !== undefined
            ? { bounds: args.bounds as [number, number, number, number] }
            : {}),
          ...(args.rotation !== undefined ? { rotation: args.rotation as number } : {}),
          ...(args.variant !== undefined ? { variant: args.variant as ArcWindowFillVariant } : {}),
          ...(args.bleed !== undefined ? { bleed: args.bleed as [number, number, number, number] } : {}),
          ...(args.veil !== undefined ? { veil: args.veil as boolean } : {}),
          ...(args.shadow !== undefined ? { shadow: args.shadow as boolean } : {}),
          ...(args.border !== undefined
            ? { border: (args.border as boolean) === false ? false : ((args.border as boolean) ? {} : undefined) }
            : {}),
          ...(args.texts !== undefined ? { texts: args.texts as ArcWindowTextBox[] } : {}),
          ...(args.nextRotation !== undefined ? { nextRotation: args.nextRotation as number } : {}),
          ...(args.canvas !== undefined ? { canvas: args.canvas as [number, number] } : {})
        })
        const page = typeof args.page === 'string' && args.page.trim() !== '' ? args.page : null
        const ops = page
          ? [
              { op: 'update_page', page, patch: { background: recipe.background } },
              ...recipe.elements.map((element) => ({ op: 'add_element', page, element }))
            ]
          : []
        return {
          ok: true,
          preset: recipe.preset,
          variant: recipe.variant,
          rotation: recipe.rotation,
          canvas: recipe.canvas,
          geometry: recipe.geometry,
          background: recipe.background,
          elementIds: recipe.elementIds,
          elements: recipe.elements,
          ops,
          textZones: recipe.textZones,
          morph: recipe.morph,
          reading: recipe.reading,
          warnings: recipe.warnings
        }
      } catch (err) {
        if (err instanceof ArcWindowRecipeError) {
          return toolError(Object.assign(new Error(err.message), { status: 400, code: err.code }))
        }
        return toolError(err)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}
