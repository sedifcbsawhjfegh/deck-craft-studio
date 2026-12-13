/**
 * DeckCraft 连续性分镜助手（只读）。
 *
 * `deck_motion_audit` 只能检查既成事实：共享元素有没有、Morph 是不是 byObject。
 * 本模块做生成面：在分镜阶段，逐对相邻页给出「该复用 / 该断开 / 已共享」，
 * 每条都带可解释理由、收益、风险与可直接落地的 patch 提示。
 *
 * 只读：不写工程、不改 revision、不碰 QA 账本。
 */
import { loadProject, resolveProjectDir } from '../project/store.js'

export type StoryVerdict = 'reuse' | 'break' | 'shared' | 'rename'
export type StoryRole = 'text' | 'figure' | 'wheel' | 'decor'
export type StoryPriority = 'high' | 'medium' | 'low'

export interface StoryElement {
  elementId: string
  elementType: string
  role: StoryRole
  text: string
  src: string
  shapeName: string
  bounds: [number, number, number, number]
  rotation: number
  allowOverflow: boolean
  subpaths: number
}

export interface StoryDecision {
  from: number
  to: number
  elementId: string
  verdict: StoryVerdict
  priority: StoryPriority
  role: StoryRole
  reason: string
  benefit: string
  risk: string
  action: {
    page: number
    elementId: string
    newElementId?: string
    patch?: Record<string, unknown>
  }
}

export interface StoryPairPlan {
  from: number
  to: number
  decisions: StoryDecision[]
  alreadyShared: string[]
  reuseCount: number
  breakCount: number
  renameCount: number
}

export interface StoryboardReport {
  ok: true
  input: { kind: 'pptd'; path: string }
  pageCount: number
  /** 全册建议统一使用的 elementId（章内贯穿、章界换姿态的主体）。 */
  threadIds: string[]
  pairs: StoryPairPlan[]
  summary: {
    adjacentPairs: number
    reuse: number
    break: number
    shared: number
    rename: number
    highPriority: number
  }
  limitations: string[]
}

/** 纯函数输入面：不依赖具体 Page/Presentation 类，便于直接构造用例。 */
export interface StoryPage {
  elements?: Array<Record<string, any>>
  animations?: Array<Record<string, any>>
  transition?: { effect?: string }
}

export interface StorySource {
  pages: string[]
  export?: { transition?: string }
  resolved: Map<string, StoryPage>
}

const DECOR_ID = /(^|[-_])(bg|background|veil|scrim|mask|dim|shade|gradient|glow|thread|rule|line|divider|foot|footer)/i
const WHEEL_ID = /(wheel|dial|compass|gauge|rotor|ring)/i
const ENTRANCE = new Set(['fadeIn', 'flyIn', 'zoomIn', 'wipeIn', 'appear', 'scaleIn'])

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function boundsOf(element: Record<string, any>): [number, number, number, number] {
  const b = element?.bounds
  return Array.isArray(b) && b.length === 4 && b.every(finite) ? [b[0], b[1], b[2], b[3]] : [0, 0, 0, 0]
}

function textOf(element: Record<string, any>): string {
  const content = element?.content
  const raw = typeof content?.text === 'string' ? content.text : ''
  return raw.replace(/\s+/g, ' ').trim()
}

function srcOf(element: Record<string, any>): string {
  const direct = typeof element?.src === 'string' ? element.src : ''
  if (direct) return direct
  const content = element?.content
  return typeof content?.src === 'string' ? content.src : ''
}

/** 文本相似度：归一化后相等、或一方包含另一方且长度比 >= 0.6。 */
function sameSubjectText(a: string, b: string): boolean {
  if (!a || !b) return false
  const norm = (s: string) => s.toLowerCase().replace(/[\s,.;:!?，。；：！？、]/g, '')
  const x = norm(a)
  const y = norm(b)
  if (!x || !y) return false
  if (x === y) return true
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return long.includes(short) && short.length / long.length >= 0.6
}

function factsOf(page: StoryPage): StoryElement[] {
  const out: StoryElement[] = []
  for (const raw of Array.isArray(page?.elements) ? page.elements : []) {
    if (!raw || typeof raw !== 'object') continue
    const elementId = typeof raw.elementId === 'string' ? raw.elementId : ''
    if (!elementId) continue
    const id = elementId
    const elementType = typeof raw.elementType === 'string' ? raw.elementType : 'shape'
    const text = textOf(raw)
    const src = srcOf(raw)
    const shapeName = typeof raw.shapeName === 'string' ? raw.shapeName : ''
    const subpaths = typeof raw.path === 'string' ? (raw.path.match(/M/g) ?? []).length : 0
    const wheelLike = WHEEL_ID.test(id) || WHEEL_ID.test(shapeName) || subpaths >= 4
    let role: StoryRole
    if (wheelLike) role = 'wheel'
    else if (elementType === 'text' || text) role = 'text'
    else if (DECOR_ID.test(id) || elementType === 'line') role = 'decor'
    else role = 'figure'
    out.push({
      elementId: id,
      elementType,
      role,
      text,
      src,
      shapeName,
      bounds: boundsOf(raw),
      rotation: finite(raw.rotation) ? raw.rotation : 0,
      allowOverflow: raw.allowOverflow === true,
      subpaths
    })
  }
  return out
}

function sameGeometry(a: StoryElement, b: StoryElement): boolean {
  if (a.shapeName !== b.shapeName) return false
  return a.bounds.every((value, index) => Math.abs(value - b.bounds[index]) < 1)
}

/** 两代元素是否像「同一个主体」——只按可解释的事实判，不靠视觉猜。 */
function subjectMatch(a: StoryElement, b: StoryElement): boolean {
  if (a.role !== b.role) return false
  if (a.role === 'text') return sameSubjectText(a.text, b.text)
  if (a.role === 'wheel') return true // 同名轮盘是同一零件的不同转角
  if (a.src && b.src) return a.src === b.src
  return sameGeometry(a, b)
}

function entranceIds(page: StoryPage): Set<string> {
  const out = new Set<string>()
  for (const animation of Array.isArray(page?.animations) ? page.animations : []) {
    if (typeof animation?.effect === 'string' && ENTRANCE.has(animation.effect) && typeof animation.elementId === 'string') {
      out.add(animation.elementId)
    }
  }
  return out
}

function buildDecision(
  from: number,
  to: number,
  target: StoryElement,
  source: StoryElement | undefined,
  kind: 'shared' | 'rename' | 'reuse' | 'break',
  entrance: Set<string>
): StoryDecision {
  const action: StoryDecision['action'] = { page: to, elementId: target.elementId }
  let reason = ''
  let benefit = ''
  let risk = ''
  let priority: StoryPriority = 'medium'

  if (kind === 'shared') {
    reason = `第 ${from} 与第 ${to} 页已有同名元素 ${target.elementId}（${target.role}），Morph 可匹配。`
    benefit = '保持对象连续，不需要改动。'
    risk = entrance.has(target.elementId)
      ? '目标页给它加了入场动画：对象会先隐藏再出现，Morph 实际被吃掉。'
      : target.allowOverflow
        ? '它是 allowOverflow 的出血对象，跨页布局微调可能露出边缘。'
        : '无已知风险。'
    priority = entrance.has(target.elementId) ? 'high' : 'low'
    if (entrance.has(target.elementId)) {
      action.patch = { animations: '移除该 elementId 的入场动画（目标页连续对象不得重复入场）' }
    }
  } else if (kind === 'rename') {
    const next = `${target.elementId}-p${to}`
    action.newElementId = next
    action.patch = { elementId: next }
    reason = `第 ${from}/${to} 页同名 ${target.elementId} 但主体不同：${JSON.stringify(source?.text || source?.src || '不同几何')} → ${JSON.stringify(target.text || target.src || '不同几何')}。`
    benefit = '避免 Morph 把两个无关对象强行互相插值成残影。'
    risk = '改名后这两页之间不再有该对象的连续性；若本意是原地换字，应改为复用而非改名。'
    priority = 'high'
  } else if (kind === 'reuse') {
    action.newElementId = source!.elementId
    action.patch = { elementId: source!.elementId }
    reason = `第 ${to} 页的 ${target.elementId}（${target.role}）与第 ${from} 页的 ${source!.elementId} 是同一主体。`
    benefit = '统一 elementId 后 Morph 会插值位置/尺寸/旋转，得到连续运动而不是硬切。'
    risk = target.allowOverflow
      ? '该对象是 allowOverflow 的巨型形状，复用要求两页几何和文本安全区一致，否则会压字。'
      : '若两页正文内容差异很大，复用文本框会让文字在过渡中拧动。'
    priority = target.role === 'wheel' ? 'high' : 'medium'
  } else {
    const next = `${target.elementId}-p${to}`
    action.newElementId = next
    action.patch = { elementId: next }
    reason = `第 ${to} 页的 ${target.elementId} 是纯装饰（${target.role}），不应与上一页共享对象名。`
    benefit = '减少 Morph 误匹配，避免装饰层在换页时产生不该有的位移。'
    risk = '若该装饰本意是贯穿全册的进度线，应保留同名并排除此建议。'
    priority = 'low'
  }

  return { from, to, elementId: target.elementId, verdict: kind, priority, role: target.role, reason, benefit, risk, action }
}

/**
 * 纯分析入口：给相邻页数组，返回逐页对的分镜建议。
 */
export function planStoryboardPages(pages: StoryPage[]): StoryboardReport {
  const pairs: StoryPairPlan[] = []
  const counts = { reuse: 0, break: 0, shared: 0, rename: 0, highPriority: 0 }
  const thread = new Map<string, number>()

  for (let index = 0; index + 1 < pages.length; index += 1) {
    const from = index + 1
    const to = index + 2
    const sourceFacts = factsOf(pages[index])
    const targetFacts = factsOf(pages[index + 1])
    const entrance = entranceIds(pages[index + 1])
    const byId = new Map(sourceFacts.map((item) => [item.elementId, item]))
    const consumed = new Set<string>()
    const decisions: StoryDecision[] = []
    const alreadyShared: string[] = []

    for (const target of targetFacts) {
      const source = byId.get(target.elementId)
      if (source !== undefined) {
        consumed.add(source.elementId)
        const meaningChanged = !subjectMatch(source, target) && source.role !== 'decor'
        // 纯装饰层（背景/压暗/进度线）即使同名也不该参与 Morph：
        // 它跨页复用只会让换页时出现无意义的位移，应改成每页独立 id。
        const kind = source.role === 'decor' ? 'break' : meaningChanged ? 'rename' : 'shared'
        decisions.push(buildDecision(from, to, target, source, kind, entrance))
        if (kind === 'shared') alreadyShared.push(target.elementId)
        continue
      }
      // 找上一页里最像的主体：先按 subjectMatch，再按「同 role 且同 id 前缀」兜底。
      const candidate = sourceFacts.find((item) => subjectMatch(item, target))
      if (candidate !== undefined && target.role !== 'decor') {
        consumed.add(candidate.elementId)
        decisions.push(buildDecision(from, to, target, candidate, 'reuse', entrance))
      } else if (target.role === 'decor' && byId.has(target.elementId)) {
        decisions.push(buildDecision(from, to, target, undefined, 'break', entrance))
      }
    }

    // 上一页有、这一页完全消失的主体：轮盘类必须提醒，否则 Morph 断链。
    for (const source of sourceFacts) {
      if (consumed.has(source.elementId)) continue
      if (source.role !== 'wheel') continue
      decisions.push({
        from,
        to,
        elementId: source.elementId,
        verdict: 'break',
        priority: 'high',
        role: source.role,
        reason: `第 ${from} 页的轮盘零件 ${source.elementId} 在第 ${to} 页不存在，Morph 会断链。`,
        benefit: '补回同名轮盘即可让旋转连续。',
        risk: '若此处本意是章节切换后换姿态，断链是有意设计。',
        action: { page: to, elementId: source.elementId, newElementId: source.elementId, patch: { elementId: source.elementId } }
      })
    }

    for (const decision of decisions) {
      counts[decision.verdict] += 1
      if (decision.priority === 'high') counts.highPriority += 1
      if (decision.verdict === 'reuse' || decision.verdict === 'shared') {
        thread.set(decision.action.newElementId ?? decision.elementId, (thread.get(decision.action.newElementId ?? decision.elementId) ?? 0) + 1)
      }
    }
    pairs.push({
      from,
      to,
      decisions,
      alreadyShared,
      reuseCount: decisions.filter((item) => item.verdict === 'reuse').length,
      breakCount: decisions.filter((item) => item.verdict === 'break').length,
      renameCount: decisions.filter((item) => item.verdict === 'rename').length
    })
  }

  const threadIds = [...thread.entries()]
    .filter(([, count]) => count >= Math.max(2, pages.length - 1))
    .map(([id]) => id)
    .sort()

  return {
    ok: true,
    input: { kind: 'pptd', path: '' },
    pageCount: pages.length,
    threadIds,
    pairs,
    summary: {
      adjacentPairs: pairs.length,
      ...counts,
      highPriority: counts.highPriority
    },
    limitations: [
      '本助手只读 PPTD 设计源，不检查导出后的 OOXML；最终 Morph 是否成立请用 deck_motion_audit pptx= 复核。',
      '同一主体按归一化文本、图片 src 或几何判定；语义相近但字面完全不同的两段文字不会被认为同一主体。',
      '装饰与正文的区分基于 elementId 命名习惯（bg/veil/thread 等）与 elementType，命名不规范时建议可能偏差。',
      '本助手不修改工程；action 与 patch 提示需由调用方经 ppt_edit 的 update_element 落地。'
    ]
  }
}

/**
 * 工程入口：读 PPTD 工程，逐相邻页生成建议。
 */
export async function planStoryboard(cwd: string, options: { dir: string }): Promise<StoryboardReport> {
  const project = await loadProject(cwd, options.dir)
  const pages: StoryPage[] = project.deck.pages.map((sourcePath) => {
    const page = project.pages.get(sourcePath)
    if (page === undefined) throw new Error(`deck.pages 声明的页未解析：${sourcePath}`)
    return page as unknown as StoryPage
  })
  const report = planStoryboardPages(pages)
  return {
    ...report,
    input: { kind: 'pptd', path: resolveProjectDir(cwd, options.dir) }
  }
}
