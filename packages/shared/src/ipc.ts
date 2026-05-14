/**
 * Shared IPC channel names & payload types.
 * Both main and renderer rely on this single source of truth.
 */

export const IpcChannel = {
  // App
  APP_GET_VERSION: 'app:getVersion',
  APP_GET_PATHS: 'app:getPaths',

  // File
  FILE_NEW: 'file:new',
  FILE_OPEN: 'file:open',
  FILE_OPEN_DIALOG: 'file:openDialog',
  FILE_SAVE: 'file:save',
  FILE_SAVE_AS: 'file:saveAs',
  FILE_SAVE_DIALOG: 'file:saveDialog',

  // Recent files
  RECENT_LIST: 'recent:list',
  RECENT_ADD: 'recent:add',
  RECENT_CLEAR: 'recent:clear',
  RECENT_CHANGED: 'recent:changed',

  // Export
  EXPORT_SVG: 'export:svg',
  EXPORT_PNG: 'export:png',
  EXPORT_PDF: 'export:pdf',

  // Stencil
  STENCIL_LIST_INSTALLED: 'stencil:listInstalled',
  STENCIL_INSTALL: 'stencil:install',
  STENCIL_UNINSTALL: 'stencil:uninstall',
  STENCIL_CHANGED: 'stencil:changed',

  // Menu bridging
  MENU_COMMAND: 'menu:command',

  // Window
  WINDOW_BEFORE_CLOSE: 'window:beforeClose',
} as const

export type IpcChannelType = (typeof IpcChannel)[keyof typeof IpcChannel]

// ---- Payload shapes ----

export interface AppVersionInfo {
  app: string
  electron: string
  chrome: string
  node: string
}

export interface FileReadResult {
  path: string
  content: string
  // Whether user cancelled the open dialog
  cancelled?: boolean
}

export interface FileWriteResult {
  path: string
  cancelled?: boolean
}

export interface RecentFileEntry {
  path: string
  title: string
  openedAt: string // ISO
}

export interface StencilPackInfo {
  id: string
  name: string
  version: string
  installPath: string
  builtIn: boolean
}

export interface StencilShapeBundle {
  entry: {
    key: string
    name: string
    category: string
    file: string
    preview?: string
    tags?: string[]
    defaultSize: { width: number; height: number }
  }
  definition: Record<string, unknown>
  previewDataUrl?: string
}

export interface StencilPackPayload {
  info: StencilPackInfo
  manifest: Record<string, unknown>
  shapes: StencilShapeBundle[]
}

export type MenuCommandId =
  | 'file.new'
  | 'file.open'
  | 'file.save'
  | 'file.saveAs'
  | 'file.importSvg'
  | 'file.exportSvg'
  | 'file.exportPng'
  | 'file.exportPdf'
  | 'edit.undo'
  | 'edit.redo'
  | 'edit.cut'
  | 'edit.copy'
  | 'edit.paste'
  | 'edit.delete'
  | 'edit.selectAll'
  | 'view.zoomIn'
  | 'view.zoomOut'
  | 'view.zoomReset'
  | 'view.fitToScreen'
  | 'help.about'

export interface MenuCommandPayload {
  id: MenuCommandId
  args?: Record<string, unknown>
}
