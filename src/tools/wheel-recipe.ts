/**
 * ppt_wheel_recipe — 章节导航环的只读配方生成器。
 *
 * 不读写工程：输出可直接交给 `ppt_edit add_element` 的元素数组。
 * 生成逻辑在 core/deckcraft/wheel-nav-recipe.ts，本工具只做参数/输出契约。
 */
import { buildWheelNavRecipe, WheelNavRecipeError, type WheelNavMode, type WheelNavPanelOptions } from '../core/deckcraft/wheel-nav-recipe.js'
import { renderSummaryWithPayload, resultSchema, toolError, type PluginToolCtx } from './shared.js'

export function registerWheelRecipeTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'ppt_wheel_recipe',
    description:
      '生成章节导航环的 PPTD 元素配方：N=2–8、图片扇段（p:pic + cropShape custom）、共享遮罩、中心 hub、固定竖线指针、上下渐变、首屏标签、可选右侧章节面板。' +
      '只读；可把返回的 elements 逐条交给 ppt_edit add_element，或带 page 参数直接拿 ops（ops 自带 index，轮盘会插到正文下层）。' +
      '章节页正文必须从返回的 contentX 起排：视窗里只允许轮盘自己的元素，hub 排在遮罩之下才不会被配图压住。' +
      '用于 3–6 节全册导航；不是决策轮盘/环形进度/装饰。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['chapters'],
      properties: {
        chapters: {
          type: 'array',
          minItems: 2,
          maxItems: 8,
          items: { type: 'string', minLength: 1 },
          description: '章节名，顺序即 A/B/C/D；2–8 个'
        },
        activeIndex: { type: 'integer', minimum: 0, description: '当前节下标；封面忽略' },
        mode: { type: 'string', enum: ['cover', 'section'], description: 'cover=首屏完整环；section=章节视窗' },
        sectorImages: {
          type: 'array',
          items: { type: 'string', minLength: 1 },
          description: '每个扇段的工程内图片路径；省略用 media/ring-<i>.png'
        },
        hubImage: { type: 'string', description: '中心 hub 图片；省略用 media/hub.png' },
        hubMark: { type: 'string', description: '中心静态字；省略用当前节字母' },
        hubMarkColor: { type: 'string', description: '中心字颜色 6 位 HEX；默认奶油白配深色 hub 图，浅色 hub 图须传深色' },
        panel: {
          type: 'object',
          additionalProperties: false,
          required: ['numeral'],
          description: '章节页右侧深色面板（可选）：给章节页一个右锚点，同时把正文右界收到面板左侧',
          properties: {
            numeral: { type: 'string', minLength: 1, description: '面板大号序号，如 "01"' },
            caption: { type: 'string', description: '面板小字，如 "CHAPTER A"' },
            image: { type: 'string', description: '面板纹理图（工程内路径）；按 cover 等比裁切后低透明度叠加' },
            imageOpacity: { type: 'number', minimum: 0, maximum: 1, description: '纹理不透明度，默认 0.32' },
            baseColor: { type: 'string', description: '面板底色（渐变起点），默认 #0B1B27' },
            baseColorEnd: { type: 'string', description: '面板底色（渐变终点），默认 #17344B' },
            numeralColor: { type: 'string', description: '序号颜色，默认 #E3B75A' },
            accentColor: { type: 'string', description: '细线与分隔线颜色，默认 #D9A441' },
            captionColor: { type: 'string', description: '小字颜色，默认 #A9BAC6' }
          }
        },
        page: { type: 'string', description: '可选：页文件（如 pages/02.page），用于生成可交给 ppt_edit 的 ops' }
      }
    },
    output: {
      schema: resultSchema({
        mode: { type: 'string' },
        sectorCount: { type: 'integer' },
        activeIndex: { type: 'integer' },
        rotation: { type: 'number' },
        center: { type: 'array', items: { type: 'number' } },
        bounds: { type: 'array', items: { type: 'number' } },
        viewport: { type: 'array', items: { type: 'number' } },
        contentX: { type: 'number' },
        contentZone: { type: 'array', items: { type: 'number' } },
        elementIds: { type: 'array', items: { type: 'string' } },
        elements: { type: 'array', items: { type: 'object', additionalProperties: true } },
        ops: { type: 'array', items: { type: 'object', additionalProperties: true } },
        warnings: { type: 'array', items: { type: 'string' } }
      }),
      render: renderSummaryWithPayload(
        (r) => {
          const zone = r.contentZone as number[] | undefined
          const zoneText =
            zone && zone.length === 4 ? `正文安全区 x=${zone[0]}–${zone[0] + zone[2]} / y=${zone[1]}–${zone[1] + zone[3]}` : ''
          return `章节导航环配方：${String(r.mode)} / N=${String(r.sectorCount)} / rot=${String(r.rotation)}° / ${String(
            (r.elementIds as string[] | undefined)?.length ?? 0
          )} 个元素 / 正文起排 x=${String(r.contentX)}${zoneText ? ` · ${zoneText}` : ''}。下一条 JSON 是完整载荷：ops 已带 index（从 0 起，轮盘插在正文下层）；先在同一个 ppt_edit 批次里 remove_element 旧 wheel-* 元素，再按顺序提交 ops。`
        }
      )
    },
    execute: async (args) => {
      try {
        const mode = (args.mode as WheelNavMode | undefined) ?? 'cover'
        const recipe = buildWheelNavRecipe({
          chapters: args.chapters as string[],
          mode,
          ...(args.activeIndex !== undefined ? { activeIndex: args.activeIndex as number } : {}),
          ...(args.sectorImages !== undefined ? { sectorImages: args.sectorImages as string[] } : {}),
          ...(args.hubImage !== undefined ? { hubImage: args.hubImage as string } : {}),
          ...(args.hubMark !== undefined ? { hubMark: args.hubMark as string } : {}),
          ...(args.hubMarkColor !== undefined ? { hubMarkColor: args.hubMarkColor as string } : {}),
          ...(args.panel !== undefined ? { panel: args.panel as WheelNavPanelOptions } : {})
        })
        const page = typeof args.page === 'string' && args.page.trim() !== '' ? args.page : null
        // ops 必须带 index：轮盘整叠要插在正文之下（0 起），否则 add_element 默认追加到末尾，
        // 整页纸色的 wheel-mask 会盖在正文上面，正文整段消失。
        const ops = page
          ? recipe.elements.map((element, index) => ({ op: 'add_element', page, element, index }))
          : []
        return {
          ok: true,
          mode: recipe.mode,
          sectorCount: recipe.sectorCount,
          activeIndex: recipe.activeIndex,
          rotation: recipe.rotation,
          center: recipe.center,
          bounds: recipe.bounds,
          viewport: recipe.viewport,
          contentX: recipe.contentX,
          contentZone: recipe.contentZone,
          elementIds: recipe.elementIds,
          elements: recipe.elements,
          ops,
          warnings: recipe.warnings
        }
      } catch (err) {
        if (err instanceof WheelNavRecipeError) {
          return toolError(Object.assign(new Error(err.message), { status: 400, code: err.code }))
        }
        return toolError(err)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}