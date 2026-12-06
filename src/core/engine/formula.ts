/**
 * LaTeX → 原生可编辑 PPTX 公式（OMML → MathNodeSpec[]）。
 *
 * 为什么要有这一层：PowerPoint 的原生公式不是图片，也不是富文本，而是 DrawingML
 * 里由 `<a14:m>` 包裹的 OMML 数学树。@office-kit/pptx 只接受结构化的
 * `MathNodeSpec`，所以这里把作者写的 LaTeX 依次过三站：
 *
 *   temml（LaTeX → MathML）→ mathml2omml（MathML → OMML）→ DOM 解析 → IR
 *
 * 两个转换库都是 CJS、无类型（声明在 src/types/vendor.d.ts），且都会「合法但
 * 有损」地降级：例如 temml 为了 MathML Core 的排版刻意不写 accent="true"，
 * 而 mathml2omml 只有在看到这个标志时才产出 `<m:acc>`；不补这一步，`\hat`
 * 会退化成上极限（`m:limUpp`），在 PowerPoint 里不是重音语义。因此 MathML
 * 阶段有一处最小规范化，只处理“单字符重音”这一种情况，其余一概不动。
 *
 * 本模块是纯同步函数：不写日志、不读文件、不碰全局状态，方便引擎层与测试直接调用。
 */

import { DOMParser, XMLSerializer } from '@xmldom/xmldom'
import { mml2omml } from 'mathml2omml'
import temml from 'temml'
import type { MathFractionType, MathLimitLocation, MathNodeSpec, MathTextStyle } from '@office-kit/pptx'

/** OMML 的数学命名空间；属性读取时用它兜底无前缀写法。 */
const MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'

/** 公式处理阶段；调用方据此决定是提示用户改 LaTeX，还是报引擎缺陷。 */
export type FormulaPhase = 'latex' | 'mathml' | 'omml'

/** 公式处理失败。message 是中文、可直接展示给最终用户，并带上 LaTeX 片段与原因。 */
export class FormulaError extends Error {
  readonly phase: FormulaPhase

  constructor(phase: FormulaPhase, message: string) {
    super(message)
    this.name = 'FormulaError'
    this.phase = phase
  }
}

/** 结构化的最小 DOM 视图，避免把 @xmldom/xmldom 的接口类型泄漏到模块签名里。 */
interface XmlNode {
  readonly nodeType: number
  readonly localName: string | null
  readonly nodeValue?: string | null
  readonly childNodes: { readonly length: number; readonly [index: number]: XmlNode }
  getAttribute?(name: string): string | null
  getAttributeNS?(namespaceURI: string | null, localName: string): string | null
  setAttribute?(name: string, value: string): void
  textContent?: string | null
}

const ELEMENT_NODE = 1
const TEXT_NODE = 3
const CDATA_NODE = 4

/** OMML 里只承载属性、不含可见内容的容器；展开时整棵跳过，避免把属性值当正文。 */
const PROPERTY_ELEMENTS = new Set([
  'rPr', 'fPr', 'sSubPr', 'sSupPr', 'sSubSupPr', 'radPr', 'naryPr', 'dPr', 'mPr',
  'accPr', 'funcPr', 'limLowPr', 'limUppPr', 'oMathParaPr', 'ctrlPr', 'argPr',
  'sty', 'chr', 'begChr', 'endChr', 'sepChr', 'type', 'degHide', 'subHide', 'supHide',
  'limLoc', 'grow', 'baseJc', 'plcHide', 'mcs', 'mc', 'mcPr', 'count', 'mcJc', 'nor'
])

/** `m:sty@m:val` → 库的样式枚举；未知值（实测 `\mathrm` 会给出 "undefined"）走启发式。 */
const STYLE_BY_TOKEN: Record<string, MathTextStyle> = {
  p: 'plain',
  b: 'bold',
  i: 'italic',
  bi: 'boldItalic'
}

/** temml 的重音字形 → OMML 期望的组合附加符（`m:acc` 的 chr 语义是 combining mark）。 */
const ACCENT_COMBINING: Record<string, string> = {
  '^': '\u0302',
  'ˆ': '\u0302',
  '~': '\u0303',
  '˜': '\u0303',
  '¯': '\u0305',
  '‾': '\u0305',
  '´': '\u0301',
  '`': '\u0300',
  '¨': '\u0308',
  '˘': '\u0306',
  'ˇ': '\u030C',
  '→': '\u20D7',
  '˙': '\u0307',
  '˚': '\u030A'
}

/**
 * 把 LaTeX 编译成 @office-kit/pptx 的公式节点序列。
 *
 * `display` 同时影响 MathML 的 displayMode（决定求和/极限的上下限位置）和调用方
 * 写 EquationSpec 时的 `display` 字段——这里只负责前者，后者由调用方保留。
 */
export function latexToEquation(tex: string, options?: { display?: boolean }): MathNodeSpec[] {
  const source = tex.trim()
  if (source === '') {
    throw new FormulaError('latex', '公式内容为空：LaTeX 不能是空白字符串。')
  }

  let mathml: string
  try {
    mathml = temml.renderToString(source, {
      displayMode: options?.display === true,
      throwOnError: true
    })
  } catch (error) {
    throw new FormulaError('latex', `无法解析 LaTeX 公式「${snippet(source)}」：${reasonOf(error)}`)
  }
  if (typeof mathml !== 'string' || !mathml.includes('<math')) {
    throw new FormulaError('mathml', `公式「${snippet(source)}」没有生成有效的 MathML。`)
  }

  let normalized: string
  try {
    normalized = markAccents(mathml)
  } catch (error) {
    throw new FormulaError('mathml', `公式「${snippet(source)}」的 MathML 无法解析：${reasonOf(error)}`)
  }

  let omml: string
  try {
    omml = mml2omml(normalized)
  } catch (error) {
    throw new FormulaError('mathml', `公式「${snippet(source)}」从 MathML 转 OMML 失败：${reasonOf(error)}`)
  }
  if (typeof omml !== 'string' || !omml.includes('<m:oMath')) {
    throw new FormulaError('mathml', `公式「${snippet(source)}」没有生成有效的 OMML。`)
  }

  return parseOmml(omml, source)
}

/**
 * 低层入口：把一段 OMML 字符串映射成 IR。
 *
 * 单独导出是因为 temml/mathml2omml 对定界符和函数是「有损扁平化」的（`\left(…\right)`
 * 会变成普通文本 run、`\sin` 也不会生成 `m:func`），但从 PowerPoint 读回的 OMML
 * 完全可能是完整结构。保留这个入口让该映射可被单测直接覆盖，也方便后续逆向使用。
 */
export function ommlToMathNodes(omml: string): MathNodeSpec[] {
  return parseOmml(omml, '')
}

function parseOmml(omml: string, source: string): MathNodeSpec[] {
  const problems: string[] = []
  let root: XmlNode
  try {
    const parser = new DOMParser({
      // xmldom 0.9 对带命名空间的合法属性也会报 warning，只把 error/fatalError 视为失败。
      onError: (level, message) => {
        if (level !== 'warning') problems.push(message)
      }
    })
    const doc = parser.parseFromString(omml, 'application/xml')
    if (!doc.documentElement) throw new Error('文档没有根元素')
    if (problems.length > 0) throw new Error(problems[0])
    root = doc.documentElement as unknown as XmlNode
  } catch (error) {
    throw new FormulaError('omml', formulaLabel(source) + `OMML 解析失败：${reasonOf(error)}`)
  }

  const name = root.localName
  if (name !== 'oMath' && name !== 'oMathPara') {
    throw new FormulaError('omml', formulaLabel(source) + `不是有效的 OMML：根元素是「${name ?? '未知'}」，应为 m:oMath 或 m:oMathPara。`)
  }
  return mapChildNodes(root)
}

/** temml 只在 MathML Core 语义下省略 accent 标志；补上它，mathml2omml 才会写 m:acc。 */
function markAccents(mathml: string): string {
  const parser = new DOMParser({ onError: () => {} })
  const doc = parser.parseFromString(mathml, 'application/xml')
  const root = doc.documentElement as unknown as XmlNode
  let changed = false

  const walk = (node: XmlNode): void => {
    if (node.nodeType === ELEMENT_NODE) {
      if (node.localName === 'mover' || node.localName === 'munder') {
        const children = childElements(node)
        const script = children[children.length - 1]
        if (children.length >= 2 && script?.localName === 'mo') {
          const glyph = textContentOf(script).trim()
          const combining = ACCENT_COMBINING[glyph]
          if (combining) {
            script.textContent = combining
            node.setAttribute?.(node.localName === 'mover' ? 'accent' : 'accentunder', 'true')
            changed = true
          }
        }
      }
      for (const child of childElements(node)) walk(child)
    }
  }
  walk(root)
  if (!changed) return mathml
  return new XMLSerializer().serializeToString(doc)
}

function mapChildNodes(node: XmlNode | undefined): MathNodeSpec[] {
  if (!node) return []
  const out: MathNodeSpec[] = []
  const children = node.childNodes
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (!child) continue
    if (child.nodeType === TEXT_NODE || child.nodeType === CDATA_NODE) {
      const text = child.nodeValue ?? ''
      // 只丢弃纯缩进空白；m:t 里的空格在 mapRun 中按原样保留。
      if (text.trim() === '') continue
      out.push({ kind: 'text', text, style: inferTextStyle(text) })
      continue
    }
    if (child.nodeType !== ELEMENT_NODE) continue
    out.push(...mapElement(child))
  }
  return out
}

function mapElement(node: XmlNode): MathNodeSpec[] {
  const name = node.localName ?? ''
  if (PROPERTY_ELEMENTS.has(name)) return []

  switch (name) {
    case 'oMath':
    case 'oMathPara':
      return mapChildNodes(node)
    case 'r':
      return mapRun(node)
    case 't':
      return mapLiteralText(node)
    case 'f':
      return [mapFraction(node)]
    case 'sSub':
      return [{ kind: 'subscript', base: mapChildNodes(childNamed(node, 'e')), sub: mapChildNodes(childNamed(node, 'sub')) }]
    case 'sSup':
      return [{ kind: 'superscript', base: mapChildNodes(childNamed(node, 'e')), sup: mapChildNodes(childNamed(node, 'sup')) }]
    case 'sSubSup':
      return [{
        kind: 'subSuperscript',
        base: mapChildNodes(childNamed(node, 'e')),
        sub: mapChildNodes(childNamed(node, 'sub')),
        sup: mapChildNodes(childNamed(node, 'sup'))
      }]
    case 'rad':
      return [mapRadical(node)]
    case 'nary':
      return [mapNary(node)]
    case 'd':
      return [mapDelimiter(node)]
    case 'm':
      return [mapMatrix(node)]
    case 'acc':
      return [mapAccent(node)]
    case 'func':
      return [{
        kind: 'function',
        name: mapChildNodes(childNamed(node, 'fName')),
        body: mapChildNodes(childNamed(node, 'e'))
      }]
    case 'limLow':
      return [{ kind: 'lowerLimit', base: mapChildNodes(childNamed(node, 'e')), limit: mapChildNodes(childNamed(node, 'lim')) }]
    case 'limUpp':
      return [{ kind: 'upperLimit', base: mapChildNodes(childNamed(node, 'e')), limit: mapChildNodes(childNamed(node, 'lim')) }]
    default:
      // m:box / m:borderBox / m:groupChr / m:eqArr / m:bar 等无对应 IR 的容器：
      // 展开子节点尽量保留内容，宁可少一层语义也不丢字、不抛错。
      return mapChildNodes(node)
  }
}

function mapRun(node: XmlNode): MathNodeSpec[] {
  // 一个 m:r 可能被转换器拆成多个 m:t；按文档顺序拼接才是用户在公式里看到的词。
  const text = textContentOf(node)
  if (text === '') return []
  // `m:nor` 表示“正常文本”（\mathrm/\text）：即使只有一个字母也必须直立，
  // 不能交给“单字母→斜体”的数学变量启发式。
  const normalText = findDescendant(node, 'nor') !== undefined
  const token = mathValue(findDescendant(node, 'sty'))?.trim().toLowerCase()
  const style = normalText ? 'plain' : token && STYLE_BY_TOKEN[token] ? STYLE_BY_TOKEN[token] : inferTextStyle(text)
  return [{ kind: 'text', text, style }]
}

function mapLiteralText(node: XmlNode): MathNodeSpec[] {
  const text = textContentOf(node)
  if (text === '') return []
  return [{ kind: 'text', text, style: inferTextStyle(text) }]
}

function mapFraction(node: XmlNode): MathNodeSpec {
  const props = childNamed(node, 'fPr')
  return {
    kind: 'fraction',
    type: fractionType(mathValue(childNamed(props, 'type'))),
    numerator: mapChildNodes(childNamed(node, 'num')),
    denominator: mapChildNodes(childNamed(node, 'den'))
  }
}

function mapRadical(node: XmlNode): MathNodeSpec {
  const props = childNamed(node, 'radPr')
  const degreeNode = childNamed(node, 'deg')
  const hidden = isOn(mathValue(childNamed(props, 'degHide')))
  return {
    kind: 'radical',
    degree: degreeNode && !hidden ? mapChildNodes(degreeNode) : null,
    body: mapChildNodes(childNamed(node, 'e'))
  }
}

function mapNary(node: XmlNode): MathNodeSpec {
  const props = childNamed(node, 'naryPr')
  const limitLocation = naryLimitLocation(mathValue(childNamed(props, 'limLoc')))
  const subNode = childNamed(node, 'sub')
  const supNode = childNamed(node, 'sup')
  return {
    kind: 'nary',
    operator: mathValue(childNamed(props, 'chr')) ?? '∫',
    ...(limitLocation ? { limitLocation } : {}),
    sub: isOn(mathValue(childNamed(props, 'subHide'))) || !subNode ? null : mapChildNodes(subNode),
    sup: isOn(mathValue(childNamed(props, 'supHide'))) || !supNode ? null : mapChildNodes(supNode),
    body: mapChildNodes(childNamed(node, 'e'))
  }
}

function mapDelimiter(node: XmlNode): MathNodeSpec {
  const props = childNamed(node, 'dPr')
  return {
    kind: 'delimiter',
    open: mathValue(childNamed(props, 'begChr')) ?? '(',
    close: mathValue(childNamed(props, 'endChr')) ?? ')',
    separator: mathValue(childNamed(props, 'sepChr')) ?? '|',
    items: childElements(node).filter((child) => child.localName === 'e').map((child) => mapChildNodes(child))
  }
}

function mapMatrix(node: XmlNode): MathNodeSpec {
  return {
    kind: 'matrix',
    rows: childElements(node)
      .filter((child) => child.localName === 'mr')
      .map((row) => childElements(row).filter((cell) => cell.localName === 'e').map((cell) => mapChildNodes(cell)))
  }
}

function mapAccent(node: XmlNode): MathNodeSpec {
  const props = childNamed(node, 'accPr')
  return {
    kind: 'accent',
    accent: mathValue(childNamed(props, 'chr')) ?? '\u0302',
    body: mapChildNodes(childNamed(node, 'e'))
  }
}

function fractionType(token: string | undefined): MathFractionType {
  switch (token) {
    // OMML 的 ST_FractionType 用 "skw"，但有不少转换器/手写 OMML 写成 "skewed"；
    // 两种都接住，避免同一个语义在不同来源下被静默解释成 bar。
    case 'skw':
    case 'skewed':
      return 'skewed'
    case 'lin':
    case 'linear':
      return 'linear'
    case 'noBar':
      return 'noBar'
    case 'bar':
    default:
      return 'bar'
  }
}

function naryLimitLocation(token: string | undefined): MathLimitLocation | undefined {
  if (token === 'undOvr' || token === 'underOver') return 'underOver'
  if (token === 'subSup') return 'subSup'
  return undefined
}

/**
 * 无显式 m:sty 时的启发式：单个拉丁/希腊字母按数学变量斜体，其余（数字、运算符、
 * 多字符函数名）直立。这样 σ 斜体、∑/≤/∞ 直立、12.5 直立，与 OMML 默认观感一致。
 */
function inferTextStyle(text: string): MathTextStyle {
  const chars = Array.from(text)
  if (chars.length === 1 && /[\p{Script=Latin}\p{Script=Greek}]/u.test(chars[0]!)) return 'italic'
  return 'plain'
}

function childElements(node: XmlNode | undefined): XmlNode[] {
  if (!node) return []
  const out: XmlNode[] = []
  const children = node.childNodes
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (child && child.nodeType === ELEMENT_NODE) out.push(child)
  }
  return out
}

function childNamed(node: XmlNode | undefined, name: string): XmlNode | undefined {
  if (!node) return undefined
  for (const child of childElements(node)) if (child.localName === name) return child
  return undefined
}

function findDescendant(node: XmlNode, name: string): XmlNode | undefined {
  for (const child of childElements(node)) {
    if (child.localName === name) return child
    const found = findDescendant(child, name)
    if (found) return found
  }
  return undefined
}

function textContentOf(node: XmlNode): string {
  let text = ''
  const children = node.childNodes
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (!child) continue
    if (child.nodeType === TEXT_NODE || child.nodeType === CDATA_NODE) text += child.nodeValue ?? ''
    else if (child.nodeType === ELEMENT_NODE) text += textContentOf(child)
  }
  return text
}

/** 读取 `m:val`：优先带前缀写法，再退回命名空间写法，兼容默认命名空间的 OMML。 */
function mathValue(node: XmlNode | undefined): string | undefined {
  if (!node) return undefined
  const value = node.getAttribute?.('m:val') ?? node.getAttributeNS?.(MATH_NS, 'val') ?? null
  return value === null ? undefined : value
}

/** OOXML 的布尔值没有统一写法：库自己写 "1"，Word/转换器常写 "on"，都算真。 */
function isOn(value: string | undefined): boolean {
  return value === 'on' || value === '1' || value === 'true'
}

function reasonOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return String(error)
}

function snippet(source: string): string {
  const compact = source.replace(/\s+/g, ' ').trim()
  return compact.length > 80 ? `${compact.slice(0, 80)}…` : compact
}

function formulaLabel(source: string): string {
  return source === '' ? '公式的' : `公式「${snippet(source)}」的`
}
