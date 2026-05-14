import type { CanvasElements } from '../canvas/createCanvas'
import { clientToCanvas } from '../selection/install'

/**
 * Accept drops from the Stencil panel (application/x-viso-shape) as well as
 * raw .svg file drops. Converts the drop point to canvas-local coordinates
 * and delegates placement to the respective handlers.
 */
export function installDropHandlers(elements: CanvasElements): () => void {
  const { canvas, viewport } = elements

  function onDragOver(e: DragEvent) {
    if (!e.dataTransfer) return
    const types = Array.from(e.dataTransfer.items ?? [])
    const accept = types.some(
      (t) => t.type === 'application/x-viso-shape' || t.kind === 'file',
    )
    if (accept) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }

  async function onDrop(e: DragEvent) {
    if (!e.dataTransfer) return
    const shapeKey = e.dataTransfer.getData('application/x-viso-shape')
    const loc = clientToCanvas(canvas, e.clientX, e.clientY)

    if (shapeKey) {
      e.preventDefault()
      const placer = (window as unknown as {
        __visoPlaceShape?: (key: string, x: number, y: number) => void
      }).__visoPlaceShape
      placer?.(shapeKey, loc.x, loc.y)
      return
    }

    // SVG file drop.
    const files = Array.from(e.dataTransfer.files ?? [])
    const svgFile = files.find(
      (f) => f.type === 'image/svg+xml' || f.name.toLowerCase().endsWith('.svg'),
    )
    if (!svgFile) return
    e.preventDefault()
    const text = await svgFile.text()
    const importer = (window as unknown as {
      __visoImportSvg?: (text: string) => void
    }).__visoImportSvg
    importer?.(text)
  }

  viewport.addEventListener('dragover', onDragOver)
  viewport.addEventListener('drop', onDrop)

  return () => {
    viewport.removeEventListener('dragover', onDragOver)
    viewport.removeEventListener('drop', onDrop)
  }
}
