<template>
  <div class="tool-bar">
    <!-- File group -->
    <div class="tool-group" role="group" aria-label="文件">
      <el-tooltip content="新建" placement="bottom">
        <button class="tool-btn" @click="onNew">
          <span class="ico">▤</span><span class="lbl">新建</span>
        </button>
      </el-tooltip>
      <el-tooltip content="打开 SVG…" placement="bottom">
        <button class="tool-btn" @click="onOpen">
          <span class="ico">📂</span><span class="lbl">打开</span>
        </button>
      </el-tooltip>
      <el-tooltip content="导入 SVG…" placement="bottom">
        <button class="tool-btn" @click="onImportSvg">
          <span class="ico">⬇</span><span class="lbl">导入 SVG</span>
        </button>
      </el-tooltip>
      <el-tooltip content="保存 (Ctrl+S)" placement="bottom">
        <button class="tool-btn" @click="onSave">
          <span class="ico">💾</span><span class="lbl">保存</span>
        </button>
      </el-tooltip>
      <el-dropdown trigger="click" @command="onExport">
        <button class="tool-btn" title="导出…">
          <span class="ico">⤴</span><span class="lbl">导出</span>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="svg">导出 SVG（当前页）</el-dropdown-item>
            <el-dropdown-item command="png">导出 PNG（当前页）</el-dropdown-item>
            <el-dropdown-item command="pdf">导出 PDF（当前页）</el-dropdown-item>
            <el-dropdown-item divided command="pdf-all">导出 PDF（全部页）</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
    <div class="tool-sep" />

    <!-- History group -->
    <div class="tool-group" role="group" aria-label="历史">
      <el-tooltip content="撤销 (Ctrl+Z)" placement="bottom">
        <button class="tool-btn" :disabled="!canUndo" @click="doUndo">
          <span class="ico">↶</span><span class="lbl">撤销</span>
        </button>
      </el-tooltip>
      <el-tooltip content="重做 (Ctrl+Y)" placement="bottom">
        <button class="tool-btn" :disabled="!canRedo" @click="doRedo">
          <span class="ico">↷</span><span class="lbl">重做</span>
        </button>
      </el-tooltip>
    </div>
    <div class="tool-sep" />

    <!-- Clipboard group -->
    <div class="tool-group" role="group" aria-label="剪贴板">
      <el-tooltip content="复制 (Ctrl+C)" placement="bottom">
        <button class="tool-btn" :disabled="!hasSel" @click="synth('c')">
          <span class="ico">⎘</span><span class="lbl">复制</span>
        </button>
      </el-tooltip>
      <el-tooltip content="剪切 (Ctrl+X)" placement="bottom">
        <button class="tool-btn" :disabled="!hasSel" @click="synth('x')">
          <span class="ico">✂</span><span class="lbl">剪切</span>
        </button>
      </el-tooltip>
      <el-tooltip content="粘贴 (Ctrl+V)" placement="bottom">
        <button class="tool-btn" @click="synth('v')">
          <span class="ico">📋</span><span class="lbl">粘贴</span>
        </button>
      </el-tooltip>
      <el-tooltip content="再制 (Ctrl+D)" placement="bottom">
        <button class="tool-btn" :disabled="!hasSel" @click="synth('d')">
          <span class="ico">⎙</span><span class="lbl">再制</span>
        </button>
      </el-tooltip>
      <el-tooltip
        :content="painterMode === 'idle' ? '格式刷（双击锁定连续刷）' : '格式刷已激活，点击目标刷上样式；ESC 取消'"
        placement="bottom"
      >
        <button
          class="tool-btn"
          :class="{ active: painterMode !== 'idle' }"
          :disabled="painterMode === 'idle' && !hasSel"
          @click="onFormatPainter"
          @dblclick="onFormatPainterSticky"
        >
          <span class="ico">🖌</span><span class="lbl">格式刷</span>
        </button>
      </el-tooltip>
      <el-tooltip content="删除 (Del)" placement="bottom">
        <button class="tool-btn" :disabled="!hasSel" @click="onDelete">
          <span class="ico">🗑</span><span class="lbl">删除</span>
        </button>
      </el-tooltip>
    </div>
    <div class="tool-sep" />

    <!-- Z-order group -->
    <div class="tool-group" role="group" aria-label="层级">
      <el-tooltip content="置于顶层" placement="bottom">
        <button class="tool-btn" :disabled="!hasSel" @click="onReorder('front')">
          <span class="ico">⤒</span><span class="lbl">置顶</span>
        </button>
      </el-tooltip>
      <el-tooltip content="置于底层" placement="bottom">
        <button class="tool-btn" :disabled="!hasSel" @click="onReorder('back')">
          <span class="ico">⤓</span><span class="lbl">置底</span>
        </button>
      </el-tooltip>
    </div>
    <div class="tool-sep" />

    <!-- Align group -->
    <div class="tool-group" role="group" aria-label="对齐">
      <el-tooltip content="左对齐" placement="bottom">
        <button class="tool-btn" :disabled="!multiSel" @click="onAlign('left')">
          <span class="ico">⫤</span><span class="lbl">左对齐</span>
        </button>
      </el-tooltip>
      <el-tooltip content="水平居中" placement="bottom">
        <button class="tool-btn" :disabled="!multiSel" @click="onAlign('centerH')">
          <span class="ico">⇔</span><span class="lbl">水平居中</span>
        </button>
      </el-tooltip>
      <el-tooltip content="右对齐" placement="bottom">
        <button class="tool-btn" :disabled="!multiSel" @click="onAlign('right')">
          <span class="ico">⫣</span><span class="lbl">右对齐</span>
        </button>
      </el-tooltip>
      <el-tooltip content="顶对齐" placement="bottom">
        <button class="tool-btn" :disabled="!multiSel" @click="onAlign('top')">
          <span class="ico">⫪</span><span class="lbl">顶对齐</span>
        </button>
      </el-tooltip>
      <el-tooltip content="垂直居中" placement="bottom">
        <button class="tool-btn" :disabled="!multiSel" @click="onAlign('centerV')">
          <span class="ico">⇕</span><span class="lbl">垂直居中</span>
        </button>
      </el-tooltip>
      <el-tooltip content="底对齐" placement="bottom">
        <button class="tool-btn" :disabled="!multiSel" @click="onAlign('bottom')">
          <span class="ico">⫫</span><span class="lbl">底对齐</span>
        </button>
      </el-tooltip>
    </div>
    <div class="tool-sep" />

    <!-- Distribute group -->
    <div class="tool-group" role="group" aria-label="分布">
      <el-tooltip content="水平等距分布" placement="bottom">
        <button class="tool-btn" :disabled="!trioSel" @click="onDistribute('horizontal')">
          <span class="ico">≣</span><span class="lbl">水平分布</span>
        </button>
      </el-tooltip>
      <el-tooltip content="垂直等距分布" placement="bottom">
        <button class="tool-btn" :disabled="!trioSel" @click="onDistribute('vertical')">
          <span class="ico">⋮</span><span class="lbl">垂直分布</span>
        </button>
      </el-tooltip>
    </div>
    <div class="tool-sep" />

    <!-- Selection-mode group -->
    <div class="tool-group" role="group" aria-label="选择模式">
      <el-tooltip content="全包选中（仅选中完全在框内的对象）" placement="bottom">
        <button
          class="tool-btn"
          :class="{ active: tool.selectionMode === 'contain' }"
          @click="tool.setSelectionMode('contain')"
        >
          <span class="ico">◱</span><span class="lbl">全包</span>
        </button>
      </el-tooltip>
      <el-tooltip content="半包选中（选中与框相交的对象）" placement="bottom">
        <button
          class="tool-btn"
          :class="{ active: tool.selectionMode === 'intersect' }"
          @click="tool.setSelectionMode('intersect')"
        >
          <span class="ico">◰</span><span class="lbl">半包</span>
        </button>
      </el-tooltip>
    </div>

    <div class="grow" />

    <!-- Zoom group -->
    <div class="tool-group" role="group" aria-label="缩放">
      <el-tooltip content="缩小" placement="bottom">
        <button class="tool-btn icon-only" @click="view?.zoomOut()">－</button>
      </el-tooltip>
      <span class="zoom">{{ Math.round(zoom * 100) }}%</span>
      <el-tooltip content="放大" placement="bottom">
        <button class="tool-btn icon-only" @click="view?.zoomIn()">＋</button>
      </el-tooltip>
      <el-tooltip content="实际大小" placement="bottom">
        <button class="tool-btn icon-only" @click="view?.zoomReset()">⟳</button>
      </el-tooltip>
      <el-tooltip content="适应屏幕（显示全部内容）" placement="bottom">
        <button class="tool-btn icon-only" @click="onFitAll">⛶</button>
      </el-tooltip>
      <el-tooltip content="定位到选中对象" placement="bottom">
        <button class="tool-btn icon-only" :disabled="!hasSel" @click="onFocusSelection">⊙</button>
      </el-tooltip>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getViewController, getCanvasElements } from '@/svg-core/canvas/useCanvas'
import { loadSvgInto } from '@/svg-core/canvas/createCanvas'
import { saveSvgText, newSvgText } from '@/persistence/svgIO'
import { canUndo, canRedo, undo, redo, withHistory } from '@/svg-core/commands/history'
import { useDocumentStore } from '@/stores/useDocumentStore'
import { useSelectionStore } from '@/svg-core/selection/useSelection'
import { useToolStore } from '@/stores/useToolStore'
import {
  useFormatPainter,
  snapshotStyle,
} from '@/svg-core/tools/formatPainter'
import {
  alignSelection,
  distributeSelection,
  reorderSelection,
} from '@/svg-core/commands/arrange'
import { basename } from '@/utils/pathutil'

const zoom = ref(1)
const view = computed(() => getViewController())
const doc = useDocumentStore()
const selection = useSelectionStore()
const tool = useToolStore()
const painter = useFormatPainter()

const painterMode = computed(() => painter.mode)

const hasSel = computed(() => {
  void selection.version
  return selection.hasSelection
})
const multiSel = computed(() => {
  void selection.version
  return selection.count >= 2
})
const trioSel = computed(() => {
  void selection.version
  return selection.count >= 3
})

let unsub: (() => void) | null = null

onMounted(() => {
  const id = window.setInterval(() => {
    const v = getViewController()
    if (v) zoom.value = v.get().zoom
  }, 250)
  unsub = () => window.clearInterval(id)
})

onBeforeUnmount(() => {
  unsub?.()
})

async function confirmDiscard(): Promise<boolean> {
  if (!doc.dirty) return true
  try {
    await ElMessageBox.confirm('当前文档有未保存的修改，是否继续？', '未保存的修改', {
      confirmButtonText: '继续',
      cancelButtonText: '取消',
      type: 'warning',
    })
    return true
  } catch {
    return false
  }
}

async function onNew() {
  if (!(await confirmDiscard())) return
  const elements = getCanvasElements()
  if (!elements) return
  loadSvgInto(elements.canvas, newSvgText(), elements.overlay)
  doc.setFilePath(null)
  doc.setTitle('未命名文档')
  doc.markClean()
  ElMessage.info('已新建文档')
}

async function onOpen() {
  if (!(await confirmDiscard())) return
  // 打开 only accepts our native .wsvg format. To pull a plain SVG into the
  // editor, the user goes through 导入 SVG, which keeps the existing
  // filter behaviour.
  const res = await window.viso.file.openDialog()
  if (res.cancelled || !res.path) return
  const elements = getCanvasElements()
  if (!elements) return
  try {
    loadSvgInto(elements.canvas, res.content, elements.overlay)
    doc.setFilePath(res.path)
    doc.setTitle(basename(res.path).replace(/\.(wsvg|svg)$/i, ''))
    doc.markClean()
    ElMessage.success(`已打开「${basename(res.path)}」`)
  } catch (err) {
    ElMessage.error((err as Error).message)
  }
}

/** Import-SVG: pull an external .svg into the current document. Right now
 *  we just swap the canvas contents (same as Open); splitting it out gives
 *  the toolbar a dedicated affordance and leaves room for a future "merge
 *  instead of replace" flow without changing button placement. */
async function onImportSvg() {
  const res = await window.viso.file.openDialog({ filterSvg: true })
  if (res.cancelled || !res.path) return
  const elements = getCanvasElements()
  if (!elements) return
  try {
    loadSvgInto(elements.canvas, res.content, elements.overlay)
    doc.setFilePath(null)
    doc.setTitle(basename(res.path).replace(/\.(wsvg|svg)$/i, ''))
    doc.markDirty()
    ElMessage.success(`已导入「${basename(res.path)}」`)
  } catch (err) {
    ElMessage.error((err as Error).message)
  }
}

async function onSave() {
  const elements = getCanvasElements()
  if (!elements) return
  const text = saveSvgText(elements.canvas)
  if (doc.filePath) {
    const r = await window.viso.file.save({ path: doc.filePath, content: text })
    if (!r.cancelled) {
      doc.markClean()
      ElMessage.success('已保存')
    }
  } else {
    const r = await window.viso.file.saveAs({
      content: text,
      currentPath: undefined,
    })
    if (!r.cancelled) {
      doc.setFilePath(r.path)
      doc.setTitle(basename(r.path).replace(/\.(wsvg|svg)$/i, ''))
      doc.markClean()
      ElMessage.success('已保存')
    }
  }
}

async function onExport(kind: string | number | object) {
  const k = String(kind)
  if (k === 'svg') return onExportSvg()
  if (k === 'png') return onExportPng()
  if (k === 'pdf') return onExportPdf()
  if (k === 'pdf-all') return onExportPdfAllPages()
}

async function onExportSvg() {
  const elements = getCanvasElements()
  if (!elements) return
  const svg = saveSvgText(elements.canvas)
  const r = await window.viso.export.svg({
    svg,
    defaultName: `${doc.title || '未命名'}.svg`,
  })
  if (!r.cancelled) ElMessage.success('SVG 已导出')
}

async function onExportPng() {
  const elements = getCanvasElements()
  if (!elements) return
  const svgText = saveSvgText(elements.canvas)
  const dataUrl = await svgTextToPngDataUrl(svgText)
  if (!dataUrl) {
    ElMessage.error('无法生成 PNG')
    return
  }
  const r = await window.viso.export.png({
    dataUrl,
    defaultName: `${doc.title || '未命名'}.png`,
  })
  if (!r.cancelled) ElMessage.success('PNG 已导出')
}

async function onExportPdf() {
  const elements = getCanvasElements()
  if (!elements) return
  const svgText = saveSvgText(elements.canvas)
  const dataUrl = await svgTextToPngDataUrl(svgText)
  if (!dataUrl) {
    ElMessage.error('无法生成 PDF')
    return
  }
  const parser = new DOMParser()
  const xmlDoc = parser.parseFromString(svgText, 'image/svg+xml')
  const vb = xmlDoc.documentElement.getAttribute('viewBox')?.split(/\s+/).map(Number) ?? []
  const widthPx = vb[2] || 1169
  const heightPx = vb[3] || 826
  const r = await window.viso.export.pdf({
    defaultName: `${doc.title || '未命名'}.pdf`,
    pngDataUrl: dataUrl,
    widthPx,
    heightPx,
  })
  if (!r.cancelled) ElMessage.success('PDF 已导出')
}

/**
 * Multi-page PDF export. Each `<g data-viso-page>` becomes its own page in
 * the output. We do this by serialising the document, then for each page
 * rebuilding a slim SVG that hides every other page (`display: none`),
 * rasterising it, and asking the main process to bundle the resulting
 * PNG buffers via pdf-lib. The user's currently-active page state and
 * pan/zoom view are not touched — all the slicing happens in detached
 * SVG strings, never in the live canvas.
 */
async function onExportPdfAllPages() {
  const elements = getCanvasElements()
  if (!elements) return
  const masterText = saveSvgText(elements.canvas)
  const parser = new DOMParser()
  const xmlDoc = parser.parseFromString(masterText, 'image/svg+xml')
  const root = xmlDoc.documentElement
  const pageEls = Array.from(root.querySelectorAll(':scope > g[data-viso-page]'))
  if (pageEls.length === 0) {
    ElMessage.warning('没有可导出的页面')
    return
  }
  const vb = root.getAttribute('viewBox')?.split(/\s+/).map(Number) ?? []
  const widthPx = vb[2] || 1169
  const heightPx = vb[3] || 826

  ElMessage.info(`正在导出 ${pageEls.length} 页…`)
  const pages: Array<{ pngDataUrl: string; widthPx: number; heightPx: number }> = []

  for (const target of pageEls) {
    // Build a per-page SVG string by toggling `display` on each page node.
    // We mutate clones so we don't disturb the master DOM the user is editing.
    const cloneRoot = root.cloneNode(true) as Element
    const cloned = Array.from(cloneRoot.querySelectorAll(':scope > g[data-viso-page]'))
    for (const c of cloned) {
      const isTarget = c.getAttribute('data-viso-page') === target.getAttribute('data-viso-page')
      ;(c as SVGElement).style.display = isTarget ? '' : 'none'
    }
    const serializer = new XMLSerializer()
    const pageSvgText = serializer.serializeToString(cloneRoot)
    const dataUrl = await svgTextToPngDataUrl(pageSvgText)
    if (!dataUrl) {
      ElMessage.error(`第 ${pages.length + 1} 页转换失败，导出已中止`)
      return
    }
    pages.push({ pngDataUrl: dataUrl, widthPx, heightPx })
  }

  const r = await window.viso.export.pdf({
    defaultName: `${doc.title || '未命名'}.pdf`,
    pages,
  })
  if (!r.cancelled) ElMessage.success(`PDF 已导出（共 ${pages.length} 页）`)
}

function svgTextToPngDataUrl(svgText: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    img.onload = () => {
      const parser = new DOMParser()
      const xmlDoc = parser.parseFromString(svgText, 'image/svg+xml')
      const root = xmlDoc.documentElement
      const vb = root.getAttribute('viewBox')?.split(/\s+/).map(Number) ?? []
      const w = vb[2] || img.naturalWidth || 1200
      const h = vb[3] || img.naturalHeight || 800
      const canvas = document.createElement('canvas')
      const scale = 2
      canvas.width = w * scale
      canvas.height = h * scale
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(url)
        resolve(null)
        return
      }
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    img.src = url
  })
}

function doUndo() {
  undo()
}

function doRedo() {
  redo()
}

/** Route toolbar clipboard buttons through the same keyboard handler the
 *  global Ctrl+C/X/V/D shortcuts use, so behaviour stays single-sourced. */
function synth(key: string) {
  const ev = new KeyboardEvent('keydown', { key, ctrlKey: true })
  window.dispatchEvent(ev)
}

function onDelete() {
  const els = selection.list()
  if (els.length === 0) return
  withHistory('delete', () => els.forEach((e) => e.remove()))
  selection.clear()
}

function onReorder(direction: 'front' | 'back') {
  const elements = getCanvasElements()
  if (!elements) return
  reorderSelection(elements, direction)
}

type AlignAxis = 'left' | 'right' | 'top' | 'bottom' | 'centerH' | 'centerV'
function onAlign(axis: AlignAxis) {
  const elements = getCanvasElements()
  if (!elements) return
  alignSelection(elements, axis)
}

function onDistribute(axis: 'horizontal' | 'vertical') {
  const elements = getCanvasElements()
  if (!elements) return
  distributeSelection(elements, axis)
}

/**
 * Toolbar entry-point for the format painter ("刷子").
 *
 *   - Already armed → cancel (acts as a toggle)
 *   - Otherwise → snapshot the current selection's style, arm single-shot
 *
 * Single selection only; if multiple shapes are selected we copy the
 * first one's style — matches Office's behaviour.
 */
function onFormatPainter() {
  if (painter.mode !== 'idle') {
    painter.disarm()
    return
  }
  const cells = selection.list()
  if (cells.length === 0) return
  painter.arm(snapshotStyle(cells[0]!), false)
}

/** Double-clicking arms the brush in sticky mode (paint multiple targets). */
function onFormatPainterSticky() {
  const cells = selection.list()
  if (cells.length === 0) return
  painter.arm(snapshotStyle(cells[0]!), true)
}

/**
 * Centre the view on every painted shape, picking a zoom that fits them in
 * the visible area. Useful when the user has dragged content far off-canvas
 * and lost track of where it went, or just wants an overview.
 */
function onFitAll() {
  const v = view.value
  const elements = getCanvasElements()
  if (!v || !elements) return
  let bbox: { x: number; y: number; width: number; height: number } | null = null
  try {
    const b = elements.canvas.getBBox()
    if (b.width > 0 && b.height > 0) bbox = { x: b.x, y: b.y, width: b.width, height: b.height }
  } catch {
    /* getBBox may throw on empty docs */
  }
  if (!bbox) {
    const vb = elements.canvas.viewBox.baseVal
    bbox = { x: vb.x, y: vb.y, width: vb.width, height: vb.height }
  }
  v.fitToScreen(bbox)
}

/**
 * Pan & zoom so the current selection sits in the middle of the viewport,
 * with a comfortable padding. Doesn't change the document — only the view.
 */
function onFocusSelection() {
  const v = view.value
  const elements = getCanvasElements()
  if (!v || !elements) return
  const cells = selection.list()
  if (cells.length === 0) return
  const boxes: Array<{ x: number; y: number; width: number; height: number }> = []
  for (const c of cells) {
    try {
      const b = c.getBBox()
      if (b.width > 0 || b.height > 0) {
        boxes.push({ x: b.x, y: b.y, width: b.width, height: b.height })
      }
    } catch {
      /* ignore detached */
    }
  }
  if (boxes.length === 0) return
  const minX = Math.min(...boxes.map((b) => b.x))
  const minY = Math.min(...boxes.map((b) => b.y))
  const maxX = Math.max(...boxes.map((b) => b.x + b.width))
  const maxY = Math.max(...boxes.map((b) => b.y + b.height))
  v.fitToScreen({ x: minX, y: minY, width: maxX - minX, height: maxY - minY })
}
</script>

<style scoped lang="scss">
.tool-bar {
  min-height: 44px;
  background: #2b2b2b;
  border-bottom: 1px solid var(--viso-panel-border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  padding: 4px 8px;
  gap: 4px 4px;
  row-gap: 4px;
}

.tool-group {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 2px;
  flex: 0 0 auto;
}

.tool-btn {
  min-height: 30px;
  background: transparent;
  color: var(--viso-text);
  border: 1px solid transparent;
  border-radius: 4px;
  cursor: pointer;
  padding: 4px 8px;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  line-height: 1;

  .ico {
    font-size: 14px;
  }

  .lbl {
    font-size: 12px;
  }

  &.icon-only {
    min-width: 30px;
    justify-content: center;
    padding: 0 6px;
    font-size: 14px;
  }

  &:hover:not(:disabled) {
    background: #3a3a3a;
    border-color: #444;
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &.active {
    background: rgba(64, 158, 255, 0.18);
    border-color: var(--viso-accent);
    color: var(--viso-accent);
  }
}

.tool-sep {
  width: 1px;
  height: 22px;
  background: #3a3a3a;
  margin: 0 4px;
  flex: 0 0 auto;
}

.grow {
  /* Stop forcing the zoom group onto its own line when the toolbar wraps —
   * we want a left-aligned flow where wrapped rows stay packed. The zoom
   * group will follow the last action group naturally. */
  flex: 0 0 auto;
  width: 0;
}

.zoom {
  color: var(--viso-text);
  font-size: 12px;
  min-width: 40px;
  text-align: center;
  user-select: none;
}
</style>
