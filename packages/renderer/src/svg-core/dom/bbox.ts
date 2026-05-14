/**
 * Compute the bounding box of an SVG element in the canvas' local coordinate
 * space (what X6 would call the "graph" space). `getBBox()` already returns
 * the shape's intrinsic box; we walk up through any `<g transform>` ancestors
 * so callers get coordinates that make sense to place overlay handles at.
 */

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Axis-aligned bounding box of `el` in the coordinate system of `referenceSvg`.
 *
 * We prefer `getBoundingClientRect()` over `getBBox()` because it already
 * reflects the element's final on-screen rect — every ancestor transform
 * (SVG transforms AND CSS transforms like panzoom) is baked in. We then map
 * the client-space rect into the reference SVG by inverse-transforming its
 * corners through `referenceSvg.getScreenCTM()`.
 *
 * This makes the overlay bullet-proof to panzoom and to mismatched viewBox
 * shapes, because both the element and the overlay see the exact same
 * screen-to-local transform.
 */
export function getCanvasBBox(el: SVGGraphicsElement, referenceSvg: SVGSVGElement): Box {
  const rect = el.getBoundingClientRect()
  const refCtm = referenceSvg.getScreenCTM()
  if (!refCtm || rect.width === 0 || rect.height === 0) {
    // Fallback: use raw getBBox in the element's own space (degenerate case).
    const b = el.getBBox()
    return { x: b.x, y: b.y, width: b.width, height: b.height }
  }
  const inv = refCtm.inverse()
  const corners = [
    { x: rect.left, y: rect.top },
    { x: rect.right, y: rect.top },
    { x: rect.right, y: rect.bottom },
    { x: rect.left, y: rect.bottom },
  ].map((p) => {
    const pt = referenceSvg.createSVGPoint()
    pt.x = p.x
    pt.y = p.y
    return pt.matrixTransform(inv)
  })
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const maxX = Math.max(...xs)
  const maxY = Math.max(...ys)
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/** Union of multiple boxes. */
export function unionBox(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const b of boxes) {
    if (b.x < minX) minX = b.x
    if (b.y < minY) minY = b.y
    if (b.x + b.width > maxX) maxX = b.x + b.width
    if (b.y + b.height > maxY) maxY = b.y + b.height
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/** Test if a point lies inside a box. */
export function pointInBox(p: { x: number; y: number }, b: Box): boolean {
  return p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height
}

/** Test if two boxes intersect. */
export function boxesIntersect(a: Box, b: Box): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  )
}

/** True iff `inner` is fully inside `outer` (every edge contained). */
export function boxContains(outer: Box, inner: Box): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  )
}
