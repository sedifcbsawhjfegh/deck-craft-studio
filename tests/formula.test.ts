import { describe, expect, it } from 'vitest'
import { addSlide, addSlideTextBox, createPresentation, findSlideLayout, inches, savePresentation, setShapeParagraphs } from '@office-kit/pptx'
import type { MathNodeSpec } from '@office-kit/pptx'
import { strFromU8, unzipSync } from 'fflate'
import { FormulaError, latexToEquation, ommlToMathNodes } from '../src/core/engine/formula.js'

const MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'

type Kind = MathNodeSpec['kind']
// lowerLimit / upperLimit 在库里是同一个联合成员（`kind: 'lowerLimit' | 'upperLimit'`），
// 用 Extract 精确取 'upperLimit' 会得到 never，需单独归并。
type NodeOf<K extends Kind> = K extends 'lowerLimit' | 'upperLimit'
  ? Extract<MathNodeSpec, { kind: 'lowerLimit' | 'upperLimit' }>
  : Extract<MathNodeSpec, { kind: K }>

function nodeAt(nodes: MathNodeSpec[], index: number): MathNodeSpec {
  const node = nodes[index]
  if (!node) throw new Error(`缺少第 ${index} 个公式节点`)
  return node
}

/** 断言 kind 并收窄类型，后续断言不必到处 as。 */
function asKind<K extends Kind>(node: MathNodeSpec, kind: K): NodeOf<K> {
  expect(node.kind).toBe(kind)
  return node as NodeOf<K>
}

/** 一段节点序列里的可见文本（按文档顺序拼接）。 */
function textOf(nodes: readonly MathNodeSpec[] | null | undefined): string {
  return (nodes ?? [])
    .filter((node): node is NodeOf<'text'> => node.kind === 'text')
    .map((node) => node.text)
    .join('')
}

function catchFormulaError(fn: () => unknown): FormulaError {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(FormulaError)
    return error as FormulaError
  }
  throw new Error('预期抛出 FormulaError，但没有抛出')
}

describe('latexToEquation', () => {
  it('把 \\frac 编译为 fraction，并保留分子与分母内容', () => {
    const fraction = asKind(nodeAt(latexToEquation('\\frac{a+b}{c}'), 0), 'fraction')
    expect(fraction.type).toBe('bar')
    expect(textOf(fraction.numerator)).toBe('a+b')
    expect(textOf(fraction.denominator)).toBe('c')
  })

  it('把上下标编译为 subscript / superscript / subSuperscript', () => {
    const sup = asKind(nodeAt(latexToEquation('x^2'), 0), 'superscript')
    expect(textOf(sup.base)).toBe('x')
    expect(textOf(sup.sup)).toBe('2')

    const sub = asKind(nodeAt(latexToEquation('x_i'), 0), 'subscript')
    expect(textOf(sub.base)).toBe('x')
    expect(textOf(sub.sub)).toBe('i')

    const both = asKind(nodeAt(latexToEquation('x_i^2'), 0), 'subSuperscript')
    expect(textOf(both.base)).toBe('x')
    expect(textOf(both.sub)).toBe('i')
    expect(textOf(both.sup)).toBe('2')
  })

  it('把 \\sqrt 与 \\sqrt[3] 编译为 radical，并区分有无次数', () => {
    const square = asKind(nodeAt(latexToEquation('\\sqrt{2}'), 0), 'radical')
    expect(square.degree).toBeNull()
    expect(textOf(square.body).trim()).toBe('2')

    const cube = asKind(nodeAt(latexToEquation('\\sqrt[3]{x}'), 0), 'radical')
    expect(textOf(cube.degree)).toBe('3')
    expect(textOf(cube.body).trim()).toBe('x')
  })

  it('把求和编译为 nary，保留 operator 与 limitLocation', () => {
    const inline = asKind(nodeAt(latexToEquation('\\sum_{i=1}^{n} i'), 0), 'nary')
    expect(inline.operator).toBe('∑')
    expect(inline.limitLocation).toBe('subSup')
    expect(textOf(inline.sub)).toBe('i=1')
    expect(textOf(inline.sup)).toBe('n')
    expect(textOf(inline.body)).toBe('i')

    // displayMode 下求和改用上下限；mathml2omml 用 OMML 的 undOvr 表达 underOver。
    const display = asKind(nodeAt(latexToEquation('\\sum_{i=1}^{n} i', { display: true }), 0), 'nary')
    expect(display.operator).toBe('∑')
    expect(display.limitLocation).toBe('underOver')
  })

  it('保留括号与其中的公式内容', () => {
    const nodes = latexToEquation('\\left( a+b \\right)')
    expect(textOf(nodes)).toContain('(')
    expect(textOf(nodes)).toContain('a+b')
    expect(textOf(nodes)).toContain(')')
  })

  it('把 pmatrix 编译为 matrix（行与单元格）', () => {
    const nodes = latexToEquation('\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}')
    const matrix = asKind(nodes.find((node) => node.kind === 'matrix') ?? nodeAt(nodes, 0), 'matrix')
    expect(matrix.rows).toHaveLength(2)
    expect(matrix.rows[0]).toHaveLength(2)
    expect(textOf(matrix.rows[0]?.[0])).toBe('a')
    expect(textOf(matrix.rows[0]?.[1])).toBe('b')
    expect(textOf(matrix.rows[1]?.[0])).toBe('c')
    expect(textOf(matrix.rows[1]?.[1])).toBe('d')
  })

  it('把 \\hat 编译为重音 accent', () => {
    const accent = asKind(nodeAt(latexToEquation('\\hat{x}'), 0), 'accent')
    expect(accent.accent).toBe('\u0302')
    expect(textOf(accent.body)).toBe('x')
  })

  it('保留 \\sin 的函数名与自变量（转换器会把 \\sin 扁平化为文本 run）', () => {
    const text = textOf(latexToEquation('\\sin x'))
    expect(text).toContain('sin')
    expect(text).toContain('x')
  })

  it('无 m:sty 时按字符形态启发式：σ 斜体、∑/数字直立、\\mathrm 直立', () => {
    expect(asKind(nodeAt(latexToEquation('\\sigma'), 0), 'text').style).toBe('italic')
    expect(asKind(nodeAt(latexToEquation('\\sum'), 0), 'text').style).toBe('plain')
    expect(asKind(nodeAt(latexToEquation('12.5'), 0), 'text').style).toBe('plain')
    expect(asKind(nodeAt(latexToEquation('\\mathrm{d}x'), 0), 'text').style).toBe('plain')
  })
})

describe('ommlToMathNodes', () => {
  it('解析 m:d 定界符，读取自定义起止符与分隔符', () => {
    const omml =
      `<m:oMath xmlns:m="${MATH_NS}"><m:d><m:dPr>` +
      '<m:begChr m:val="["/><m:endChr m:val="]"/><m:sepChr m:val=";"/>' +
      '</m:dPr><m:e><m:r><m:t>a</m:t></m:r></m:e><m:e><m:r><m:t>b</m:t></m:r></m:e></m:d></m:oMath>'
    const delimiter = asKind(nodeAt(ommlToMathNodes(omml), 0), 'delimiter')
    expect(delimiter.open).toBe('[')
    expect(delimiter.close).toBe(']')
    expect(delimiter.separator).toBe(';')
    expect(delimiter.items).toHaveLength(2)
    expect(textOf(delimiter.items[0])).toBe('a')
    expect(textOf(delimiter.items[1])).toBe('b')
  })

  it('m:d 没有 dPr 时使用 OMML 默认的 ( ) |', () => {
    const omml = `<m:oMath xmlns:m="${MATH_NS}"><m:d><m:e><m:r><m:t>x</m:t></m:r></m:e></m:d></m:oMath>`
    const delimiter = asKind(nodeAt(ommlToMathNodes(omml), 0), 'delimiter')
    expect(delimiter.open).toBe('(')
    expect(delimiter.close).toBe(')')
    expect(delimiter.separator).toBe('|')
  })

  it('解析 m:func 的函数名与函数体', () => {
    const omml =
      `<m:oMath xmlns:m="${MATH_NS}"><m:func><m:funcPr/>` +
      '<m:fName><m:r><m:t>sin</m:t></m:r></m:fName><m:e><m:r><m:t>x</m:t></m:r></m:e>' +
      '</m:func></m:oMath>'
    const func = asKind(nodeAt(ommlToMathNodes(omml), 0), 'function')
    expect(textOf(func.name)).toBe('sin')
    expect(textOf(func.body)).toBe('x')
  })

  it('展开库不认识的容器（m:borderBox），不丢内容也不抛错', () => {
    const omml = `<m:oMath xmlns:m="${MATH_NS}"><m:borderBox><m:e><m:r><m:t>kept</m:t></m:r></m:e></m:borderBox></m:oMath>`
    expect(textOf(ommlToMathNodes(omml))).toBe('kept')
  })

  it('保留 m:t 的前后空格，并按顺序拼接一个 m:r 里的多个 m:t', () => {
    const omml = `<m:oMath xmlns:m="${MATH_NS}"><m:r><m:t xml:space="preserve"> a </m:t><m:t>b</m:t></m:r></m:oMath>`
    expect(textOf(ommlToMathNodes(omml))).toBe(' a b')
  })

  it('映射 OMML 默认值：fraction 的 skw、accent 的缺省重音、limUpp', () => {
    const fraction = asKind(
      nodeAt(ommlToMathNodes(`<m:oMath xmlns:m="${MATH_NS}"><m:f><m:fPr><m:type m:val="skw"/></m:fPr><m:num><m:r><m:t>a</m:t></m:r></m:num><m:den><m:r><m:t>b</m:t></m:r></m:den></m:f></m:oMath>`), 0),
      'fraction'
    )
    expect(fraction.type).toBe('skewed')

    const accent = asKind(
      nodeAt(ommlToMathNodes(`<m:oMath xmlns:m="${MATH_NS}"><m:acc><m:e><m:r><m:t>x</m:t></m:r></m:e></m:acc></m:oMath>`), 0),
      'accent'
    )
    expect(accent.accent).toBe('\u0302')

    const upper = asKind(
      nodeAt(ommlToMathNodes(`<m:oMath xmlns:m="${MATH_NS}"><m:limUpp><m:e><m:r><m:t>x</m:t></m:r></m:e><m:lim><m:r><m:t>2</m:t></m:r></m:lim></m:limUpp></m:oMath>`), 0),
      'upperLimit'
    )
    expect(textOf(upper.base)).toBe('x')
    expect(textOf(upper.limit)).toBe('2')

    const lower = asKind(
      nodeAt(ommlToMathNodes(`<m:oMath xmlns:m="${MATH_NS}"><m:limLow><m:e><m:r><m:t>y</m:t></m:r></m:e><m:lim><m:r><m:t>0</m:t></m:r></m:lim></m:limLow></m:oMath>`), 0),
      'lowerLimit'
    )
    expect(textOf(lower.base)).toBe('y')
    expect(textOf(lower.limit)).toBe('0')
  })

  it('非法 OMML 抛 FormulaError(omml)', () => {
    const error = catchFormulaError(() => ommlToMathNodes('<m:oMath><m:f></m:oMath>'))
    expect(error.phase).toBe('omml')
  })
})

describe('FormulaError', () => {
  it('非法 LaTeX 抛 FormulaError(latex)，消息包含 LaTeX 片段与原因', () => {
    const error = catchFormulaError(() => latexToEquation('\\frac{a}'))
    expect(error.phase).toBe('latex')
    expect(error.message).toContain('\\frac{a}')
    expect(error.message.length).toBeGreaterThan(0)
  })

  it('空输入与纯空白都抛 FormulaError(latex)', () => {
    expect(catchFormulaError(() => latexToEquation('')).phase).toBe('latex')
    expect(catchFormulaError(() => latexToEquation('   \n\t ')).phase).toBe('latex')
  })
})

describe('端到端：EquationSpec 写入 pptx', () => {
  it('保存后的 slide XML 含 OMML 公式与线性文本兜底', async () => {
    const equation = latexToEquation('\\frac{1}{x}')
    const pres = createPresentation({ size: '16:9' })
    const slide = addSlide(pres, { layout: findSlideLayout(pres, 'Blank')! })
    const shape = addSlideTextBox(slide, { x: inches(1), y: inches(1), w: inches(6), h: inches(1), text: '公式' })
    setShapeParagraphs(shape, [{ runs: [{ text: 'Fraction: ' }, { equation }] }])

    const bytes = await savePresentation(pres)
    const files = unzipSync(bytes)
    const slideName = Object.keys(files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort()[0]
    expect(slideName).toBeTruthy()
    const xml = strFromU8(files[slideName!]!)

    expect(xml).toContain('<m:oMath')
    expect(xml).toContain('<a14:m')
    expect(xml).toContain('<m:f')
    expect(xml).toContain('<mc:Fallback')
    expect(xml).toContain('1/x')
  })
})
