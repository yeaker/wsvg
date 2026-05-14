import { Menu, BrowserWindow, app, type MenuItemConstructorOptions } from 'electron'
import { IpcChannel, type MenuCommandId } from '@shared/ipc'

function send(window: BrowserWindow | null, id: MenuCommandId) {
  if (!window) return
  window.webContents.send(IpcChannel.MENU_COMMAND, { id })
}

export function createAppMenu(mainWindow: BrowserWindow | null): Menu {
  const isMac = process.platform === 'darwin'

  const fileSubmenu: MenuItemConstructorOptions[] = [
    { label: '新建', accelerator: 'CmdOrCtrl+N', click: () => send(mainWindow, 'file.new') },
    { label: '打开…', accelerator: 'CmdOrCtrl+O', click: () => send(mainWindow, 'file.open') },
    { type: 'separator' },
    { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => send(mainWindow, 'file.save') },
    {
      label: '另存为…',
      accelerator: 'CmdOrCtrl+Shift+S',
      click: () => send(mainWindow, 'file.saveAs'),
    },
    { type: 'separator' },
    {
      label: '导入 SVG…',
      click: () => send(mainWindow, 'file.importSvg'),
    },
    {
      label: '导出',
      submenu: [
        { label: '导出为 SVG…', click: () => send(mainWindow, 'file.exportSvg') },
        { label: '导出为 PNG…', click: () => send(mainWindow, 'file.exportPng') },
        { label: '导出为 PDF…', click: () => send(mainWindow, 'file.exportPdf') },
      ],
    },
    { type: 'separator' },
    isMac ? { role: 'close', label: '关闭窗口' } : { role: 'quit', label: '退出' },
  ]

  const editSubmenu: MenuItemConstructorOptions[] = [
    { label: '撤销', accelerator: 'CmdOrCtrl+Z', click: () => send(mainWindow, 'edit.undo') },
    {
      label: '重做',
      accelerator: isMac ? 'Cmd+Shift+Z' : 'Ctrl+Y',
      click: () => send(mainWindow, 'edit.redo'),
    },
    { type: 'separator' },
    { label: '剪切', accelerator: 'CmdOrCtrl+X', click: () => send(mainWindow, 'edit.cut') },
    { label: '复制', accelerator: 'CmdOrCtrl+C', click: () => send(mainWindow, 'edit.copy') },
    { label: '粘贴', accelerator: 'CmdOrCtrl+V', click: () => send(mainWindow, 'edit.paste') },
    { label: '删除', accelerator: 'Delete', click: () => send(mainWindow, 'edit.delete') },
    {
      label: '全选',
      accelerator: 'CmdOrCtrl+A',
      click: () => send(mainWindow, 'edit.selectAll'),
    },
  ]

  const viewSubmenu: MenuItemConstructorOptions[] = [
    { label: '放大', accelerator: 'CmdOrCtrl+=', click: () => send(mainWindow, 'view.zoomIn') },
    { label: '缩小', accelerator: 'CmdOrCtrl+-', click: () => send(mainWindow, 'view.zoomOut') },
    {
      label: '实际大小',
      accelerator: 'CmdOrCtrl+0',
      click: () => send(mainWindow, 'view.zoomReset'),
    },
    {
      label: '适应屏幕',
      accelerator: 'CmdOrCtrl+1',
      click: () => send(mainWindow, 'view.fitToScreen'),
    },
    { type: 'separator' },
    { role: 'reload', label: '重新加载' },
    { role: 'toggleDevTools', label: '开发者工具' },
    { type: 'separator' },
    { role: 'togglefullscreen', label: '全屏' },
  ]

  const helpSubmenu: MenuItemConstructorOptions[] = [
    { label: '关于 WSVG', click: () => send(mainWindow, 'help.about') },
  ]

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const, label: `关于 ${app.name}` },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    { label: '文件', submenu: fileSubmenu },
    { label: '编辑', submenu: editSubmenu },
    { label: '视图', submenu: viewSubmenu },
    { label: '帮助', submenu: helpSubmenu },
  ]

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
  return menu
}
