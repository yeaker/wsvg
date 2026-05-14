<template>
  <div class="workspace">
    <div ref="stageRef" class="stage" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { createCanvas, loadSvgInto, type CanvasElements } from '@/svg-core/canvas/createCanvas'
import { installViewState } from '@/svg-core/canvas/viewState'
import {
  setCanvas,
  setViewController,
} from '@/svg-core/canvas/useCanvas'
import { commands, registerAllCommands } from '@/svg-core/commands'
import { onCanvasChange } from '@/svg-core/commands/history'
import { installSelection } from '@/svg-core/selection/install'
import { installSelectionOverlay } from '@/svg-core/selection/overlay'
import { installDragger } from '@/svg-core/tools/dragger'
import { installTransform } from '@/svg-core/tools/transform'
import { installInlineTextEditor } from '@/svg-core/tools/inlineText'
import { installPorts, syncEdgesToNodes } from '@/svg-core/tools/port'
import { installEdgeEditor } from '@/svg-core/tools/edgeEditor'
import { installFormatPainter } from '@/svg-core/tools/formatPainter'
import { installHistory } from '@/svg-core/tools/historyBridge'
import { installSnapline } from '@/svg-core/tools/snapline'
import { installClipboard } from '@/svg-core/tools/clipboard'
import { installDropHandlers } from '@/svg-core/tools/drop'
import { installKeyboard } from '@/svg-core/keyboard/bindings'
import { useSelectionStore } from '@/svg-core/selection/useSelection'
import { watch } from 'vue'
import { useDocumentStore } from '@/stores/useDocumentStore'

const stageRef = ref<HTMLElement | null>(null)
let elements: CanvasElements | null = null
let view: ReturnType<typeof installViewState> | null = null
const disposers: Array<() => void> = []
const doc = useDocumentStore()

onMounted(() => {
  if (!stageRef.value) return

  elements = createCanvas({ container: stageRef.value })
  view = installViewState(elements.viewport)

  setCanvas(elements)
  setViewController(view)

  registerAllCommands()
  commands.bindContext({
    canvas: elements.canvas,
    overlay: elements.overlay,
    viewport: elements.viewport,
  })

  // Route native menu clicks to our command registry.
  disposers.push(
    window.viso.app.onMenuCommand((payload) => {
      commands.execute(payload.id)
    }),
  )

  // Wire interaction layers. Order matters a bit: selection must run before
  // dragger on pointerdown so dragger can read an up-to-date selection.
  // History must be installed FIRST so its capture-phase pointerdown
  // listener sees the snapshot before any mutation happens.
  disposers.push(installHistory(elements))
  disposers.push(installSelection(elements))
  disposers.push(installSelectionOverlay(elements))
  disposers.push(installDragger(elements))
  disposers.push(installTransform(elements))
  disposers.push(installInlineTextEditor(elements))
  disposers.push(installPorts(elements))
  disposers.push(installEdgeEditor(elements))
  disposers.push(installFormatPainter(elements))
  disposers.push(installSnapline(elements))
  disposers.push(installClipboard(elements))
  disposers.push(installDropHandlers(elements))
  disposers.push(installKeyboard(elements))

  // Keep edges stuck to their source/target nodes whenever anything moves.
  const selection = useSelectionStore()
  const stopSync = watch(
    () => selection.version,
    () => {
      if (elements) syncEdgesToNodes(elements.canvas)
    },
  )
  disposers.push(stopSync)

  // Any committed canvas mutation (insert/move/resize/edge/property change
  // routed through `withHistory`) flips the document's dirty flag. This is
  // what makes the close-window confirmation pop up after real edits — the
  // store-level setters only fire on page/layer/title changes, which is
  // why pure canvas editing was previously "silently clean".
  disposers.push(onCanvasChange(() => doc.markDirty()))

  // Expose a hook for drop.ts to inject SVG file contents.
  const bridgeKey = '__visoImportSvg'
  ;(window as unknown as Record<string, unknown>)[bridgeKey] = (text: string) => {
    if (!elements) return
    loadSvgInto(elements.canvas, text, elements.overlay)
    doc.markDirty()
  }
  disposers.push(() => {
    delete (window as unknown as Record<string, unknown>)[bridgeKey]
  })

  // M1 smoke banner.
  loadSvgInto(
    elements.canvas,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1169 826">
      <g data-viso-page="p1" data-viso-page-name="页 1">
        <g data-viso-layer="l1" data-viso-layer-name="图层 1">
          <rect x="460" y="330" width="249" height="90" fill="#f0f7ff" stroke="#409eff" stroke-width="1.5"/>
          <text x="585" y="378" text-anchor="middle" font-family="-apple-system, 'PingFang SC', sans-serif" font-size="18" fill="#2c3e50">Viso · 原生 SVG 编辑器</text>
          <text x="585" y="402" text-anchor="middle" font-family="-apple-system, 'PingFang SC', sans-serif" font-size="12" fill="#6a7480">文件 → 导入 SVG… 即可 1:1 加载任意 SVG</text>
        </g>
      </g>
    </svg>`,
    elements.overlay,
  )
  doc.markClean()
})

onBeforeUnmount(() => {
  for (const d of disposers) d()
  disposers.length = 0
  commands.bindContext(null)
  view?.dispose()
  setCanvas(null)
  setViewController(null)
  if (elements) {
    elements.viewport.remove()
    elements = null
  }
})

function onBlankDbl(e: MouseEvent) {
  void e
}
void onBlankDbl
</script>

<style scoped lang="scss">
.workspace {
  position: relative;
  height: 100%;
  width: 100%;
  overflow: hidden;
  background: var(--viso-canvas-bg);
}

.stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

:deep(.viso-viewport) {
  position: absolute;
  inset: 0;
  transform-origin: 0 0;
  /* Block native HTML drag-and-drop and text selection on the canvas —
   * otherwise pressing-and-dragging in empty space starts a browser drag
   * gesture that intercepts pointermove and shows a 🚫 cursor instead of
   * letting the rubber-band run. */
  user-select: none;
  -webkit-user-drag: none;
  touch-action: none;
}

:deep(.viso-canvas) {
  position: absolute;
  inset: 0;
  display: block;
  background: #ffffff;
  box-shadow: 0 0 0 1px #d0d4da, 0 4px 16px rgba(0, 0, 0, 0.08);
  /* Make sure pointer events land on the canvas SVG even over its empty
   * (unpainted) regions — otherwise dragging from a blank spot to start a
   * rubber-band silently passes through to whatever is underneath. */
  pointer-events: all;
}

:deep(.viso-overlay) {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
</style>
