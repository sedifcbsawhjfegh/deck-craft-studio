import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

async function text(rel: string): Promise<string> {
  return readFile(path.join(root, rel), 'utf8')
}

describe('DeckCraft Studio 独立包边界', () => {
  it('不依赖也不导入 dsh-ppt-maker，并仍包含完整 PPT 引擎依赖', async () => {
    const pkg = JSON.parse(await text('package.json')) as {
      name: string
      dependencies: Record<string, string>
      peerDependencies?: Record<string, string>
      deckCraft?: { upstream?: { name?: string; version?: string; commit?: string } }
    }
    expect(pkg.name).toBe('deck-craft-studio')
    expect(pkg.dependencies).not.toHaveProperty('dsh-ppt-maker')
    expect(pkg.peerDependencies ?? {}).not.toHaveProperty('dsh-ppt-maker')
    expect(pkg.dependencies).toMatchObject({
      '@office-kit/pptx': expect.any(String),
      '@office-kit/pptx-preview': expect.any(String),
      '@deepseek-ai/libreoffice-kit': expect.any(String)
    })
    expect(pkg.deckCraft?.upstream).toMatchObject({
      name: 'dsh-ppt-maker',
      version: '2.1.0',
      commit: 'd2472187919bb3e3e51410cd9f6456be6390b5e6'
    })

    const host = await text('src/index.ts')
    expect(host).not.toMatch(/from\s+['"]dsh-ppt-maker|import\(\s*['"]dsh-ppt-maker/)
    expect(host).toContain("export const name = 'deck-craft-studio'")
  })

  it('挂载 id、技能名、API 前缀和工作台 tab 全部使用 DeckCraft 命名', async () => {
    const patch = await text('cordis.patch.yml')
    expect(patch).toContain('id: deck-craft-studio')
    expect(patch).toContain('name: deck-craft-studio')

    const skill = await text('skills/ppt-maker/SKILL.md')
    expect(skill).toMatch(/^---\r?\nname: deck-craft-studio\r?\n/)

    const routes = await text('plugin/host/routes.mjs')
    expect(routes).toContain("export const API_PREFIX = '/deck-craft-studio/api'")
    const client = await text('client/index.tsx')
    expect(client).toContain("const TAB_ID = 'deck-craft-studio'")
    expect(client).toContain("const TAB_KIND = 'deck'")
  })

  it('内置 DeckCraft 字体、连续性和验收资料及验证脚本', async () => {
    for (const rel of [
      'skills/ppt-maker/reference/deckcraft/typography.md',
      'skills/ppt-maker/reference/deckcraft/continuity-playbook.md',
      'skills/ppt-maker/reference/deckcraft/quality-gate.md',
      'skills/ppt-maker/scripts/Verify-DeckMotion.ps1',
      'skills/ppt-maker/scripts/Export-DeckVideo.ps1'
    ]) {
      const body = await text(rel)
      expect(body.length, rel).toBeGreaterThan(200)
    }
  })
})
