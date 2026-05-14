import { SVG_NS } from '../canvas/createCanvas'
import type { CanvasElements } from '../canvas/createCanvas'
import { useSelectionStore } from '../selection/useSelection'
import { getCanvasBBox, type Box } from '../dom/bbox'
import { isSelectable } from '../dom/svgElement'
import { watch } from 'vue'

/**
 * Lightweight alignment hints: while the user drags selected elements, we
 * compare their bbox edges and centres against every other element in the
 * same page layer and draw dashed orange guides on the overlay when a pair
 * within a small snap tolerance lines up.
 *
 * This milestone keeps it visual-only — the user sees the guide but the
 * selection is NOT magnetically snapped to the neighbour. Snap-to-line
 * behaviour is an easy follow-up on top of this.
 */

const SNAP_TOLERANCE = 3 // pixels in canvas units

interface LineSpec {
  orientation: 'horizontal' | 'vertical'
  value: number // y for horizontal, x for vertical
  from: number // min of the other axis
  to: number // max of the other axis
}

export function installSnapline(elements: CanvasElements): () => void {
  const selection = useSelectionStore()
  const { canvas, overlay } = elements

  const group = document.createElementNS(SVG_NS, 'g')
  group.setAttribute('class', 'viso-snapline-group')
  overlay.appendChild(group)

  function clear() {
    while (group.firstChild) group.removeChild(group.firstChild)
  }

  function draw(lines: LineSpec[]) {
    clear()
    for (const l of lines) {
      const el = document.createElementNS(SVG_NS, 'line')
      if (l.orientation === 'horizontal') {
        el.setAttribute('x1', String(l.from))
        el.setAttribute('y1', String(l.value))
        el.setAttribute('x2', String(l.to))
        el.setAttribute('y2', String(l.value))
      } else {
        el.setAttribute('x1', String(l.value))
        el.setAttribute('y1', String(l.from))
        el.setAttribute('x2', String(l.value))
        el.setAttribute('y2', String(l.to))
      }
      el.setAttribute('stroke', '#f0a020')
      el.setAttribute('stroke-width', '1')
      el.setAttribute('stroke-dasharray', '4 3')
      el.setAttribute('pointer-events', 'none')
      group.appendChild(el)
    }
  }

  function compute() {
    if (selection.count === 0) return clear()
    // Collect the union bbox of selected elements.
    const sel = selection.list()
    const selBoxes: Box[] = []
    for (const el of sel) {
      try {
        selBoxes.push(getCanvasBBox(el, overlay))
      } catch {
        // ignore broken
      }
    }
    if (selBoxes.length === 0) return clear()
    const selUnion: Box = unionBoxes(selBoxes)

    // Collect bboxes of all other selectable peers.
    const peerBoxes: Box[] = []
    for (const page of Array.from(canvas.querySelectorAll('g[data-viso-page]'))) {
      for (const layer of Array.from(page.querySelectorAll('g[data-viso-layer]'))) {
        for (const child of Array.from(layer.children)) {
          if (child.namespaceURI !== SVG_NS) continue
          if (!isSelectable(child)) continue
          if (sel.includes(child as SVGGraphicsElement)) continue
          try {
            peerBoxes.push(getCanvasBBox(child as SVGGraphicsElement, overlay))
          } catch {
            // ignore
          }
        }
      }
    }
    if (peerBoxes.length === 0) return clear()

    const lines: LineSpec[] = []
    // Candidate Y values on the moving union: top, mid, bottom.
    const selYs = [selUnion.y, selUnion.y + selUnion.height / 2, selUnion.y + selUnion.height]
    // Candidate X values: left, mid, right.
    const selXs = [selUnion.x, selUnion.x + selUnion.width / 2, selUnion.x + selUnion.width]

    for (const peer of peerBoxes) {
      const peerYs = [peer.y, peer.y + peer.height / 2, peer.y + peer.height]
      const peerXs = [peer.x, peer.x + peer.width / 2, peer.x + peer.width]

      for (const sy of selYs) {
        for (const py of peerYs) {
          if (Math.abs(sy - py) <= SNAP_TOLERANCE) {
            const from = Math.min(selUnion.x, peer.x)
            const to = Math.max(selUnion.x + selUnion.width, peer.x + peer.width)
            lines.push({ orientation: 'horizontal', value: py, from, to })
          }
        }
      }
      for (const sx of selXs) {
        for (const px of peerXs) {
          if (Math.abs(sx - px) <= SNAP_TOLERANCE) {
            const from = Math.min(selUnion.y, peer.y)
            const to = Math.max(selUnion.y + selUnion.height, peer.y + peer.height)
            lines.push({ orientation: 'vertical', value: px, from, to })
          }
        }
      }
    }

    draw(lines)
  }

  // Redraw on every selection/version bump (i.e. movement).
  const stop = watch(
    () => selection.version,
    () => {
      // Only show guides while the user is actively dragging. We approximate
      // "dragging" as "the pointer is held down".
      if (pointerDown) compute()
      else clear()
    },
  )

  // Track pointer-down state so guides only appear during drags.
  let pointerDown = false
  function onDown() {
    pointerDown = true
  }
  function onUp() {
    pointerDown = false
    clear()
  }
  window.addEventListener('pointerdown', onDown, true)
  window.addEventListener('pointerup', onUp, true)
  window.addEventListener('pointercancel', onUp, true)

  return () => {
    stop()
    window.removeEventListener('pointerdown', onDown, true)
    window.removeEventListener('pointerup', onUp, true)
    window.removeEventListener('pointercancel', onUp, true)
    group.remove()
  }
}

function unionBoxes(boxes: Box[]): Box {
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
