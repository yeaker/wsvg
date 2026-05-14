import createPanzoom, { type PanZoom } from 'panzoom'

export interface ViewState {
  zoom: number
  x: number
  y: number
}

/**
 * Wrap panzoom so callers don't see library specifics. Pan/zoom targets the
 * inner viewport div; both the canvas and overlay inherit the same transform
 * because they are siblings inside it.
 */
export function installViewState(
  viewport: HTMLElement,
  onChange?: (s: ViewState) => void,
): {
  get(): ViewState
  set(zoom: number, x?: number, y?: number): void
  zoomIn(): void
  zoomOut(): void
  zoomReset(): void
  fitToScreen(contentBBox: { x: number; y: number; width: number; height: number }): void
  dispose(): void
} {
  const instance: PanZoom = createPanzoom(viewport, {
    zoomDoubleClickSpeed: 1,
    minZoom: 0.1,
    maxZoom: 8,
    // Only zoom with modifier held, so clicks don't trigger accidental pans
    // while we're doing selection work later.
    smoothScroll: false,
    beforeMouseDown: (e) => {
      // Don't start panning on left-click; we reserve it for selection.
      return e.button === 0 && !e.altKey
    },
  })

  const emit = () => {
    if (!onChange) return
    const t = instance.getTransform()
    onChange({ zoom: t.scale, x: t.x, y: t.y })
  }
  instance.on('transform', emit)
  emit()

  return {
    get(): ViewState {
      const t = instance.getTransform()
      return { zoom: t.scale, x: t.x, y: t.y }
    },
    set(zoom, x = 0, y = 0) {
      instance.zoomAbs(0, 0, zoom)
      instance.moveTo(x, y)
    },
    zoomIn() {
      const rect = viewport.getBoundingClientRect()
      instance.smoothZoom(rect.width / 2, rect.height / 2, 1.2)
    },
    zoomOut() {
      const rect = viewport.getBoundingClientRect()
      instance.smoothZoom(rect.width / 2, rect.height / 2, 1 / 1.2)
    },
    zoomReset() {
      instance.zoomAbs(0, 0, 1)
      instance.moveTo(0, 0)
    },
    fitToScreen(box) {
      const container = viewport.parentElement
      if (!container) return
      const cw = container.clientWidth
      const ch = container.clientHeight
      const padding = 40
      // `box` is in the canvas' SVG user-space (viewBox coordinates).
      // The viewport HTML element fills the container in CSS px and we read
      // its current pixel rect to derive the SVG-px → CSS-px scale factor.
      // Without this conversion `fitToScreen` only worked when the viewBox
      // size happened to equal the container size in px (the default A4),
      // and silently no-op'd when the canvas viewBox had grown larger than
      // the visible area — which is exactly the case the user hits when
      // they drag content far off-canvas and then try to focus on it.
      const vp = viewport.getBoundingClientRect()
      const tr = instance.getTransform()
      // Strip the current panzoom transform to get the viewport's
      // un-transformed pixel size (CSS width of the SVG canvas itself).
      const vpWidthPx = vp.width / tr.scale
      const vpHeightPx = vp.height / tr.scale
      const canvasVb = viewport.querySelector<SVGSVGElement>('svg.viso-canvas')?.viewBox?.baseVal
      const svgW = canvasVb?.width ?? vpWidthPx
      const svgH = canvasVb?.height ?? vpHeightPx
      // SVG-px → CSS-px conversion factor.
      const cssPerSvgX = vpWidthPx / svgW
      const cssPerSvgY = vpHeightPx / svgH
      const boxPxWidth = box.width * cssPerSvgX
      const boxPxHeight = box.height * cssPerSvgY
      const sx = (cw - padding * 2) / boxPxWidth
      const sy = (ch - padding * 2) / boxPxHeight
      const zoom = Math.min(sx, sy, 4)
      const boxPxX = box.x * cssPerSvgX
      const boxPxY = box.y * cssPerSvgY
      const tx = (cw - boxPxWidth * zoom) / 2 - boxPxX * zoom
      const ty = (ch - boxPxHeight * zoom) / 2 - boxPxY * zoom
      instance.zoomAbs(0, 0, zoom)
      instance.moveTo(tx, ty)
    },
    dispose() {
      instance.dispose()
    },
  }
}
