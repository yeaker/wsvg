import { SVG_NS } from '../canvas/createCanvas'

/**
 * Serialise the canvas SVG into a string suitable for saving to disk.
 * The overlay is not included — it lives in a separate SVG element.
 * Any transient markers (class 'viso-handle', 'viso-selected-outline')
 * are stripped defensively in case someone accidentally added them to the
 * canvas instead of the overlay.
 */
export function serializeCanvas(canvas: SVGSVGElement): string {
  const cloned = canvas.cloneNode(true) as SVGSVGElement
  // Defensive cleanup: drop tool-only classes that must never land on disk.
  const transientSelectors = [
    '.viso-handle',
    '.viso-selected-outline',
    '.viso-port',
    '.viso-port-host',
  ]
  for (const sel of transientSelectors) {
    cloned.querySelectorAll(sel).forEach((n) => n.remove())
  }
  // Also strip user-selected runtime CSS class if any propagated.
  cloned.querySelectorAll('.viso-selected').forEach((n) => {
    n.classList.remove('viso-selected')
    if (!n.getAttribute('class')) n.removeAttribute('class')
  })

  const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n'
  return xmlHeader + cloned.outerHTML
}

/**
 * Produce a fresh, empty canvas with a default page + layer. Useful for
 * File → New.
 */
export function emptyCanvasString(viewBox = '0 0 1169 826', title = '未命名文档'): string {
  const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n'
  return (
    xmlHeader +
    `<svg xmlns="${SVG_NS}" viewBox="${viewBox}" width="100%" height="100%"` +
    ` data-viso-version="2" data-viso-title="${escapeAttr(title)}">\n` +
    `  <g data-viso-page="p1" data-viso-page-name="页 1">\n` +
    `    <g data-viso-layer="l1" data-viso-layer-name="图层 1"></g>\n` +
    `  </g>\n` +
    `</svg>\n`
  )
}

function escapeAttr(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
}
