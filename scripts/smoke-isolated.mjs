#!/usr/bin/env node
/**
 * Real isolation smoke for the committed DeckCraft Studio artifacts.
 *
 * Imports only this package's lib/index.js, supplies a minimal DSH host stub,
 * then executes the registered tools: create -> edit -> source motion audit ->
 * render -> check -> export PPTX+PDF -> exported-PPTX motion audit.
 * The output directory is new and retained for inspection; nothing is uploaded.
 */
import { mkdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
const cwd = process.argv[2] ? path.resolve(process.argv[2]) : path.join(packageRoot, '.artifacts', `isolated-smoke-${stamp}`)
try {
  await stat(cwd)
  throw new Error(`Refusing to overwrite existing smoke directory: ${cwd}`)
} catch (error) {
  if (error?.code !== 'ENOENT') throw error
}
await mkdir(path.dirname(cwd), { recursive: true })
await mkdir(cwd, { recursive: false })

const tools = new Map()
const skills = []
const listeners = new Map()
const warnings = []
const routes = []
const effects = []
const ctx = {
  tools: {
    register(definition) {
      if (tools.has(definition.name)) throw new Error(`duplicate tool: ${definition.name}`)
      tools.set(definition.name, definition)
      return () => tools.delete(definition.name)
    }
  },
  sessions: { get: (id) => (id === 'isolated-smoke' ? { header: { cwd } } : undefined) },
  skills: {
    register(definition) {
      skills.push(definition)
      return () => {}
    }
  },
  webServer: {
    register(spec) {
      routes.push(spec.path)
      return () => {}
    }
  },
  connection: {},
  logger: { warn: (message) => warnings.push(String(message)) },
  on(event, handler) {
    const entries = listeners.get(event) ?? []
    entries.push(handler)
    listeners.set(event, entries)
    return () => {}
  },
  effect(fn) {
    effects.push(fn())
  }
}

const plugin = await import(pathToFileURL(path.join(packageRoot, 'lib', 'index.js')).href)
if (plugin.name !== 'deck-craft-studio') throw new Error(`Unexpected plugin name: ${plugin.name}`)
plugin.apply(ctx)
for (const handler of listeners.get('tools/result') ?? []) {
  handler({ name: 'skill', arguments: { name: 'deck-craft-studio' } }, { isError: false })
}

const expectedTools = [
  'ppt_create', 'ppt_themes', 'ppt_edit', 'ppt_undo', 'ppt_redo', 'ppt_open',
  'ppt_svg', 'ppt_render', 'ppt_check', 'ppt_export', 'ppt_import', 'ppt_patch',
  'ppt_wheel_recipe', 'ppt_arc_window_recipe', 'ppt_compass_wheel_recipe',
  'deck_motion_audit', 'deck_storyboard', 'deck_font_contract', 'deck_visual_balance',
  'deck_image_generate'
]
for (const name of expectedTools) {
  if (!tools.has(name)) throw new Error(`Tool was not registered: ${name}`)
}
if (tools.size !== expectedTools.length) throw new Error(`Expected ${expectedTools.length} tools, got ${tools.size}`)
if (skills.length !== 1 || skills[0].name !== 'deck-craft-studio') throw new Error('Bundled deck-craft-studio skill was not registered')

const exec = { agent: { session: { id: 'isolated-smoke' } } }
async function call(name, args) {
  const result = await tools.get(name).execute(args, exec)
  if (!result?.ok) throw new Error(`${name} failed: ${JSON.stringify(result)}`)
  return result
}

const created = await call('ppt_create', { dir: 'deck', title: 'DeckCraft isolation smoke', size: [960, 540] })
const title = {
  elementId: 'title', elementType: 'text', bounds: [72, 56, 720, 58],
  content: { text: 'DeckCraft Studio', fontSize: 32, bold: true, color: '#12343B', fontFamily: 'Noto Sans SC', padding: [0, 0, 0, 0] }
}
const rail = (width) => ({
  elementId: 'rail', elementType: 'shape', shapeName: 'rect', bounds: [76, 148, width, 8],
  fill: { type: 'solid', color: '#15B8A6' }
})
const edited = await call('ppt_edit', {
  dir: 'deck', baseRevision: created.manifest.revision,
  ops: [
    {
      op: 'add_page', page: 'pages/01.page',
      content: {
        elements: [title, rail(180), {
          elementId: 'question', elementType: 'text', bounds: [76, 214, 690, 86],
          content: { text: '独立引擎，真实构建。', fontSize: 24, color: '#12343B', fontFamily: 'Noto Sans SC' }
        }]
      }
    },
    {
      op: 'add_page', page: 'pages/02.page',
      content: {
        elements: [title, rail(640), {
          elementId: 'proof', elementType: 'text', bounds: [76, 214, 740, 100],
          content: { text: '创建 · 渲染 · 质检 · 导出 · 动效审计', fontSize: 24, color: '#12343B', fontFamily: 'Noto Sans SC' }
        },
        {
          // 0.2 能力：径向渐变（a:path circle）
          elementId: 'radial', elementType: 'shape', shapeName: 'ellipse', bounds: [812, 36, 84, 84],
          fill: {
            type: 'gradient', gradientType: 'radial',
            stops: [{ position: 0, color: '#E8FFFB' }, { position: 1, color: '#15B8A6' }]
          }
        },
        {
          // 0.2 能力：多段平滑曲线（单条 custGeom，无填充）
          elementId: 'wave', elementType: 'line', viewBox: [760, 60], bounds: [76, 440, 760, 60],
          points: '0,30 190,4 380,56 570,4 760,30', curve: 'smooth',
          border: { style: 'solid', width: 2, color: '#12343B' }
        },
        {
          // 0.2 能力：LaTeX → 原生可编辑公式（a14:m + OMML）
          elementId: 'formula', elementType: 'text', bounds: [76, 330, 400, 80],
          content: { text: '\\(\\frac{a+b}{2}\\ge\\sqrt{ab}\\)', fontSize: 26, color: '#12343B' }
        },
        {
          // 0.2 能力：离线图标包（Font Awesome 子集 → custGeom）
          elementId: 'icon', elementType: 'icon', iconName: 'fas:chart-line',
          bounds: [640, 330, 96, 96], fill: { type: 'solid', color: '#15B8A6' }
        }],
        animations: [{ elementId: 'proof', effect: 'riseUpIn', trigger: 'afterPrevious', durationMs: 350 }]
      }
    }
  ]
})
const sourceAudit = await call('deck_motion_audit', { dir: 'deck' })
if (!sourceAudit.pass || sourceAudit.pairs[0]?.sharedElementIds.length < 2) {
  throw new Error(`Source audit did not prove shared continuity: ${JSON.stringify(sourceAudit)}`)
}
const rendered = await call('ppt_render', { dir: 'deck', dpi: 96 })
if (rendered.images.length !== 2) throw new Error(`Expected 2 rendered pages, got ${rendered.images.length}`)
for (const image of rendered.images) await stat(image.absolutePath)
const checked = await call('ppt_check', { dir: 'deck' })
if (!checked.pass) throw new Error(`QA failed: ${JSON.stringify(checked.issues)}`)
const fontContract = await call('deck_font_contract', { dir: 'deck' })
if (!fontContract.contract || fontContract.contract.summary.faces < 1) {
  throw new Error(`Font contract did not report any face: ${JSON.stringify(fontContract)}`)
}
const exported = await call('ppt_export', {
  dir: 'deck', out: 'deck/DeckCraft-isolated-smoke.pptx', pdf: 'deck/DeckCraft-isolated-smoke.pdf'
})
await stat(path.join(cwd, exported.path))
await stat(path.join(cwd, exported.pdf.path))
const exportedAudit = await call('deck_motion_audit', { pptx: 'deck/DeckCraft-isolated-smoke.pptx' })
if (!exportedAudit.pass || exportedAudit.pairs[0]?.morphByObject !== true) {
  throw new Error(`Exported OOXML motion audit failed: ${JSON.stringify(exportedAudit)}`)
}

const report = {
  ok: true,
  plugin: plugin.name,
  packageRoot,
  cwd,
  importedArtifact: path.join(packageRoot, 'lib', 'index.js'),
  upstreamRuntimeDependency: false,
  skills: skills.map((skill) => ({ name: skill.name, source: skill.source, resourceBase: skill.resourceBase })),
  routes,
  tools: [...tools.keys()].sort(),
  revision: edited.revision,
  sourceAudit: sourceAudit.summary,
  render: rendered.images.map((image) => ({ page: image.page, absolutePath: image.absolutePath })),
  check: { pass: checked.pass, issues: checked.issues },
  fontContract: { mode: fontContract.mode, summary: fontContract.contract.summary, decisions: fontContract.contract.decisions },
  export: { path: exported.path, pdf: exported.pdf.path, sha256: exported.sha256, postflight: exported.postflight },
  exportedAudit: { pass: exportedAudit.pass, summary: exportedAudit.summary, limitations: exportedAudit.limitations },
  warnings,
  verifiedAt: new Date().toISOString()
}
await writeFile(path.join(cwd, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
console.log(JSON.stringify({ ok: true, result: path.join(cwd, 'result.json'), pptx: path.join(cwd, exported.path), pdf: path.join(cwd, exported.pdf.path), pages: rendered.images.length, tools: tools.size, sourceAudit: sourceAudit.summary, exportedAudit: exportedAudit.summary, warnings }, null, 2))
