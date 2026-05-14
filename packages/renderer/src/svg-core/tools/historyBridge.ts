import type { CanvasElements } from '../canvas/createCanvas'
import { attachHistory, begin, commit, undo, redo } from '../commands/history'

/**
 * Auto-transactional wrapper around the canvas: every pointer gesture becomes
 * one history entry. Keyboard commands that mutate the DOM call
 * `withHistory` themselves. This keeps undo/redo coarse-grained but reliable.
 */
export function installHistory(elements: CanvasElements): () => void {
  const { canvas } = elements
  const detach = attachHistory(canvas)

  let pointerActive = false

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return
    if (pointerActive) return
    pointerActive = true
    begin('pointer')
  }
  function onPointerUp() {
    if (!pointerActive) return
    pointerActive = false
    commit()
  }

  function onKeyDown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') return
    if ((e.target as HTMLElement | null)?.isContentEditable) return
    if (!(e.ctrlKey || e.metaKey)) return
    const key = e.key.toLowerCase()
    if (key === 'z' && !e.shiftKey) {
      undo()
      e.preventDefault()
    } else if ((key === 'y') || (key === 'z' && e.shiftKey)) {
      redo()
      e.preventDefault()
    }
  }

  // Use capture so we open the transaction before dragger / transform see the
  // event and start mutating the DOM.
  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('pointerup', onPointerUp, true)
  window.addEventListener('pointercancel', onPointerUp, true)
  window.addEventListener('keydown', onKeyDown)

  return () => {
    detach()
    window.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('pointerup', onPointerUp, true)
    window.removeEventListener('pointercancel', onPointerUp, true)
    window.removeEventListener('keydown', onKeyDown)
  }
}
