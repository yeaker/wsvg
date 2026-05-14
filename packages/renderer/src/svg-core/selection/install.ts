import { SVG_NS } from '../canvas/createCanvas'
import { findSelectableAt, isSelectable } from '../dom/svgElement'
import { boxContains, boxesIntersect, getCanvasBBox, type Box } from '../dom/bbox'
import { useSelectionStore } from './useSelection'
import { useToolStore } from '@/stores/useToolStore'
import type { CanvasElements } from '../canvas/createCanvas'

/**
 * Translate a pointer event's client coordinates into canvas-local (user)
 * coordinates. Needed whenever we draw on the overlay or test hit against
 * bboxes in canvas units.
 */
function clientToCanvas(
  canvas: SVGSVGElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const pt = canvas.createSVGPoint()
  pt.x = clientX
  pt.y = clientY
  const ctm = canvas.getScreenCTM()
  if (!ctm) return { x: clientX, y: clientY }
  const inv = ctm.inverse()
  const loc = pt.matrixTransform(inv)
  return { x: loc.x, y: loc.y }
}

/**
 * Attach pointerdown selection behaviour:
 *   - click on a graphic   → select (with Shift: toggle)
 *   - click on empty area  → start rubberband
 *   - rubberband sweep     → intersection test, replace selection on mouseup
 *
 * Returns a disposer that removes the listeners.
 */
export function installSelection(elements: CanvasElements): () => void {
  const selection = useSelectionStore()
  const tool = useToolStore()
  const { canvas, overlay, viewport } = elements

  let rubberband: SVGRectElement | null = null
  let rubberStart: { x: number; y: number } | null = null
  /** Selection set captured the moment a shift+rubber-band gesture begins.
   *  We start each move with this baseline so the rubber-band keeps adding
   *  to (and only to) the user's pre-existing selection while they drag. */
  let baseSelection: SVGGraphicsElement[] | null = null

  function applyRubberStyle(mode: 'contain' | 'intersect') {
    if (!rubberband) return
    if (mode === 'contain') {
      // Solid blue outline = "fully enclose" (window selection).
      rubberband.setAttribute('fill', 'rgba(64,158,255,0.10)')
      rubberband.setAttribute('stroke', '#409eff')
      rubberband.setAttribute('stroke-dasharray', '0')
    } else {
      // Dashed green = "intersect" (crossing selection).
      rubberband.setAttribute('fill', 'rgba(115,209,61,0.10)')
      rubberband.setAttribute('stroke', '#73d13d')
      rubberband.setAttribute('stroke-dasharray', '4 2')
    }
  }

  function findSelectableUnder(e: PointerEvent): SVGGraphicsElement | null {
    const stack = document.elementsFromPoint(e.clientX, e.clientY)
    for (const el of stack) {
      if (!el.closest('.viso-canvas')) continue
      const hit = findSelectableAt(el)
      if (hit) return hit
    }
    return null
  }

  /** True if `el` or any of its ancestors is currently selected. */
  function ancestorInSelection(el: Element | null): boolean {
    let node: Element | null = el
    while (node) {
      if (node instanceof SVGGraphicsElement && selection.has(node)) return true
      node = node.parentElement
    }
    return false
  }

  /**
   * Decide whether `node` should be treated as a single "shape" by the
   * rubber-band selector. Imported SVGs often nest several real shapes
   * inside a structural `<g>` that exists only to share a transform; if we
   * picked that wrapper as the unit, the rubber-band would always select
   * "all" or "none". We prefer:
   *   - any `<g>` tagged with our own `data-viso-shape` / `data-viso-id`
   *     attributes (deliberate shape boundaries authored by the editor or
   *     imported with that hint).
   *   - any leaf primitive (rect/circle/ellipse/line/polyline/polygon/path/
   *     text/image/use). These are always individual shapes.
   *   - a `<g>` whose direct children are all leaf primitives — that's the
   *     classic "shape group" pattern (e.g. a rectangle + its label text).
   *
   * For everything else (nested structural `<g>`s) we return false so the
   * caller descends deeper.
   */
  function isSelectableForRubberband(node: Element): boolean {
    if (!isSelectable(node)) return false
    if (
      node.hasAttribute('data-viso-shape') ||
      node.hasAttribute('data-viso-id')
    ) {
      return true
    }
    if (node.tagName !== 'g') return true
    // A <g>: only treat as a shape if every child is a leaf primitive.
    let hasChildren = false
    for (const child of Array.from(node.children)) {
      if (child.namespaceURI !== SVG_NS) continue
      hasChildren = true
      if (!isLeafPrimitive(child)) return false
    }
    return hasChildren
  }

  function isLeafPrimitive(el: Element): boolean {
    return (
      el.tagName === 'rect' ||
      el.tagName === 'circle' ||
      el.tagName === 'ellipse' ||
      el.tagName === 'line' ||
      el.tagName === 'polyline' ||
      el.tagName === 'polygon' ||
      el.tagName === 'path' ||
      el.tagName === 'text' ||
      el.tagName === 'tspan' ||
      el.tagName === 'image' ||
      el.tagName === 'use'
    )
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return
    // Ignore if an overlay handle or port captured the pointer first.
    const overlayToy = (e.target as Element).closest(
      '.viso-handle, .viso-port',
    )
    if (overlayToy) return

    const hit = findSelectableUnder(e)
    if (hit) {
      if (e.shiftKey) {
        selection.toggle(hit)
      } else if (!selection.has(hit) && !ancestorInSelection(hit)) {
        // Don't collapse a multi-selection just because the click landed on
        // a child of one of the selected wrappers. `findSelectableAt`
        // returns the innermost shape group, but rubber-band selection
        // operates on the outermost wrapper, so the literal hit and the
        // selected element often disagree. Treat "clicking inside an
        // already-selected element" as a no-op so the dragger can pick the
        // gesture up and move the whole set.
        selection.replace([hit])
      }
      // Prevent the browser from starting a native drag-and-drop on the
      // SVG element — that intercepts pointermove and shows a 🚫 cursor,
      // which is what was breaking rubber-band selection on the canvas.
      e.preventDefault()
      return
    }

    // Empty space → start rubberband.
    // With Shift held, keep the existing selection as a baseline so the
    // rubber-band's hits get *added* to it (continuous selection). Without
    // Shift, clear first so the gesture defines a fresh selection.
    if (e.shiftKey) {
      baseSelection = selection.list()
    } else {
      baseSelection = null
      selection.clear()
    }
    rubberStart = clientToCanvas(canvas, e.clientX, e.clientY)
    rubberband = document.createElementNS(SVG_NS, 'rect')
    rubberband.setAttribute('class', 'viso-rubberband')
    rubberband.setAttribute('x', String(rubberStart.x))
    rubberband.setAttribute('y', String(rubberStart.y))
    rubberband.setAttribute('width', '0')
    rubberband.setAttribute('height', '0')
    rubberband.setAttribute('stroke-width', '1')
    rubberband.setAttribute('pointer-events', 'none')
    applyRubberStyle(tool.selectionMode)
    overlay.appendChild(rubberband)
    // pointer-capture isn't needed: pointermove/pointerup are bound on
    // `window`, which sees the events regardless of which element the
    // browser routes them to. Trying to capture on the click target was
    // sometimes failing silently and breaking the rubber-band.
    e.preventDefault()
  }

  /** Keep native HTML5 drag-and-drop from starting on canvas content —
   *  pressing and moving on an <svg> element otherwise triggers the
   *  browser's image/text drag, which hijacks the pointer stream and
   *  shows a "no-drop" cursor over the page. */
  function onDragStart(e: DragEvent) {
    e.preventDefault()
  }

  function onPointerMove(e: PointerEvent) {
    if (!rubberband || !rubberStart) return
    const cur = clientToCanvas(canvas, e.clientX, e.clientY)
    const x = Math.min(rubberStart.x, cur.x)
    const y = Math.min(rubberStart.y, cur.y)
    const w = Math.abs(cur.x - rubberStart.x)
    const h = Math.abs(cur.y - rubberStart.y)
    rubberband.setAttribute('x', String(x))
    rubberband.setAttribute('y', String(y))
    rubberband.setAttribute('width', String(w))
    rubberband.setAttribute('height', String(h))
    // Re-read the toolbar setting on every move so the rubberband colour
    // tracks any toggle the user makes mid-drag (rare but useful).
    applyRubberStyle(tool.selectionMode)
  }

  function onPointerUp() {
    if (rubberband && rubberStart) {
      const rb: Box = {
        x: parseFloat(rubberband.getAttribute('x') || '0'),
        y: parseFloat(rubberband.getAttribute('y') || '0'),
        width: parseFloat(rubberband.getAttribute('width') || '0'),
        height: parseFloat(rubberband.getAttribute('height') || '0'),
      }
      rubberband.remove()
      rubberband = null
      rubberStart = null

      if (rb.width > 2 && rb.height > 2) {
        const mode = tool.selectionMode
        // Walk every selectable in the document. Imported SVGs frequently
        // wrap multiple shapes inside a structural `<g>` that's the only
        // direct child of our layer; iterating just `layer.children` would
        // collapse the whole import down to one giant pseudo-element.
        // Instead we visit every node and pick those that look like real
        // graphics — stopping our descent at any node that is itself
        // already a selectable so we don't double-count nested shapes.
        const hits: SVGGraphicsElement[] = []
        const layers = canvas.querySelectorAll('g[data-viso-layer]')
        const visit = (node: Element) => {
          if (node.namespaceURI !== SVG_NS) return
          if (isSelectableForRubberband(node)) {
            try {
              const box = getCanvasBBox(node as SVGGraphicsElement, canvas)
              const hit =
                mode === 'contain'
                  ? boxContains(rb, box)
                  : boxesIntersect(box, rb)
              if (hit) hits.push(node as SVGGraphicsElement)
            } catch {
              // some elements throw from getBBox if detached.
            }
            return
          }
          for (const child of Array.from(node.children)) visit(child)
        }
        for (const layer of Array.from(layers)) {
          for (const child of Array.from(layer.children)) visit(child)
        }
        // Shift+drag adds to the previous selection (and de-duplicates).
        if (baseSelection && baseSelection.length > 0) {
          const merged = new Set<SVGGraphicsElement>(baseSelection)
          for (const h of hits) merged.add(h)
          selection.replace([...merged])
        } else {
          selection.replace(hits)
        }
      }
      baseSelection = null
    }
  }

  viewport.addEventListener('pointerdown', onPointerDown)
  viewport.addEventListener('dragstart', onDragStart)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)

  return () => {
    viewport.removeEventListener('pointerdown', onPointerDown)
    viewport.removeEventListener('dragstart', onDragStart)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    if (rubberband) rubberband.remove()
  }
}

export { clientToCanvas }
