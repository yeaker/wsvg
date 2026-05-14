import { shallowRef, onBeforeUnmount, getCurrentInstance } from 'vue'
import type { CanvasElements } from './createCanvas'
import type { ViewState } from './viewState'

/**
 * Single source of truth for the active canvas (singleton). We hold the DOM
 * refs via shallowRef so Vue never proxies the SVG subtree (which would be
 * disastrous — every attribute read would hit a proxy getter).
 */
const canvasRef = shallowRef<CanvasElements | null>(null)
const viewRef = shallowRef<{
  get(): ViewState
  set(zoom: number, x?: number, y?: number): void
  zoomIn(): void
  zoomOut(): void
  zoomReset(): void
  fitToScreen(b: { x: number; y: number; width: number; height: number }): void
  dispose(): void
} | null>(null)

export function setCanvas(elements: CanvasElements | null): void {
  canvasRef.value = elements
}

export function setViewController(
  controller: NonNullable<typeof viewRef.value> | null,
): void {
  viewRef.value = controller
}

export function getCanvasElements(): CanvasElements | null {
  return canvasRef.value
}

export function getViewController(): typeof viewRef.value {
  return viewRef.value
}

/**
 * Composable form. Registers an auto-cleanup if called from setup.
 */
export function useCanvas() {
  const inst = getCurrentInstance()
  if (inst) {
    onBeforeUnmount(() => {
      // No-op by default. Workspace owns the actual lifecycle.
    })
  }
  return {
    canvas: () => canvasRef.value?.canvas ?? null,
    overlay: () => canvasRef.value?.overlay ?? null,
    viewport: () => canvasRef.value?.viewport ?? null,
    view: () => viewRef.value,
  }
}
