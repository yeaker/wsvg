import type { Box } from '../dom/bbox'

export type Side = 'top' | 'right' | 'bottom' | 'left'
export type EdgeStyle = 'line' | 'orthogonal' | 'bezier'

export interface EdgeEndpoint {
  point: { x: number; y: number }
  /** Outward normal direction of the port. */
  side: Side
}

/**
 * Build a path `d` attribute connecting two endpoints in one of three styles,
 * optionally passing through a list of user-defined waypoints (vertices).
 *
 *   - `line`       — polyline through src → vertices → dst.
 *   - `orthogonal` — right-angle polyline with a 14px "gap" leaving each
 *     endpoint along its outward normal. Vertices are used as corner targets.
 *   - `bezier`     — smooth cubic spline (Catmull-Rom) through all anchors.
 */
export function buildEdgeD(
  style: EdgeStyle,
  src: EdgeEndpoint,
  dst: EdgeEndpoint,
  vertices: Array<{ x: number; y: number }> = [],
): string {
  if (style === 'line') return lineD(src.point, vertices, dst.point)
  if (style === 'bezier') return bezierD(src, dst, vertices)
  return orthogonalD(src, dst, vertices)
}

function lineD(
  a: { x: number; y: number },
  vertices: Array<{ x: number; y: number }>,
  b: { x: number; y: number },
): string {
  const pts = [a, ...vertices, b]
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`
  for (let i = 1; i < pts.length; i++) d += ` L ${pts[i]!.x} ${pts[i]!.y}`
  return d
}

function bezierD(
  src: EdgeEndpoint,
  dst: EdgeEndpoint,
  vertices: Array<{ x: number; y: number }>,
): string {
  if (vertices.length === 0) {
    const dx = dst.point.x - src.point.x
    const dy = dst.point.y - src.point.y
    const dist = Math.max(40, Math.hypot(dx, dy) * 0.5)
    const c1 = offsetAlongNormal(src, dist)
    const c2 = offsetAlongNormal(dst, dist)
    return `M ${src.point.x} ${src.point.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${dst.point.x} ${dst.point.y}`
  }
  // Catmull-Rom → Bézier through all anchor points (src + vertices + dst).
  const pts = [src.point, ...vertices, dst.point]
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = i === 0 ? offsetAlongNormal(src, -40) : pts[i - 1]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = i + 2 < pts.length ? pts[i + 2]! : offsetAlongNormal(dst, -40)
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    d += ` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`
  }
  return d
}

function orthogonalD(
  src: EdgeEndpoint,
  dst: EdgeEndpoint,
  vertices: Array<{ x: number; y: number }>,
): string {
  const GAP = 14
  const s0 = src.point
  const s1 = offsetAlongNormal(src, GAP)
  const d1 = offsetAlongNormal(dst, GAP)
  const d0 = dst.point

  const pts: Array<{ x: number; y: number }> = [s0, s1]

  if (vertices.length === 0) {
    const horizontalFirst = src.side === 'left' || src.side === 'right'
    if (horizontalFirst) pts.push({ x: d1.x, y: s1.y })
    else pts.push({ x: s1.x, y: d1.y })
    pts.push(d1, d0)
  } else {
    // Walk through the user waypoints, inserting right-angle bends.
    let prev = s1
    let horizontalNext = src.side === 'left' || src.side === 'right'
    for (const v of vertices) {
      const corner = horizontalNext ? { x: v.x, y: prev.y } : { x: prev.x, y: v.y }
      pts.push(corner, v)
      horizontalNext = !horizontalNext
      prev = v
    }
    const corner = horizontalNext ? { x: d1.x, y: prev.y } : { x: prev.x, y: d1.y }
    pts.push(corner, d1, d0)
  }

  let d = `M ${pts[0]!.x} ${pts[0]!.y}`
  for (let i = 1; i < pts.length; i++) d += ` L ${pts[i]!.x} ${pts[i]!.y}`
  return d
}

function offsetAlongNormal(ep: EdgeEndpoint, dist: number): { x: number; y: number } {
  const { x, y } = ep.point
  switch (ep.side) {
    case 'top':
      return { x, y: y - dist }
    case 'bottom':
      return { x, y: y + dist }
    case 'left':
      return { x: x - dist, y }
    case 'right':
      return { x: x + dist, y }
  }
}

/** Midpoint on a rectangle's side — the canonical port position. */
export function portPoint(box: Box, side: Side): { x: number; y: number } {
  switch (side) {
    case 'top':
      return { x: box.x + box.width / 2, y: box.y }
    case 'bottom':
      return { x: box.x + box.width / 2, y: box.y + box.height }
    case 'left':
      return { x: box.x, y: box.y + box.height / 2 }
    case 'right':
      return { x: box.x + box.width, y: box.y + box.height / 2 }
  }
}

/** Nearest side of a box to a point — used when the user drops on empty space. */
export function nearestSide(box: Box, p: { x: number; y: number }): Side {
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const dx = p.x - cx
  const dy = p.y - cy
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'bottom' : 'top'
}
