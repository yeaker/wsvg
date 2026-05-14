import type { CanvasElements } from '../canvas/createCanvas'
import { useSelectionStore } from '../selection/useSelection'
import type { HandleName } from '../selection/overlay'
import { getCanvasBBox, unionBox, type Box } from '../dom/bbox'
import { clientToCanvas } from '../selection/install'

interface DragState {
  handle: HandleName
  startBox: Box
  startPointer: { x: number; y: number }
  targets: {
    el: SVGGraphicsElement
    box: Box
    /** transform attribute value at gesture start; restored before re-applying delta. */
    startTransform: string
  }[]
}

/**
 * Smallest dimension a resize gesture is allowed to produce. Stops shapes
 * from collapsing into invisible slivers when the pointer crosses past the
 * opposite edge.
 */
const MIN_RESIZE_PX = 4

/**
 * Resize + rotate interaction. Transformations are expressed as a scaled
 * bounding box: we compute sx/sy/tx/ty from the pointer delta, then apply to
 * each selected element. Child primitives are transformed by updating their
 * intrinsic attributes (x/y/w/h, cx/cy/r/rx/ry); groups/paths/text get a
 * prepended `translate(tx,ty) scale(sx,sy)` transform.
 *
 * Modifier keys:
 *   - Shift  → constrain corner drags to the original aspect ratio
 *   - Alt    → resize from the centre (opposite edge stays put), so dragging
 *              the right edge stretches the shape symmetrically left+right
 *
 * Rotation (handle === 'rot') is applied as a global rotate around the bbox
 * centre, prepended to the element's transform-at-gesture-start. We restore
 * the start transform every move tick so the rotation does not compound.
 */
export function installTransform(elements: CanvasElements): () => void {
  const selection = useSelectionStore()
  const { canvas, overlay } = elements

  let drag: DragState | null = null

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return
    const handleEl = (e.target as Element).closest('.viso-handle') as
      | SVGElement
      | null
    if (!handleEl) return
    const handle = handleEl.getAttribute('data-handle') as HandleName | null
    if (!handle) return
    const sel = selection.list()
    if (sel.length === 0) return
    const targets = sel.map((el) => ({
      el,
      box: getCanvasBBox(el, canvas),
      startTransform: el.getAttribute('transform') ?? '',
    }))
    const startBox = unionBox(targets.map((b) => b.box))
    if (!startBox) return
    const startPointer = clientToCanvas(canvas, e.clientX, e.clientY)
    drag = { handle, startBox, startPointer, targets }
    if (handle === 'rot') {
      document.body.classList.add('viso-rotating')
    } else {
      document.body.classList.add('viso-resizing')
      // Pin the global cursor to the handle's resize cursor for the whole
      // gesture so it doesn't flicker as the pointer crosses overlay edges.
      document.body.dataset['visoResizeCursor'] = cursorForHandle(handle)
    }
    e.preventDefault()
    e.stopPropagation()
    ;(handleEl as Element).setPointerCapture?.(e.pointerId)
  }

  function onPointerMove(e: PointerEvent) {
    if (!drag) return
    const cur = clientToCanvas(canvas, e.clientX, e.clientY)
    const dx = cur.x - drag.startPointer.x
    const dy = cur.y - drag.startPointer.y

    if (drag.handle === 'rot') {
      const centre = {
        x: drag.startBox.x + drag.startBox.width / 2,
        y: drag.startBox.y + drag.startBox.height / 2,
      }
      const a0 = Math.atan2(drag.startPointer.y - centre.y, drag.startPointer.x - centre.x)
      const a1 = Math.atan2(cur.y - centre.y, cur.x - centre.x)
      let deg = ((a1 - a0) * 180) / Math.PI
      // Hold Shift while rotating → snap to 15° increments (wsvg-style).
      if (e.shiftKey) deg = Math.round(deg / 15) * 15
      for (const t of drag.targets) {
        setCumulativeRotation(t.el, t.startTransform, deg, centre.x, centre.y)
      }
      selection.version++
      return
    }

    const newBox = resizeBox(drag.startBox, drag.handle, dx, dy, {
      keepAspect: e.shiftKey && isCornerHandle(drag.handle),
      fromCenter: e.altKey,
    })
    const sx = newBox.width / drag.startBox.width
    const sy = newBox.height / drag.startBox.height
    for (const t of drag.targets) {
      applyScale(t.el, t.box, drag.startBox, newBox, sx, sy, t.startTransform)
    }
    selection.version++
  }

  function onPointerUp() {
    if (!drag) return
    document.body.classList.remove('viso-rotating')
    document.body.classList.remove('viso-resizing')
    delete document.body.dataset['visoResizeCursor']
    drag = null
  }

  overlay.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)

  return () => {
    overlay.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    document.body.classList.remove('viso-rotating')
    document.body.classList.remove('viso-resizing')
    delete document.body.dataset['visoResizeCursor']
  }
}

function isCornerHandle(h: HandleName): boolean {
  return h === 'nw' || h === 'ne' || h === 'sw' || h === 'se'
}

function cursorForHandle(h: HandleName): string {
  switch (h) {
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
    default:
      return 'default'
  }
}

/**
 * Compute the new bounding box after a resize gesture. The returned box is
 * always normalised (positive width/height). When the pointer crosses past
 * the opposite edge we don't flip the shape — we just clamp so it stays a
 * thin sliver above the minimum size, which feels closer to user intent
 * ("I want it small" vs accidentally mirroring the shape).
 */
function resizeBox(
  start: Box,
  handle: HandleName,
  dx: number,
  dy: number,
  opts: { keepAspect: boolean; fromCenter: boolean } = {
    keepAspect: false,
    fromCenter: false,
  },
): Box {
  let { x, y, width, height } = start
  const right = x + width
  const bottom = y + height
  const cx = x + width / 2
  const cy = y + height / 2

  // Translate the user's pointer delta into edge-relative deltas (`dl`,
  // `dr`, `dt`, `db`) — i.e. how much each side of the box should move.
  // This makes the corner / edge / center-mode logic share one codepath.
  let dl = 0
  let dr = 0
  let dt = 0
  let db = 0
  switch (handle) {
    case 'nw':
      dl = dx
      dt = dy
      break
    case 'n':
      dt = dy
      break
    case 'ne':
      dr = dx
      dt = dy
      break
    case 'e':
      dr = dx
      break
    case 'se':
      dr = dx
      db = dy
      break
    case 's':
      db = dy
      break
    case 'sw':
      dl = dx
      db = dy
      break
    case 'w':
      dl = dx
      break
  }

  if (opts.fromCenter) {
    // Centre-symmetric resize: whatever moves on one side, the opposite
    // side moves the same amount in the mirror direction.
    if (dl) dr = -dl
    if (dr) dl = -dr
    if (dt) db = -dt
    if (db) dt = -db
  }

  let nx = x + dl
  let ny = y + dt
  let nright = right + dr
  let nbottom = bottom + db
  let nw = nright - nx
  let nh = nbottom - ny

  if (opts.keepAspect && start.width > 0 && start.height > 0) {
    // Lock the new box to the original aspect ratio. Pick whichever axis
    // moved more (in normalised units) to drive the dominant dimension —
    // gives a smoother feel than always preferring width or height.
    const ratio = start.width / start.height
    const widthFromHeight = nh * ratio
    const heightFromWidth = nw / ratio
    if (Math.abs(nw - widthFromHeight) > Math.abs(nh - heightFromWidth)) {
      // height drives — adjust width so it matches
      const targetW = widthFromHeight
      // Anchor the side opposite the moving handle.
      if (dl) nx = nright - targetW
      else nright = nx + targetW
      nw = nright - nx
    } else {
      const targetH = heightFromWidth
      if (dt) ny = nbottom - targetH
      else nbottom = ny + targetH
      nh = nbottom - ny
    }
  }

  // Clamp to a minimum, anchoring whichever side wasn't being moved so
  // the shape doesn't drift while shrinking past the limit.
  if (nw < MIN_RESIZE_PX) {
    if (dl && !dr) nx = nright - MIN_RESIZE_PX
    nw = MIN_RESIZE_PX
    nright = nx + nw
  }
  if (nh < MIN_RESIZE_PX) {
    if (dt && !db) ny = nbottom - MIN_RESIZE_PX
    nh = MIN_RESIZE_PX
    nbottom = ny + nh
  }

  // Center-mode: re-anchor on the original centre after clamps so the box
  // actually grew/shrunk symmetrically.
  if (opts.fromCenter) {
    nx = cx - nw / 2
    ny = cy - nh / 2
  }

  return { x: nx, y: ny, width: nw, height: nh }
}

/**
 * Scale a single element so that its original bbox (`origBox`) now occupies
 * the region inside `newBox` (the new union bbox). For primitives we edit the
 * geometry directly; for everything else we update an overall transform.
 *
 * `startTransform` carries the element's transform value at gesture start so
 * we can rebuild a clean transform each tick instead of layering a fresh
 * scale on top of an already-scaled transform. Without this baseline the
 * element drifts cumulatively across consecutive resize gestures.
 */
function applyScale(
  el: SVGGraphicsElement,
  origBox: Box,
  startUnion: Box,
  newUnion: Box,
  sx: number,
  sy: number,
  startTransform: string,
): void {
  const tag = el.tagName
  const nx = newUnion.x + ((origBox.x - startUnion.x) / startUnion.width) * newUnion.width
  const ny = newUnion.y + ((origBox.y - startUnion.y) / startUnion.height) * newUnion.height
  const nw = origBox.width * sx
  const nh = origBox.height * sy

  if (tag === 'rect') {
    el.setAttribute('x', String(nx))
    el.setAttribute('y', String(ny))
    el.setAttribute('width', String(Math.max(MIN_RESIZE_PX, nw)))
    el.setAttribute('height', String(Math.max(MIN_RESIZE_PX, nh)))
    return
  }
  if (tag === 'ellipse') {
    el.setAttribute('cx', String(nx + nw / 2))
    el.setAttribute('cy', String(ny + nh / 2))
    el.setAttribute('rx', String(Math.max(MIN_RESIZE_PX / 2, nw / 2)))
    el.setAttribute('ry', String(Math.max(MIN_RESIZE_PX / 2, nh / 2)))
    return
  }
  if (tag === 'circle') {
    const r = Math.max(MIN_RESIZE_PX / 2, Math.min(nw, nh) / 2)
    el.setAttribute('cx', String(nx + nw / 2))
    el.setAttribute('cy', String(ny + nh / 2))
    el.setAttribute('r', String(r))
    return
  }
  if (tag === 'image' || tag === 'use' || tag === 'foreignObject') {
    el.setAttribute('x', String(nx))
    el.setAttribute('y', String(ny))
    el.setAttribute('width', String(Math.max(MIN_RESIZE_PX, nw)))
    el.setAttribute('height', String(Math.max(MIN_RESIZE_PX, nh)))
    return
  }
  // Paths, polylines, text, groups: keep the element's gesture-start
  // transform intact and prepend a fresh scale-about-origin transform that
  // maps the original bbox to the new one. Directly overwriting the
  // element's transform (the previous approach) lost any pre-existing
  // translate/matrix the document shipped with and caused the shape to
  // jump to a different position on the first frame of the drag.
  //
  // The prepended transform is `translate(nx, ny) scale(sx, sy) translate(-origBox.x, -origBox.y)`
  // — i.e. move the origin to origBox's top-left, scale, then move the
  // result to the target top-left. Because it's prepended (applied *after*
  // the element's own transform in SVG's coordinate system), everything
  // the document already did stays respected.
  const base = startTransform.trim()
  const head =
    `translate(${nx} ${ny}) scale(${sx} ${sy}) translate(${-origBox.x} ${-origBox.y})`
  el.setAttribute('transform', base ? `${head} ${base}` : head)
}

/**
 * Replace the element's transform with `rotate(deltaDeg cx cy)` prepended to
 * its *gesture-start* transform. Called every move tick so the rotation does
 * not compound — the previous implementation kept prepending each tick's
 * angle on top of the already-rotated transform, producing wild spinning.
 */
function setCumulativeRotation(
  el: SVGGraphicsElement,
  startTransform: string,
  deltaDeg: number,
  cx: number,
  cy: number,
): void {
  const base = startTransform.trim()
  const head = `rotate(${deltaDeg} ${cx} ${cy})`
  el.setAttribute('transform', base ? `${head} ${base}` : head)
}
