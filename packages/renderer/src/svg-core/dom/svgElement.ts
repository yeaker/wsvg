import { SVG_NS } from '../canvas/createCanvas'

/**
 * Predicate: is this element an editable graphic node the user can select?
 * We include concrete SVG drawing primitives and groups that represent a
 * composite shape; we exclude structural nodes like <defs>, <metadata>,
 * <style>, and <g> elements that carry `data-viso-page` / `data-viso-layer`
 * (those are containers, not objects).
 */
export function isSelectable(el: Element | null): el is SVGGraphicsElement {
  if (!el) return false
  if (el.namespaceURI !== SVG_NS) return false
  const tag = el.tagName
  if (tag === 'defs' || tag === 'metadata' || tag === 'style' || tag === 'title' || tag === 'desc')
    return false
  if (tag === 'svg') return false
  if (el.hasAttribute('data-viso-page') || el.hasAttribute('data-viso-layer')) return false
  return (
    tag === 'rect' ||
    tag === 'circle' ||
    tag === 'ellipse' ||
    tag === 'line' ||
    tag === 'polyline' ||
    tag === 'polygon' ||
    tag === 'path' ||
    tag === 'text' ||
    tag === 'tspan' ||
    tag === 'image' ||
    tag === 'g' ||
    tag === 'use' ||
    tag === 'foreignObject'
  )
}

/**
 * Walk up from a DOM event target to find the selectable graphic ancestor.
 * Returns null if none in the chain.
 */
export function findSelectableAt(target: EventTarget | null): SVGGraphicsElement | null {
  let node: Element | null = target instanceof Element ? target : null
  while (node && node.namespaceURI === SVG_NS) {
    if (isSelectable(node)) return node as SVGGraphicsElement
    node = node.parentElement
  }
  return null
}

/**
 * All currently-selectable children of a page/layer, shallowly. We use this to
 * iterate rubber-band targets.
 */
export function listSelectableInLayer(layer: Element): SVGGraphicsElement[] {
  const out: SVGGraphicsElement[] = []
  for (const child of Array.from(layer.children)) {
    if (isSelectable(child)) out.push(child as SVGGraphicsElement)
  }
  return out
}

/**
 * Return the page that should receive new content. Honours
 * `data-viso-active-page` on the canvas root (set by PagePanel); falls back
 * to the first visible page, then to the first page, creating one if the
 * document is empty.
 */
export function getActivePage(canvas: SVGSVGElement): SVGGElement {
  const activeId = canvas.getAttribute('data-viso-active-page')
  if (activeId) {
    const hit = canvas.querySelector<SVGGElement>(
      `:scope > g[data-viso-page="${CSS.escape(activeId)}"]`,
    )
    if (hit) return hit
  }
  const visible = Array.from(
    canvas.querySelectorAll<SVGGElement>(':scope > g[data-viso-page]'),
  ).find((g) => g.style.display !== 'none')
  if (visible) return visible
  const any = canvas.querySelector<SVGGElement>(':scope > g[data-viso-page]')
  if (any) return any
  // Empty document — create the canonical page+layer pair.
  const page = document.createElementNS(SVG_NS, 'g') as SVGGElement
  page.setAttribute('data-viso-page', 'p1')
  page.setAttribute('data-viso-page-name', '页 1')
  const layer = document.createElementNS(SVG_NS, 'g') as SVGGElement
  layer.setAttribute('data-viso-layer', 'l1')
  layer.setAttribute('data-viso-layer-name', '图层 1')
  page.appendChild(layer)
  canvas.appendChild(page)
  return page
}

/**
 * Return the layer that should receive new content. Honours
 * `data-viso-active-layer` on the active page; falls back to its last
 * visible layer, then to any layer, creating one if the page is empty.
 */
export function ensureDefaultLayer(canvas: SVGSVGElement): SVGGElement {
  const page = getActivePage(canvas)
  const activeId = page.getAttribute('data-viso-active-layer')
  if (activeId) {
    const hit = page.querySelector<SVGGElement>(
      `:scope > g[data-viso-layer="${CSS.escape(activeId)}"]`,
    )
    if (hit && hit.style.display !== 'none') return hit
  }
  // Prefer the last visible layer (matches the visual stacking order users
  // expect — "on top of everything").
  const layers = Array.from(
    page.querySelectorAll<SVGGElement>(':scope > g[data-viso-layer]'),
  )
  for (let i = layers.length - 1; i >= 0; i--) {
    if (layers[i]!.style.display !== 'none') return layers[i]!
  }
  const any = page.querySelector<SVGGElement>(':scope > g[data-viso-layer]')
  if (any) return any
  const layer = document.createElementNS(SVG_NS, 'g') as SVGGElement
  layer.setAttribute('data-viso-layer', 'l1')
  layer.setAttribute('data-viso-layer-name', '图层 1')
  page.appendChild(layer)
  return layer
}
