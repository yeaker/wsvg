import { defineStore } from 'pinia'
import { ref } from 'vue'

export type EdgeRouterKey = 'orth' | 'bezier' | 'straight'
export type EdgeArrowKey = 'none' | 'target' | 'both' | 'dashed'

/** Back-compat alias: older code used a single flattened key. */
export type EdgeStyleKey = EdgeRouterKey

/**
 * Rubber-band selection behaviour. wsvg terminology:
 *   - `contain`   — only elements *fully* inside the rectangle are selected
 *     ("全包"); good for precise picking when objects overlap.
 *   - `intersect` — elements *touched* by the rectangle are selected ("半包");
 *     more forgiving and matches the previous default.
 */
export type SelectionMode = 'contain' | 'intersect'

export const useToolStore = defineStore('tool', () => {
  const edgeStyle = ref<EdgeRouterKey>('orth')
  const edgeArrow = ref<EdgeArrowKey>('target')
  const snapToGrid = ref(true)
  const showGrid = ref(true)
  const showRuler = ref(true)
  const snapLineEnabled = ref(true)
  const zoom = ref(1)
  const selectionMode = ref<SelectionMode>('contain')

  function setEdgeStyle(style: EdgeRouterKey) {
    edgeStyle.value = style
  }

  function setEdgeArrow(arrow: EdgeArrowKey) {
    edgeArrow.value = arrow
  }

  function setZoom(v: number) {
    zoom.value = Math.max(0.2, Math.min(4, v))
  }

  function setSelectionMode(mode: SelectionMode) {
    selectionMode.value = mode
  }

  return {
    edgeStyle,
    edgeArrow,
    snapToGrid,
    showGrid,
    showRuler,
    snapLineEnabled,
    zoom,
    selectionMode,
    setEdgeStyle,
    setEdgeArrow,
    setZoom,
    setSelectionMode,
  }
})
