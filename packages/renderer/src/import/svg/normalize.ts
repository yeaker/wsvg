import type { INode } from './parse'

export interface ViewBox {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Resolve the viewBox for a root <svg>. Falls back to width/height attrs, then
 * a sane default. Returned rect is used as the normalising frame so imported
 * cells land in meaningful coordinates regardless of the original aspect ratio.
 */
export function resolveViewBox(root: INode): ViewBox {
  const vb = root.attributes?.viewBox
  if (vb) {
    const parts = vb.trim().split(/[,\s]+/).map(Number)
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
      const [x, y, width, height] = parts as [number, number, number, number]
      if (width > 0 && height > 0) return { x, y, width, height }
    }
  }
  const w = parseLengthPx(root.attributes?.width) ?? 800
  const h = parseLengthPx(root.attributes?.height) ?? 600
  return { x: 0, y: 0, width: w, height: h }
}

/**
 * Parse a length expressed with common units into px at 96dpi.
 * We accept px, pt, pc, mm, cm, in, em (assumed 16px), and bare numbers.
 */
export function parseLengthPx(value: string | undefined): number | null {
  if (value === undefined || value === null) return null
  const trimmed = value.trim()
  if (trimmed === '') return null
  const match = trimmed.match(/^(-?\d*\.?\d+)([a-zA-Z%]*)$/)
  if (!match) return null
  const n = Number(match[1])
  if (!Number.isFinite(n)) return null
  const unit = match[2]?.toLowerCase() ?? ''
  switch (unit) {
    case '':
    case 'px':
      return n
    case 'pt':
      return n * (96 / 72)
    case 'pc':
      return n * 16
    case 'mm':
      return n * (96 / 25.4)
    case 'cm':
      return n * (96 / 2.54)
    case 'in':
      return n * 96
    case 'em':
    case 'rem':
      return n * 16
    case '%':
      return null // Only meaningful against a containing viewBox; skip.
    default:
      return null
  }
}
