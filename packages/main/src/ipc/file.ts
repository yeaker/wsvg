import { BrowserWindow, dialog, ipcMain } from 'electron'
import { promises as fs } from 'node:fs'
import { basename } from 'node:path'
import { FILE_EXT } from '@shared/constants'
import {
  IpcChannel,
  type FileReadResult,
  type FileWriteResult,
} from '@shared/ipc'

const FILE_FILTERS = [
  { name: 'Viso 文档 (*.wsvg)', extensions: [FILE_EXT] },
]

const SVG_FILTERS = [
  { name: 'SVG 文件 (*.svg)', extensions: ['svg'] },
]

function winFromEvent(event: Electron.IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender)
}

export function registerFileIpc(): void {
  ipcMain.handle(
    IpcChannel.FILE_OPEN_DIALOG,
    async (event, opts?: { filterSvg?: boolean }): Promise<FileReadResult> => {
      const win = winFromEvent(event)
      const { canceled, filePaths } = await dialog.showOpenDialog(win ?? undefined!, {
        title: '打开文件',
        properties: ['openFile'],
        filters: opts?.filterSvg ? SVG_FILTERS : FILE_FILTERS,
      })
      if (canceled || filePaths.length === 0) {
        return { path: '', content: '', cancelled: true }
      }
      const path = filePaths[0]!
      const content = await fs.readFile(path, 'utf-8')
      return { path, content }
    },
  )

  ipcMain.handle(
    IpcChannel.FILE_OPEN,
    async (_event, path: string): Promise<FileReadResult> => {
      const content = await fs.readFile(path, 'utf-8')
      return { path, content }
    },
  )

  ipcMain.handle(
    IpcChannel.FILE_SAVE,
    async (_event, args: { path: string; content: string }): Promise<FileWriteResult> => {
      await fs.writeFile(args.path, args.content, 'utf-8')
      return { path: args.path }
    },
  )

  ipcMain.handle(
    IpcChannel.FILE_SAVE_DIALOG,
    async (
      event,
      args: { content: string; defaultName?: string },
    ): Promise<FileWriteResult> => {
      const win = winFromEvent(event)
      const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined!, {
        title: '保存文件',
        defaultPath: args.defaultName ?? `未命名.${FILE_EXT}`,
        filters: FILE_FILTERS,
      })
      if (canceled || !filePath) {
        return { path: '', cancelled: true }
      }
      await fs.writeFile(filePath, args.content, 'utf-8')
      return { path: filePath }
    },
  )

  ipcMain.handle(
    IpcChannel.FILE_SAVE_AS,
    async (
      event,
      args: { content: string; currentPath?: string },
    ): Promise<FileWriteResult> => {
      const win = winFromEvent(event)
      const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined!, {
        title: '另存为',
        defaultPath: args.currentPath
          ? basename(args.currentPath)
          : `未命名.${FILE_EXT}`,
        filters: FILE_FILTERS,
      })
      if (canceled || !filePath) {
        return { path: '', cancelled: true }
      }
      await fs.writeFile(filePath, args.content, 'utf-8')
      return { path: filePath }
    },
  )
}
