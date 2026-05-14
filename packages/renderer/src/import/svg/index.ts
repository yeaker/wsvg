import { sanitizeSvg, hardenHrefs } from './sanitize'
import { parseSvg } from './parse'
import { resolveViewBox, type ViewBox } from './normalize'
import { expandUse } from './expandUse'
import { mapToDomain, type ImportResult } from './mapToDomain'
import { SVG_IMPORT_LIMITS } from '@shared/constants'

export interface ImportSvgOptions {
  layerId: string
  origin?: { x: number; y: number }
  maxBytes?: number
  maxElements?: number
}

export interface ImportSvgOutcome extends ImportResult {
  viewBox: ViewBox
  elementCount: number
  truncated: boolean
}

/**
 * End-to-end SVG import:
 *   raw text → sanitize → parse → expand <use> → map to domain nodes.
 * Returns the resulting NodeShape[] plus metadata the UI can surface.
 */
export async function importSvgToNodes(
  raw: string,
  opts: ImportSvgOptions,
): Promise<ImportSvgOutcome> {
  const maxBytes = opts.maxBytes ?? SVG_IMPORT_LIMITS.maxFileSizeBytes
  if (raw.length > maxBytes) {
    throw new Error(
      `SVG 文件过大（${Math.round(raw.length / 1024)}KB > ${Math.round(maxBytes / 1024)}KB）`,
    )
  }
  const safe1 = sanitizeSvg(raw)
  const safe2 = hardenHrefs(safe1)
  const ast = await parseSvg(safe2)
  const expanded = expandUse(ast)
  const viewBox = resolveViewBox(expanded)

  const maxElements = opts.maxElements ?? SVG_IMPORT_LIMITS.maxElementCount
  const elementCount = countElements(expanded)
  const truncated = elementCount > maxElements

  const result = mapToDomain(expanded, viewBox, {
    layerId: opts.layerId,
    origin: opts.origin,
  })

  // When truncated, drop the tail. The UI warns separately.
  const nodes = truncated ? result.nodes.slice(0, maxElements) : result.nodes

  return {
    nodes,
    bounds: result.bounds,
    viewBox,
    elementCount,
    truncated,
  }
}

function countElements(root: import('./parse').INode): number {
  let total = 0
  const stack: import('./parse').INode[] = [root]
  while (stack.length > 0) {
    const n = stack.pop()!
    if (n.type === 'element') total += 1
    for (const c of n.children ?? []) stack.push(c)
  }
  return total
}

export type { ImportResult }
