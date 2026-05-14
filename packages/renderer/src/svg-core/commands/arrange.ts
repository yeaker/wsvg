import type { CanvasElements } from '../canvas/createCanvas'
import { getCanvasBBox } from '../dom/bbox'
import { useSelectionStore } from '../selection/useSelection'
import { translateElements } from '../tools/dragger'
import { withHistory } from './history'

type Axis = 'left' | 'right' | 'top' | 'bottom' | 'centerH' | 'centerV'

/**
 * Align the bounding boxes of all currently-selected elements along one axis.
 * We translate each element so that the chosen edge / centre lines up with
 * the corresponding edge / centre of the combined selection bbox.
 */
export function alignSelection(elements: CanvasElements, axis: Axis): void {
  const selection = useSelectionStore()
  const cells = selection.list()
  if (cells.length < 2) return
  const { canvas } = elements
  const boxes = cells.map((el) => ({ el, box: getCanvasBBox(el, canvas) }))
  const union = boxes.reduce(
    (acc, b) => ({
      minX: Math.min(acc.minX, b.box.x),
      minY: Math.min(acc.minY, b.box.y),
      maxX: Math.max(acc.maxX, b.box.x + b.box.width),
      maxY: Math.max(acc.maxY, b.box.y + b.box.height),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  )
  withHistory('align-' + axis, () => {
    for (const { el, box } of boxes) {
      let dx = 0
      let dy = 0
      switch (axis) {
        case 'left':
          dx = union.minX - box.x
          break
        case 'right':
          dx = union.maxX - (box.x + box.width)
          break
        case 'top':
          dy = union.minY - box.y
          break
        case 'bottom':
          dy = union.maxY - (box.y + box.height)
          break
        case 'centerH':
          dx = (union.minX + union.maxX) / 2 - (box.x + box.width / 2)
          break
        case 'centerV':
          dy = (union.minY + union.maxY) / 2 - (box.y + box.height / 2)
          break
      }
      if (dx !== 0 || dy !== 0) shift(el, dx, dy)
    }
  })
  selection.version++
}

/**
 * Distribute selected elements evenly along the given axis. Needs at least
 * three elements; the first and last keep their position, the rest space out.
 */
export function distributeSelection(
  elements: CanvasElements,
  axis: 'horizontal' | 'vertical',
): void {
  const selection = useSelectionStore()
  const cells = selection.list()
  if (cells.length < 3) return
  const { canvas } = elements
  const entries = cells.map((el) => ({ el, box: getCanvasBBox(el, canvas) }))
  entries.sort((a, b) => {
    if (axis === 'horizontal') {
      return a.box.x + a.box.width / 2 - (b.box.x + b.box.width / 2)
    }
    return a.box.y + a.box.height / 2 - (b.box.y + b.box.height / 2)
  })
  const first = entries[0]!
  const last = entries[entries.length - 1]!
  const firstCentre =
    axis === 'horizontal'
      ? first.box.x + first.box.width / 2
      : first.box.y + first.box.height / 2
  const lastCentre =
    axis === 'horizontal'
      ? last.box.x + last.box.width / 2
      : last.box.y + last.box.height / 2
  const step = (lastCentre - firstCentre) / (entries.length - 1)

  withHistory('distribute-' + axis, () => {
    entries.forEach((entry, i) => {
      if (i === 0 || i === entries.length - 1) return
      const centre = firstCentre + step * i
      let dx = 0
      let dy = 0
      if (axis === 'horizontal') {
        dx = centre - (entry.box.x + entry.box.width / 2)
      } else {
        dy = centre - (entry.box.y + entry.box.height / 2)
      }
      if (dx !== 0 || dy !== 0) shift(entry.el, dx, dy)
    })
  })
  selection.version++
}

/** Element-type-aware translator. */
function shift(el: SVGGraphicsElement, dx: number, dy: number): void {
  translateElements([el], dx, dy)
}

/** Move selected cells to the top / bottom of their layer z-order. */
export function reorderSelection(
  _elements: CanvasElements,
  direction: 'front' | 'back',
): void {
  const selection = useSelectionStore()
  const cells = selection.list()
  if (cells.length === 0) return
  withHistory('reorder-' + direction, () => {
    for (const el of cells) {
      const parent = el.parentNode
      if (!parent) continue
      if (direction === 'front') parent.appendChild(el)
      else parent.insertBefore(el, parent.firstChild)
    }
  })
  selection.version++
}
