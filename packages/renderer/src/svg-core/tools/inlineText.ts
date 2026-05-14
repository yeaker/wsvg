import type { CanvasElements } from '../canvas/createCanvas'
import { useSelectionStore } from '../selection/useSelection'
import { getCanvasBBox } from '../dom/bbox'
import { withHistory } from '../commands/history'

/**
 * wsvg-style inline text editing: double-click a <text> element to edit its
 * content in place. We overlay a real HTML <textarea> on top of the element
 * (positioned using the canvas's screen CTM), edit there, and write the
 * result back to `textContent` on blur / Enter.
 *
 * We intentionally use an HTML <textarea> rather than contenteditable on the
 * <text> element because browser support for editing raw SVG text nodes is
 * inconsistent and caret handling is flaky.
 */
export function installInlineTextEditor(elements: CanvasElements): () => void {
  const selection = useSelectionStore()
  const { canvas, viewport } = elements

  let input: HTMLTextAreaElement | null = null
  let editing: SVGTextElement | null = null

  function onDblClick(e: MouseEvent) {
    const stack = document.elementsFromPoint(e.clientX, e.clientY)
    const textEl = stack.find((el) => el.tagName === 'text' && el.closest('.viso-canvas'))
    if (!textEl) return
    startEdit(textEl as SVGTextElement)
    e.preventDefault()
    e.stopPropagation()
  }

  function startEdit(el: SVGTextElement) {
    if (editing === el) return
    commit() // finish previous if any
    editing = el

    const bbox = getCanvasBBox(el, canvas)
    const ctm = canvas.getScreenCTM()
    if (!ctm) return
    // Convert canvas-local bbox back to viewport-local pixel coordinates.
    const tl = canvas.createSVGPoint()
    tl.x = bbox.x
    tl.y = bbox.y
    const br = canvas.createSVGPoint()
    br.x = bbox.x + bbox.width
    br.y = bbox.y + bbox.height
    const tlScreen = tl.matrixTransform(ctm)
    const brScreen = br.matrixTransform(ctm)
    const viewportRect = viewport.getBoundingClientRect()
    const x = tlScreen.x - viewportRect.left
    const y = tlScreen.y - viewportRect.top
    const w = brScreen.x - tlScreen.x
    const h = brScreen.y - tlScreen.y

    const ta = document.createElement('textarea')
    ta.value = el.textContent ?? ''
    ta.className = 'viso-inline-editor'
    const fontSize = el.getAttribute('font-size') ?? '14'
    const fontFamily =
      el.getAttribute('font-family') ??
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif'
    const color = el.getAttribute('fill') ?? '#222'
    ta.style.cssText = [
      'position:absolute',
      `left:${x - 4}px`,
      `top:${y - 4}px`,
      `min-width:${Math.max(80, w + 12)}px`,
      `min-height:${h + 8}px`,
      'padding:2px 4px',
      'margin:0',
      'box-sizing:border-box',
      `font-size:${fontSize}px`,
      `font-family:${fontFamily}`,
      `color:${color}`,
      'background:#ffffffee',
      'border:1.5px solid #409eff',
      'border-radius:2px',
      'resize:none',
      'outline:none',
      'z-index:1000',
      'overflow:hidden',
      'white-space:pre',
    ].join(';')
    viewport.appendChild(ta)

    // Hide the SVG text while editing to avoid the "ghosted" look.
    el.setAttribute('visibility', 'hidden')
    input = ta

    ta.focus()
    ta.select()

    ta.addEventListener('keydown', (k) => {
      if (k.key === 'Enter' && !k.shiftKey) {
        k.preventDefault()
        commit()
      } else if (k.key === 'Escape') {
        k.preventDefault()
        cancel()
      }
    })
    ta.addEventListener('blur', commit)
  }

  function commit() {
    if (!input || !editing) return
    const next = input.value
    const editingEl = editing
    withHistory('edit-text', () => {
      editingEl.textContent = next
    })
    editingEl.removeAttribute('visibility')
    input.remove()
    input = null
    editing = null
    selection.version++
  }

  function cancel() {
    if (!input || !editing) return
    editing.removeAttribute('visibility')
    input.remove()
    input = null
    editing = null
  }

  viewport.addEventListener('dblclick', onDblClick)

  return () => {
    viewport.removeEventListener('dblclick', onDblClick)
    cancel()
  }
}
