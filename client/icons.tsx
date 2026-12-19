/**
 * 图标：DeckCraft Studio 的品牌标（与包根 `icon.svg` 同源的「幻灯片 + 连续动效轨迹」）+ 工作台控件图标。
 *
 * **绝不 require 宿主的 `@deepseek-ai/dsh-client-ui-primitives`**：rc2 官方在
 * `cordis-plugin-development/references/practices.md:35` 明文禁止客户端 bundle 把
 * Harness Client 包当模块加载（改名就静默少图标、无类型检查兜底），替代做法就是
 * **复制几何**进本包。右侧栏在标签页里读不到主题上下文，所以品牌标自带渐变——
 * 这是「界面图标颜色只走 `currentColor` / `--dsw-alias-*`」那条纪律的例外。
 *
 * 控件图标与宿主图标同一套画法：**16 视框、1.35 描边、圆头圆角、只吃 `currentColor`**，
 * 默认 15px（宿主右侧栏工具钮就是 28px 钮里放 15px 字形）。改尺寸只改 CSS。
 *
 * 渐变 id 带插件前缀与实例后缀，免得与别的插件、宿主图标或本图标的其它实例在同一页撞 `url(#…)`。
 *
 * **同一处几何只有一份**：改 `icon.svg` 就回来改 `PptMark`，别处不另画。
 */
import * as React from 'react'

export interface GlyphProps {
  size?: number
  className?: string
  /** 调用方偶尔要微调排版（如 ProjectList 的 verticalAlign），透传到 <svg>。 */
  style?: React.CSSProperties
}

/**
 * 品牌标：青绿色幻灯片 + 橙色连续运动轨迹与箭头，表达“演示 + 连续场景动效”。
 * 与 `icon.svg` 的几何同源；磁贴那份是 36×36 的 `<img>`（宿主读成 data URI，
 * 走不了 `currentColor`），界面里的落点都由这里内联渲染。
 */
export function PptMark({ size = 16, className, style }: GlyphProps) {
  // 每个实例用独立渐变 id：同屏多份图标时，卸载其中一份不会让其余引用落空。
  const uid = React.useId().replace(/:/g, '')
  const slide = `deckcraft-slide-${uid}`
  const motion = `deckcraft-motion-${uid}`
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true" className={className} style={style}>
      <defs>
        <linearGradient id={slide} x1="7" y1="9" x2="28" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#15B8A6" />
          <stop offset="1" stopColor="#0B6B78" />
        </linearGradient>
        <linearGradient id={motion} x1="11" y1="26" x2="26" y2="15" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFB15C" />
          <stop offset="1" stopColor="#FF6B4A" />
        </linearGradient>
      </defs>
      <rect x="6.5" y="8.5" width="23" height="16" rx="3" fill={`url(#${slide})`} />
      <path d="M10.5 19.5C13.5 19.5 14.5 12.5 18 12.5C21.5 12.5 21.5 18.5 25.5 18.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="10.5" cy="19.5" r="1.6" fill="#FFFFFF" />
      <path d="M23.2 14.3L25.7 18.3L21.7 19.1" stroke={`url(#${motion})`} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="10" y="9.7" width="7.5" height="1.6" rx="0.8" fill="#FFFFFF" fillOpacity="0.9" />
    </svg>
  )
}

/** 控件图标的统一外壳：16 视框、1.35 描边、圆头圆角、只吃 currentColor。 */
function GlyphSvg({ size = 15, className, style, children }: GlyphProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.35}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      {children}
    </svg>
  )
}

/** 撤销：左转的回头箭头。 */
export function UndoGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M6.2 4.2 3.4 7l2.8 2.8" />
      <path d="M3.4 7h6.4a3.6 3.6 0 1 1 0 7.2H8.2" />
    </GlyphSvg>
  )
}

/** 重做：撤销图的镜像。 */
export function RedoGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M9.8 4.2 12.6 7 9.8 9.8" />
      <path d="M12.6 7H6.2a3.6 3.6 0 1 0 0 7.2h1.6" />
    </GlyphSvg>
  )
}

/** 导出：箭头落进纸槽（产物落到工程目录的 export/ 下）。 */
export function ExportGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M8 2.6v7" />
      <path d="M5.2 7 8 9.8 10.8 7" />
      <path d="M3 11.4v1.4a1.2 1.2 0 0 0 1.2 1.2h7.6a1.2 1.2 0 0 0 1.2-1.2v-1.4" />
    </GlyphSvg>
  )
}

/** 导入：带加号的文件（把外部 .pptx 引进工程）。 */
export function ImportGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M9.2 2.8H4.6a1.4 1.4 0 0 0-1.4 1.4v7.6a1.4 1.4 0 0 0 1.4 1.4h6.8a1.4 1.4 0 0 0 1.4-1.4V6.2Z" />
      <path d="M9.2 2.8v3.4h3.6" />
      <path d="M7 8.2v3.2M5.4 9.8h3.2" />
    </GlyphSvg>
  )
}

/** 新页：卡片里的加号。 */
export function NewPageGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M4.6 2.8h6.8a1.8 1.8 0 0 1 1.8 1.8v6.8a1.8 1.8 0 0 1-1.8 1.8H4.6a1.8 1.8 0 0 1-1.8-1.8V4.6a1.8 1.8 0 0 1 1.8-1.8Z" />
      <path d="M8 5.6v4.8M5.6 8h4.8" />
    </GlyphSvg>
  )
}

/** 版本历史：回转箭头 + 表针。 */
export function HistoryGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5" />
      <path d="M3 2.8v2.7h2.7" />
      <path d="M8 5.3V8l2 1.4" />
    </GlyphSvg>
  )
}

/** 质检：圆圈里的对勾。 */
export function CheckGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M13.2 8A5.2 5.2 0 1 1 8 2.8 5.2 5.2 0 0 1 13.2 8Z" />
      <path d="M5.7 8.1 7.4 9.8l3-3.4" />
    </GlyphSvg>
  )
}

/** 动效：一条带箭头的运动轨迹（与画布上的手画路线同语义）。 */
export function MotionGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M2.6 12.2c2.9 0 3.3-6 6.3-6 1.6 0 2.3 1.6 3.2 2.6" />
      <path d="M11 6.6l2.4 2.2-2.6 1.9" />
    </GlyphSvg>
  )
}

/** 复制页：前后两张叠放的卡片。 */
export function DuplicateGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M5.6 5.6h6.8a1 1 0 0 1 1 1v6.8a1 1 0 0 1-1 1H5.6a1 1 0 0 1-1-1V6.6a1 1 0 0 1 1-1Z" />
      <path d="M3.4 10.4V4.2a1 1 0 0 1 1-1h6.2" />
    </GlyphSvg>
  )
}

/** 删除页：垃圾桶。 */
export function TrashGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M3.4 4.6h9.2" />
      <path d="M6.2 4.6V3.5a.9.9 0 0 1 .9-.9h1.8a.9.9 0 0 1 .9.9v1.1" />
      <path d="M4.8 4.6l.6 8a1 1 0 0 0 1 .9h3.2a1 1 0 0 0 1-.9l.6-8" />
      <path d="M6.9 7.2v3.8M9.1 7.2v3.8" />
    </GlyphSvg>
  )
}

/** 关闭：叉。 */
export function CloseGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" />
    </GlyphSvg>
  )
}

/** 左尖角（收起）。 */
export function ChevronLeftGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M9.8 3.8 5.6 8l4.2 4.2" />
    </GlyphSvg>
  )
}

/** 右尖角（展开）。 */
export function ChevronRightGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M6.2 3.8 10.4 8l-4.2 4.2" />
    </GlyphSvg>
  )
}

/** 诊断：一条心电脉冲。 */
export function PulseGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M2.4 8.2h2.8l1.4-3.4 2 6.6 1.6-3.2h3.4" />
    </GlyphSvg>
  )
}

/** 「显示文件位置」：文件夹（与 DSH 文件菜单的定位项同款语义图标）。 */
export function FolderGlyph(props: GlyphProps) {
  return (
    <GlyphSvg {...props}>
      <path d="M2.6 4.7a1.1 1.1 0 0 1 1.1-1.1h2.4l1.4 1.6h4.8a1.1 1.1 0 0 1 1.1 1.1v5.1a1.1 1.1 0 0 1-1.1 1.1H3.7a1.1 1.1 0 0 1-1.1-1.1Z" />
    </GlyphSvg>
  )
}
