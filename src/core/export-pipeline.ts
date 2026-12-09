/**
 * Export/render pipeline shared by ppt_export, ppt_render and ppt_check:
 * load project → build native deck → (save pptx | render PNG |
 * review). One path, three entry points — render and check never approximate
 * the final artifact, they always go through the same engine build.
 */
import { mkdir, mkdtemp, readFile, realpath, rmdir, stat, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createConverter, type Converter, type RenderImagesResult } from '@deepseek-ai/libreoffice-kit'
import { loadProject, ProjectError, type Manifest } from './project/store.js'
import { createOfficeKitEngine } from './engine/officekit.js'
import type { BuildContext, DeckBuildResult } from './engine/types.js'
import { reviewDeck, type ReviewIssue } from './review/index.js'
import { buildDeckMeasurer } from './review/measure.js'
import { aiIssuesAsReviewIssues, runAiReview, type AiReviewDeps, type AiReviewResult } from './review/ai.js'
import { getSlides, type PresentationData } from '@office-kit/pptx'
import { embedFontsForPptx, modeOfExportConfig, type FontEmbedSummary } from './fonts/embed-pipeline.js'
import type { Page, Presentation } from './pptd/schema.js'
import { reviewFontLicenses } from './review/fontLicense.js'

export interface PipelineResult {
  dir: string
  revision: number
  built: DeckBuildResult
  buildWarnings: string[]
  fontsUsed: string[]
  /** 供 saveProjectPptx 嵌字体用：deck + pages 再次递进来 */
  deck: Presentation
  pages: Page[]
  /** 加载时的 manifest（含 qaReport / exportReport 落账），QA 门禁用。 */
  manifest: Manifest
}

/** Build the native deck for a project. Shared by all three tools. */
export async function buildProjectDeck(cwd: string, dir: string): Promise<PipelineResult> {
  const loaded = await loadProject(cwd, dir)
  const blockers = loaded.issues.filter((i) => i.level === 'blocker')
  if (blockers.length > 0) {
    throw new ProjectError('SchemaBlockers', `工程存在 ${blockers.length} 个阻断级问题，先修复再导出/渲染`, {
      status: 409,
      detail: blockers.map((b) => `${b.code}: ${b.message}${b.path ? `（${b.path}）` : ''}`)
    })
  }

  const pages = loaded.deck.pages.map((rel) => {
    const key = rel.replace(/\\/g, '/')
    const page = loaded.pages.get(key)
    if (!page) throw new ProjectError('PageMissing', `页文件未加载：${key}`, { status: 409 })
    return page
  })

  const warnings: string[] = []
  const engine = createOfficeKitEngine()
  const ctx: BuildContext = {
    projectDir: loaded.dir,
    loadMedia: (src) => loadMediaBytes(loaded.dir, src),
    warnings
  }
  const built = await engine.buildDeck({ deck: loaded.deck, pages }, ctx)
  return {
    dir: loaded.dir,
    revision: loaded.manifest.revision,
    built,
    buildWarnings: warnings,
    fontsUsed: built.fontsUsed,
    deck: loaded.deck,
    pages,
    manifest: loaded.manifest
  }
}

/**
 * 不嵌字体的裸保存——供预览/质检渲染用。
 * 实测：LibreOffice 对嵌入的子集 EOT 字体会误用（字形张冠李戴），
 * 预览渲染必须走嵌字体之前的字节，由系统字体承担渲染。
 */
export async function saveRawProjectPptx(pipeline: PipelineResult): Promise<Uint8Array> {
  const engine = createOfficeKitEngine()
  return engine.saveDeck(pipeline.built.native)
}

/** Save the built deck to pptx bytes ( fonts embedded按 deck.export.fontEmbed 模式 ) */
export async function saveProjectPptx(pipeline: PipelineResult): Promise<{ bytes: Uint8Array; fontEmbed: FontEmbedSummary | null }> {
  const engine = createOfficeKitEngine()
  const rawBytes = await engine.saveDeck(pipeline.built.native)
  const mode = modeOfExportConfig(pipeline.deck)
  if (mode === 'off') {
    return { bytes: rawBytes, fontEmbed: null }
  }
  const { bytes, summary } = await embedFontsForPptx(rawBytes, pipeline.built, pipeline.deck, pipeline.pages, {
    projectDir: pipeline.dir,
    mode
  })
  return { bytes, fontEmbed: summary }
}

/** Image references resolve to regular files within the canonical project directory. */
async function loadMediaBytes(projectDir: string, src: string): Promise<Uint8Array> {
  const ref = src.replaceAll('\\', '/')
  if (!ref.trim() || ref.includes(':') || ref.startsWith('/') || ref.split('/').includes('..')) {
    throw new Error('素材须使用工程内相对路径，请将文件放入工程后引用')
  }
  const root = await realpath(projectDir)
  const file = await realpath(path.resolve(root, ref)).catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') throw new Error(`工程素材不存在：${ref}`, { cause: err })
    throw err
  })
  const relative = path.relative(root, file)
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`素材不在工程目录内：${ref}`)
  }
  if (!(await stat(file)).isFile()) throw new Error(`素材须为普通文件：${ref}`)
  return readFile(file)
}

/* ------------------------------------------------------------------ *
 * LibreOffice rendering (ppt_render + missing-font diagnostics)
 * ------------------------------------------------------------------ */

/**
 * 渲染临时根目录。libreoffice-kit 不暴露 scratch 目录参数：它按
 * `os.tmpdir()`（Windows 上是 TEMP/TMP）建 `libreoffice-kit-*` 并把 PDF 写进
 * 自己的 scratch。实测有机器 TEMP 指向受控目录时 LibreOffice 写不进去，报
 * `SfxBaseModel::impl_store … 0x507 (Error Area:Io Class:Access)`；转换本身
 * 没问题，是临时目录权限。
 *
 * 因此：显式配置（环境变量 DECK_CRAFT_TEMP_DIR）优先；没配置时先按系统临时
 * 目录跑一次，遇到该签名自动回退到工程内 `.deckcraft-tmp` 重试一次。覆盖
 * TEMP/TMP/TMPDIR 只发生在转换期间，结束即还原；计数器保证嵌套调用安全。
 */
const RENDER_TEMP_ENV = 'DECK_CRAFT_TEMP_DIR'
const RENDER_FALLBACK_DIR = '.deckcraft-tmp'
const RENDER_WORKSPACE_DIR = '.deck-craft-studio-tmp'

/** 用户显式指定的渲染临时根；未配置返回 undefined。 */
export function configuredRenderTempRoot(): string | undefined {
  const value = process.env[RENDER_TEMP_ENV]?.trim()
  return value ? path.resolve(value) : undefined
}

interface TempEnvSnapshot {
  TEMP?: string
  TMP?: string
  TMPDIR?: string
}

let tempOverride: { root: string; depth: number; saved: TempEnvSnapshot } | null = null

/** 在临时根覆盖下执行；root 为空表示直接用系统临时目录。 */
async function withRenderTempRoot<T>(root: string | undefined, fn: () => Promise<T>): Promise<T> {
  if (!root) return fn()
  await mkdir(root, { recursive: true })
  if (tempOverride) {
    // 同根嵌套只加计数；不同根时保持外层——渲染流程不会跨根嵌套。
    if (tempOverride.root === root) {
      tempOverride.depth += 1
      try {
        return await fn()
      } finally {
        tempOverride.depth -= 1
      }
    }
    return fn()
  }
  const saved: TempEnvSnapshot = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR }
  tempOverride = { root, depth: 1, saved }
  process.env.TEMP = root
  process.env.TMP = root
  process.env.TMPDIR = root
  try {
    return await fn()
  } finally {
    tempOverride = null
    for (const key of ['TEMP', 'TMP', 'TMPDIR'] as const) {
      const value = saved[key]
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

/** Flatten `message | cause | AggregateError` chains into one searchable string. */
function errorChain(err: unknown): string {
  const parts: string[] = []
  let current: unknown = err
  for (let depth = 0; depth < 8 && current !== undefined && current !== null; depth += 1) {
    if (current instanceof Error) {
      parts.push(current.message)
      if (current instanceof AggregateError) {
        for (const inner of current.errors) parts.push(inner instanceof Error ? inner.message : String(inner))
      }
      current = current.cause
    } else {
      parts.push(String(current))
      break
    }
  }
  return parts.join(' | ')
}

/** LibreOffice 的临时目录写入失败签名（0x507 / Io Class:Access）。 */
export function isRenderTempFailure(err: unknown): boolean {
  const text = errorChain(err)
  return /0x507/.test(text) || /impl_store/i.test(text) || /Class:Access/.test(text)
}

function renderTempError(err: unknown, attempted: string[]): Error {
  if (!isRenderTempFailure(err)) return err instanceof Error ? err : new Error(String(err))
  return new ProjectError(
    'RenderTempUnwritable',
    `LibreOffice 无法在渲染临时目录写入（0x507 / Access）。已尝试：${attempted.join(' → ')}。` +
      `把环境变量 ${RENDER_TEMP_ENV} 指向一个可写目录（例如 D:\\Temp\\deckcraft）后重试；` +
      `这与工程内容无关。原始错误：${errorChain(err)}`,
    { status: 500, detail: { env: RENDER_TEMP_ENV, attempted } }
  )
}

async function convertPptxToPdfOnce(pptxBytes: Uint8Array, outPath: string, tempRoot: string | undefined): Promise<number> {
  const tmp = await mkdtemp(path.join(tempRoot ?? os.tmpdir(), 'ppt-maker-pdf-'))
  const inputPath = path.join(tmp, 'deck.pptx')
  const pdfPath = path.join(tmp, 'deck.pdf')
  await writeFile(inputPath, pptxBytes)
  let conv: Converter | null = null
  try {
    conv = await createConverter()
    await conv.render({ inputPath, outputPath: pdfPath })
    const pdf = await readFile(pdfPath)
    await mkdir(path.dirname(outPath), { recursive: true })
    await writeFile(outPath, pdf)
    return pdf.byteLength
  } finally {
    await conv?.dispose().catch(() => {})
    await rm(tmp, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * 渲染临时根的候选顺序：显式配置 → 系统临时目录 → 会话工作区 → 工程内 →
 * 用户状态目录。后三个是自动回退：
 *  - 有些机器 TEMP 本身就在 LibreOffice 写不进的受控目录里（0x507 / Access）；
 *  - Windows 沙箱下子进程往往只被放行「工作区」写入，TEMP / 用户目录都写不进，
 *    而工程又可能恰好放在 TEMP 下（测试常见），所以要同时带工作区落点。
 */
function renderTempCandidates(options: { projectDir?: string; workspaceDir?: string }): string[] {
  const candidates: string[] = []
  const configured = configuredRenderTempRoot()
  if (configured) candidates.push(configured)
  candidates.push(os.tmpdir())
  if (options.workspaceDir) candidates.push(path.join(options.workspaceDir, RENDER_WORKSPACE_DIR))
  if (options.projectDir) candidates.push(path.join(options.projectDir, RENDER_FALLBACK_DIR))
  candidates.push(path.join(os.homedir(), '.dsh', 'deck-craft-studio', 'tmp'))
  return [...new Set(candidates.map((root) => path.resolve(root)))]
}

/** 回退用的临时根跑完即删（rmdir 只在空时成功，不碰正在被别的转换使用的目录）。 */
async function dropFallbackRoot(root: string): Promise<void> {
  if (root === os.tmpdir()) return
  await rmdir(root).catch(() => {})
}

/** Converts final .pptx bytes to a PDF file at `outPath` with the same engine `ppt_render` uses. */
export async function convertPptxToPdf(
  pptxBytes: Uint8Array,
  outPath: string,
  options: { projectDir?: string; workspaceDir?: string } = {}
): Promise<number> {
  const candidates = renderTempCandidates(options)
  let lastError: unknown
  for (const root of candidates) {
    try {
      const bytes = await withRenderTempRoot(root, () => convertPptxToPdfOnce(pptxBytes, outPath, root))
      if (root !== candidates[0]) await dropFallbackRoot(root)
      return bytes
    } catch (err) {
      lastError = err
      // 非临时目录问题就不要再换目录重试，原样抛给调用方。
      if (!isRenderTempFailure(err)) throw err
    }
  }
  throw renderTempError(lastError, candidates)
}

export interface RenderedImages {
  result: RenderImagesResult
  outputDir: string
  /** 实际使用的渲染临时根（诊断用）。 */
  tempRoot: string
  /** 回退等非阻断提示，调用方应并入工具结果。 */
  warnings: string[]
  /** Caller must dispose the converter + clean outputDir when done. */
  cleanup: () => Promise<void>
}

async function renderPptxImagesOnce(
  pptxBytes: Uint8Array,
  options: { pages?: number[]; dpi?: number },
  tempRoot: string | undefined
): Promise<RenderedImages> {
  const root = tempRoot ?? os.tmpdir()
  const tmp = await mkdtemp(path.join(root, 'ppt-maker-render-'))
  const inputPath = path.join(tmp, 'deck.pptx')
  const pdfPath = path.join(tmp, 'deck.pdf')
  // libreoffice-kit owns outputDir: it creates the directory itself and
  // deletes it whole on failure — pre-creating it trips EEXIST.
  const outputDir = path.join(tmp, 'out')
  await writeFile(inputPath, pptxBytes)

  let conv: Converter | null = null
  try {
    conv = await createConverter()
    // PDFium rasterizes the PDF at the requested DPI. Direct Office painting
    // inherits Windows display scaling (125% turns into cropped 1.25× content).
    await conv.render({ inputPath, outputPath: pdfPath })
    const result = await conv.renderImages({
      inputPath: pdfPath,
      outputDir,
      pages: options.pages && options.pages.length > 0 ? options.pages : 'all',
      dpi: options.dpi ?? 96
    })
    return {
      result,
      outputDir,
      tempRoot: root,
      warnings: [],
      cleanup: async () => {
        try {
          await conv?.dispose()
        } catch {
          /* dispose must not throw */
        }
        await rm(tmp, { recursive: true, force: true })
      }
    }
  } catch (err) {
    await conv?.dispose().catch(() => {})
    await rm(tmp, { recursive: true, force: true }).catch(() => {})
    throw err
  }
}

export async function renderPptxImages(
  pptxBytes: Uint8Array,
  options: { pages?: number[]; dpi?: number; projectDir?: string; workspaceDir?: string } = {}
): Promise<RenderedImages> {
  const candidates = renderTempCandidates(options)
  let lastError: unknown
  for (const root of candidates) {
    try {
      const rendered = await withRenderTempRoot(root, () => renderPptxImagesOnce(pptxBytes, options, root))
      if (root !== candidates[0]) {
        rendered.warnings.push(
          `临时目录（${candidates[0]}）渲染失败（0x507 / Access），已回退到 ${root}；` +
            `可用环境变量 ${RENDER_TEMP_ENV} 固定可写目录`
        )
        const cleanup = rendered.cleanup
        rendered.cleanup = async () => {
          await cleanup()
          await dropFallbackRoot(root)
        }
      }
      return rendered
    } catch (err) {
      lastError = err
      if (!isRenderTempFailure(err)) throw err
    }
  }
  throw renderTempError(lastError, candidates)
}

/* ------------------------------------------------------------------ *
 * Check (rule layer over the built deck)
 * ------------------------------------------------------------------ */

export interface CheckResult {
  pass: boolean
  issues: ReviewIssue[]
  missingFonts: string[]
  buildWarnings: string[]
  /** ai:true 时携带 AI 层结果（performed:false 表示降级及原因）。 */
  ai?: AiReviewResult
}

export interface CheckOptions {
  pages?: number[]
  withMissingFonts?: boolean
 /** AI 按需深检：给了 deps 才跑，只出建议不阻断。 */
  ai?: { deps: AiReviewDeps; cwd: string }
}

export async function checkProject(cwd: string, dir: string, options: CheckOptions = {}): Promise<CheckResult> {
  const pipeline = await buildProjectDeck(cwd, dir)
  const pres = pipeline.built.native as PresentationData
  // 真实字形量测：工程用到的字体注册进 fontkit 量测器，溢出判定按真实
  // 字形宽度；建不起来（无字体可解析等）回退启发式量测，质检不因此失败。
  const measurer = await buildDeckMeasurer(pipeline.deck, pipeline.pages, { projectDir: pipeline.dir })
  // 收集显式声明 allowOverflow 的元素名：轮盘/出血图这类刻意伸出画布的形状
  // 不该被 out-of-canvas 一刀切阻断。
  const overflowAllowed = new Set<string>()
  for (const page of pipeline.pages.values()) {
    const elements = (page as { elements?: Array<Record<string, unknown>> }).elements
    if (!Array.isArray(elements)) continue
    for (const element of elements) {
      if (element && element.allowOverflow === true && typeof element.elementId === 'string') {
        overflowAllowed.add(element.elementId)
      }
    }
  }
  const review = reviewDeck(pres, {
    pages: options.pages,
    ...(overflowAllowed.size > 0 ? { overflowAllowed } : {}),
    ...(measurer ? { measureText: measurer.measureText } : {})
  })

 // 字体许可预检（不动导出也可见）——收集 fsType 位与缺字体清单
  const fontLicenseIssues = await reviewFontLicenses(pipeline.deck, pipeline.pages, { projectDir: pipeline.dir })

  let missingFonts: string[] = []
  let ai: AiReviewResult | undefined
  const renderWarnings: string[] = []
  const diagnostics: string[] = []

  const needsRender = options.withMissingFonts !== false || options.ai !== undefined
  let pptxBytes: Uint8Array | null = null
  if (needsRender) {
    try {
      // 预览/质检渲染用未嵌字体的裸字节：LibreOffice 会误用嵌入的子集
      // EOT（字形张冠李戴），系统字体渲染才是版面的诚实快照。
      pptxBytes = await saveRawProjectPptx(pipeline)
    } catch {
      pptxBytes = null
    }
  }

  if (options.withMissingFonts !== false && pptxBytes !== null) {
    try {
      const rendered = await renderPptxImages(pptxBytes, { pages: options.pages, dpi: 24, projectDir: pipeline.dir, workspaceDir: cwd })
      missingFonts = rendered.result.missingFonts
      renderWarnings.push(...rendered.warnings)
      await rendered.cleanup()
    } catch (err) {
      // 渲染不可用不等于「没有缺字体」：把原因写进质检结果，别让诊断静默消失。
      diagnostics.push(`缺字体预检渲染未执行：${(err as Error).message}`)
    }
  }

  // AI 层：渲染最终 pptx 的成品页 PNG 作为审查对象（不是中间格式模拟图）。
  if (options.ai !== undefined && pptxBytes !== null) {
    const { deps } = options.ai
    const pageNumbers = resolvedPageNumbers(pres, options.pages)
    try {
      const rendered = await renderPptxImages(pptxBytes, { pages: pageNumbers, dpi: 96, projectDir: pipeline.dir, workspaceDir: cwd })
      try {
        const images = rendered.result.images.map((img) => ({
          page: img.page ?? img.index + 1,
          absPath: img.path
        }))
        ai = await runAiReview(
          { images, pres, pages: pageNumbers },
          { ...deps, toDisplayPath: (abs) => path.relative(options.ai!.cwd, abs).replace(/\\/g, '/') }
        )
      } finally {
        await rendered.cleanup()
      }
    } catch (err) {
      // 渲染失败/调用失败一律降级成 performed:false + 原因，不炸规则层结果。
      ai = { performed: false, reason: `AI 质检未执行：${(err as Error).message}` }
    }
  }

  const issues: ReviewIssue[] = [...fontLicenseIssues, ...review.issues]
  for (const face of measurer?.approximated ?? []) {
    issues.push({
      page: 0,
      severity: 'warning',
      category: 'structure',
      description: `本机缺少字形 ${face}：溢出量测按最近字形计算，粗/斜体实际宽度可能更大`,
      suggestion: '安装该字体的对应字重，或为溢出余量留出空间'
    })
  }
  for (const family of missingFonts) {
    issues.push({
      page: 0,
      severity: 'warning',
      category: 'structure',
      description: `目标环境缺少字体：${family}`,
      suggestion: '在导出时启用字体嵌入（export.fontEmbed），或在目标机安装该字体'
    })
  }
  for (const message of diagnostics) {
    issues.push({
      page: 0,
      severity: 'warning',
      category: 'structure',
      description: message,
      suggestion: `把环境变量 ${RENDER_TEMP_ENV} 指向可写目录，或确认本机 LibreOffice 临时目录权限后重跑质检`
    })
  }
  for (const message of renderWarnings) {
    issues.push({ page: 0, severity: 'warning', category: 'structure', description: message, suggestion: '' })
  }
  if (ai !== undefined) {
    issues.push(...aiIssuesAsReviewIssues(ai))
  }

  return {
    pass: !issues.some((i) => i.severity === 'blocker'),
    issues,
    missingFonts,
    buildWarnings: pipeline.buildWarnings,
    ...(ai !== undefined ? { ai } : {})
  }
}

/** 质检页码：显式给了 pages 就用，否则全页（1..N，以 getSlides 的真实长度为准）。 */
function resolvedPageNumbers(pres: PresentationData, pages?: number[]): number[] {
  if (pages !== undefined && pages.length > 0) return [...pages].sort((a, b) => a - b)
  const count = getSlides(pres).length
  return Array.from({ length: count }, (_, i) => i + 1)
}
