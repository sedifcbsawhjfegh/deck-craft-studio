/**
 * Ambient declarations for the two vendored math dependencies that ship no
 * type definitions. `temml` converts LaTeX to MathML; `mathml2omml` converts
 * MathML to an OMML `<m:oMath>` element, which @office-kit/pptx writes as a
 * native, editable PowerPoint equation.
 */

declare module 'temml' {
  export interface TemmlOptions {
    /** `true` lays the formula out as a display equation. */
    displayMode?: boolean
    /** `true` throws on invalid input instead of rendering an error node. */
    throwOnError?: boolean
    /** `false` accepts non-strict input (defaults to a permissive setting). */
    strict?: boolean | string
    /** Allow `\href` and other trust-gated commands. */
    trust?: boolean
    macros?: Record<string, string>
  }
  export function renderToString(latex: string, options?: TemmlOptions): string
  export const version: string
  export class ParseError extends Error {
    readonly position: number
  }
}

declare module 'mathml2omml' {
  /** MathML document string → OMML `<m:oMath>` serialization. */
  export function mml2omml(mathml: string): string
}