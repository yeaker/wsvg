import { app, BrowserWindow, ipcMain, nativeImage, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { APP_NAME } from '@shared/constants'
import { IpcChannel } from '@shared/ipc'
import { createAppMenu } from './menu/appMenu'
import { registerFileIpc } from './ipc/file'
import { registerAppIpc } from './ipc/app'
import { registerRecentIpc } from './ipc/recent'
import { registerExportIpc } from './ipc/export'
import { registerStencilIpc } from './ipc/stencil'

// Enforce single instance; forward second-instance args (e.g. .viso path).
const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
  app.quit()
}

app.setName(APP_NAME)
// Windows 10/11 needs an explicit AppUserModelID for the taskbar to pin
// against the right icon (otherwise it falls back to a generic Electron
// shell icon when jumping between dev/built builds).
if (process.platform === 'win32') {
  app.setAppUserModelId('com.viso.app')
}

let mainWindow: BrowserWindow | null = null
/** Window ids for which the renderer has already approved closing. Reset on
 *  every new window so each window gets a fresh chance to prompt. */
const approvedClose = new Set<number>()

/**
 * Renderer's verdict on a previously-asked WINDOW_BEFORE_CLOSE prompt.
 * Registered once at app start so re-created windows don't stack listeners.
 */
ipcMain.on(
  `${IpcChannel.WINDOW_BEFORE_CLOSE}:result`,
  (e, payload: { canClose: boolean }) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win) return
    if (payload.canClose) {
      approvedClose.add(win.id)
      // Re-issue close; the close handler sees the approval and lets it through.
      win.close()
    }
  },
)

function createMainWindow(): BrowserWindow {
  // Resolve the window/taskbar icon. On Windows, only `.ico` is rendered
  // crisply at every size the OS asks for (16/24/32/48 px taskbar, 256 px
  // alt-tab, etc.) because the file is a true multi-resolution container.
  // We prefer `build/logo.ico` (generated via `pnpm icons`) and fall back
  // to the PNG with software-rescaled representations on macOS/Linux —
  // those platforms accept PNGs natively and do their own filtering.
  const icoPath = join(__dirname, '../../build/logo.ico')
  const pngPath = join(__dirname, '../../build/logo.png')
  let icon: Electron.NativeImage | undefined
  if (process.platform === 'win32' && existsSync(icoPath)) {
    icon = nativeImage.createFromPath(icoPath)
  } else if (existsSync(pngPath)) {
    const source = nativeImage.createFromPath(pngPath)
    if (!source.isEmpty()) {
      icon = source.resize({ width: 256, height: 256, quality: 'best' })
      for (const size of [16, 24, 32, 48, 64, 128]) {
        const rep = source.resize({ width: size, height: size, quality: 'best' })
        icon.addRepresentation({
          scaleFactor: size / 16,
          width: size,
          height: size,
          buffer: rep.toPNG(),
        })
      }
    }
  }

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    backgroundColor: '#1e1e1e',
    title: APP_NAME,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.once('ready-to-show', () => {
    win.show()
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    // Route external links to the system browser; never open new Electron windows.
    shell.openExternal(url).catch(() => undefined)
    return { action: 'deny' }
  })

  // Dev mode: electron-vite injects ELECTRON_RENDERER_URL
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void win.loadURL(devUrl)
    // DevTools used to auto-open in dev for convenience, but it stole half
    // the workspace by default. Open it on demand with Ctrl/Cmd+Shift+I or
    // via the View menu instead.
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // Intercept every close attempt — taskbar X, system menu Close, the
  // "退出" menu item (`role: 'quit'` → `app.quit()` → close on each
  // window), and Alt+F4 all land here. We pause the close, ask the
  // renderer to confirm if the document is dirty, and only let the close
  // proceed after the renderer signals back.
  win.on('close', (event) => {
    if (approvedClose.has(win.id)) return
    event.preventDefault()
    if (!win.webContents.isDestroyed()) {
      win.webContents.send(IpcChannel.WINDOW_BEFORE_CLOSE)
    }
  })

  win.on('closed', () => {
    approvedClose.delete(win.id)
    if (mainWindow === win) mainWindow = null
  })

  return win
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  }
})

void app.whenReady().then(() => {
  registerAppIpc()
  registerFileIpc()
  registerRecentIpc()
  registerExportIpc()
  registerStencilIpc()

  mainWindow = createMainWindow()
  createAppMenu(mainWindow)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow()
      if (mainWindow) createAppMenu(mainWindow)
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
