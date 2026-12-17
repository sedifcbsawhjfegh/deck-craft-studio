/**
 * 把各渠道的缺失状态固化成机器可读步骤（模型照展示、照询问确认，不自己发明流程）。
 */
import { DOUBAO_INSTALL_FIX, DOUBAO_LOGIN_FIX } from './doubao-cli.js'
import { SILICONFLOW_CONSOLE } from './siliconflow.js'
import { SENSENOVA_CONSOLE } from './sensenova.js'
import type { MissingProvider, ProviderProbe, SetupStep } from './types.js'

export const DOUBAO_INSTALL_COMMAND = 'npm install -g @bytedance/doubao-cli --foreground-scripts'
export const DOUBAO_SERVICE_COMMAND = 'doubao --service-start'

export function doubaoInstallStep(): SetupStep {
  return {
    id: 'doubao.install',
    kind: 'auto',
    title: '安装豆包 CLI（可确认后由 AI 代执行）',
    detail: '通过本机 npm 全局安装 @bytedance/doubao-cli。插件不内置安装包；安装前需先确认本机有 Node/npm。',
    operation: 'install_doubao_cli',
    commandPreview: DOUBAO_INSTALL_COMMAND,
    impact: '会在全局 npm 目录安装 @bytedance/doubao-cli 及其依赖，并可能下载平台二进制；只影响当前用户环境，不修改 npm 源或配置。',
    requiresConfirmation: true
  }
}

export function doubaoLoginStep(): SetupStep {
  return {
    id: 'doubao.login',
    kind: 'manual',
    title: '由你本人登录豆包账号',
    detail: `${DOUBAO_LOGIN_FIX}。工具不代跑交互式登录、不接触账号凭据或扫码信息。`,
    commandPreview: 'doubao login',
    requiresConfirmation: false
  }
}

export function doubaoServiceStep(): SetupStep {
  return {
    id: 'doubao.service',
    kind: 'auto',
    title: '启动豆包后台服务（可确认后由 AI 代执行）',
    detail: '仅在已安装并已登录、但后台服务未开启时执行固定启动动作。',
    operation: 'start_doubao_service',
    commandPreview: DOUBAO_SERVICE_COMMAND,
    impact: '会在本机启动 doubao 后台服务进程；不修改账号、不安装软件。',
    requiresConfirmation: true
  }
}

export function doubaoVerifyStep(): SetupStep {
  return {
    id: 'doubao.verify',
    kind: 'verify',
    title: '重新体检确认',
    detail: '再次调用 deck_image_generate 的 doctor 或 setup，确认豆包 CLI 已就绪后再生成图片。',
    requiresConfirmation: false
  }
}

/** 按豆包当前状态生成步骤；已完成的步骤不重复展示。 */
export function stepsForDoubao(status: string | undefined): SetupStep[] {
  if (status === 'ready') return []
  if (status === 'unsupported_platform') {
    return [
      {
        id: 'doubao.platform',
        kind: 'manual',
        title: '当前平台不支持豆包 CLI',
        detail: '豆包 CLI 仅支持 Windows x64 / macOS Apple Silicon / Linux x64；请改用硅基流动、商汤 API Key 或本地纹理底图。',
        requiresConfirmation: false
      }
    ]
  }
  if (status === 'not_installed') {
    return [
      {
        id: 'doubao.check-runtime',
        kind: 'verify',
        title: '确认本机有 Node.js 与 npm',
        detail: '在终端执行 node -v 与 npm -v；若不可用，请先安装 Node.js LTS。',
        commandPreview: 'node -v && npm -v',
        requiresConfirmation: false
      },
      doubaoInstallStep(),
      {
        id: 'doubao.recheck-install',
        kind: 'verify',
        title: '重新探测安装结果',
        detail: '再次调用 doctor / setup，确认已识别到 doubao 命令。',
        requiresConfirmation: false
      },
      doubaoLoginStep(),
      doubaoVerifyStep()
    ]
  }
  if (status === 'not_logged_in') {
    return [doubaoLoginStep(), doubaoServiceStep(), doubaoVerifyStep()]
  }
  if (status === 'service_stopped') {
    return [doubaoServiceStep(), doubaoVerifyStep()]
  }
  return [
    {
      id: 'doubao.diagnose',
      kind: 'verify',
      title: '重新检查豆包 CLI 状态',
      detail: `先确认本机已安装并登录（${DOUBAO_INSTALL_FIX}；${DOUBAO_LOGIN_FIX}），再调用 doctor 查看真实状态。`,
      requiresConfirmation: false
    }
  ]
}

function keyedSteps(provider: 'siliconflow' | 'sensenova'): SetupStep[] {
  const name = provider === 'siliconflow' ? '硅基流动' : '商汤'
  const consoleUrl = provider === 'siliconflow' ? SILICONFLOW_CONSOLE : SENSENOVA_CONSOLE
  const policy = provider === 'sensenova' ? '免费政策与额度以商汤 Token Plan 官方页面为准，政策可能调整。' : '可用模型、免费范围与额度以硅基流动官方页面为准。'
  return [
    {
      id: `${provider}.open-console`,
      kind: 'open',
      title: `打开${name}控制台`,
      detail: `在浏览器打开 ${consoleUrl}，登录或注册账号。`,
      url: consoleUrl,
      requiresConfirmation: false
    },
    {
      id: `${provider}.create-key`,
      kind: 'manual',
      title: `创建 ${name} API Key`,
      detail: `注册、实名及开通要求以官方页面为准；${policy} 在控制台创建 API Key 后复制 key 本身（不要带 Bearer 前缀）。`,
      url: consoleUrl,
      requiresConfirmation: false
    },
    {
      id: `${provider}.configure`,
      kind: 'configure',
      title: '把 API Key 交给当前会话写入本机配置',
      detail: `把 key 提供给当前会话，由模型调用 deck_image_generate 的 configure: { provider: "${provider}", apiKey: "<你的 key>" }。配置写入本机 $DSH_HOME/deck-craft-studio/config.json，返回只显示脱敏后的 key。`,
      requiresConfirmation: false
    },
    {
      id: `${provider}.verify`,
      kind: 'verify',
      title: '验证 Key 并重新体检',
      detail: 'configure 会先做格式校验并按可用官方只读接口验证；随后重新调用 doctor 确认状态，再开始生图。',
      requiresConfirmation: false
    }
  ]
}

export function stepsForKeyed(provider: 'siliconflow' | 'sensenova'): SetupStep[] {
  return keyedSteps(provider)
}

export function stepsForIconify(): SetupStep[] {
  return [
    {
      id: 'iconify.check-network',
      kind: 'verify',
      title: '检查网络与图标许可元数据',
      detail: 'Iconify 需要联网读取图标集许可证；许可无法确认时不会保存图标。仅在明确需要单色图标时使用，不当作插画。',
      requiresConfirmation: false
    }
  ]
}

export function missingFromProbe(probe: ProviderProbe, steps: SetupStep[]): MissingProvider {
  return {
    provider: probe.provider,
    code: probe.code,
    reason: probe.reason ?? '未就绪',
    fix: probe.fix ?? '',
    steps
  }
}