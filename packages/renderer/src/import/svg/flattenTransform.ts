import {
  compose,
  identity,
  translate,
  scale as mkScale,
  rotate as mkRotate,
  fromDefinition,
  fromTransformAttribute,
  applyToPoint,
  type Matrix,
} from 'transformation-matrix'

/**
 * Parse a single SVG transform="..." string into a combined matrix.
 * We need the two-step `fromTransformAttribute` → `fromDefinition` dance; the
 * lower-level `fromDefinition` alone only accepts structured descriptors.
 */
export function parseTransform(str: string | undefined): Matrix {
  if (!str || !str.trim()) return identity()
  try {
    const descriptors = fromTransformAttribute(str)
    const matrices = fromDefinition(descriptors)
    if (matrices.length === 0) return identity()
    return compose(...matrices)
  } catch {
    return identity()
  }
}

/**
 * Compose child transforms on top of a running parent matrix.
 */
export function composeMatrix(parent: Matrix, childTransform?: string): Matrix {
  const m = parseTransform(childTransform)
  return compose(parent, m)
}

/** Convenience re-exports so callers stay in one module. */
export { identity, translate, mkScale, mkRotate, compose, applyToPoint }
export type { Matrix }

/**
 * Derive a rough position + scale from a 2D matrix — good enough for a first
 * pass at assigning x/y/width/height/angle to a node. Skew is dropped.
 */
export function decompose(
  m: Matrix,
): { tx: number; ty: number; sx: number; sy: number; angleDeg: number } {
  const tx = m.e
  const ty = m.f
  const sx = Math.hypot(m.a, m.b) || 1
  const sy = Math.hypot(m.c, m.d) || 1
  const angleRad = Math.atan2(m.b, m.a)
  return { tx, ty, sx, sy, angleDeg: (angleRad * 180) / Math.PI }
}
