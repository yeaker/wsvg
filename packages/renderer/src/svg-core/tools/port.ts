import { SVG_NS } from '../canvas/createCanvas'
import type { CanvasElements } from '../canvas/createCanvas'
import { getCanvasBBox } from '../dom/bbox'
import { findSelectableAt, ensureDefaultLayer } from '../dom/svgElement'
import { clientToCanvas } from '../selection/install'
import { useSelectionStore } from '../selection/useSelection'
import {
  buildEdgeD,
  nearestSide,
  portPoint,
  type EdgeStyle,
  type Side,
} from './routing'

/**
 * Hover a node → four small blue circles appear at N/E/S/W of its bounding
 * box. Pressing down on any port starts a connector drag: an SVG `<path>`
 * follows the pointer. On pointerup:
 *   - over a node → snap target end to that node's nearest port, record
 *     `data-viso-target` with the target's viso-id.
 *   - over empty canvas → leave the end at the drop coordinate.
 *
 * Connector stays on the canvas (not the overlay) so it is part of the
 * saved document. `data-viso-edge-style` picks line/orthogonal/bezier.
 */

const SIDES: Side[] = ['top', 'right', 'bottom', 'left']

/** Default style for newly-created connectors. */
export let defaultEdgeStyle: EdgeStyle = 'orthogonal'

export function setDefaultEdgeStyle(style: EdgeStyle): void {
  defaultEdgeStyle = style
}

/** Ensure the node has a stable `data-viso-id` we can reference from edges. */
function oppositeSide(s: Side): Side {
  if (s === 'top') return 'bottom'
  if (s === 'bottom') return 'top'
  if (s === 'left') return 'right'
  return 'left'
}

function nearestSideFromDirection(
  from: { x: number; y: number },
  to: { x: number; y: number },
): Side {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'bottom' : 'top'
}

function ensureId(el: SVGGraphicsElement): string {
  let id = el.getAttribute('data-viso-id')
  if (!id) {
    id = 'n_' + Math.random().toString(36).slice(2, 10)
    el.setAttribute('data-viso-id', id)
  }
  return id
}

function nodeById(canvas: SVGSVGElement, id: string): SVGGraphicsElement | null {
  return canvas.querySelector(
    `[data-viso-id="${CSS.escape(id)}"]`,
  ) as SVGGraphicsElement | null
}

/**
 * Install the port-hover + connector-drag behaviour.
 */
export function installPorts(elements: CanvasElements): () => void {
  const { canvas, overlay, viewport } = elements

  const portGroup = document.createElementNS(SVG_NS, 'g')
  portGroup.setAttribute('class', 'viso-ports')
  overlay.appendChild(portGroup)

  let hoveredNode: SVGGraphicsElement | null = null
  /** While dragging a connector, the highlighted candidate target node. */
  let snapTarget: { el: SVGGraphicsElement; side: Side } | null = null
  let snapHighlight: SVGRectElement | null = null

  function isPortable(el: SVGGraphicsElement | null): boolean {
    if (!el) return false
    // Text nodes don't get connection ports — wsvg's behaviour and our user
    // explicitly asked for it.
    if (el.tagName === 'text') return false
    // Edges themselves can't be connection targets either.
    if (el.getAttribute('data-viso-shape') === 'viso.edge') return false
    return true
  }

  function hideAllPorts() {
    while (portGroup.firstChild) portGroup.removeChild(portGroup.firstChild)
    hoveredNode = null
  }

  function clearSnap() {
    if (snapHighlight) snapHighlight.remove()
    snapHighlight = null
    snapTarget = null
  }

  function showSnapHighlight(el: SVGGraphicsElement) {
    const box = getCanvasBBox(el, canvas)
    if (!snapHighlight) {
      snapHighlight = document.createElementNS(SVG_NS, 'rect')
      snapHighlight.setAttribute('class', 'viso-snap-target')
      snapHighlight.setAttribute('fill', 'rgba(64,158,255,0.08)')
      snapHighlight.setAttribute('stroke', '#409eff')
      snapHighlight.setAttribute('stroke-width', '2')
      snapHighlight.setAttribute('stroke-dasharray', '4 2')
      snapHighlight.setAttribute('pointer-events', 'none')
      portGroup.appendChild(snapHighlight)
    }
    snapHighlight.setAttribute('x', String(box.x - 2))
    snapHighlight.setAttribute('y', String(box.y - 2))
    snapHighlight.setAttribute('width', String(box.width + 4))
    snapHighlight.setAttribute('height', String(box.height + 4))
  }

  function drawPortsFor(el: SVGGraphicsElement) {
    if (hoveredNode === el) return
    hideAllPorts()
    if (!isPortable(el)) return
    hoveredNode = el
    const box = getCanvasBBox(el, canvas)
    for (const side of SIDES) {
      const p = portPoint(box, side)
      const c = document.createElementNS(SVG_NS, 'circle')
      c.setAttribute('cx', String(p.x))
      c.setAttribute('cy', String(p.y))
      c.setAttribute('r', '6')
      c.setAttribute('fill', '#ffffff')
      c.setAttribute('stroke', '#409eff')
      c.setAttribute('stroke-width', '2')
      c.setAttribute('pointer-events', 'all')
      c.setAttribute('cursor', 'crosshair')
      c.setAttribute('class', 'viso-port')
      c.setAttribute('data-port-side', side)
      portGroup.appendChild(c)
    }
  }

  function findSelectableUnder(e: PointerEvent): SVGGraphicsElement | null {
    // `elementsFromPoint` returns every element under the cursor, including
    // both the overlay decorations and the canvas-side graphics we care about.
    // Walk the list top-down to find the first canvas-owned selectable.
    const stack = document.elementsFromPoint(e.clientX, e.clientY)
    for (const el of stack) {
      if (!el.closest('.viso-canvas')) continue
      const hit = findSelectableAt(el)
      if (hit) return hit
    }
    return null
  }

  function onViewportMove(e: PointerEvent) {
    if (draggingPath) return
    // If the pointer sits on an existing port, keep it visible.
    if ((e.target as Element)?.closest?.('.viso-port')) return
    const hit = findSelectableUnder(e)
    if (hit && hit.tagName !== 'path') {
      drawPortsFor(hit)
    } else if (!hit) {
      hideAllPorts()
    }
  }

  function onViewportLeave() {
    if (!draggingPath) hideAllPorts()
  }

  // --- connector drawing state ---
  let draggingPath: SVGPathElement | null = null
  let draggingSource: { el: SVGGraphicsElement; side: Side; point: { x: number; y: number } } | null =
    null

  function onPortPointerDown(e: PointerEvent) {
    const el = (e.target as Element).closest('.viso-port')
    if (!el || !hoveredNode) return
    const side = el.getAttribute('data-port-side') as Side | null
    if (!side) return
    const box = getCanvasBBox(hoveredNode, canvas)
    const pt = portPoint(box, side)
    draggingSource = { el: hoveredNode, side, point: pt }
    const selection = useSelectionStore()
    selection.clear()

    const layer = ensureDefaultLayer(canvas)
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('class', 'viso-edge')
    path.setAttribute('data-viso-shape', 'viso.edge')
    path.setAttribute('data-viso-source', ensureId(hoveredNode))
    path.setAttribute('data-viso-source-side', side)
    path.setAttribute('data-viso-edge-style', defaultEdgeStyle)
    path.setAttribute(
      'd',
      buildEdgeD(
        defaultEdgeStyle,
        { point: pt, side },
        { point: pt, side: oppositeSide(side) },
      ),
    )
    path.setAttribute('fill', 'none')
    // While dragging: dashed accent colour; committed on pointerup.
    path.setAttribute('stroke', '#409eff')
    path.setAttribute('stroke-width', '1.8')
    path.setAttribute('stroke-dasharray', '5 3')
    path.setAttribute('marker-end', 'url(#viso-arrow-end)')
    ensureArrowMarker(canvas)
    layer.appendChild(path)
    draggingPath = path
    // Capture on the viewport so we keep receiving pointermove even outside
    // the little port circle, which is the main source of "connection drop"
    // jitter in the old implementation.
    try {
      viewport.setPointerCapture?.(e.pointerId)
    } catch {
      /* some browsers reject capture on non-pointer targets */
    }
    e.preventDefault()
    e.stopPropagation()
  }

  function onWindowMove(e: PointerEvent) {
    if (!draggingPath || !draggingSource) return
    const cur = clientToCanvas(canvas, e.clientX, e.clientY)
    const style =
      (draggingPath.getAttribute('data-viso-edge-style') as EdgeStyle) ?? 'orthogonal'

    // Probe whether the pointer is over a connectable node.
    const stack = document.elementsFromPoint(e.clientX, e.clientY)
    let candidate: SVGGraphicsElement | null = null
    for (const el of stack) {
      if (!el.closest('.viso-canvas')) continue
      const hit = findSelectableAt(el)
      if (hit && hit !== draggingSource.el && isPortable(hit)) {
        candidate = hit
        break
      }
    }

    if (candidate) {
      const box = getCanvasBBox(candidate, canvas)
      const side = nearestSide(box, cur)
      const tp = portPoint(box, side)
      snapTarget = { el: candidate, side }
      showSnapHighlight(candidate)
      draggingPath.setAttribute(
        'd',
        buildEdgeD(style, draggingSource, { point: tp, side }),
      )
    } else {
      clearSnap()
      const dstSide = oppositeSide(nearestSideFromDirection(draggingSource.point, cur))
      draggingPath.setAttribute(
        'd',
        buildEdgeD(style, draggingSource, { point: cur, side: dstSide }),
      )
    }
  }

  function onWindowUp(e: PointerEvent) {
    if (!draggingPath || !draggingSource) {
      clearSnap()
      return
    }
    const style =
      (draggingPath.getAttribute('data-viso-edge-style') as EdgeStyle) ?? 'orthogonal'

    // Prefer the tracked snap target, then fall back to whatever is under the
    // cursor at pointerup time.
    let committed = false
    if (snapTarget) {
      const box = getCanvasBBox(snapTarget.el, canvas)
      const tp = portPoint(box, snapTarget.side)
      draggingPath.setAttribute(
        'd',
        buildEdgeD(style, draggingSource, { point: tp, side: snapTarget.side }),
      )
      draggingPath.setAttribute('data-viso-target', ensureId(snapTarget.el))
      draggingPath.setAttribute('data-viso-target-side', snapTarget.side)
      committed = true
    } else {
      const el = document.elementFromPoint(e.clientX, e.clientY)
      const hit = findSelectableAt(el)
      if (hit && hit !== draggingSource.el && isPortable(hit)) {
        const hitBox = getCanvasBBox(hit, canvas)
        const cur = clientToCanvas(canvas, e.clientX, e.clientY)
        const side = nearestSide(hitBox, cur)
        const tp = portPoint(hitBox, side)
        draggingPath.setAttribute(
          'd',
          buildEdgeD(style, draggingSource, { point: tp, side }),
        )
        draggingPath.setAttribute('data-viso-target', ensureId(hit))
        draggingPath.setAttribute('data-viso-target-side', side)
        committed = true
      }
    }

    // Commit visual style: solid grey with an arrowhead.
    draggingPath.setAttribute('stroke', '#5a5e66')
    draggingPath.setAttribute('stroke-width', '1.5')
    draggingPath.removeAttribute('stroke-dasharray')

    // If the user just clicked a port without dragging anywhere, the edge
    // has zero length — remove it rather than leave a stub.
    if (!committed) {
      const d = draggingPath.getAttribute('d') || ''
      const m = /M\s*(-?[\d.]+)\s+(-?[\d.]+).*?(-?[\d.]+)\s+(-?[\d.]+)\s*$/.exec(d)
      if (m) {
        const dx = parseFloat(m[3]!) - parseFloat(m[1]!)
        const dy = parseFloat(m[4]!) - parseFloat(m[2]!)
        if (Math.hypot(dx, dy) < 4) {
          draggingPath.remove()
          draggingPath = null
        }
      }
    }

    const selection = useSelectionStore()
    if (draggingPath) selection.replace([draggingPath])
    draggingPath = null
    draggingSource = null
    clearSnap()
    hideAllPorts()
    try {
      viewport.releasePointerCapture?.(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  viewport.addEventListener('pointermove', onViewportMove)
  viewport.addEventListener('pointerleave', onViewportLeave)
  overlay.addEventListener('pointerdown', onPortPointerDown)
  window.addEventListener('pointermove', onWindowMove)
  window.addEventListener('pointerup', onWindowUp)

  return () => {
    viewport.removeEventListener('pointermove', onViewportMove)
    viewport.removeEventListener('pointerleave', onViewportLeave)
    overlay.removeEventListener('pointerdown', onPortPointerDown)
    window.removeEventListener('pointermove', onWindowMove)
    window.removeEventListener('pointerup', onWindowUp)
    portGroup.remove()
  }
}

function ensureArrowMarker(canvas: SVGSVGElement) {
  if (canvas.querySelector('#viso-arrow-end')) return
  const defs =
    canvas.querySelector('defs') ??
    canvas.insertBefore(document.createElementNS(SVG_NS, 'defs'), canvas.firstChild)
  const marker = document.createElementNS(SVG_NS, 'marker')
  marker.setAttribute('id', 'viso-arrow-end')
  marker.setAttribute('viewBox', '0 0 10 10')
  marker.setAttribute('refX', '9')
  marker.setAttribute('refY', '5')
  // `userSpaceOnUse` makes the arrow size independent of the line's
  // stroke-width. Without it, imported edges with scale transforms or
  // very thin strokes draw markers so small they look invisible — which
  // is what the user saw after drag-fit shrank the canvas viewBox.
  marker.setAttribute('markerUnits', 'userSpaceOnUse')
  marker.setAttribute('markerWidth', '12')
  marker.setAttribute('markerHeight', '12')
  marker.setAttribute('orient', 'auto-start-reverse')
  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', 'M 0 0 L 10 5 L 0 10 Z')
  path.setAttribute('fill', '#5a5e66')
  marker.appendChild(path)
  defs.appendChild(marker)
}

/**
 * Update every edge's `d` so its endpoints follow the current position of
 * their source/target nodes. Should be called whenever the selection store
 * version bumps (i.e. nodes moved).
 *
 * Each endpoint can be in one of two states:
 *   - anchored: `data-viso-source` / `data-viso-target` holds a node id and
 *     `-side` chooses which of the node's four ports to dock to. The point
 *     moves with the node.
 *   - free:    no node id (the attribute is absent). The point is stored on
 *     the edge as `data-viso-source-point="x,y"` / `data-viso-target-point`
 *     and stays put when other things move. Useful for loose ends and for
 *     letting the user drag an endpoint off its node.
 */
export function syncEdgesToNodes(canvas: SVGSVGElement): void {
  const edges = canvas.querySelectorAll<SVGPathElement>('path[data-viso-shape="viso.edge"]')
  if (edges.length > 0) {
    // Re-assert the arrow marker definition each time we touch any edge.
    // History undo/redo or document reloads can wipe `<defs>` (it lives in
    // the canvas innerHTML snapshot), and once the marker is gone every
    // edge that references `url(#viso-arrow-end)` renders without an
    // arrowhead.
    ensureArrowMarker(canvas)
  }
  for (const edge of Array.from(edges)) {
    const srcEndpoint = resolveEdgeEndpoint(canvas, edge, 'source')
    const dstEndpoint = resolveEdgeEndpoint(canvas, edge, 'target')
    if (!srcEndpoint || !dstEndpoint) continue
    // If neither side has a known side yet, infer from the direction they
    // face so orthogonal routing still has something to work with.
    if (!srcEndpoint.side) {
      srcEndpoint.side = nearestSideFromDirection(srcEndpoint.point, dstEndpoint.point)
    }
    if (!dstEndpoint.side) {
      dstEndpoint.side = oppositeSide(
        nearestSideFromDirection(srcEndpoint.point, dstEndpoint.point),
      )
    }
    const style = (edge.getAttribute('data-viso-edge-style') as EdgeStyle) ?? 'line'
    const vertices = parseVertices(edge.getAttribute('data-viso-vertices'))
    edge.setAttribute(
      'd',
      buildEdgeD(
        style,
        { point: srcEndpoint.point, side: srcEndpoint.side },
        { point: dstEndpoint.point, side: dstEndpoint.side },
        vertices,
      ),
    )
  }
}

/**
 * Figure out where an edge's source or target should be drawn, honouring
 * both the anchored-to-node case (via `data-viso-{source,target}` id) and
 * the free-endpoint case (via `data-viso-{source,target}-point` stored
 * coordinates). Returns null if neither source of truth has usable info.
 */
function resolveEdgeEndpoint(
  canvas: SVGSVGElement,
  edge: SVGPathElement,
  end: 'source' | 'target',
): { point: { x: number; y: number }; side: Side | null } | null {
  const idAttr = edge.getAttribute(`data-viso-${end}`)
  const sideAttr = edge.getAttribute(`data-viso-${end}-side`) as Side | null
  const pointAttr = edge.getAttribute(`data-viso-${end}-point`)

  if (idAttr) {
    const node = nodeById(canvas, idAttr)
    if (node) {
      const box = getCanvasBBox(node, canvas)
      const side: Side =
        sideAttr ??
        (end === 'source' ? 'right' : 'left')
      return { point: portPoint(box, side), side }
    }
  }

  // Fall back to the stored free-endpoint coordinates.
  if (pointAttr) {
    const [xs, ys] = pointAttr.split(',')
    const x = parseFloat(xs ?? '')
    const y = parseFloat(ys ?? '')
    if (Number.isFinite(x) && Number.isFinite(y)) {
      return { point: { x, y }, side: sideAttr }
    }
  }

  // Last-ditch: read the terminal coordinate out of the path's `d`. This
  // keeps us backwards-compatible with edges that predate the
  // `-{source,target}-point` attribute.
  const d = edge.getAttribute('d') || ''
  const nums = [...d.matchAll(/(-?[\d.]+)/g)].map((m) => parseFloat(m[1]!))
  if (nums.length < 2) return null
  if (end === 'source') {
    return { point: { x: nums[0]!, y: nums[1]! }, side: sideAttr }
  }
  return {
    point: { x: nums[nums.length - 2]!, y: nums[nums.length - 1]! },
    side: sideAttr,
  }
}

/** Parse a "x1,y1 x2,y2 ..." vertex string. */
export function parseVertices(s: string | null): Array<{ x: number; y: number }> {
  if (!s) return []
  const out: Array<{ x: number; y: number }> = []
  for (const pair of s.trim().split(/\s+/)) {
    const [xStr, yStr] = pair.split(',')
    const x = parseFloat(xStr ?? '')
    const y = parseFloat(yStr ?? '')
    if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y })
  }
  return out
}

export function serializeVertices(v: Array<{ x: number; y: number }>): string {
  return v.map((p) => `${p.x},${p.y}`).join(' ')
}
