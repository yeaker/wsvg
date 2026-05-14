import type { CanvasElements } from '../canvas/createCanvas'
import { useSelectionStore } from '../selection/useSelection'
import { findSelectableAt } from '../dom/svgElement'
import { clientToCanvas } from '../selection/install'
import { getCanvasBBox, unionBox } from '../dom/bbox'
import { syncOverlayToCanvas } from '../canvas/createCanvas'

/**
 * Translate all currently-selected elements by (dx, dy) in canvas-local
 * coordinates. We mutate the most semantic attributes:
 *   - rect/ellipse/image/use:  x/y or cx/cy
 *   - path/polyline/polygon:   the element transform (translate)
 *   - g/text/everything else:  transform (translate)
 *
 * Edges (`data-viso-shape="viso.edge"`) get special treatment: their `d`
 * is rebuilt by `syncEdgesToNodes` from each endpoint's current port, so
 * applying a transform on top would double-shift them. We only move the
 * pieces the router can't recompute by itself: user-defined waypoints
 * (`data-viso-vertices`) and any *free* endpoint coordinates stored in
 * `data-viso-{source,target}-point`. Endpoints anchored to nodes naturally
 * follow their nodes once those nodes have been translated.
 */
export function translateElements(
  els: SVGGraphicsElement[],
  dx: number,
  dy: number,
): void {
  for (const el of els) {
    if (el.getAttribute('data-viso-shape') === 'viso.edge') {
      translateEdgeBody(el as SVGPathElement, dx, dy)
      continue
    }
    translateOne(el, dx, dy)
  }
}

function translateEdgeBody(edge: SVGPathElement, dx: number, dy: number): void {
  // Vertices: parse "x1,y1 x2,y2 ...", add the delta, write back.
  const vAttr = edge.getAttribute('data-viso-vertices')
  if (vAttr) {
    const moved = vAttr
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const [xs, ys] = pair.split(',')
        const x = parseFloat(xs ?? '')
        const y = parseFloat(ys ?? '')
        if (!Number.isFinite(x) || !Number.isFinite(y)) return pair
        return `${x + dx},${y + dy}`
      })
      .join(' ')
    edge.setAttribute('data-viso-vertices', moved)
  }
  // Free endpoints: shift the stored coordinate. Anchored endpoints have no
  // `-point` attribute and are handled by syncEdgesToNodes via node motion.
  // We also handle the legacy-edge case where neither anchor metadata nor a
  // `-point` attribute exists by promoting the path's current end into a
  // free-endpoint coordinate and shifting it — otherwise syncEdgesToNodes
  // falls back to the unmoved `d` and the edge appears to stay put.
  for (const end of ['source', 'target'] as const) {
    const idAttr = edge.getAttribute(`data-viso-${end}`)
    if (idAttr) continue // anchored — let syncEdgesToNodes follow the node
    const pointAttr = edge.getAttribute(`data-viso-${end}-point`)
    if (pointAttr) {
      const [xs, ys] = pointAttr.split(',')
      const x = parseFloat(xs ?? '')
      const y = parseFloat(ys ?? '')
      if (Number.isFinite(x) && Number.isFinite(y)) {
        edge.setAttribute(`data-viso-${end}-point`, `${x + dx},${y + dy}`)
      }
      continue
    }
    const d = edge.getAttribute('d') || ''
    const nums = [...d.matchAll(/(-?[\d.]+)/g)].map((m) => parseFloat(m[1]!))
    if (nums.length < 2) continue
    const px = end === 'source' ? nums[0]! : nums[nums.length - 2]!
    const py = end === 'source' ? nums[1]! : nums[nums.length - 1]!
    edge.setAttribute(`data-viso-${end}-point`, `${px + dx},${py + dy}`)
  }
}

function translateOne(el: SVGGraphicsElement, dx: number, dy: number): void {
  const tag = el.tagName
  // If the element already carries a non-trivial transform (rotate / scale /
  // matrix), updating its intrinsic geometry attributes shifts it in *local*
  // coordinates, not the canvas coordinates the user is dragging in. That
  // mismatch is why some imported `<line>` connectors stayed put — their
  // parent group was rotated, so x1+=dx moved them along the wrong axis.
  // Falling through to pushTranslate prepends a translate that always lives
  // in the parent's (canvas) coordinate space.
  if (hasNonTranslateTransform(el)) {
    pushTranslate(el, dx, dy)
    return
  }
  if (tag === 'rect' || tag === 'image' || tag === 'use' || tag === 'foreignObject') {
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
  if (tag === 'line') {
    const x1 = parseFloat(el.getAttribute('x1') || '0')
    const y1 = parseFloat(el.getAttribute('y1') || '0')
    const x2 = parseFloat(el.getAttribute('x2') || '0')
    const y2 = parseFloat(el.getAttribute('y2') || '0')
    el.setAttribute('x1', String(x1 + dx))
    el.setAttribute('y1', String(y1 + dy))
    el.setAttribute('x2', String(x2 + dx))
    el.setAttribute('y2', String(y2 + dy))
    return
  }
  if (tag === 'text' || tag === 'tspan') {
    const x = parseFloat(el.getAttribute('x') || '0')
    const y = parseFloat(el.getAttribute('y') || '0')
    el.setAttribute('x', String(x + dx))
    el.setAttribute('y', String(y + dy))
    return
  }
  // Fall back to appending a translate() to the element's transform.
  pushTranslate(el, dx, dy)
}

/** Does the element carry a transform that isn't a pure `translate(...)`? */
function hasNonTranslateTransform(el: SVGGraphicsElement): boolean {
  const t = el.getAttribute('transform')
  if (!t || !t.trim()) return false
  // Strip any number of leading translate(...) segments — those are safe to
  // keep using intrinsic-attribute moves, since translate composes cleanly
  // with x/y / cx,cy / x1,y1 updates.
  const stripped = t.replace(/translate\([^)]*\)\s*/g, '').trim()
  return stripped.length > 0
}

function pushTranslate(el: SVGGraphicsElement, dx: number, dy: number): void {
  const cur = el.getAttribute('transform') || ''
  // Look for a leading translate(x, y) we can fold into.
  const match = cur.match(/^\s*translate\(\s*([-\d.]+)(?:[ ,]\s*([-\d.]+))?\s*\)\s*(.*)$/)
  if (match) {
    const tx = parseFloat(match[1]!) + dx
    const ty = parseFloat(match[2] ?? '0') + dy
    const rest = match[3] ?? ''
    el.setAttribute(
      'transform',
      rest.trim() ? `translate(${tx} ${ty}) ${rest.trim()}` : `translate(${tx} ${ty})`,
    )
    return
  }
  el.setAttribute('transform', `translate(${dx} ${dy}) ${cur}`.trim())
}

/**
 * Install the "click-and-drag to move" behaviour. Must run AFTER
 * installSelection because we rely on the selection store already being up to
 * date when pointerdown fires.
 */
export function installDragger(elements: CanvasElements): () => void {
  const selection = useSelectionStore()
  const { canvas, viewport } = elements

  let dragging = false
  let last: { x: number; y: number } | null = null

  function findSelectableUnder(e: PointerEvent): SVGGraphicsElement | null {
    const stack = document.elementsFromPoint(e.clientX, e.clientY)
    for (const el of stack) {
      if (!el.closest('.viso-canvas')) continue
      const hit = findSelectableAt(el)
      if (hit) return hit
    }
    return null
  }

  /**
   * Walk up from `el` looking for the first ancestor (or `el` itself) that
   * is in the current selection. Click targets and selected elements often
   * disagree: shift+click selects the innermost `<g data-viso-shape>` while
   * rubber-band iterates `layer.children` and selects the outer wrapper
   * `<g data-viso-id>`. Without this fallback, dragging a rubber-band
   * selection silently no-ops because the click element isn't strictly the
   * one in the selection set.
   */
  function selectedAncestor(el: Element | null): SVGGraphicsElement | null {
    let node: Element | null = el
    while (node) {
      if (node instanceof SVGGraphicsElement && selection.has(node)) return node
      node = node.parentElement
    }
    return null
  }

  /**
   * Update the viewport's cursor to reflect what a click here would do:
   *   - hovering a currently-selected shape → "move" (ready to drag)
   *   - hovering any other selectable shape → "pointer" (click to select)
   *   - hovering empty canvas                → "default" (rubber-band drag)
   *
   * Skipped when we're mid-drag, over an overlay handle, or over a port —
   * those have their own cursor set via `cursor=""` attributes.
   */
  function updateHoverCursor(e: PointerEvent) {
    if (dragging) return
    if ((e.target as Element).closest?.('.viso-handle, .viso-port, .viso-edge-vertex, .viso-edge-mid, .viso-edge-endpoint')) {
      return
    }
    const hit = findSelectableUnder(e)
    if (hit && (selection.has(hit) || selectedAncestor(hit))) {
      viewport.style.cursor = 'move'
    } else if (hit) {
      viewport.style.cursor = 'pointer'
    } else {
      viewport.style.cursor = ''
    }
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return
    if ((e.target as Element).closest?.('.viso-handle, .viso-port, .viso-edge-vertex, .viso-edge-mid, .viso-edge-endpoint')) return
    const hit = findSelectableUnder(e)
    if (!hit) return
    // If the literal click target isn't selected, but one of its ancestors
    // is (rubber-band wrapper case), treat the gesture as dragging the
    // whole selection.
    if (!selection.has(hit) && !selectedAncestor(hit)) return

    dragging = true
    last = clientToCanvas(canvas, e.clientX, e.clientY)
    viewport.style.cursor = 'grabbing'
    e.preventDefault()
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging || !last) {
      updateHoverCursor(e)
      return
    }
    const cur = clientToCanvas(canvas, e.clientX, e.clientY)
    const dx = cur.x - last.x
    const dy = cur.y - last.y
    if (dx === 0 && dy === 0) return
    translateElements(selection.list(), dx, dy)
    last = cur
    growCanvasIfNeeded(elements, selection.list())
    selection.version++ // force overlay redraw
  }

  function onPointerUp() {
    if (dragging) {
      // Drag finished: trim the canvas viewBox down to fit all painted
      // content plus a small padding. Combined with the grow-during-drag
      // logic above, this means the canvas always matches its real content
      // — no creeping empty whitespace from past drags.
      fitCanvasToContent(elements)
      // After a viewBox change Chromium sometimes "loses" the rendered
      // arrowhead markers on connectors — the `marker-*` attributes
      // remain on the elements, but the painter doesn't repaint them
      // until a property they care about is poked. Re-setting the
      // attribute forces a refresh and brings the arrows back.
      refreshMarkers(elements.canvas)
    }
    dragging = false
    last = null
    viewport.style.cursor = ''
  }

  function onPointerLeave() {
    if (!dragging) viewport.style.cursor = ''
  }

  viewport.addEventListener('pointerdown', onPointerDown)
  viewport.addEventListener('pointermove', updateHoverCursor)
  viewport.addEventListener('pointerleave', onPointerLeave)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)

  return () => {
    viewport.removeEventListener('pointerdown', onPointerDown)
    viewport.removeEventListener('pointermove', updateHoverCursor)
    viewport.removeEventListener('pointerleave', onPointerLeave)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    viewport.style.cursor = ''
  }
}

/**
 * Grow the canvas' `viewBox` on the fly when the user drags content past
 * the current bounds, so shapes never disappear off-canvas. We expand only
 * (never shrink) — the document's nominal page size stays whatever the
 * user picked — and only in the directions that were actually exceeded.
 *
 * `PADDING` leaves a little breathing room past the furthest selected
 * shape so the user can keep dragging without bumping into the edge every
 * pointermove tick.
 */
const CANVAS_GROW_PADDING = 40

function growCanvasIfNeeded(
  elements: CanvasElements,
  cells: SVGGraphicsElement[],
): void {
  if (cells.length === 0) return
  const { canvas, overlay } = elements
  const boxes = []
  for (const c of cells) {
    try {
      boxes.push(getCanvasBBox(c, canvas))
    } catch {
      /* ignore detached */
    }
  }
  const union = unionBox(boxes)
  if (!union) return

  const vb = canvas.viewBox.baseVal
  let x = vb.x
  let y = vb.y
  let w = vb.width
  let h = vb.height
  let changed = false

  if (union.x < x + 1) {
    const delta = x - union.x + CANVAS_GROW_PADDING
    x -= delta
    w += delta
    changed = true
  }
  if (union.y < y + 1) {
    const delta = y - union.y + CANVAS_GROW_PADDING
    y -= delta
    h += delta
    changed = true
  }
  if (union.x + union.width > x + w - 1) {
    const delta = union.x + union.width - (x + w) + CANVAS_GROW_PADDING
    w += delta
    changed = true
  }
  if (union.y + union.height > y + h - 1) {
    const delta = union.y + union.height - (y + h) + CANVAS_GROW_PADDING
    h += delta
    changed = true
  }

  if (changed) {
    canvas.setAttribute('viewBox', `${x} ${y} ${w} ${h}`)
    // Overlay shares its coordinate system with the canvas; keep them in
    // lockstep so selection handles / ports don't drift away from the
    // shapes they decorate.
    syncOverlayToCanvas(canvas, overlay)
  }
}

/**
 * After a drag finishes, shrink the canvas viewBox so it tightly wraps
 * everything currently painted (plus a small padding). Counterpart to
 * `growCanvasIfNeeded`: the canvas grows live during the gesture for
 * comfortable interaction, then snaps back to fit on release so the user
 * doesn't accumulate empty whitespace from past drags.
 *
 * Never shrinks below a reasonable minimum so a brand new / empty document
 * doesn't collapse to a 0×0 viewBox.
 */
const CANVAS_MIN_SIZE = 800

function fitCanvasToContent(elements: CanvasElements): void {
  const { canvas, overlay } = elements
  // Iterate selectable graphics across every layer; getBBox on the canvas
  // root would include things like defs/markers/overlay artefacts.
  const candidates = canvas.querySelectorAll<SVGGraphicsElement>(
    'g[data-viso-layer] > *',
  )
  if (candidates.length === 0) return
  const boxes = []
  for (const c of Array.from(candidates)) {
    if (c.namespaceURI !== 'http://www.w3.org/2000/svg') continue
    try {
      boxes.push(getCanvasBBox(c, canvas))
    } catch {
      /* ignore */
    }
  }
  const union = unionBox(boxes)
  if (!union) return

  const padding = CANVAS_GROW_PADDING
  let x = union.x - padding
  let y = union.y - padding
  let w = union.width + padding * 2
  let h = union.height + padding * 2

  // Keep a reasonable floor so an almost-empty document doesn't end up
  // with a tiny postcard-sized canvas.
  if (w < CANVAS_MIN_SIZE) {
    const cx = x + w / 2
    x = cx - CANVAS_MIN_SIZE / 2
    w = CANVAS_MIN_SIZE
  }
  if (h < CANVAS_MIN_SIZE) {
    const cy = y + h / 2
    y = cy - CANVAS_MIN_SIZE / 2
    h = CANVAS_MIN_SIZE
  }

  const vb = canvas.viewBox.baseVal
  if (vb.x === x && vb.y === y && vb.width === w && vb.height === h) return
  canvas.setAttribute('viewBox', `${x} ${y} ${w} ${h}`)
  syncOverlayToCanvas(canvas, overlay)
}

/**
 * Force every `marker-*` attribute on the canvas to be re-applied. Fixes a
 * Chromium / Blink quirk where arrowhead markers disappear after the host
 * SVG's `viewBox` changes: the `marker-end="url(#foo)"` attribute is still
 * on the element, the `<marker>` definition still lives in `<defs>`, but
 * the painter no longer draws the glyph. Removing-then-re-setting the
 * attribute (or forcing any attribute write on the element) makes Blink
 * re-resolve the reference.
 */
function refreshMarkers(canvas: SVGSVGElement): void {
  const withMarkers = canvas.querySelectorAll<SVGElement>(
    '[marker-end], [marker-start], [marker-mid]',
  )
  for (const el of Array.from(withMarkers)) {
    for (const attr of ['marker-end', 'marker-start', 'marker-mid'] as const) {
      const v = el.getAttribute(attr)
      if (v) {
        el.removeAttribute(attr)
        // Re-add in a microtask so the layout engine sees the "no marker"
        // state between ticks and re-resolves the reference on the next.
        queueMicrotask(() => el.setAttribute(attr, v))
      }
    }
  }
}
