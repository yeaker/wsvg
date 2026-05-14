export const SVG_NS = 'http://www.w3.org/2000/svg'

export interface CanvasElements {
  /** Outer wrapping element that fills the workspace and gets transformed
   *  by panzoom. All child SVGs share its coordinate space. */
  viewport: HTMLElement
  /** Authoritative SVG document — what the user edits and what gets saved. */
  canvas: SVGSVGElement
  /** Sibling SVG used for transient UI (selection box, handles, ports).
   *  Never serialised to disk. */
  overlay: SVGSVGElement
}

export interface CreateCanvasOptions {
  container: HTMLElement
  /** Default viewBox for fresh documents (e.g. "0 0 1169 826" A4 landscape). */
  defaultViewBox?: string
}

/**
 * Construct the base DOM for a Viso editor:
 *
 *   <div class="viso-viewport">    ← panzoom target
 *     <svg class="viso-canvas">    ← user data
 *     <svg class="viso-overlay">   ← tool decorations
 *   </div>
 *
 * No event handlers are attached here. Selection, dragging, etc. live in
 * dedicated modules that subscribe to pointer events once the canvas is
 * mounted.
 */
export function createCanvas(opts: CreateCanvasOptions): CanvasElements {
  const viewport = document.createElement('div')
  viewport.className = 'viso-viewport'

  const viewBox = opts.defaultViewBox ?? '0 0 1169 826'

  const canvas = document.createElementNS(SVG_NS, 'svg')
  canvas.classList.add('viso-canvas')
  canvas.setAttribute('xmlns', SVG_NS)
  canvas.setAttribute('viewBox', viewBox)
  canvas.setAttribute('width', '100%')
  canvas.setAttribute('height', '100%')
  canvas.setAttribute('data-viso-version', '2')

  // A default page/layer so we always have a place to put new content.
  const page = document.createElementNS(SVG_NS, 'g')
  page.setAttribute('data-viso-page', 'p1')
  page.setAttribute('data-viso-page-name', '页 1')
  const layer = document.createElementNS(SVG_NS, 'g')
  layer.setAttribute('data-viso-layer', 'l1')
  layer.setAttribute('data-viso-layer-name', '图层 1')
  page.appendChild(layer)
  canvas.appendChild(page)

  const overlay = document.createElementNS(SVG_NS, 'svg')
  overlay.classList.add('viso-overlay')
  overlay.setAttribute('xmlns', SVG_NS)
  overlay.setAttribute('viewBox', viewBox)
  overlay.setAttribute('width', '100%')
  overlay.setAttribute('height', '100%')
  overlay.setAttribute('pointer-events', 'none')

  viewport.appendChild(canvas)
  viewport.appendChild(overlay)
  opts.container.appendChild(viewport)

  return { viewport, canvas, overlay }
}

/**
 * Replace the canvas content from an external SVG string. Used for File→Open
 * and Import. When an overlay is provided, its viewBox is kept in sync so
 * tool decorations stay aligned with canvas coordinates.
 *
 * - If the incoming SVG has no `viewBox` but does have width/height, we
 *   synthesise a matching viewBox so panzoom/selection math has something to
 *   work with.
 * - If the imported content has no `data-viso-page` wrapper, we wrap it in a
 *   default page+layer so the rest of the editor (which assumes that
 *   structure) keeps working.
 */
export function loadSvgInto(
  canvas: SVGSVGElement,
  svgText: string,
  overlay?: SVGSVGElement,
): void {
  // Strip a leading XML declaration / BOM; DOMParser accepts it but it makes
  // error messages uglier.
  const cleaned = svgText.replace(/^﻿/, '').trim()
  const parser = new DOMParser()
  const parsed = parser.parseFromString(cleaned, 'image/svg+xml')
  const perr = parsed.querySelector('parsererror')
  if (perr) {
    throw new Error('SVG 解析失败：' + (perr.textContent?.slice(0, 200) ?? '未知错误'))
  }
  const root = parsed.documentElement
  if (!root || root.nodeName.toLowerCase() !== 'svg') {
    throw new Error('文件不是有效的 SVG（根节点不是 <svg>）')
  }

  // Reset canvas: remove old content AND old root attributes so remnants from
  // a previous document don't leak in.
  canvas.innerHTML = ''
  for (const attr of Array.from(canvas.attributes)) {
    if (attr.name === 'class' || attr.name.startsWith('xmlns')) continue
    canvas.removeAttribute(attr.name)
  }
  canvas.setAttribute('xmlns', SVG_NS)

  // Copy attributes from the imported root.
  let hasViewBox = false
  for (const attr of Array.from(root.attributes)) {
    if (attr.name === 'width' || attr.name === 'height') continue
    if (attr.name === 'viewBox') hasViewBox = true
    canvas.setAttribute(attr.name, attr.value)
  }
  // Synthesise viewBox from width/height if missing.
  if (!hasViewBox) {
    const w = parseFloat(root.getAttribute('width') || '1169') || 1169
    const h = parseFloat(root.getAttribute('height') || '826') || 826
    canvas.setAttribute('viewBox', `0 0 ${w} ${h}`)
  }
  canvas.setAttribute('width', '100%')
  canvas.setAttribute('height', '100%')
  canvas.setAttribute('data-viso-version', '2')

  // Check whether the import already uses our page/layer convention. If not,
  // wrap everything in a default page+layer so panels and insertion logic
  // keep finding `g[data-viso-page] > g[data-viso-layer]`.
  const hasPage = Array.from(root.children).some(
    (c) => c.nodeType === 1 && (c as Element).getAttribute?.('data-viso-page') !== null,
  )

  if (hasPage) {
    for (const child of Array.from(root.children)) {
      canvas.appendChild(canvas.ownerDocument.importNode(child, true))
    }
  } else {
    const page = canvas.ownerDocument.createElementNS(SVG_NS, 'g')
    page.setAttribute('data-viso-page', 'p1')
    page.setAttribute('data-viso-page-name', '页 1')
    const layer = canvas.ownerDocument.createElementNS(SVG_NS, 'g')
    layer.setAttribute('data-viso-layer', 'l1')
    layer.setAttribute('data-viso-layer-name', '图层 1')
    page.appendChild(layer)
    for (const child of Array.from(root.children)) {
      layer.appendChild(canvas.ownerDocument.importNode(child, true))
    }
    canvas.appendChild(page)
  }

  if (overlay) syncOverlayToCanvas(canvas, overlay)
}

/**
 * Mirror the canvas' viewBox and width/height to the overlay so its user
 * coordinate system matches. Overlay content (selection handles, ports) is
 * authored against the same coordinates as the canvas, so keeping this in
 * sync is essential.
 */
export function syncOverlayToCanvas(
  canvas: SVGSVGElement,
  overlay: SVGSVGElement,
): void {
  const vb = canvas.getAttribute('viewBox')
  if (vb) overlay.setAttribute('viewBox', vb)
  overlay.setAttribute('width', '100%')
  overlay.setAttribute('height', '100%')
  // preserveAspectRatio must match too; the canvas default is xMidYMid meet.
  const par = canvas.getAttribute('preserveAspectRatio')
  if (par) overlay.setAttribute('preserveAspectRatio', par)
  else overlay.removeAttribute('preserveAspectRatio')
}
