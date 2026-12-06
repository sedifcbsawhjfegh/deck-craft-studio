/**
 * 生成 src/core/engine/icon-data.ts —— PPT `icon` 元素用的 Font Awesome Free 子集。
 *
 * 用法：
 *   node scripts/build-icon-pack.mjs            # 重新生成 icon-data.ts
 *   node scripts/build-icon-pack.mjs --check    # 只校验现有产物是否与生成结果一致（不一致 exit 1）
 *   node scripts/build-icon-pack.mjs --source <解包后的 package 目录>
 *
 * 源包获取（官方 npm tarball，版本锁定 7.3.1）：
 *   npm pack @fortawesome/fontawesome-free@7.3.1 --pack-destination .artifacts/tmp
 *   tar -xzf .artifacts/tmp/fortawesome-fontawesome-free-7.3.1.tgz -C .artifacts/tmp/fontawesome-free-7.3.1
 *
 * 默认源目录是 .artifacts/tmp/fontawesome-free-7.3.1/package，也可用环境变量
 * FONT_AWESOME_DIR 覆盖。名单里的图标在源包中不存在时脚本直接报错退出，绝不静默跳过。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT_FILE = path.join(root, 'src/core/engine/icon-data.ts')
const DEFAULT_SOURCE = path.join(root, '.artifacts/tmp/fontawesome-free-7.3.1/package')

/** 策展名单：solid 为主，regular / brands 各 20–30 个。 */
const CURATED = {
  fas: [
    'home', 'house', 'user', 'users', 'chart-line', 'chart-bar', 'chart-pie',
    'arrow-right', 'arrow-trend-up', 'check', 'circle-check', 'xmark',
    'magnifying-glass', 'lightbulb', 'bullseye', 'rocket', 'bolt', 'gear',
    'wrench', 'code', 'database', 'cloud', 'shield-halved', 'lock', 'calendar',
    'clock', 'envelope', 'phone', 'location-dot', 'building', 'briefcase',
    'graduation-cap', 'book', 'pen', 'file', 'folder', 'link', 'globe', 'play',
    'flag', 'star', 'heart', 'thumbs-up', 'triangle-exclamation', 'circle-info',
    'plus', 'minus', 'sun', 'moon', 'leaf', 'handshake', 'scale-balanced',
    'money-bill', 'coins', 'credit-card', 'cart-shopping', 'truck', 'industry',
    'flask', 'microscope', 'dna', 'brain', 'comments', 'quote-left', 'list-check',
    'diagram-project', 'sitemap', 'layer-group', 'cube', 'puzzle-piece',
    'wand-magic-sparkles', 'paper-plane', 'download', 'upload', 'share-nodes',
    'filter', 'sliders', 'table', 'image', 'camera', 'video', 'music', 'palette',
    'font', 'heading', 'align-left', 'expand', 'compress', 'chevron-right',
    'chevron-down', 'arrows-rotate', 'circle-play'
  ],
  far: [
    'address-book', 'address-card', 'bell', 'bookmark', 'building', 'calendar',
    'calendar-check', 'chart-bar', 'circle-check', 'circle-question', 'circle-user',
    'circle-xmark', 'clipboard', 'clock', 'comment', 'comments', 'credit-card',
    'envelope', 'eye', 'file', 'flag', 'folder', 'heart', 'image', 'lightbulb',
    'money-bill-1', 'paper-plane', 'star', 'thumbs-up'
  ],
  fab: [
    'github', 'linkedin', 'x-twitter', 'weixin', 'google', 'microsoft', 'apple',
    'youtube', 'bilibili', 'zhihu', 'weibo', 'qq', 'amazon', 'android', 'aws',
    'docker', 'facebook', 'figma', 'git', 'gitlab', 'instagram', 'java',
    'node-js', 'python', 'react', 'slack', 'spotify', 'tiktok', 'vuejs',
    'whatsapp'
  ]
}

const STYLE_DIRS = { fas: 'solid', far: 'regular', fab: 'brands' }

/** 单引号属性值里不允许出现反斜杠或单引号；Font Awesome 的 d 只含数字/命令/空格/小数点。 */
function quote(value) {
  return `'${value}'`
}

function fail(message) {
  console.error(`[icon-pack] ${message}`)
  process.exit(1)
}

function readViewBox(svg, label) {
  const match = /\bviewBox="([^"]+)"/.exec(svg)
  if (!match) throw new Error(`${label}：SVG 缺少 viewBox`)
  const parts = match[1].trim().split(/[\s,]+/).map(Number)
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isFinite(n)) ||
    parts[0] !== 0 ||
    parts[1] !== 0 ||
    parts[2] <= 0 ||
    parts[3] <= 0
  ) {
    throw new Error(`${label}：viewBox 不是 "0 0 W H"（实际 "${match[1]}"）`)
  }
  return [parts[2], parts[3]]
}

function readPathData(svg, label) {
  const paths = []
  for (const tag of svg.matchAll(/<path\b[^>]*>/g)) {
    const dMatch = /\bd="([^"]*)"/.exec(tag[0])
    if (!dMatch || dMatch[1].trim() === '') throw new Error(`${label}：<path> 缺少 d 属性`)
    paths.push(dMatch[1].trim())
  }
  if (paths.length === 0) throw new Error(`${label}：SVG 不含 <path>`)
  return paths
}

/** 读一个图标；brands 常多 path，按文档顺序全收。 */
function readIcon(sourceDir, style, name) {
  const label = `${style}:${name}`
  const file = path.join(sourceDir, 'svgs', STYLE_DIRS[style], `${name}.svg`)
  if (!existsSync(file)) throw new Error(`名单中的图标在源包中不存在：${label}（缺少 ${path.relative(root, file)}）`)
  const svg = readFileSync(file, 'utf8')
  return { viewBox: readViewBox(svg, label), paths: readPathData(svg, label) }
}

function generate(sourceDir) {
  if (!existsSync(path.join(sourceDir, 'svgs'))) {
    fail(
      `找不到 Font Awesome 源目录：${sourceDir}\n` +
        '先执行：\n' +
        '  npm pack @fortawesome/fontawesome-free@7.3.1 --pack-destination .artifacts/tmp\n' +
        '  tar -xzf .artifacts/tmp/fortawesome-fontawesome-free-7.3.1.tgz -C .artifacts/tmp/fontawesome-free-7.3.1\n' +
        '或用 --source 指定解包后的 package 目录。'
    )
  }

  const entries = new Map()
  for (const [style, names] of Object.entries(CURATED)) {
    for (const name of names) {
      entries.set(`${style}:${name}`, readIcon(sourceDir, style, name))
    }
  }

  const keys = [...entries.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const lines = keys.map((key) => {
    const { viewBox, paths } = entries.get(key)
    return `  ${quote(key)}: { viewBox: [${viewBox[0]}, ${viewBox[1]}], paths: [${paths.map(quote).join(', ')}] },`
  })

  const content = `/**
 * 本文件由 scripts/build-icon-pack.mjs 生成，禁止手改。
 * 图标来源：Font Awesome Free 7.3.1（https://fontawesome.com）
 * Icons 许可：CC BY 4.0（https://fontawesome.com/license/free ／ https://creativecommons.org/licenses/by/4.0/）
 * 版权归属：Copyright Fonticons, Inc.；使用图标须保留本署名。
 */
export const ICON_PACK: Readonly<Record<string, { viewBox: [number, number]; paths: string[] }>> = {
${lines.join('\n')}
}
`

  const counts = Object.entries(CURATED)
    .map(([style, names]) => `${style} ${names.length}`)
    .join(' / ')
  return { content, count: keys.length, counts }
}

function main(argv) {
  let check = false
  let sourceDir = process.env.FONT_AWESOME_DIR ? path.resolve(process.env.FONT_AWESOME_DIR) : DEFAULT_SOURCE

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--check') check = true
    else if (arg === '--source') {
      const value = argv[++i]
      if (!value) fail('--source 需要一个目录参数')
      sourceDir = path.resolve(value)
    } else if (arg.startsWith('--source=')) {
      sourceDir = path.resolve(arg.slice('--source='.length))
    } else if (arg === '--help' || arg === '-h') {
      console.log('用法：node scripts/build-icon-pack.mjs [--check] [--source <package 目录>]')
      return
    } else {
      fail(`未知参数：${arg}`)
    }
  }

  const { content, count, counts } = generate(sourceDir)

  if (check) {
    if (!existsSync(OUT_FILE)) fail(`--check 失败：${path.relative(root, OUT_FILE)} 不存在，请先运行生成器`)
    const current = readFileSync(OUT_FILE, 'utf8')
    if (current !== content) {
      fail(`--check 失败：${path.relative(root, OUT_FILE)} 与生成结果不一致，请运行 node scripts/build-icon-pack.mjs 重新生成`)
    }
    console.log(`[icon-pack] --check 通过：${count} 个图标（${counts}）与 ${path.relative(root, OUT_FILE)} 一致`)
    return
  }

  writeFileSync(OUT_FILE, content, 'utf8')
  console.log(`[icon-pack] 已生成 ${path.relative(root, OUT_FILE)}：${count} 个图标（${counts}）`)
}

try {
  main(process.argv.slice(2))
} catch (err) {
  fail(err instanceof Error ? err.message : String(err))
}
