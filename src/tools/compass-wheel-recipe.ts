/**
 * ppt_compass_wheel_recipe — 进度罗盘轮盘的只读配方生成器。
 *
 * 不读写工程：输出可直接交给 `ppt_edit add_element` 的元素数组、整册排程，
 * 以及可选的 ops。生成逻辑在 core/deckcraft/compass-wheel-recipe.ts，
 * 本工具只做参数/输出契约。
 */
import {
  buildCompassSchedule,
  buildCompassWheelRecipe,
  CompassWheelRecipeError,
  type CompassMode,
  type CompassPlacement,
  type CompassPlanEntry,
  type CompassTheme,
  type CompassWheelRecipe
} from '../core/deckcraft/compass-wheel-recipe.js'
import { renderSummaryWithPayload, resultSchema, toolError, type PluginToolCtx } from './shared.js'

const PLAN_ENTRY = {
  type: 'object',
  additionalProperties: false,
  required: ['page', 'chapter'],
  properties: {
    page: { type: 'string', description: '页文件，如 pages/03.page' },
    chapter: {
      type: 'string',
      description: '该页属于哪一章：章下标（"0" 起）或 "cover" / "end"'
    },
    placement: { type: 'string', enum: ['sidebar', 'compact', 'hero', 'backdrop', 'custom'], description: '缺省 sidebar' }
  }
} as const

function placement(value: unknown, fallback: CompassPlacement): CompassPlacement {
  return typeof value === 'string' ? (value as CompassPlacement) : fallback
}

/** 单页配方可随页变化的字段；patch 模式只提交这些，其余交给 Morph 保持。 */
function patchOf(element: Record<string, unknown>): Record<string, unknown> | null {
  const id = String(element.elementId)
  if (id.startsWith('wheel-sector-')) {
    return { rotation: element.rotation, fill: element.fill, opacity: element.opacity }
  }
  if (id === 'wheel-hub-ring') {
    return { bounds: element.bounds, border: element.border, opacity: element.opacity }
  }
  if (id === 'wheel-hub-mark' || id === 'wheel-hub-sub') {
    return { content: element.content }
  }
  return null
}

export function registerCompassWheelRecipeTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'ppt_compass_wheel_recipe',
    description:
      '生成「进度罗盘」轮盘配方：扇叶=章节（2–8），当前章强调、已读中调、未读浅调；指针固定在正上方，' +
      '轮盘只在换章时转一个扇叶角的整数倍，所以指针永远指着当前章；进入新章那页轮缘放大 12% 做一次脉冲；' +
      '自动给出正文安全区 textZone 并校验传入的 texts。' +
      '默认 style=mechanical：四色扇面 + 实心表圈 + 内嵌三角指针 + 更厚的扇面，单页默认参数即可直接落到深色稿；' +
      'style=compass 为单色扇面 + 空心轮缘的轻量版；style=dial 为细刻度仪表（36 根刻度按章分弧，章界整体转一格，适合学术/严肃题材）。' +
      '给 chapters + mode/activeIndex 出单页元素；给 plan（每页属于哪一章）出整册排程与可交给 ppt_edit 的 ops。' +
      '只读，用于纯色底的章节进度指示；照片底的弧形亮窗折射轮盘用 ppt_arc_window_recipe，图片扇段导航环用 ppt_wheel_recipe。' +
      '做完后跑 deck_motion_audit，motion-design 规则会复核指针指向、转角是否表达进度、正文是否贴轮盘、中心字是否居中。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['chapters'],
      properties: {
        chapters: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 8, description: '章节名，顺序即扇叶顺序' },
        mode: { type: 'string', enum: ['cover', 'chapter', 'end'], description: '单页模式，默认 chapter' },
        activeIndex: { type: 'integer', minimum: 0, description: '当前章下标（chapter 模式）' },
        placement: {
          type: 'string',
          enum: ['sidebar', 'compact', 'hero', 'backdrop', 'custom'],
          description: 'sidebar=左栏 280（默认）；compact=左栏 200；hero=封面 400；backdrop=右下出血 560；custom 需另给 bounds'
        },
        bounds: { type: 'array', items: { type: 'number' }, description: 'custom 的轮盘正方形 [x, y, w, h]' },
        accent: { type: 'string', description: '强调色 6 位 HEX，默认 #C9A24A' },
        theme: { type: 'string', enum: ['light', 'dark'], description: '页面底色明暗，默认 light' },
        hubMark: { type: 'string', description: 'hub 主字；缺省两位章号，cover 为首章名前 4 字，end 为「结」' },
        hubMarkColor: { type: 'string', description: 'hub 主字/副行颜色（6 位 HEX）；缺省 dial 深墨、其余纸白' },
        showName: { type: 'boolean', description: 'hub 副行显示章名，默认 true' },
        pulse: { type: 'boolean', description: '该页进入新章时置 true，轮缘放大做脉冲' },
        gapDeg: { type: 'number', description: '扇叶间缝隙（度），默认 3' },
        pointer: { type: 'boolean', description: '是否生成指针，默认 true' },
        style: {
          type: 'string',
          enum: ['compass', 'mechanical', 'dial'],
          description: '视觉风格，默认 mechanical（四色扇面 + 实心表圈 + 内嵌三角指针，扇面更厚）；compass=单色扇面 + 空心轮缘；dial=细刻度仪表（36 根刻度按章分弧，章界整体转一格，无扇面）'
        },
        palette: { type: 'array', items: { type: 'string' }, description: 'mechanical 的四色扇面调色板（6 位 HEX），按扇叶序号循环' },
        themePack: { type: 'string', enum: ['academic', 'tech', 'civic'], description: '配色主题包：academic 黄铜+青灰（默认）/ tech 青蓝 / civic 政务红；显式 accent、palette 优先' },
        intraStepDeg: { type: 'number', description: '章内微转角度（度），只在 chapter 模式生效，夹逼到 ±扇面角×35%；指针同步转，指向不变' },
        fontFamily: { type: 'string', description: '默认 Microsoft YaHei' },
        texts: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'bounds'],
            properties: { id: { type: 'string' }, bounds: { type: 'array', items: { type: 'number' } } }
          },
          description: '单页待校验的正文文本框；距轮盘外沿 < 12pt 会在 textWarnings 里逐条报出'
        },
        page: { type: 'string', description: '单页：页文件（如 pages/03.page），给了就生成 ops' },
        plan: { type: 'array', items: PLAN_ENTRY, description: '整册：每页属于哪一章；给了就出 schedule 与 ops（优先于 page）' },
        apply: { type: 'string', enum: ['add', 'patch'], description: 'ops 形态：add=逐页 add_element 全部元素（默认）；patch=页上已有同名轮盘元素时只提交随页变化的字段' }
      }
    },
    output: {
      schema: resultSchema({
        recipe: { type: 'object', additionalProperties: true },
        schedule: { type: 'array', items: { type: 'object', additionalProperties: true } },
        ops: { type: 'array', items: { type: 'object', additionalProperties: true } },
        textZone: { type: 'array', items: { type: 'number' } },
        rotation: { type: 'number' },
        warnings: { type: 'array', items: { type: 'string' } },
        textWarnings: { type: 'array', items: { type: 'object', additionalProperties: true } }
      }),
      render: renderSummaryWithPayload((r) => {
        const schedule = r.schedule as Array<Record<string, unknown>> | undefined
        const recipe = r.recipe as CompassWheelRecipe | undefined
        const body = schedule
          ? `${schedule.length} 页排程，转角 ${schedule.map((slot) => (slot.delta === null ? '—' : String(slot.delta))).join(' / ')}`
          : `单页 ${String(recipe?.mode)} / ${String(recipe?.placement)} / rot=${String(r.rotation)}° / 中心 (${String(recipe?.center[0])}, ${String(
              recipe?.center[1]
            )}) / 正文安全区 x≥${String((r.textZone as number[] | undefined)?.[0] ?? '?')}`
        return `进度罗盘配方：${body}；警告 ${(r.warnings as string[] | undefined)?.length ?? 0}，正文贴轮盘 ${
          (r.textWarnings as unknown[] | undefined)?.length ?? 0
        }`
      })
    },
    execute: async (args) => {
      try {
        const chapters = args.chapters as string[]
        const common = {
          chapters,
          ...(args.accent !== undefined ? { accent: args.accent as string } : {}),
          ...(args.theme !== undefined ? { theme: args.theme as CompassTheme } : {}),
          ...(args.showName !== undefined ? { showName: args.showName as boolean } : {}),
          ...(args.gapDeg !== undefined ? { gapDeg: args.gapDeg as number } : {}),
          ...(args.pointer !== undefined ? { pointer: args.pointer as boolean } : {}),
          style: (args.style as 'compass' | 'mechanical' | 'dial' | undefined) ?? 'mechanical',
          ...(args.palette !== undefined ? { palette: args.palette as string[] } : {}),
          ...(args.themePack !== undefined ? { themePack: args.themePack as 'academic' | 'tech' | 'civic' } : {}),
          ...(args.intraStepDeg !== undefined ? { intraStepDeg: args.intraStepDeg as number } : {}),
          ...(args.fontFamily !== undefined ? { fontFamily: args.fontFamily as string } : {})
        }
        const plan = args.plan as Array<{ page: string; chapter: string; placement?: CompassPlacement }> | undefined
        const apply = args.apply === 'patch' ? 'patch' : 'add'

        if (Array.isArray(plan) && plan.length > 0) {
          const entries: CompassPlanEntry[] = plan.map((entry) => ({
            page: entry.page,
            chapter: entry.chapter === 'cover' || entry.chapter === 'end' ? entry.chapter : Number(entry.chapter),
            ...(entry.placement !== undefined ? { placement: entry.placement } : {})
          }))
          const { slots, warnings } = buildCompassSchedule(chapters, entries)
          const ops: Array<Record<string, unknown>> = []
          const schedule: Array<Record<string, unknown>> = []
          const textWarnings: Array<Record<string, unknown>> = []
          for (const slot of slots) {
            const recipe = buildCompassWheelRecipe({ ...common, mode: slot.mode, activeIndex: slot.activeIndex, pulse: slot.pulse, placement: slot.placement })
            schedule.push({ ...slot, textZone: recipe.textZone, center: recipe.center, diameter: recipe.diameter })
            textWarnings.push(...recipe.textWarnings)
            warnings.push(...recipe.warnings)
            for (const element of recipe.elements) {
              if (apply === 'add') ops.push({ op: 'add_element', page: slot.page, element })
              else {
                const patch = patchOf(element)
                if (patch) ops.push({ op: 'update_element', page: slot.page, elementId: element.elementId, patch })
              }
            }
          }
          return { ok: true, schedule, ops, warnings: Array.from(new Set(warnings)), textWarnings }
        }

        const page = typeof args.page === 'string' && args.page.trim() !== '' ? args.page : null
        const placementValue = placement(args.placement, 'sidebar')
        const recipe = buildCompassWheelRecipe({
          ...common,
          ...(args.mode !== undefined ? { mode: args.mode as CompassMode } : {}),
          ...(args.activeIndex !== undefined ? { activeIndex: args.activeIndex as number } : {}),
          placement: placementValue,
          ...(placementValue === 'custom' && args.bounds !== undefined
            ? { bounds: args.bounds as [number, number, number, number] }
            : {}),
          ...(args.hubMark !== undefined ? { hubMark: args.hubMark as string } : {}),
          ...(args.hubMarkColor !== undefined ? { hubMarkColor: args.hubMarkColor as string } : {}),
          ...(args.pulse !== undefined ? { pulse: args.pulse as boolean } : {}),
          ...(args.texts !== undefined ? { texts: args.texts as Array<{ id: string; bounds: [number, number, number, number] }> } : {})
        })
        const ops: Array<Record<string, unknown>> = []
        if (page) {
          if (apply === 'add') {
            for (const element of recipe.elements) ops.push({ op: 'add_element', page, element })
          } else {
            for (const element of recipe.elements) {
              const patch = patchOf(element)
              if (patch) ops.push({ op: 'update_element', page, elementId: element.elementId, patch })
            }
          }
        }
        return {
          ok: true,
          recipe,
          ops,
          textZone: recipe.textZone,
          rotation: recipe.rotation,
          warnings: recipe.warnings,
          textWarnings: recipe.textWarnings
        }
      } catch (err) {
        if (err instanceof CompassWheelRecipeError) {
          return toolError(Object.assign(new Error(err.message), { status: 400, code: err.code }))
        }
        return toolError(err)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}
