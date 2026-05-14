import { ElMessage, ElMessageBox } from 'element-plus'
import { loadSvgInto } from '@/svg-core/canvas/createCanvas'
import { saveSvgText, newSvgText } from '@/persistence/svgIO'
import { getCanvasElements } from '@/svg-core/canvas/useCanvas'
import { useDocumentStore } from '@/stores/useDocumentStore'
import { basename } from '@/utils/pathutil'

/**
 * File-level actions shared between the toolbar, the native app menu, and
 * any other UI that wants to trigger them. Each function encapsulates the
 * full flow (confirm→dialog→apply→message) so callers don't duplicate code.
 */

async function confirmDiscard(): Promise<boolean> {
  const doc = useDocumentStore()
  if (!doc.dirty) return true
  try {
    await ElMessageBox.confirm(
      '当前文档有未保存的修改，继续将会丢失。',
      '确认继续？',
      { type: 'warning', confirmButtonText: '继续', cancelButtonText: '取消' },
    )
    return true
  } catch {
    return false
  }
}

export async function fileNew(): Promise<void> {
  if (!(await confirmDiscard())) return
  const elements = getCanvasElements()
  if (!elements) return
  const doc = useDocumentStore()
  loadSvgInto(elements.canvas, newSvgText(), elements.overlay)
  doc.setFilePath(null)
  doc.setTitle('未命名文档')
  doc.markClean()
  ElMessage.info('已新建文档')
}

export async function fileOpen(): Promise<void> {
  if (!(await confirmDiscard())) return
  const res = await window.viso.file.openDialog()
  if (res.cancelled || !res.path) return
  const elements = getCanvasElements()
  if (!elements) return
  const doc = useDocumentStore()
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

/** File→Import SVG: pull a plain `.svg` into the canvas. Kept separate from
 *  fileOpen so the latter can reject anything that isn't our native
 *  `.wsvg` format. */
export async function fileImportSvg(): Promise<void> {
  const res = await window.viso.file.openDialog({ filterSvg: true })
  if (res.cancelled || !res.path) return
  const elements = getCanvasElements()
  if (!elements) return
  const doc = useDocumentStore()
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

export async function fileSave(): Promise<void> {
  const elements = getCanvasElements()
  if (!elements) return
  const doc = useDocumentStore()
  const text = saveSvgText(elements.canvas)
  if (doc.filePath) {
    const r = await window.viso.file.save({ path: doc.filePath, content: text })
    if (!r.cancelled) {
      doc.markClean()
      ElMessage.success('已保存')
    }
  } else {
    await fileSaveAs()
  }
}

export async function fileSaveAs(): Promise<void> {
  const elements = getCanvasElements()
  if (!elements) return
  const doc = useDocumentStore()
  const text = saveSvgText(elements.canvas)
  const r = await window.viso.file.saveAs({
    content: text,
    currentPath: doc.filePath ?? undefined,
  })
  if (!r.cancelled) {
    doc.setFilePath(r.path)
    doc.setTitle(basename(r.path).replace(/\.(wsvg|svg)$/i, ''))
    doc.markClean()
    ElMessage.success('已另存为')
  }
}
