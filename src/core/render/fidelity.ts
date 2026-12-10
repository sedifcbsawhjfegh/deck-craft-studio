/**
 * 渲染保真扫描（Render fidelity scan）
 *
 * 背景：`ppt_render` 默认走 libreoffice-kit（LibreOffice → PDF → PDFium）。实测
 * （探针工程 `D:\Projects\fidelity-probe`，11 页逐特性、两条渲染链逐像素对拍）证明
 * 多数特性两条链一致，但有 7 类特性 LibreOffice 会明显失真：
 *
 *   特性            实测差异像素   失真表现
 *   pattern 图案填充    13.5%     纹理丢失，涂成前景实色
 *   image cropShape     5.7%     自定义轮廓内取错图片内容（取景错位）
 *   softEdge 柔边       5.3%     羽化半径偏大偏淡
 *   文字 lineHeight     3.4%     行距偏紧 → 连带 ppt_check 溢出判断失准
 *   content.gradient    3.0%     降级成首色标纯色
 *   border.gradient     2.9%     降级成首色标纯色
 *   GIF 动画图          1.0%     只取某帧 / 丢细节
 *
 * 本模块只做「读工程、报风险」，不渲染、不改工程。命中高/中风险的页由调用方决定
 * 是否升级到 PowerPoint 实渲（见 powerpoint-com.ts）；低风险只给提示。
 *
 * 这张表是**测出来的**，不是拍脑袋写的。引擎或 libreoffice-kit 升版后应重跑探针
 * 校正 `FIDELITY_FEATURES` 里的实测值。
 */
import type { Page } from '../pptd/schema.js'

export type FidelityFeature =
  | 'pattern-fill'
  | 'image-crop-shape'
  | 'soft-edge'
  | 'text-line-height'
  | 'text-gradient'
  | 'border-gradient'
  | 'animated-gif'

export type FidelitySeverity = 'high' | 'medium' | 'low'

export interface FidelityRisk {
  /** 1 起的页号。 */
  page: number
  feature: FidelityFeature
  severity: FidelitySeverity
  /** 触发风险的元素 id（background 级风险用 'background'）。 */
  elementId: string
  /** 面向模型/用户的一句话说明，含实测差异。 */
  message: string
}

export interface FidelityReport {
  /** true = 没有任何预览失真风险。 */
  ok: boolean
  risks: FidelityRisk[]
  /** 建议改用 PowerPoint 实渲的页号（高/中风险页，去重升序）。 */
  pagesNeedingExternalRender: number[]
  /** 命中特性的计数，便于一句话摘要。 */
  counts: Partial<Record<FidelityFeature, number>>
  summary: string
}

interface FeatureMeta {
  label: string
  severity: FidelitySeverity
  measured: string
  detail: string
}

/** 实测结论表。改这里 = 改契约，需同步探针重测与 README/AGENTS。 */
export const FIDELITY_FEATURES: Record<FidelityFeature, FeatureMeta> = {
  'pattern-fill': {
    label: 'pattern 图案填充',
    severity: 'high',
    measured: '13.5%',
    detail: 'LibreOffice 预览会把斜线/网格纹理涂成前景实色，纹理完全丢失'
  },
  'image-crop-shape': {
    label: 'image cropShape 自定义轮廓',
    severity: 'high',
    measured: '5.7%',
    detail: '自定义轮廓内会取错图片内容（取景错位），预览看着像"照片放错了"'
  },
  'soft-edge': {
    label: 'softEdge 柔边',
    severity: 'medium',
    measured: '5.3%',
    detail: '同样羽化半径，预览更虚更淡，边缘范围偏大'
  },
  'text-line-height': {
    label: '文字 lineHeight 行高',
    severity: 'low',
    measured: '3.4%',
    detail: '行距偏紧，且连带 ppt_check 以预览为准的"文字溢出"判断出现偏差'
  },
  'text-gradient': {
    label: '文字 content.gradient',
    severity: 'low',
    measured: '3.0%',
    detail: '渐变被降级成第一个色标的纯色'
  },
  'border-gradient': {
    label: '边框 border.gradient',
    severity: 'low',
    measured: '2.9%',
    detail: '渐变描边被降级成第一个色标的纯色'
  },
  'animated-gif': {
    label: 'GIF 动画图',
    severity: 'medium',
    measured: '1.0%',
    detail: '预览只取某一帧且丢失细节（透明/逐帧内容不可信）'
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function isCustomCropShape(value: unknown): boolean {
  const shape = asRecord(value)
  if (!shape) return false
  const name = shape.shapeName
  return name === undefined || name === 'custom'
}

function isGifSource(value: unknown): boolean {
  if (typeof value !== 'string') return false
  return /\.gif(?:[?#].*)?$/i.test(value.trim())
}

/**
 * 扫描全部页，返回预览失真风险。
 * 纯函数：不触碰文件系统、不渲染，便于单测。
 */
export function scanRenderFidelity(pages: Page[]): FidelityReport {
  const risks: FidelityRisk[] = []
  const counts: Partial<Record<FidelityFeature, number>> = {}

  const record = (pageNo: number, feature: FidelityFeature, elementId: string): void => {
    const meta = FIDELITY_FEATURES[feature]
    risks.push({
      page: pageNo,
      feature,
      severity: meta.severity,
      elementId,
      message: `第 ${pageNo} 页「${elementId}」使用${meta.label}：${meta.detail}（实测差异 ${meta.measured}），预览不可直接当结果，请以 PowerPoint 实渲为准。`
    })
    counts[feature] = (counts[feature] ?? 0) + 1
  }

  pages.forEach((page, index) => {
    const pageNo = index + 1

    // 页面背景也可能是 pattern 填充（同样被涂成实色）
    const background = asRecord(page.background)
    if (background && background.type === 'pattern') record(pageNo, 'pattern-fill', 'background')

    for (const element of page.elements ?? []) {
      const el = asRecord(element)
      if (!el) continue
      const id = typeof el.elementId === 'string' && el.elementId !== '' ? el.elementId : `#${index}`

      const fill = asRecord(el.fill)
      if (fill && fill.type === 'pattern') record(pageNo, 'pattern-fill', id)

      const border = asRecord(el.border)
      const borderGradient = border ? asRecord(border.gradient) : null
      if (borderGradient && borderGradient.type === 'gradient') record(pageNo, 'border-gradient', id)

      if (typeof el.softEdge === 'number' && Number.isFinite(el.softEdge) && el.softEdge > 0) {
        record(pageNo, 'soft-edge', id)
      }

      if (el.elementType === 'image') {
        if (el.cropShape !== undefined && el.cropShape !== null && isCustomCropShape(el.cropShape)) {
          record(pageNo, 'image-crop-shape', id)
        }
        if (isGifSource(el.src)) record(pageNo, 'animated-gif', id)
      }

      const content = asRecord(el.content)
      if (content) {
        const textGradient = asRecord(content.gradient)
        if (textGradient && textGradient.type === 'gradient') record(pageNo, 'text-gradient', id)
        if (typeof content.lineHeight === 'number' && Number.isFinite(content.lineHeight)) {
          record(pageNo, 'text-line-height', id)
        }
      }
    }
  })

  const escalatePages = new Set<number>()
  for (const risk of risks) {
    if (risk.severity !== 'low') escalatePages.add(risk.page)
  }
  const pagesNeedingExternalRender = [...escalatePages].sort((a, b) => a - b)

  const countList = (Object.entries(counts) as Array<[FidelityFeature, number]>)
    .map(([feature, n]) => `${FIDELITY_FEATURES[feature].label}×${n}`)
    .join(' / ')

  const summary =
    risks.length === 0
      ? '未发现 LibreOffice 预览失真风险：本工程所用特性两条渲染链一致，预览可作为结果依据。'
      : `发现 ${risks.length} 处预览失真风险（${countList}），涉及第 ${pagesNeedingExternalRender.join('、') || '—'} 页；` +
        `这些页建议用 engine:"powerpoint"（或 "auto" 自动升级）出图，预览只作布局参考。`

  return { ok: risks.length === 0, risks, pagesNeedingExternalRender, counts, summary }
}
