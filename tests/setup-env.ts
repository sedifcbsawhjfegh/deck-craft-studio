/**
 * 测试环境的渲染临时根。
 *
 * Windows 沙箱下，子进程（LibreOffice helper）往往只被放行「工作区」写入：
 * 系统 TEMP 与用户目录都会报 0x507 / Access。测试把 DECK_CRAFT_TEMP_DIR 固定到
 * 仓库内的 .artifacts/vitest-tmp，让 e2e 的 PDF 导出与缺字体渲染走真实转换；
 * 产品默认行为不变（未配置时按 TEMP → 工作区 → 工程 → 状态目录自动回退）。
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

if (!process.env.DECK_CRAFT_TEMP_DIR) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.artifacts', 'vitest-tmp')
  mkdirSync(root, { recursive: true })
  process.env.DECK_CRAFT_TEMP_DIR = root
}