import type { CanvasElements } from '../canvas/createCanvas'
import { useSelectionStore } from '../selection/useSelection'
import { withHistory } from '../commands/history'
import { ensureDefaultLayer } from '../dom/svgElement'
import { SVG_NS } from '../canvas/createCanvas'

/**
 * Copy / cut / paste for SVG elements. Clipboard holds serialised XML so we
 * can paste across documents and even across app restarts (we also mirror to
 * the OS clipboard as text).
 *
 * Ids are regenerated on paste to prevent collisions.
 */
const internalClipboard = { xml: '' }

function randomId(): string {
  return 'n_' + Math.random().toString(36).slice(2, 10)
}

function reassignIds(root: Element): void {
  if (root.getAttribute('data-viso-id')) {
    root.setAttribute('data-viso-id', randomId())
  }
  for (const c of Array.from(root.children)) reassignIds(c)
}

function serializeSelection(cells: SVGGraphicsElement[]): string {
  return cells.map((c) => c.outerHTML).join('')
}

export function installClipboard(elements: CanvasElements): () => void {
  const selection = useSelectionStore()
  const { canvas } = elements

  function doCopy() {
    const cells = selection.list()
    if (cells.length === 0) return
    internalClipboard.xml = serializeSelection(cells)
    try {
      navigator.clipboard?.writeText?.(internalClipboard.xml).catch(() => undefined)
    } catch {
      // permissions may be denied in some contexts; internal clipboard is enough.
    }
  }

  function doCut() {
    if (selection.count === 0) return
    doCopy()
    const removed = selection.list()
    withHistory('cut', () => {
      for (const el of removed) el.parentNode?.removeChild(el)
    })
    selection.clear()
  }

  function doPaste() {
    const xml = internalClipboard.xml
    if (!xml) return
    const layer = ensureDefaultLayer(canvas)
    // Wrap in an <svg> so DOMParser accepts it.
    const doc = new DOMParser().parseFromString(
      `<svg xmlns="${SVG_NS}">${xml}</svg>`,
      'image/svg+xml',
    )
    const root = doc.documentElement
    if (root.nodeName !== 'svg') return
    const newCells: SVGGraphicsElement[] = []
    withHistory('paste', () => {
      for (const child of Array.from(root.children)) {
        const cloned = canvas.ownerDocument.importNode(child, true) as SVGGraphicsElement
        reassignIds(cloned)
        // Offset 16px so the paste is visible next to the original.
        offsetClone(cloned, 16, 16)
        layer.appendChild(cloned)
        newCells.push(cloned)
      }
    })
    selection.replace(newCells)
  }

  function onKey(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') return
    if ((e.target as HTMLElement | null)?.isContentEditable) return
    if (!(e.ctrlKey || e.metaKey)) return
    switch (e.key.toLowerCase()) {
      case 'c':
        doCopy()
        e.preventDefault()
        break
      case 'x':
        doCut()
        e.preventDefault()
        break
      case 'v':
        doPaste()
        e.preventDefault()
        break
      case 'd':
        // duplicate = copy + paste inline
        doCopy()
        doPaste()
        e.preventDefault()
        break
    }
  }

  window.addEventListener('keydown', onKey)

  return () => {
    window.removeEventListener('keydown', onKey)
  }
}

function offsetClone(el: SVGGraphicsElement, dx: number, dy: number): void {
  const tag = el.tagName
  if (tag === 'rect' || tag === 'image' || tag === 'use' || tag === 'foreignObject' || tag === 'text' || tag === 'tspan') {
    const x = parseFloat(el.getAttribute('x') || '0')
    const y = parseFloat(el.getAttribute('y') || '0')
    el.setAttribute('x', String(x + dx))
    el.setAttribute('y', String(y + dy))
    return
  }
  if (tag === 'circle' || tag === 'ellipse') {
    const cx = parseFloat(el.getAttribute('cx') || '0')
    const cy = parseFloat(el.getAttribute('cy') || '0')
    el.setAttribute('cx', String(cx + dx))
    el.setAttribute('cy', String(cy + dy))
    return
  }
  const t = el.getAttribute('transform') || ''
  el.setAttribute('transform', `translate(${dx} ${dy}) ${t}`.trim())
}
