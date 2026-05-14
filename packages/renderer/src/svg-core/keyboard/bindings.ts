import { useSelectionStore } from '../selection/useSelection'
import { translateElements } from '../tools/dragger'
import { isSelectable } from '../dom/svgElement'
import { withHistory } from '../commands/history'
import type { CanvasElements } from '../canvas/createCanvas'

/**
 * M2 keyboard layer: delete / arrow-nudge / select-all.
 * Mutations are wrapped in `withHistory` so they become undoable.
 */
export function installKeyboard(elements: CanvasElements): () => void {
  const selection = useSelectionStore()
  const { canvas } = elements

  function onKeyDown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') return
    if ((e.target as HTMLElement | null)?.isContentEditable) return

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selection.count === 0) return
      const removed = selection.list()
      withHistory('delete', () => {
        for (const el of removed) el.parentNode?.removeChild(el)
      })
      selection.clear()
      e.preventDefault()
      return
    }

    if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
      const all: SVGGraphicsElement[] = []
      for (const page of Array.from(canvas.querySelectorAll('g[data-viso-page]'))) {
        for (const layer of Array.from(page.querySelectorAll('g[data-viso-layer]'))) {
          for (const child of Array.from(layer.children)) {
            if (isSelectable(child)) all.push(child as SVGGraphicsElement)
          }
        }
      }
      selection.replace(all)
      e.preventDefault()
      return
    }

    if (e.key === 'Escape') {
      selection.clear()
      return
    }

    if (e.key.startsWith('Arrow')) {
      if (selection.count === 0) return
      const step = e.shiftKey ? 10 : 1
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
      if (dx === 0 && dy === 0) return
      const cells = selection.list()
      withHistory('nudge', () => translateElements(cells, dx, dy))
      selection.version++
      e.preventDefault()
    }
  }

  window.addEventListener('keydown', onKeyDown)
  return () => window.removeEventListener('keydown', onKeyDown)
}
