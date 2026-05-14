import { parse as parseCss, walk as walkCss, type CssNode } from 'css-tree'
import type { INode } from './parse'
import { walk } from './parse'

export interface ResolvedStyle {
  fill?: string
  stroke?: string
  strokeWidth?: number
  strokeDasharray?: string
  strokeLinecap?: string
  strokeLinejoin?: string
  strokeMiterlimit?: number
  fillRule?: string
  opacity?: number
  fillOpacity?: number
  strokeOpacity?: number
  fontFamily?: string
  fontSize?: number
  fontWeight?: string | number
  fontStyle?: string
  fontVariant?: string
  textDecoration?: string
  color?: string
  textAnchor?: string
  dominantBaseline?: string
  display?: string
  visibility?: string
}

const PRESENTATION_ATTRS = new Set([
  'fill',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'fill-rule',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-variant',
  'text-decoration',
  'color',
  'text-anchor',
  'dominant-baseline',
  'display',
  'visibility',
])

type CssRule = { selector: string; declarations: Record<string, string> }

/**
 * Collect the `<style>` blocks and return a simple list of rules sorted by
 * source order. Selector support is intentionally minimal:
 *  - type (tag name)
 *  - `.class`
 *  - `#id`
 *  - combinations like `tag.class#id`
 * Descendant combinators, pseudo-classes, media queries etc. are ignored.
 */
export function extractCssRules(root: INode): CssRule[] {
  const rules: CssRule[] = []
  for (const node of walk(root)) {
    if (node.name !== 'style') continue
    const cssText = (node.children ?? [])
      .filter((c) => c.type === 'text' || c.type === 'cdata')
      .map((c) => c.value)
      .join('')
      .trim()
    if (!cssText) continue
    try {
      const ast = parseCss(cssText, { positions: false }) as CssNode
      walkCss(ast, {
        enter(n: CssNode) {
          if (n.type !== 'Rule') return
          const prelude = n.prelude
          if (prelude.type !== 'SelectorList') return
          const declarations = extractDeclarations(n.block)
          for (const sel of prelude.children.toArray()) {
            rules.push({
              selector: selectorText(sel),
              declarations,
            })
          }
        },
      })
    } catch {
      // Ignore malformed style blocks.
    }
  }
  return rules
}

function extractDeclarations(block: CssNode): Record<string, string> {
  const out: Record<string, string> = {}
  if (block.type !== 'Block') return out
  for (const item of block.children.toArray()) {
    if (item.type !== 'Declaration') continue
    const name = item.property
    const value = stringifyValue(item.value)
    if (name && value) out[name.toLowerCase()] = value
  }
  return out
}

function stringifyValue(node: CssNode): string {
  if (node.type === 'Value') {
    return node.children
      .toArray()
      .map((n: CssNode) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const any = n as any
        if (any.type === 'Identifier') return any.name
        if (any.type === 'String') return any.value
        if (any.type === 'Number') return String(any.value)
        if (any.type === 'Hash') return `#${any.value}`
        if (any.type === 'Dimension') return `${any.value}${any.unit}`
        if (any.type === 'Function') {
          const args = any.children
            ?.toArray?.()
            .map((x: CssNode) => stringifyValue(x))
            .filter((s: string) => s !== '' && s !== ',')
            .join(', ')
          return `${any.name}(${args})`
        }
        if (any.type === 'Operator') return any.value
        return ''
      })
      .filter((s) => s !== '')
      .join(' ')
      .trim()
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const any = node as any
  if (any.value !== undefined) return String(any.value)
  return ''
}

function selectorText(sel: CssNode): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const any = sel as any
  if (any.type !== 'Selector') return ''
  return any.children
    .toArray()
    .map((c: CssNode) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const child = c as any
      switch (child.type) {
        case 'TypeSelector':
          return child.name
        case 'ClassSelector':
          return `.${child.name}`
        case 'IdSelector':
          return `#${child.name}`
        default:
          return ''
      }
    })
    .join('')
}

/**
 * Produce the final, resolved style for an element. Priority (low → high):
 *   1. Inherited values from the parent chain (SVG presentation inheritance)
 *   2. CSS rules matching the element
 *   3. Presentation attributes (fill="red")
 *   4. Inline `style="..."` attribute
 */
export function resolveStyle(
  el: INode,
  rules: CssRule[],
  inherited: ResolvedStyle = {},
): ResolvedStyle {
  const declarations: Record<string, string> = {}

  // Seed the declaration map with inherited values so own declarations can
  // override them.
  if (inherited.fill) declarations.fill = inherited.fill
  if (inherited.stroke) declarations.stroke = inherited.stroke
  if (inherited.strokeWidth !== undefined)
    declarations['stroke-width'] = String(inherited.strokeWidth)
  if (inherited.strokeDasharray)
    declarations['stroke-dasharray'] = inherited.strokeDasharray
  if (inherited.strokeLinecap)
    declarations['stroke-linecap'] = inherited.strokeLinecap
  if (inherited.strokeLinejoin)
    declarations['stroke-linejoin'] = inherited.strokeLinejoin
  if (inherited.strokeMiterlimit !== undefined)
    declarations['stroke-miterlimit'] = String(inherited.strokeMiterlimit)
  if (inherited.fillRule) declarations['fill-rule'] = inherited.fillRule
  if (inherited.opacity !== undefined)
    declarations.opacity = String(inherited.opacity)
  if (inherited.fontFamily) declarations['font-family'] = inherited.fontFamily
  if (inherited.fontSize !== undefined)
    declarations['font-size'] = String(inherited.fontSize)
  if (inherited.fontWeight !== undefined)
    declarations['font-weight'] = String(inherited.fontWeight)
  if (inherited.fontStyle) declarations['font-style'] = inherited.fontStyle
  if (inherited.fontVariant) declarations['font-variant'] = inherited.fontVariant
  if (inherited.textDecoration)
    declarations['text-decoration'] = inherited.textDecoration
  if (inherited.color) declarations.color = inherited.color
  if (inherited.textAnchor) declarations['text-anchor'] = inherited.textAnchor
  if (inherited.dominantBaseline)
    declarations['dominant-baseline'] = inherited.dominantBaseline

  for (const rule of rules) {
    if (selectorMatches(rule.selector, el)) {
      Object.assign(declarations, rule.declarations)
    }
  }

  for (const [key, value] of Object.entries(el.attributes ?? {})) {
    if (PRESENTATION_ATTRS.has(key.toLowerCase())) {
      declarations[key.toLowerCase()] = value
    }
  }

  const inline = el.attributes?.style
  if (inline) {
    for (const part of inline.split(';')) {
      const [k, v] = part.split(':').map((s) => s.trim())
      if (k && v) declarations[k.toLowerCase()] = v
    }
  }

  return toStyle(declarations)
}

/**
 * Merge child style onto parent inherited values. Only inheritable SVG
 * properties propagate (fill, stroke, font-*, text-anchor, color, opacity).
 * Note: stroke-dasharray/opacity aren't strictly inheritable in the SVG spec
 * but many tools apply them this way; we treat them as inheritable to better
 * match the source visuals.
 */
export function mergeInherited(
  parent: ResolvedStyle,
  own: ResolvedStyle,
): ResolvedStyle {
  return {
    fill: own.fill ?? parent.fill,
    stroke: own.stroke ?? parent.stroke,
    strokeWidth: own.strokeWidth ?? parent.strokeWidth,
    strokeDasharray: own.strokeDasharray ?? parent.strokeDasharray,
    strokeLinecap: own.strokeLinecap ?? parent.strokeLinecap,
    strokeLinejoin: own.strokeLinejoin ?? parent.strokeLinejoin,
    strokeMiterlimit: own.strokeMiterlimit ?? parent.strokeMiterlimit,
    fillRule: own.fillRule ?? parent.fillRule,
    opacity: own.opacity ?? parent.opacity,
    fillOpacity: own.fillOpacity ?? parent.fillOpacity,
    strokeOpacity: own.strokeOpacity ?? parent.strokeOpacity,
    fontFamily: own.fontFamily ?? parent.fontFamily,
    fontSize: own.fontSize ?? parent.fontSize,
    fontWeight: own.fontWeight ?? parent.fontWeight,
    fontStyle: own.fontStyle ?? parent.fontStyle,
    fontVariant: own.fontVariant ?? parent.fontVariant,
    textDecoration: own.textDecoration ?? parent.textDecoration,
    color: own.color ?? parent.color,
    textAnchor: own.textAnchor ?? parent.textAnchor,
    dominantBaseline: own.dominantBaseline ?? parent.dominantBaseline,
    display: own.display,
    visibility: own.visibility,
  }
}

function selectorMatches(selector: string, el: INode): boolean {
  if (!selector) return false
  const match = selector.match(
    /^([a-zA-Z][a-zA-Z0-9-]*)?((?:\.[^.#]+)*)((?:#[^.#]+)*)$/,
  )
  if (!match) return false
  const [, type, classPart, idPart] = match
  if (type && type !== el.name) return false
  if (idPart) {
    const id = idPart.slice(1)
    if (el.attributes?.id !== id) return false
  }
  if (classPart) {
    const classes = (el.attributes?.class ?? '').split(/\s+/).filter(Boolean)
    const needed = classPart.split('.').filter(Boolean)
    if (!needed.every((c) => classes.includes(c))) return false
  }
  return true
}

function toStyle(decl: Record<string, string>): ResolvedStyle {
  const out: ResolvedStyle = {}
  if (decl.fill) out.fill = decl.fill
  if (decl.stroke) out.stroke = decl.stroke
  if (decl['stroke-width']) {
    const n = parseFloat(decl['stroke-width'])
    if (Number.isFinite(n)) out.strokeWidth = n
  }
  if (decl['stroke-dasharray']) out.strokeDasharray = decl['stroke-dasharray']
  if (decl['stroke-linecap']) out.strokeLinecap = decl['stroke-linecap']
  if (decl['stroke-linejoin']) out.strokeLinejoin = decl['stroke-linejoin']
  if (decl['stroke-miterlimit']) {
    const n = parseFloat(decl['stroke-miterlimit'])
    if (Number.isFinite(n)) out.strokeMiterlimit = n
  }
  if (decl['fill-rule']) out.fillRule = decl['fill-rule']
  if (decl.opacity) {
    const n = parseFloat(decl.opacity)
    if (Number.isFinite(n)) out.opacity = n
  }
  if (decl['fill-opacity']) {
    const n = parseFloat(decl['fill-opacity'])
    if (Number.isFinite(n)) out.fillOpacity = n
  }
  if (decl['stroke-opacity']) {
    const n = parseFloat(decl['stroke-opacity'])
    if (Number.isFinite(n)) out.strokeOpacity = n
  }
  if (decl['font-family']) out.fontFamily = decl['font-family']
  if (decl['font-size']) {
    const n = parseFloat(decl['font-size'])
    if (Number.isFinite(n)) out.fontSize = n
  }
  if (decl['font-weight']) out.fontWeight = decl['font-weight']
  if (decl['font-style']) out.fontStyle = decl['font-style']
  if (decl['font-variant']) out.fontVariant = decl['font-variant']
  if (decl['text-decoration']) out.textDecoration = decl['text-decoration']
  if (decl.color) out.color = decl.color
  if (decl['text-anchor']) out.textAnchor = decl['text-anchor']
  if (decl['dominant-baseline']) out.dominantBaseline = decl['dominant-baseline']
  if (decl.display) out.display = decl.display
  if (decl.visibility) out.visibility = decl.visibility
  return out
}
