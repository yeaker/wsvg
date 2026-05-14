import { SVG_NS } from '../canvas/createCanvas'
import { getCanvasBBox, unionBox, type Box } from '../dom/bbox'
import { useSelectionStore } from './useSelection'
import type { CanvasElements } from '../canvas/createCanvas'
import { watch } from 'vue'

/**
 * Names of the 8 resize handles arranged around the bbox. We also emit a
 * rotation handle (`rot`) positioned above the top edge.
 */
export type HandleName = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rot'

const OFFSETS: Record<HandleName, (b: Box) => { x: number; y: number }> = {
  nw: (b) => ({ x: b.x, y: b.y }),
  n: (b) => ({ x: b.x + b.width / 2, y: b.y }),
  ne: (b) => ({ x: b.x + b.width, y: b.y }),
  e: (b) => ({ x: b.x + b.width, y: b.y + b.height / 2 }),
  se: (b) => ({ x: b.x + b.width, y: b.y + b.height }),
  s: (b) => ({ x: b.x + b.width / 2, y: b.y + b.height }),
  sw: (b) => ({ x: b.x, y: b.y + b.height }),
  w: (b) => ({ x: b.x, y: b.y + b.height / 2 }),
  rot: (b) => ({ x: b.x + b.width / 2, y: b.y - 32 }),
}

/**
 * Keep an "overlay group" in sync with the selection:
 *  - A dashed outline rect around the combined bbox
 *  - 8 blue resize handles + 1 rotation handle
 * All decorations live on the sibling overlay SVG so they never get written
 * to disk.
 */
export function installSelectionOverlay(elements: CanvasElements): () => void {
  const selection = useSelectionStore()
  const { overlay } = elements

  const group = document.createElementNS(SVG_NS, 'g')
  group.setAttribute('class', 'viso-selection-overlay')
  overlay.appendChild(group)

  function clear() {
    while (group.firstChild) group.removeChild(group.firstChild)
  }

  function render() {
    clear()
    const cells = selection.list()
    if (cells.length === 0) return
    // Single-edge selection: skip the bbox outline and the resize/rotate
    // handles. Edges are manipulated by their endpoint and vertex handles
    // (drawn by the edge editor), so the rectangular hull would just be
    // visual noise and the rotate handle doesn't have a sensible meaning.
    if (cells.length === 1) {
      const only = cells[0]!
      if (only.getAttribute('data-viso-shape') === 'viso.edge') return
    }
    const boxes: Box[] = []
    for (const c of cells) {
      try {
        boxes.push(getCanvasBBox(c, overlay))
      } catch {
        // ignore broken elements
      }
    }
    const bbox = unionBox(boxes)
    if (!bbox) return

    // Outline.
    const outline = document.createElementNS(SVG_NS, 'rect')
    outline.setAttribute('x', String(bbox.x))
    outline.setAttribute('y', String(bbox.y))
    outline.setAttribute('width', String(bbox.width))
    outline.setAttribute('height', String(bbox.height))
    outline.setAttribute('fill', 'none')
    outline.setAttribute('stroke', '#409eff')
    outline.setAttribute('stroke-width', '1')
    outline.setAttribute('stroke-dasharray', '4 2')
    outline.setAttribute('pointer-events', 'none')
    outline.setAttribute('class', 'viso-selection-outline')
    group.appendChild(outline)

    // Handles.
    for (const name of Object.keys(OFFSETS) as HandleName[]) {
      const p = OFFSETS[name](bbox)
      if (name === 'rot') {
        // Rotation handle: a white pill with a green circular-arrow glyph
        // and a tether line back to the selection outline so it's obvious
        // which handle rotates the shape. Rendered as a plain "⟳" character
        // inside the circle — trying to hand-draw a curved arrow with an
        // SVG <path> + a separate triangle produced a tiny direction mismatch
        // between the arc and the arrow tip, which the user (correctly)
        // read as two overlapping icons. The Unicode glyph renders as a
        // single shape and matches the reference design without the
        // geometry acrobatics.
        const handle = document.createElementNS(SVG_NS, 'g')
        handle.setAttribute('class', 'viso-handle viso-handle-rot')
        handle.setAttribute('data-handle', name)
        handle.setAttribute('cursor', 'grab')
        handle.setAttribute('pointer-events', 'all')
        const tether = document.createElementNS(SVG_NS, 'line')
        tether.setAttribute('x1', String(p.x))
        tether.setAttribute('y1', String(bbox.y))
        tether.setAttribute('x2', String(p.x))
        tether.setAttribute('y2', String(p.y + 11))
        tether.setAttribute('stroke', '#73d13d')
        tether.setAttribute('stroke-width', '1')
        tether.setAttribute('pointer-events', 'none')
        handle.appendChild(tether)
        const bg = document.createElementNS(SVG_NS, 'circle')
        bg.setAttribute('cx', String(p.x))
        bg.setAttribute('cy', String(p.y))
        bg.setAttribute('r', '11')
        bg.setAttribute('fill', '#ffffff')
        bg.setAttribute('stroke', '#73d13d')
        bg.setAttribute('stroke-width', '1.5')
        handle.appendChild(bg)
        const glyph = document.createElementNS(SVG_NS, 'text')
        glyph.setAttribute('x', String(p.x))
        glyph.setAttribute('y', String(p.y + 5))
        glyph.setAttribute('text-anchor', 'middle')
        glyph.setAttribute('font-size', '15')
        glyph.setAttribute('font-weight', '700')
        glyph.setAttribute('fill', '#3aa552')
        glyph.setAttribute('pointer-events', 'none')
        glyph.setAttribute(
          'font-family',
          '"Segoe UI Symbol", "Apple Symbols", "Noto Sans Symbols 2", sans-serif',
        )
        glyph.textContent = '⟳'
        handle.appendChild(glyph)
        group.appendChild(handle)
        continue
      }
      const handle = document.createElementNS(SVG_NS, 'rect')
      const size = 8
      handle.setAttribute('x', String(p.x - size / 2))
      handle.setAttribute('y', String(p.y - size / 2))
      handle.setAttribute('width', String(size))
      handle.setAttribute('height', String(size))
      handle.setAttribute('fill', '#409eff')
      handle.setAttribute('stroke', '#ffffff')
      handle.setAttribute('stroke-width', '1.5')
      handle.setAttribute('pointer-events', 'all')
      handle.setAttribute('class', `viso-handle viso-handle-${name}`)
      handle.setAttribute('data-handle', name)
      handle.setAttribute('cursor', cursorFor(name))
      group.appendChild(handle)
    }
  }

  const stop = watch(
    () => selection.version,
    () => render(),
    { immediate: true },
  )

  return () => {
    stop()
    group.remove()
  }
}

function cursorFor(name: HandleName): string {
  switch (name) {
    case 'nw':
    case 'se':
      return 'nwse-resize'
    case 'ne':
    case 'sw':
      return 'nesw-resize'
    case 'n':
    case 's':
      return 'ns-resize'
    case 'e':
    case 'w':
      return 'ew-resize'
    case 'rot':
      return 'crosshair'
  }
}
