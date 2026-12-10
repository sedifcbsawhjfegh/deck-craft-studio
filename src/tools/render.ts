/**
 * ppt_render — render project pages to PNG previews.
 *
 * 两条渲染链：
 *  - libreoffice-kit（默认快速预览，LibreOffice → PDF → PDFium）
 *  - PowerPoint COM（Windows 实渲，保真，但需本机装 PowerPoint）
 *
 * engine 语义：
 *  - "auto"（默认）：先用 fidelity 扫描，命中高/中风险特性的页改用 PowerPoint 实渲，
 *    其余页继续走 LibreOffice 秒出——轻量与保真兼得；PowerPoint 不可用时整体降级并告警。
 *  - "libreoffice"：全部走预览（最快的布局检查）。
 *  - "powerpoint"：全部走实渲；不可用则直接失败（不静默降级，避免"假装保真"）。
 *  - "compare"：两条链都跑，返回两套图，供人工/视觉模型对拍。
 *
 * 渲染恒用**未嵌字体**的裸字节：LibreOffice 会误用嵌入的子集 EOT（字形错乱），
 * 预览必须反映版面本身，由系统字体承担渲染。
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { buildProjectDeck, renderPptxImages, saveRawProjectPptx } from '../core/export-pipeline.js'
import { scanRenderFidelity } from '../core/render/fidelity.js'
import { PowerPointUnavailableError, renderPngWithPowerPoint } from '../core/render/powerpoint-com.js'
import { renderSummary, resultSchema, resolveSessionCwd, toolError, type PluginToolCtx } from './shared.js'

/** 进程内缓存 PowerPoint 不可用，避免每次渲染都重付冷启动/失败代价。 */
let powerPointUnavailableReason: string | null = null

interface PageImage {
  page: number
  path: string
  absolutePath: string
  width: number
  height: number
  renderer: 'libreoffice' | 'powerpoint'
}

export function registerRenderTool(ctx: PluginToolCtx): (() => void) | undefined {
  const off = ctx.tools.register({
    name: 'ppt_render',
    description:
      '把工程渲染成每页 PNG 预览。默认 engine:"auto"：先用保真扫描挑出 LibreOffice 会失真的页（pattern 图案填充、图片 cropShape、softEdge、渐变文字/描边、行高、GIF），这些页若有 PowerPoint 就改用其 COM 实渲，其余页仍走快速的 libreoffice-kit。' +
      '返回 { ok, images:[{page,path,absolutePath,renderer}], fidelity, engine }。engine:"libreoffice" 全部走预览；"powerpoint" 全部实渲（不可用即失败）；"compare" 两条链都跑并返回 externalImages 供对拍。' +
      '图片落在工程目录 .previews/page-NN.png；看图请对 absolutePath 调 read_image。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dir'],
      properties: {
        dir: { type: 'string', minLength: 1, description: '工程目录（相对于会话 cwd）' },
        pages: {
          type: 'array',
          items: { type: 'integer', minimum: 1 },
          description: '只渲染这些页（1 起）；默认全部'
        },
        dpi: { type: 'integer', minimum: 24, maximum: 600, description: '预览分辨率（仅 libreoffice 链生效），默认 96' },
        engine: {
          type: 'string',
          enum: ['auto', 'libreoffice', 'powerpoint', 'compare'],
          description: '渲染引擎策略，默认 auto（风险页自动升级 PowerPoint 实渲）'
        }
      }
    },
    output: {
      schema: resultSchema({
        revision: { type: 'integer' },
        engine: { type: 'string' },
        images: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: true,
            properties: {
              page: { type: 'integer' },
              path: { type: 'string' },
              absolutePath: { type: 'string' },
              width: { type: 'integer' },
              height: { type: 'integer' },
              renderer: { type: 'string' }
            }
          }
        },
        externalImages: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: true,
            properties: {
              page: { type: 'integer' },
              absolutePath: { type: 'string' }
            }
          }
        },
        fidelity: {
          type: 'object',
          additionalProperties: true,
          properties: {
            ok: { type: 'boolean' },
            summary: { type: 'string' },
            pagesNeedingExternalRender: { type: 'array', items: { type: 'integer' } },
            risks: { type: 'array', items: { type: 'object', additionalProperties: true } }
          }
        },
        missingFonts: { type: 'array', items: { type: 'string' } },
        tempRoot: { type: 'string' },
        warnings: { type: 'array', items: { type: 'string' } }
      }),
      render: renderSummary((r) => {
        const images = (r.images as Array<{ page: number; absolutePath?: string; renderer?: string }> | undefined) ?? []
        const fidelity = r.fidelity as { ok?: boolean; summary?: string } | undefined
        const list = images.map((img) => `第 ${img.page} 页 [${img.renderer ?? 'libreoffice'}]：${img.absolutePath ?? ''}`).join('\n')
        const head = `已渲染 ${images.length} 页（看图请对以下路径调 read_image）`
        const note = fidelity && fidelity.ok === false ? `\n⚠️ ${fidelity.summary ?? ''}` : ''
        return `${head}${note}${list ? `\n${list}` : ''}`
      })
    },
    execute: async (args, exec) => {
      try {
        const cwd = resolveSessionCwd(exec, ctx.sessions)
        const dir = args.dir as string
        const engineArg = (args.engine as string | undefined) ?? 'auto'
        const pipeline = await buildProjectDeck(cwd, dir)
        const bytes = await saveRawProjectPptx(pipeline)

        const fidelity = scanRenderFidelity(pipeline.pages)
        const requested = Array.isArray(args.pages) && (args.pages as number[]).length > 0 ? (args.pages as number[]) : null
        const allPages = pipeline.pages.map((_, i) => i + 1)
        const wanted = requested ?? allPages
        const dpi = (args.dpi as number | undefined) ?? 96

        const warnings: string[] = [...pipeline.buildWarnings]
        const previewDir = path.join(pipeline.dir, '.previews')
        await mkdir(previewDir, { recursive: true })

        const images: PageImage[] = []
        const externalImages: Array<{ page: number; absolutePath: string }> = []
        let missingFonts: string[] = []
        let tempRoot: string | undefined
        let engineUsed = engineArg

        const renderLo = async (pages: number[]): Promise<void> => {
          if (pages.length === 0) return
          const rendered = await renderPptxImages(bytes, {
            pages,
            dpi,
            projectDir: pipeline.dir,
            workspaceDir: cwd
          })
          try {
            missingFonts = rendered.result.missingFonts
            tempRoot = rendered.tempRoot
            warnings.push(...rendered.warnings)
            for (const image of rendered.result.images) {
              const page = image.page ?? image.index + 1
              const target = path.join(previewDir, `page-${String(page).padStart(2, '0')}.png`)
              await writeFile(target, await readFile(image.path))
              images.push({
                page,
                path: path.relative(cwd, target).replace(/\\/g, '/'),
                absolutePath: target,
                width: image.width,
                height: image.height,
                renderer: 'libreoffice'
              })
            }
          } finally {
            await rendered.cleanup()
          }
        }

        const renderCom = async (pages: number[], persist: boolean): Promise<void> => {
          if (pages.length === 0) return
          const comDir = await mkdtemp(path.join(os.tmpdir(), 'dsh-com-out-'))
          try {
            const rendered = await renderPngWithPowerPoint({ bytes, outDir: comDir, pages })
            for (const image of rendered) {
              if (persist) {
                const target = path.join(previewDir, `page-${String(image.page).padStart(2, '0')}.png`)
                await writeFile(target, await readFile(image.path))
                images.push({
                  page: image.page,
                  path: path.relative(cwd, target).replace(/\\/g, '/'),
                  absolutePath: target,
                  width: 0,
                  height: 0,
                  renderer: 'powerpoint'
                })
              } else {
                externalImages.push({ page: image.page, absolutePath: image.path })
              }
            }
          } finally {
            if (persist) await rm(comDir, { recursive: true, force: true }).catch(() => {})
          }
        }

        const comUsable = (pages: number[], explicit: boolean): boolean => {
          if (pages.length === 0) return true
          if (powerPointUnavailableReason) {
            const msg = `PowerPoint 实渲不可用（${powerPointUnavailableReason}），已改用 LibreOffice 预览；这些页的预览对失真特性不可信。`
            if (explicit) throw new PowerPointUnavailableError(msg)
            warnings.push(msg)
            return false
          }
          return true
        }

        if (engineArg === 'libreoffice') {
          await renderLo(wanted)
        } else if (engineArg === 'powerpoint') {
          try {
            await renderCom(wanted, true)
          } catch (err) {
            const reason = err instanceof Error ? err.message : String(err)
            powerPointUnavailableReason = reason
            throw err
          }
        } else if (engineArg === 'compare') {
          await renderLo(wanted)
          try {
            await renderCom(wanted, false)
          } catch (err) {
            const reason = err instanceof Error ? err.message : String(err)
            powerPointUnavailableReason = reason
            warnings.push(`compare 模式的 PowerPoint 实渲不可用：${reason}`)
          }
        } else {
          // auto
          const risky = fidelity.pagesNeedingExternalRender.filter((p) => wanted.includes(p))
          const clean = wanted.filter((p) => !risky.includes(p))
          const canUseCom = comUsable(risky, false)
          if (canUseCom && risky.length > 0) {
            try {
              await renderCom(risky, true)
              await renderLo(clean)
            } catch (err) {
              const reason = err instanceof Error ? err.message : String(err)
              powerPointUnavailableReason = reason
              warnings.push(`PowerPoint 实渲失败（${reason}），已整页降级为 LibreOffice 预览；失真特性不可信。`)
              images.length = 0
              externalImages.length = 0
              await renderLo(wanted)
            }
          } else {
            if (risky.length > 0) engineUsed = 'libreoffice(fallback)'
            await renderLo(wanted)
          }
        }

        images.sort((a, b) => a.page - b.page)
        return {
          ok: true,
          revision: pipeline.revision,
          engine: engineUsed,
          images,
          externalImages,
          fidelity,
          missingFonts,
          tempRoot,
          warnings
        }
      } catch (err) {
        return toolError(err)
      }
    }
  })
  return typeof off === 'function' ? (off as () => void) : undefined
}
