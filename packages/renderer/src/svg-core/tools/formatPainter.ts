import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * Style attributes that the format painter copies from one element to
 * another. Geometry (`x`, `y`, `width`, `cx`, …) and content (`d`, text)
 * are deliberately excluded — only visual attributes are painted.
 */
export const FORMAT_PAINTER_ATTRS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'fill-rule',
  'marker-start',
  'marker-mid',
  'marker-end',
] as const

export type FormatPainterStyle = Partial<Record<(typeof FORMAT_PAINTER_ATTRS)[number], string>>

/**
 * State for the toolbar's format-painter ("刷子") tool.
 *
 *   - `idle`        — tool inactive, nothing to copy
 *   - `armed-once`  — user clicked the brush once; next click on a target
 *                     paints it and returns to idle
 *   - `armed-sticky`— user double-clicked the brush; keeps painting until
 *                     ESC or the brush is clicked again
 *
 * `style` holds the snapshot of attributes copied off the source element
 * at the moment the brush was activated, so even if the source is
 * deselected the painter still has the values to apply.
 */
export type FormatPainterMode = 'idle' | 'armed-once' | 'armed-sticky'

export const useFormatPainter = defineStore('format-painter', () => {
  const mode = ref<FormatPainterMode>('idle')
  const style = ref<FormatPainterStyle | null>(null)

  function arm(snapshot: FormatPainterStyle, sticky: boolean) {
    style.value = snapshot
    mode.value = sticky ? 'armed-sticky' : 'armed-once'
  }

  function disarm() {
    mode.value = 'idle'
    style.value = null
  }

  /** Called after a successful paint — single-shot mode disarms, sticky
   *  mode keeps the snapshot active for the next click. */
  function consumeOne() {
    if (mode.value === 'armed-once') disarm()
  }

  return { mode, style, arm, disarm, consumeOne }
})

/**
 * Pull the format-painter-relevant attributes off `el` into a plain object.
 * Missing attributes are left undefined so we don't overwrite the target's
 * own value with empty strings.
 */
export function snapshotStyle(el: SVGGraphicsElement): FormatPainterStyle {
  const out: FormatPainterStyle = {}
  for (const a of FORMAT_PAINTER_ATTRS) {
    const v = el.getAttribute(a)
    if (v !== null) out[a] = v
  }
  return out
}

/** Apply a previously-snapshotted style to one or more targets. */
export function applyStyle(
  els: SVGGraphicsElement[],
  style: FormatPainterStyle,
): void {
  for (const el of els) {
    for (const a of FORMAT_PAINTER_ATTRS) {
      const v = style[a]
      if (v === undefined) continue
      el.setAttribute(a, v)
    }
  }
}

import type { CanvasElements } from '../canvas/createCanvas'
import { findSelectableAt } from '../dom/svgElement'
import { useSelectionStore } from '../selection/useSelection'
import { withHistory } from '../commands/history'
import { watch } from 'vue'

/**
 * Wire the format-painter to the canvas: while armed, clicks on any
 * selectable element paint the cached style onto it and (depending on
 * mode) consume the arm. ESC cancels at any time.
 *
 * Listens in the capture phase so it can pre-empt the normal selection
 * pointerdown handler — otherwise the click would re-select the target
 * and never reach us as a "paint" intent.
 */
export function installFormatPainter(elements: CanvasElements): () => void {
  const painter = useFormatPainter()
  const selection = useSelectionStore()
  const { viewport } = elements

  function onPointerDownCapture(e: PointerEvent) {
    if (painter.mode === 'idle' || !painter.style) return
    // Only left click paints; right click cancels.
    if (e.button !== 0) {
      painter.disarm()
      e.preventDefault()
      e.stopPropagation()
      return
    }
    const stack = document.elementsFromPoint(e.clientX, e.clientY)
    let target: SVGGraphicsElement | null = null
    for (const el of stack) {
      if (!el.closest('.viso-canvas')) continue
      const hit = findSelectableAt(el)
      if (hit) {
        target = hit
        break
      }
    }
    if (!target) {
      // Click landed on empty canvas — treat it as cancel.
      painter.disarm()
      return
    }
    const snapshot = painter.style
    withHistory('format-paint', () => applyStyle([target!], snapshot))
    selection.version++
    painter.consumeOne()
    e.preventDefault()
    e.stopPropagation()
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && painter.mode !== 'idle') {
      painter.disarm()
    }
  }

  // Keep a "brush" cursor on the canvas while armed so users remember the
  // mode they're in. We flip a body class and let global CSS paint the
  // cursor (consistent with how other tools already handle this).
  const stopModeWatch = watch(
    () => painter.mode,
    (mode) => {
      if (mode === 'idle') {
        document.body.classList.remove('viso-format-painting')
      } else {
        document.body.classList.add('viso-format-painting')
      }
    },
    { immediate: true },
  )

  viewport.addEventListener('pointerdown', onPointerDownCapture, true)
  window.addEventListener('keydown', onKeyDown)

  return () => {
    stopModeWatch()
    viewport.removeEventListener('pointerdown', onPointerDownCapture, true)
    window.removeEventListener('keydown', onKeyDown)
    document.body.classList.remove('viso-format-painting')
  }
}
