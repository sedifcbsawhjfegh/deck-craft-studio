import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { analyzeVisualBalance } from '../src/core/deckcraft/visual-balance.js'
import { loadProject } from '../src/core/project/store.js'

const ROOT = 'D:/Projects'
const CASES = [
  { dir: 'deckcraft-spatial-showcase', pages: 10 },
  { dir: 'spatial-probe', pages: 3 },
  { dir: 'spatial-verify', pages: 4 }
]

describe('visual-balance on real projects', () => {
  for (const c of CASES) {
    const abs = path.join(ROOT, c.dir)
    it.skipIf(!existsSync(path.join(abs, 'deck.pptd')))(`${c.dir} 输出指标且无阻断`, async () => {
      const loaded = await loadProject(ROOT, c.dir)
      const r = analyzeVisualBalance(loaded.deck, loaded.pages)
      console.log(`\n=== ${c.dir} (${r.summary.pageCount} 页) ===`)
      console.log(
        `字体 ${r.summary.fontFamilyCount} 族 | 色系 ${r.summary.colorCount} | 字号 ${r.summary.fontSizeLevels.join('/')}`
      )
      console.log(`阻断 ${r.summary.blockers} / 警告 ${r.summary.warnings} / 提示 ${r.summary.infos}`)
      for (const i of r.issues) {
        console.log(`  P${i.page} [${i.severity}/${i.category}] ${i.description}`)
      }
      expect(r.summary.pageCount).toBe(c.pages)
      expect(r.summary.blockers).toBe(0)
      expect(r.pages.every((p) => p.textAreaRatio >= 0 && p.textAreaRatio <= 1)).toBe(true)
    })
  }
})
