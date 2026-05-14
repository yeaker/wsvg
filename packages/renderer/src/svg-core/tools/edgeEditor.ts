import { SVG_NS } from '../canvas/createCanvas'
import type { CanvasElements } from '../canvas/createCanvas'
import { useSelectionStore } from '../selection/useSelection'
import { getCanvasBBox } from '../dom/bbox'
import { findSelectableAt } from '../dom/svgElement'
import { clientToCanvas } from '../selection/install'
import { parseVertices, serializeVertices, syncEdgesToNodes } from './port'
import { nearestSide, portPoint, type Side } from './routing'
import { watch } from 'vue'

/**
 * Edge vertex + endpoint editor. When exactly one edge
 * (path[data-viso-shape=viso.edge]) is selected we show:
 *   - a filled circle at each endpoint (source / target). Drag it onto a
 *     node to attach the edge to that node's nearest port (the node is
 *     highlighted while dragging); drop it on empty space to detach —
 *     the endpoint keeps its current coordinates but is no longer "sticky"
 *     to any node.
 *   - a blue dot at each user-defined vertex (drag to move, right-click to
 *     remove).
 *   - a smaller "+" dot at the midpoint of every segment that can be clicked
 *     to add a new vertex.
 *
 * Vertices live in `data-viso-vertices="x1,y1 x2,y2 ..."`. Anchored
 * endpoints live in `data-viso-{source,target}` (node id) and free ones in
 * `data-viso-{source,target}-point` (raw coordinate). `syncEdgesToNodes`
 * knows how to feed both into the routing algorithm.
 */

type DraggingVertex = { kind: 'vertex'; edge: SVGPathElement; index: number }
type DraggingEndpoint = {
  kind: 'endpoint'
  edge: SVGPathElement
  end: 'source' | 'target'
}
type Dragging = DraggingVertex | DraggingEndpoint

export function installEdgeEditor(elements: CanvasElements): () => void {
  const { canvas, overlay } = elements
  const selection = useSelectionStore()

  const group = document.createElementNS(SVG_NS, 'g')
  group.setAttribute('class', 'viso-edge-editor')
  overlay.appendChild(group)
  // A secondary layer just for the "snap-target" highlight that appears
  // behind the hovered node while dragging an endpoint.
  let snapHighlight: SVGRectElement | null = null

  let dragging: Dragging | null = null

  function clear() {
    while (group.firstChild) group.removeChild(group.firstChild)
    clearSnap()
  }

  function clearSnap() {
    if (snapHighlight) {
      snapHighlight.remove()
      snapHighlight = null
    }
  }

  function showSnapHighlight(el: SVGGraphicsElement) {
    const box = getCanvasBBox(el, canvas)
    if (!snapHighlight) {
      snapHighlight = document.createElementNS(SVG_NS, 'rect')
      snapHighlight.setAttribute('fill', 'rgba(64,158,255,0.10)')
      snapHighlight.setAttribute('stroke', '#409eff')
      snapHighlight.setAttribute('stroke-width', '2')
      snapHighlight.setAttribute('stroke-dasharray', '4 2')
      snapHighlight.setAttribute('pointer-events', 'none')
      group.insertBefore(snapHighlight, group.firstChild)
    }
    snapHighlight.setAttribute('x', String(box.x - 2))
    snapHighlight.setAttribute('y', String(box.y - 2))
    snapHighlight.setAttribute('width', String(box.width + 4))
    snapHighlight.setAttribute('height', String(box.height + 4))
  }

  /**
   * Compute where each anchor of the edge lives. Anchored endpoints come
   * from the referenced node's port position; free endpoints come from
   * their stored `-point` coordinates or (last ditch) the `d` attribute.
   * Returns an empty array when we can't derive at least two anchors so
   * the caller knows not to draw handles.
   */
  function anchorPoints(edge: SVGPathElement): Array<{ x: number; y: number }> {
    const src = resolveEndpoint(edge, 'source')
    const dst = resolveEndpoint(edge, 'target')
    if (!src || !dst) return []
    const vertices = parseVertices(edge.getAttribute('data-viso-vertices'))
    return [src, ...vertices, dst]
  }

  function resolveEndpoint(
    edge: SVGPathElement,
    end: 'source' | 'target',
  ): { x: number; y: number } | null {
    const idAttr = edge.getAttribute(`data-viso-${end}`)
    const sideAttr = edge.getAttribute(`data-viso-${end}-side`) as Side | null
    if (idAttr) {
      const node = canvas.querySelector(
        `[data-viso-id="${CSS.escape(idAttr)}"]`,
      ) as SVGGraphicsElement | null
      if (node) {
        const side = sideAttr ?? (end === 'source' ? 'right' : 'left')
        return portPoint(getCanvasBBox(node, canvas), side)
      }
    }
    const pointAttr = edge.getAttribute(`data-viso-${end}-point`)
    if (pointAttr) {
      const [xs, ys] = pointAttr.split(',')
      const x = parseFloat(xs ?? '')
      const y = parseFloat(ys ?? '')
      if (Number.isFinite(x) && Number.isFinite(y)) return { x, y }
    }
    // Fallback: first or last coordinate pair in the path.
    const d = edge.getAttribute('d') || ''
    const nums = [...d.matchAll(/(-?[\d.]+)/g)].map((m) => parseFloat(m[1]!))
    if (nums.length < 2) return null
    if (end === 'source') return { x: nums[0]!, y: nums[1]! }
    return { x: nums[nums.length - 2]!, y: nums[nums.length - 1]! }
  }

  function endpointIsAnchored(edge: SVGPathElement, end: 'source' | 'target'): boolean {
    return !!edge.getAttribute(`data-viso-${end}`)
  }

  function render() {
    clear()
    if (selection.count !== 1) return
    const el = selection.single as SVGElement | null
    if (!el || el.getAttribute('data-viso-shape') !== 'viso.edge') return
    const edge = el as SVGPathElement
    const anchors = anchorPoints(edge)
    if (anchors.length < 2) return
    const vertices = parseVertices(edge.getAttribute('data-viso-vertices'))

    // Endpoint handles. Filled green when anchored to a node ("sticky" —
    // port graphic visible inside), hollow green when free ("detached" —
    // just a coordinate).
    const srcPt = anchors[0]!
    const dstPt = anchors[anchors.length - 1]!
    drawEndpoint(srcPt, 'source', endpointIsAnchored(edge, 'source'))
    drawEndpoint(dstPt, 'target', endpointIsAnchored(edge, 'target'))

    // Vertex handles (solid blue, draggable).
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i]!
      const c = document.createElementNS(SVG_NS, 'circle')
      c.setAttribute('cx', String(v.x))
      c.setAttribute('cy', String(v.y))
      c.setAttribute('r', '5')
      c.setAttribute('fill', '#409eff')
      c.setAttribute('stroke', '#ffffff')
      c.setAttribute('stroke-width', '2')
      c.setAttribute('class', 'viso-edge-vertex')
      c.setAttribute('data-vertex-index', String(i))
      c.setAttribute('pointer-events', 'all')
      c.setAttribute('cursor', 'grab')
      group.appendChild(c)
    }

    // Midpoint "+" handles for every pair of consecutive anchors. These let
    // the user split a segment into two by clicking, producing the multi-
    // segment polyline / spline routing the user expected.
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i]!
      const b = anchors[i + 1]!
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const handle = document.createElementNS(SVG_NS, 'g')
      handle.setAttribute('class', 'viso-edge-mid')
      handle.setAttribute('data-insert-index', String(i))
      handle.setAttribute('pointer-events', 'all')
      handle.setAttribute('cursor', 'copy')
      const bg = document.createElementNS(SVG_NS, 'circle')
      bg.setAttribute('cx', String(mid.x))
      bg.setAttribute('cy', String(mid.y))
      bg.setAttribute('r', '7')
      bg.setAttribute('fill', '#ffffff')
      bg.setAttribute('stroke', '#409eff')
      bg.setAttribute('stroke-width', '1.5')
      bg.setAttribute('opacity', '0.85')
      handle.appendChild(bg)
      const h1 = document.createElementNS(SVG_NS, 'line')
      h1.setAttribute('x1', String(mid.x - 3))
      h1.setAttribute('y1', String(mid.y))
      h1.setAttribute('x2', String(mid.x + 3))
      h1.setAttribute('y2', String(mid.y))
      h1.setAttribute('stroke', '#409eff')
      h1.setAttribute('stroke-width', '1.5')
      h1.setAttribute('stroke-linecap', 'round')
      h1.setAttribute('pointer-events', 'none')
      handle.appendChild(h1)
      const h2 = document.createElementNS(SVG_NS, 'line')
      h2.setAttribute('x1', String(mid.x))
      h2.setAttribute('y1', String(mid.y - 3))
      h2.setAttribute('x2', String(mid.x))
      h2.setAttribute('y2', String(mid.y + 3))
      h2.setAttribute('stroke', '#409eff')
      h2.setAttribute('stroke-width', '1.5')
      h2.setAttribute('stroke-linecap', 'round')
      h2.setAttribute('pointer-events', 'none')
      handle.appendChild(h2)
      group.appendChild(handle)
    }
  }

  function drawEndpoint(
    p: { x: number; y: number },
    end: 'source' | 'target',
    anchored: boolean,
  ): void {
    const c = document.createElementNS(SVG_NS, 'circle')
    c.setAttribute('cx', String(p.x))
    c.setAttribute('cy', String(p.y))
    c.setAttribute('r', '6')
    c.setAttribute('fill', anchored ? '#2eb344' : '#ffffff')
    c.setAttribute('stroke', anchored ? '#ffffff' : '#2eb344')
    c.setAttribute('stroke-width', '2')
    c.setAttribute('class', 'viso-edge-endpoint')
    c.setAttribute('data-endpoint', end)
    c.setAttribute('pointer-events', 'all')
    c.setAttribute('cursor', 'grab')
    group.appendChild(c)
  }

  function onPointerDown(e: PointerEvent) {
    const target = e.target as Element
    const endpointEl = target.closest('.viso-edge-endpoint')
    const vertexEl = target.closest('.viso-edge-vertex')
    const midEl = target.closest('.viso-edge-mid')

    const el = selection.single as SVGElement | null
    if (!el || el.getAttribute('data-viso-shape') !== 'viso.edge') return
    const edge = el as SVGPathElement

    if (endpointEl) {
      const end = endpointEl.getAttribute('data-endpoint') as 'source' | 'target'
      dragging = { kind: 'endpoint', edge, end }
      try {
        overlay.setPointerCapture?.(e.pointerId)
      } catch {
        /* ignore */
      }
      e.preventDefault()
      e.stopPropagation()
      return
    }

    if (midEl) {
      const idx = parseInt(midEl.getAttribute('data-insert-index') ?? '0', 10)
      const dot = midEl.querySelector('circle')
      const cx = parseFloat(dot?.getAttribute('cx') ?? '0')
      const cy = parseFloat(dot?.getAttribute('cy') ?? '0')
      const vertices = parseVertices(edge.getAttribute('data-viso-vertices'))
      vertices.splice(idx, 0, { x: cx, y: cy })
      edge.setAttribute('data-viso-vertices', serializeVertices(vertices))
      syncEdgesToNodes(canvas)
      selection.version++
      dragging = { kind: 'vertex', edge, index: idx }
      try {
        overlay.setPointerCapture?.(e.pointerId)
      } catch {
        /* ignore */
      }
      e.preventDefault()
      e.stopPropagation()
      return
    }

    if (vertexEl) {
      const i = parseInt(vertexEl.getAttribute('data-vertex-index') ?? '0', 10)
      if (e.button === 2) {
        // Right-click → delete.
        const vertices = parseVertices(edge.getAttribute('data-viso-vertices'))
        vertices.splice(i, 1)
        edge.setAttribute('data-viso-vertices', serializeVertices(vertices))
        syncEdgesToNodes(canvas)
        selection.version++
        e.preventDefault()
        e.stopPropagation()
        return
      }
      dragging = { kind: 'vertex', edge, index: i }
      try {
        overlay.setPointerCapture?.(e.pointerId)
      } catch {
        /* ignore */
      }
      e.preventDefault()
      e.stopPropagation()
    }
  }

  /** Is this element a valid sticky target for an endpoint drop? */
  function isAttachable(el: SVGGraphicsElement | null): el is SVGGraphicsElement {
    if (!el) return false
    if (el.getAttribute('data-viso-shape') === 'viso.edge') return false
    if (el.tagName === 'text') return false
    return true
  }

  /** Is `el` the edge itself or one of its overlay handles? */
  function isOwnEdge(el: SVGGraphicsElement, edge: SVGPathElement): boolean {
    return el === edge
  }

  function findAttachCandidate(
    clientX: number,
    clientY: number,
    edge: SVGPathElement,
  ): SVGGraphicsElement | null {
    const stack = document.elementsFromPoint(clientX, clientY)
    for (const el of stack) {
      if (!el.closest('.viso-canvas')) continue
      const hit = findSelectableAt(el)
      if (hit && isAttachable(hit) && !isOwnEdge(hit, edge)) return hit
    }
    return null
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging) return
    const p = clientToCanvas(canvas, e.clientX, e.clientY)
    if (dragging.kind === 'vertex') {
      const vertices = parseVertices(dragging.edge.getAttribute('data-viso-vertices'))
      vertices[dragging.index] = p
      dragging.edge.setAttribute('data-viso-vertices', serializeVertices(vertices))
      syncEdgesToNodes(canvas)
      selection.version++
      return
    }
    // Endpoint drag: probe for a node under the pointer and preview the
    // attachment. Regardless, update the stored free-point coordinate so
    // the edge visually follows the cursor while dragging.
    const candidate = findAttachCandidate(e.clientX, e.clientY, dragging.edge)
    if (candidate) {
      showSnapHighlight(candidate)
      const box = getCanvasBBox(candidate, canvas)
      const side = nearestSide(box, p)
      const pt = portPoint(box, side)
      // Pin to the port preview; we commit on pointerup.
      dragging.edge.setAttribute(`data-viso-${dragging.end}-point`, `${pt.x},${pt.y}`)
      dragging.edge.setAttribute(`data-viso-${dragging.end}-side`, side)
    } else {
      clearSnap()
      dragging.edge.setAttribute(`data-viso-${dragging.end}-point`, `${p.x},${p.y}`)
    }
    syncEdgesToNodes(canvas)
    selection.version++
  }

  function onPointerUp(e: PointerEvent) {
    if (!dragging) return
    if (dragging.kind === 'endpoint') {
      const edge = dragging.edge
      const end = dragging.end
      const candidate = findAttachCandidate(e.clientX, e.clientY, edge)
      if (candidate) {
        // Attach: swap the free-point attribute for the id/side pair.
        let id = candidate.getAttribute('data-viso-id')
        if (!id) {
          id = 'n_' + Math.random().toString(36).slice(2, 10)
          candidate.setAttribute('data-viso-id', id)
        }
        const box = getCanvasBBox(candidate, canvas)
        const p = clientToCanvas(canvas, e.clientX, e.clientY)
        const side = nearestSide(box, p)
        edge.setAttribute(`data-viso-${end}`, id)
        edge.setAttribute(`data-viso-${end}-side`, side)
        edge.removeAttribute(`data-viso-${end}-point`)
      } else {
        // Detach: the endpoint becomes free at the current cursor position.
        edge.removeAttribute(`data-viso-${end}`)
        edge.removeAttribute(`data-viso-${end}-side`)
        const p = clientToCanvas(canvas, e.clientX, e.clientY)
        edge.setAttribute(`data-viso-${end}-point`, `${p.x},${p.y}`)
      }
      syncEdgesToNodes(canvas)
      clearSnap()
      selection.version++
    }
    dragging = null
    try {
      overlay.releasePointerCapture?.(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  function onContextMenu(e: MouseEvent) {
    const target = e.target as Element
    if (target.closest('.viso-edge-vertex') || target.closest('.viso-edge-endpoint')) {
      e.preventDefault()
    }
  }

  const stop = watch(() => selection.version, () => render(), { immediate: true })
  overlay.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  overlay.addEventListener('contextmenu', onContextMenu)

  return () => {
    stop()
    overlay.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    overlay.removeEventListener('contextmenu', onContextMenu)
    group.remove()
  }
}
