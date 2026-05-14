import { contextBridge, ipcRenderer } from 'electron'
import {
  IpcChannel,
  type AppVersionInfo,
  type FileReadResult,
  type FileWriteResult,
  type MenuCommandPayload,
  type RecentFileEntry,
  type StencilPackPayload,
} from '@shared/ipc'

/**
 * White-listed API exposed to the renderer.
 *
 * Security rules:
 *  - Never forward ipcRenderer directly.
 *  - Every function validates intent through a fixed channel name.
 *  - Listeners return an unsubscribe function so Vue can clean up.
 */

const api = {
  app: {
    getVersion: (): Promise<AppVersionInfo> => ipcRenderer.invoke(IpcChannel.APP_GET_VERSION),
    getPaths: (): Promise<{ userData: string; documents: string; temp: string }> =>
      ipcRenderer.invoke(IpcChannel.APP_GET_PATHS),

    onMenuCommand: (handler: (payload: MenuCommandPayload) => void): (() => void) => {
      const listener = (_e: Electron.IpcRendererEvent, p: MenuCommandPayload) => handler(p)
      ipcRenderer.on(IpcChannel.MENU_COMMAND, listener)
      return () => ipcRenderer.removeListener(IpcChannel.MENU_COMMAND, listener)
    },
  },

  window: {
    /** Subscribe to the main process's pre-close ping. The handler must
     *  eventually call `respondBeforeClose({ canClose })` so the main
     *  process knows whether to destroy the window or cancel the close. */
    onBeforeClose: (handler: () => void): (() => void) => {
      const listener = () => handler()
      ipcRenderer.on(IpcChannel.WINDOW_BEFORE_CLOSE, listener)
      return () => ipcRenderer.removeListener(IpcChannel.WINDOW_BEFORE_CLOSE, listener)
    },
    respondBeforeClose: (payload: { canClose: boolean }): void => {
      ipcRenderer.send(`${IpcChannel.WINDOW_BEFORE_CLOSE}:result`, payload)
    },
  },

  file: {
    openDialog: (opts?: { filterSvg?: boolean }): Promise<FileReadResult> =>
      ipcRenderer.invoke(IpcChannel.FILE_OPEN_DIALOG, opts),
    open: (path: string): Promise<FileReadResult> =>
      ipcRenderer.invoke(IpcChannel.FILE_OPEN, path),
    save: (args: { path: string; content: string }): Promise<FileWriteResult> =>
      ipcRenderer.invoke(IpcChannel.FILE_SAVE, args),
    saveDialog: (args: { content: string; defaultName?: string }): Promise<FileWriteResult> =>
      ipcRenderer.invoke(IpcChannel.FILE_SAVE_DIALOG, args),
    saveAs: (args: { content: string; currentPath?: string }): Promise<FileWriteResult> =>
      ipcRenderer.invoke(IpcChannel.FILE_SAVE_AS, args),
  },

  recent: {
    list: (): Promise<RecentFileEntry[]> => ipcRenderer.invoke(IpcChannel.RECENT_LIST),
    add: (entry: RecentFileEntry): Promise<RecentFileEntry[]> =>
      ipcRenderer.invoke(IpcChannel.RECENT_ADD, entry),
    clear: (): Promise<RecentFileEntry[]> => ipcRenderer.invoke(IpcChannel.RECENT_CLEAR),
  },

  export: {
    svg: (args: { svg: string; defaultName: string }): Promise<FileWriteResult> =>
      ipcRenderer.invoke(IpcChannel.EXPORT_SVG, args),
    png: (args: { dataUrl: string; defaultName: string }): Promise<FileWriteResult> =>
      ipcRenderer.invoke(IpcChannel.EXPORT_PNG, args),
    pdf: (args: {
      defaultName: string
      pngDataUrl?: string
      widthPx?: number
      heightPx?: number
      /** Optional multi-page payload. When provided, each entry becomes
       *  one PDF page in order. Takes precedence over `pngDataUrl`. */
      pages?: Array<{ pngDataUrl: string; widthPx: number; heightPx: number }>
    }): Promise<FileWriteResult> =>
      ipcRenderer.invoke(IpcChannel.EXPORT_PDF, args),
  },

  stencil: {
    listInstalled: (): Promise<StencilPackPayload[]> =>
      ipcRenderer.invoke(IpcChannel.STENCIL_LIST_INSTALLED),
    install: (args: { zipPath: string }) =>
      ipcRenderer.invoke(IpcChannel.STENCIL_INSTALL, args),
    uninstall: (args: { installPath: string }) =>
      ipcRenderer.invoke(IpcChannel.STENCIL_UNINSTALL, args),
  },
} as const

export type VisoApi = typeof api

// contextIsolation = true → must use contextBridge
contextBridge.exposeInMainWorld('viso', api)
