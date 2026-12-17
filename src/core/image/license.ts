/**
 * 配图来源与许可信息。
 *
 * 原则：不把“免费接口”等同于“可任意商用”；无法确认的第三方许可必须标 unknown，
 * 由工具返回和 SKILL 明确提示，而不是静默交付。
 */
import type { ImageLicenseInfo, ImageProvider } from './types.js'

export const PROVIDER_TERMS_URL: Record<string, string | null> = {
  'doubao-cli': 'https://www.doubao.com/',
  // 不臆造具体服务条款深链；以控制台/官方站点展示的协议为准。
  siliconflow: 'https://cloud.siliconflow.cn',
  sensenova: 'https://platform.sensenova.cn/doc',
  iconify: 'https://iconify.design/docs/license/',
  'local-texture': null
}

const AI_PROVIDER_NAME: Record<string, string> = {
  'doubao-cli': '豆包 CLI 生成内容',
  siliconflow: '硅基流动模型生成内容',
  sensenova: '商汤 SenseNova 生成内容'
}

/** AI 生成内容：不虚构 SPDX/CC0，使用权以对应服务条款和账号计划为准。 */
export function aiGeneratedLicense(provider: ImageProvider): ImageLicenseInfo {
  return {
    kind: 'ai-generated',
    name: AI_PROVIDER_NAME[provider] ?? `${provider} 生成内容`,
    spdx: null,
    url: PROVIDER_TERMS_URL[provider] ?? null,
    author: null,
    source: provider,
    requiresAttribution: null,
    note: 'AI 生成内容的商用授权、内容归属与署名要求以该渠道服务条款及实际账号计划为准；交付前请自行核对。'
  }
}

/** 插件本地算法生成的纹理：无第三方图片素材署名要求，但不代表用户提示词相关权利自动清零。 */
export function pluginGeneratedLicense(name = 'DeckCraft 本地纹理'): ImageLicenseInfo {
  return {
    kind: 'plugin-generated',
    name,
    spdx: null,
    url: null,
    author: 'DeckCraft Studio',
    source: 'local-texture',
    requiresAttribution: false,
    note: '由插件内置算法在本机生成，未使用第三方图片素材；不构成对生成内容可商用性的法律担保。'
  }
}

export interface IconCollectionMeta {
  name?: string
  author?: { name?: string; url?: string }
  license?: { title?: string; spdx?: string; url?: string }
}

/**
 * 把 Iconify 集合元数据转成统一许可信息。
 * 元数据缺失时 requiresAttribution=null，调用方应按“许可未确认”处理。
 */
export function iconLicense(prefix: string, meta: IconCollectionMeta | null | undefined): ImageLicenseInfo {
  const license = meta?.license
  const spdx = typeof license?.spdx === 'string' && license.spdx.trim() !== '' ? license.spdx.trim() : null
  const title = typeof license?.title === 'string' && license.title.trim() !== '' ? license.title.trim() : null
  const url = typeof license?.url === 'string' && license.url.trim() !== '' ? license.url.trim() : PROVIDER_TERMS_URL.iconify
  const authorName = typeof meta?.author?.name === 'string' ? meta.author.name.trim() : null
  const isPublicDomain = spdx === 'CC0-1.0' || /public domain|cc0/i.test(`${title ?? ''} ${spdx ?? ''}`)
  const confirmed = Boolean(spdx || title || (license?.url && /^https?:\/\//.test(license.url)))

  if (!confirmed) {
    return {
      kind: 'third-party-icon',
      name: meta?.name?.trim() || prefix,
      spdx: null,
      url: PROVIDER_TERMS_URL.iconify,
      author: authorName,
      source: `iconify:${prefix}`,
      requiresAttribution: null,
      note: `未能从 Iconify 获取图标集 ${prefix} 的明确许可证；不得默认其可自由商用，请先到图标集来源核对授权与署名要求。`
    }
  }

  return {
    kind: 'third-party-icon',
    name: meta?.name?.trim() || prefix,
    spdx: spdx ?? title,
    url,
    author: authorName,
    source: `iconify:${prefix}`,
    // 除明确公共领域/CC0 外，保守提示保留作者、版权与许可声明；具体义务以许可证全文为准。
    requiresAttribution: !isPublicDomain,
    note: isPublicDomain
      ? '元数据标记为公共领域/CC0；仍建议保留来源记录。'
      : '第三方图标可能要求保留作者、版权及许可证声明；用于公开分发或商用前请核对许可证全文。'
  }
}

/** 许可是否足以作为正常产物交付。未知许可由调用方决定是否 fail-closed。 */
export function isLicenseConfirmed(license: ImageLicenseInfo): boolean {
  if (license.kind !== 'third-party-icon') return true
  return license.requiresAttribution !== null && (license.spdx !== null || license.url !== null)
}
