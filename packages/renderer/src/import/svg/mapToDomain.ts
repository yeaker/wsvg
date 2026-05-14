import { v4 as uuid } from 'uuid'
import getBounds from 'svg-path-bounds'
import svgpath from 'svgpath'
import type { INode } from './parse'
import { walk } from './parse'
import type { ViewBox } from './normalize'
import { parseLengthPx } from './normalize'
import {
  composeMatrix,
  decompose,
  identity,
  applyToPoint,
  type Matrix,
} from './flattenTransform'
import {
  extractCssRules,
  resolveStyle,
  type ResolvedStyle,
} from './resolveStyle'
import type { DocSchema } from '@shared/index'

type NodeShape = DocSchema.NodeShape

export interface ImportResult {
  nodes: NodeShape[]
  bounds: { x: number; y: number; width: number; height: number }
}

export interface MapOptions {
  layerId: string
  origin?: { x: number; y: number }
  // Map every shape into a single "group" by offsetting into bounding-box frame.
  frameToBox?: { x: number; y: number; width: number; height: number }
}

const RENDERABLE = new Set([
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'image',
])

/**
 * Convert a sanitized + normalised SVG AST to a flat list of NodeShape entries.
 * Everything is flattened into absolute coordinates derived from each element's
 * accumulated transform.
 */
export function mapToDomain(
  root: INode,
  _viewBox: ViewBox,
  opts: MapOptions,
): ImportResult {
  const cssRules = extractCssRules(root)
  const nodes: NodeShape[] = []

  walkWithMatrix(root, identity(), {}, cssRules, (el, matrix, style) => {
    if (!RENDERABLE.has(el.name)) return
    if (style.display === 'none' || style.visibility === 'hidden') return
    const mapped = mapElement(el, matrix, style, opts.layerId)
    if (mapped) nodes.push(mapped)
  })

  const bounds = boundsOf(nodes)

  if (opts.origin) {
    const dx = opts.origin.x - bounds.x
    const dy = opts.origin.y - bounds.y
    for (const n of nodes) {
      n.x += dx
      n.y += dy
    }
    return {
      nodes,
      bounds: { ...bounds, x: opts.origin.x, y: opts.origin.y },
    }
  }

  return { nodes, bounds }
}

function walkWithMatrix(
  root: INode,
  parent: Matrix,
  parentStyle: ResolvedStyle,
  rules: ReturnType<typeof import('./resolveStyle').extractCssRules>,
  visit: (el: INode, m: Matrix, style: ResolvedStyle) => void,
) {
  for (const child of root.children ?? []) {
    if (child.type !== 'element') continue
    if (child.name === 'defs' || child.name === 'symbol') continue
    const m = composeMatrix(parent, child.attributes?.transform)
    // resolveStyle() already seeds with inherited values so the returned style
    // is ready for the visitor; we pass it again as the recursion's parent.
    const style = resolveStyle(child, rules, parentStyle)
    visit(child, m, style)
    if (child.children && child.children.length > 0) {
      walkWithMatrix(child, m, style, rules, visit)
    }
  }
}

function mapElement(
  el: INode,
  matrix: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape | null {
  switch (el.name) {
    case 'rect':
      return mapRect(el, matrix, style, layerId)
    case 'circle':
      return mapCircle(el, matrix, style, layerId)
    case 'ellipse':
      return mapEllipse(el, matrix, style, layerId)
    case 'line':
      return mapLine(el, matrix, style, layerId)
    case 'polyline':
    case 'polygon':
      return mapPoly(el, matrix, style, layerId)
    case 'path':
      return mapPath(el, matrix, style, layerId)
    case 'text':
      return mapText(el, matrix, style, layerId)
    case 'image':
      return mapImage(el, matrix, style, layerId)
    default:
      return null
  }
}

function baseNode(
  layerId: string,
  shape: string,
  box: { x: number; y: number; width: number; height: number },
  style: ResolvedStyle,
  angleDeg = 0,
  extraData: Record<string, unknown> = {},
): NodeShape {
  return {
    id: `svg_${uuid()}`,
    layerId,
    shape,
    x: box.x,
    y: box.y,
    width: Math.max(1, box.width),
    height: Math.max(1, box.height),
    angle: angleDeg,
    style: styleFromResolved(style),
    data: { originalSvg: true, ...extraData },
  }
}

function styleFromResolved(s: ResolvedStyle): DocSchema.StyleAttrs | undefined {
  const out: DocSchema.StyleAttrs = {}
  // `none` is a valid SVG value (means "no fill / no stroke") and must be
  // preserved — otherwise the shape falls back to the default fill/stroke.
  if (s.fill !== undefined) out.fill = s.fill
  if (s.stroke !== undefined) out.stroke = s.stroke
  if (s.strokeWidth !== undefined) out.strokeWidth = s.strokeWidth
  if (s.strokeDasharray) out.strokeDasharray = s.strokeDasharray
  if (s.strokeLinecap) out.strokeLinecap = s.strokeLinecap
  if (s.strokeLinejoin) out.strokeLinejoin = s.strokeLinejoin
  if (s.strokeMiterlimit !== undefined) out.strokeMiterlimit = s.strokeMiterlimit
  if (s.fillRule) out.fillRule = s.fillRule
  if (s.opacity !== undefined) out.opacity = s.opacity
  if (s.fillOpacity !== undefined) out.fillOpacity = s.fillOpacity
  if (s.strokeOpacity !== undefined) out.strokeOpacity = s.strokeOpacity
  if (s.fontFamily) out.fontFamily = s.fontFamily
  if (s.fontSize !== undefined) out.fontSize = s.fontSize
  if (s.fontWeight !== undefined) out.fontWeight = s.fontWeight
  if (s.fontStyle) out.fontStyle = s.fontStyle
  if (s.fontVariant) out.fontVariant = s.fontVariant
  if (s.textDecoration) out.textDecoration = s.textDecoration
  if (s.color) out.color = s.color
  if (s.textAnchor) out.textAnchor = s.textAnchor
  if (s.dominantBaseline) out.dominantBaseline = s.dominantBaseline
  return Object.keys(out).length > 0 ? out : undefined
}

// --- per-element mappers -------------------------------------------

function mapRect(
  el: INode,
  m: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape {
  const x = parseLengthPx(el.attributes?.x) ?? 0
  const y = parseLengthPx(el.attributes?.y) ?? 0
  const w = parseLengthPx(el.attributes?.width) ?? 0
  const h = parseLengthPx(el.attributes?.height) ?? 0
  const rx = parseLengthPx(el.attributes?.rx) ?? 0
  const ry = parseLengthPx(el.attributes?.ry) ?? 0
  const tl = applyToPoint(m, { x, y })
  const br = applyToPoint(m, { x: x + w, y: y + h })
  const box = bboxFrom(tl, br)
  const { angleDeg } = decompose(m)
  const node = baseNode(layerId, 'viso.svg.rect', box, style, angleDeg, {
    rx,
    ry,
  })
  return node
}

function mapCircle(
  el: INode,
  m: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape {
  const cx = parseLengthPx(el.attributes?.cx) ?? 0
  const cy = parseLengthPx(el.attributes?.cy) ?? 0
  const r = parseLengthPx(el.attributes?.r) ?? 0
  const tl = applyToPoint(m, { x: cx - r, y: cy - r })
  const br = applyToPoint(m, { x: cx + r, y: cy + r })
  const { angleDeg } = decompose(m)
  return baseNode(
    layerId,
    'viso.svg.ellipse',
    bboxFrom(tl, br),
    style,
    angleDeg,
  )
}

function mapEllipse(
  el: INode,
  m: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape {
  const cx = parseLengthPx(el.attributes?.cx) ?? 0
  const cy = parseLengthPx(el.attributes?.cy) ?? 0
  const rx = parseLengthPx(el.attributes?.rx) ?? 0
  const ry = parseLengthPx(el.attributes?.ry) ?? 0
  const tl = applyToPoint(m, { x: cx - rx, y: cy - ry })
  const br = applyToPoint(m, { x: cx + rx, y: cy + ry })
  const { angleDeg } = decompose(m)
  return baseNode(
    layerId,
    'viso.svg.ellipse',
    bboxFrom(tl, br),
    style,
    angleDeg,
  )
}

function mapLine(
  el: INode,
  m: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape {
  const x1 = parseLengthPx(el.attributes?.x1) ?? 0
  const y1 = parseLengthPx(el.attributes?.y1) ?? 0
  const x2 = parseLengthPx(el.attributes?.x2) ?? 0
  const y2 = parseLengthPx(el.attributes?.y2) ?? 0
  const p1 = applyToPoint(m, { x: x1, y: y1 })
  const p2 = applyToPoint(m, { x: x2, y: y2 })
  const box = bboxFrom(p1, p2)
  const d = `M ${x1} ${y1} L ${x2} ${y2}`
  return baseNode(layerId, 'viso.svg.path', box, style, 0, {
    d,
    localBox: { x: Math.min(x1, x2), y: Math.min(y1, y2) },
  })
}

function mapPoly(
  el: INode,
  m: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape | null {
  const raw = el.attributes?.points ?? ''
  const pts = raw
    .split(/[\s,]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n))
  if (pts.length < 4) return null
  const points: { x: number; y: number }[] = []
  for (let i = 0; i < pts.length - 1; i += 2) {
    points.push(applyToPoint(m, { x: pts[i]!, y: pts[i + 1]! }))
  }
  const box = bboxOfPoints(points)
  const d = buildPathFromPoints(points, el.name === 'polygon')
  return baseNode(layerId, 'viso.svg.path', box, style, 0, {
    d,
    localBox: { x: box.x, y: box.y },
    // Path is already in world coordinates; shape adjusts refX/refY to 0.
    absolutePath: true,
  })
}

function mapPath(
  el: INode,
  m: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape | null {
  const d = el.attributes?.d
  if (!d) return null

  try {
    // 1. Apply the accumulated transform to the path so all coordinates land
    //    in world space. This handles nested <g transform> correctly.
    const worldD = svgpath(d)
      .matrix([m.a, m.b, m.c, m.d, m.e, m.f])
      .abs()
      .round(3)
      .toString()

    // 2. Compute a precise bounding box of the transformed path.
    const [minX, minY, maxX, maxY] = getBounds(worldD)
    const width = Math.max(1, maxX - minX)
    const height = Math.max(1, maxY - minY)

    // 3. Shift the path so its top-left sits at (0, 0) — the X6 node itself
    //    provides the world position via x/y, and the rect body fills the
    //    node with `refWidth/refHeight`.
    const localD = svgpath(worldD).translate(-minX, -minY).round(3).toString()

    return baseNode(
      layerId,
      'viso.svg.path',
      { x: minX, y: minY, width, height },
      style,
      0, // world transform is already baked into the path data
      { d: localD },
    )
  } catch (err) {
    console.warn('[svg-import] path bbox failed, falling back', err)
    const { tx, ty, sx, sy } = decompose(m)
    return baseNode(
      layerId,
      'viso.svg.path',
      { x: tx, y: ty, width: 100 * sx, height: 100 * sy },
      style,
      0,
      { d },
    )
  }
}

function mapText(
  el: INode,
  m: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape | null {
  const x = parseLengthPx(el.attributes?.x) ?? 0
  const y = parseLengthPx(el.attributes?.y) ?? 0
  const fontSize = style.fontSize ?? 14
  const text = collectText(el)
  if (!text) return null
  // Rough width estimate: Chinese glyphs are ~fontSize wide, ASCII is ~0.55x.
  const cjkMatches = text.match(/[一-鿿　-〿]/g)
  const cjkCount = cjkMatches ? cjkMatches.length : 0
  const asciiCount = text.length - cjkCount
  const estWidth = Math.max(20, cjkCount * fontSize + asciiCount * fontSize * 0.55)
  const height = fontSize * 1.3

  // SVG <text> places the baseline at (x, y). text-anchor shifts horizontally.
  const anchor = style.textAnchor ?? 'start'
  let localX = x
  if (anchor === 'middle') localX = x - estWidth / 2
  else if (anchor === 'end') localX = x - estWidth
  // Baseline → top: subtract the ascender (approx 0.8 × fontSize).
  const localY = y - fontSize * 0.8

  const tl = applyToPoint(m, { x: localX, y: localY })
  const { angleDeg } = decompose(m)
  return {
    id: `svg_${uuid()}`,
    layerId,
    shape: 'viso.svg.text',
    x: tl.x,
    y: tl.y,
    width: estWidth,
    height,
    angle: angleDeg,
    label: text,
    style: {
      ...styleFromResolved(style),
      fontSize,
    },
    data: { originalSvg: true, textAnchor: anchor },
  }
}

function mapImage(
  el: INode,
  m: Matrix,
  style: ResolvedStyle,
  layerId: string,
): NodeShape | null {
  const href = el.attributes?.href ?? el.attributes?.['xlink:href']
  if (!href || !href.startsWith('data:image')) {
    // External images are skipped in v1 (no network); will be re-enabled
    // behind a dialog in a later milestone.
    return null
  }
  const x = parseLengthPx(el.attributes?.x) ?? 0
  const y = parseLengthPx(el.attributes?.y) ?? 0
  const w = parseLengthPx(el.attributes?.width) ?? 100
  const h = parseLengthPx(el.attributes?.height) ?? 100
  const tl = applyToPoint(m, { x, y })
  const br = applyToPoint(m, { x: x + w, y: y + h })
  return baseNode(
    layerId,
    'viso.svg.image',
    bboxFrom(tl, br),
    style,
    0,
    { href },
  )
}

// --- helpers -------------------------------------------------------

function collectText(el: INode): string {
  let buf = ''
  for (const node of walk(el)) {
    if (node.name === 'text' || node.name === 'tspan') {
      for (const c of node.children ?? []) {
        if (c.type === 'text' || c.type === 'cdata') {
          buf += c.value ?? ''
        }
      }
    }
  }
  return buf.trim()
}

function bboxFrom(a: { x: number; y: number }, b: { x: number; y: number }) {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) }
}

function bboxOfPoints(points: { x: number; y: number }[]) {
  if (points.length === 0) return { x: 0, y: 0, width: 1, height: 1 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return { x: minX, y: minY, width: maxX - minX || 1, height: maxY - minY || 1 }
}

function buildPathFromPoints(
  points: { x: number; y: number }[],
  closed: boolean,
): string {
  if (points.length === 0) return ''
  const [first, ...rest] = points
  const tail = rest.map((p) => `L ${p.x} ${p.y}`).join(' ')
  return `M ${first!.x} ${first!.y} ${tail}${closed ? ' Z' : ''}`
}

function boundsOf(nodes: NodeShape[]) {
  if (nodes.length === 0) return { x: 0, y: 0, width: 0, height: 0 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const n of nodes) {
    if (n.x < minX) minX = n.x
    if (n.y < minY) minY = n.y
    if (n.x + n.width > maxX) maxX = n.x + n.width
    if (n.y + n.height > maxY) maxY = n.y + n.height
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}
