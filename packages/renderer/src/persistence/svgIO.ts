import { loadSvgInto } from '@/svg-core/canvas/createCanvas'
import { serializeCanvas, emptyCanvasString } from '@/svg-core/dom/serialize'

/**
 * Populate the canvas SVG from a raw `.viso.svg` or plain `.svg` file's text.
 * Throws if the payload isn't a valid SVG document.
 */
export function openSvgText(canvas: SVGSVGElement, svgText: string): void {
  loadSvgInto(canvas, svgText)
}

/** Dump the current canvas into a save-ready SVG string. */
export function saveSvgText(canvas: SVGSVGElement): string {
  return serializeCanvas(canvas)
}

/** Produce an empty document with a single page + layer. */
export function newSvgText(): string {
  return emptyCanvasString()
}
