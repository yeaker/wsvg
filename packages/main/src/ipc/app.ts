import { app, ipcMain } from 'electron'
import { IpcChannel, type AppVersionInfo } from '@shared/ipc'

export function registerAppIpc(): void {
  ipcMain.handle(IpcChannel.APP_GET_VERSION, (): AppVersionInfo => {
    return {
      app: app.getVersion(),
      electron: process.versions.electron ?? '',
      chrome: process.versions.chrome ?? '',
      node: process.versions.node ?? '',
    }
  })

  ipcMain.handle(IpcChannel.APP_GET_PATHS, () => {
    return {
      userData: app.getPath('userData'),
      documents: app.getPath('documents'),
      temp: app.getPath('temp'),
    }
  })
}
