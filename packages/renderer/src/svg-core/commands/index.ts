import { commands, type CommandDef } from './registry'
import { undo, redo } from './history'
import {
  fileNew,
  fileOpen,
  fileImportSvg,
  fileSave,
  fileSaveAs,
} from '@/app-shell/fileActions'
import { getCanvasElements, getViewController } from '@/svg-core/canvas/useCanvas'

export { commands } from './registry'
export type { CommandDef, CommandContext } from './registry'

const cmd = (id: string, label: string, run: () => void | Promise<void>): CommandDef => ({
  id,
  label,
  execute: () => {
    void run()
  },
})

const stub = (id: string, label: string): CommandDef => ({
  id,
  label,
  execute: () => {
    console.info(`[commands] '${id}' is not yet implemented`)
  },
})

/**
 * View commands route through the canvas's view controller (panzoom-backed).
 * fitToScreen picks the canvas's actual painted bbox if available, falling
 * back to its viewBox so the command still works on an empty document.
 */
function viewZoomIn() {
  getViewController()?.zoomIn()
}
function viewZoomOut() {
  getViewController()?.zoomOut()
}
function viewZoomReset() {
  getViewController()?.zoomReset()
}
function viewFitToScreen() {
  const view = getViewController()
  const elements = getCanvasElements()
  if (!view || !elements) return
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
  view.fitToScreen(bbox)
}

export function registerAllCommands(): void {
  commands.registerAll([
    cmd('file.new', '新建', fileNew),
    cmd('file.open', '打开…', fileOpen),
    cmd('file.save', '保存', fileSave),
    cmd('file.saveAs', '另存为…', fileSaveAs),
    cmd('file.importSvg', '导入 SVG…', fileImportSvg),
    stub('file.exportSvg', '导出为 SVG…'),
    stub('file.exportPng', '导出为 PNG…'),
    stub('file.exportPdf', '导出为 PDF…'),
    cmd('edit.undo', '撤销', undo),
    cmd('edit.redo', '重做', redo),
    stub('edit.copy', '复制'),
    stub('edit.cut', '剪切'),
    stub('edit.paste', '粘贴'),
    stub('edit.delete', '删除'),
    stub('edit.duplicate', '再制'),
    stub('edit.selectAll', '全选'),
    cmd('view.zoomIn', '放大', viewZoomIn),
    cmd('view.zoomOut', '缩小', viewZoomOut),
    cmd('view.zoomReset', '实际大小', viewZoomReset),
    cmd('view.fitToScreen', '适应屏幕', viewFitToScreen),
    cmd('help.about', '关于 Viso', () => {
      // App.vue exposes the dialog opener on `window` for menu commands.
      const open = (window as unknown as { __visoOpenAbout?: () => void })
        .__visoOpenAbout
      open?.()
    }),
    stub('arrange.toFront', '置于顶层'),
    stub('arrange.toBack', '置于底层'),
    stub('arrange.alignLeft', '左对齐'),
    stub('arrange.alignRight', '右对齐'),
    stub('arrange.alignTop', '顶对齐'),
    stub('arrange.alignBottom', '底对齐'),
    stub('arrange.alignCenterH', '水平居中'),
    stub('arrange.alignCenterV', '垂直居中'),
    stub('arrange.distributeH', '水平等距分布'),
    stub('arrange.distributeV', '垂直等距分布'),
    stub('arrange.group', '成组'),
    stub('arrange.ungroup', '取消成组'),
  ])
}
