import { BrowserWindow, dialog, ipcMain } from 'electron'
import { promises as fs } from 'node:fs'
import { IpcChannel } from '@shared/ipc'

function winFromEvent(event: Electron.IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender)
}

async function saveViaDialog(
  event: Electron.IpcMainInvokeEvent,
  args: { defaultName: string; data: Buffer | string; filters: Electron.FileFilter[] },
) {
  const win = winFromEvent(event)
  const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined!, {
    title: '导出',
    defaultPath: args.defaultName,
    filters: args.filters,
  })
  if (canceled || !filePath) {
    return { path: '', cancelled: true }
  }
  const payload = typeof args.data === 'string' ? args.data : args.data
  await fs.writeFile(filePath, payload as Parameters<typeof fs.writeFile>[1])
  return { path: filePath }
}

export function registerExportIpc(): void {
  ipcMain.handle(IpcChannel.EXPORT_SVG, async (event, args: { svg: string; defaultName: string }) => {
    return saveViaDialog(event, {
      defaultName: args.defaultName,
      data: args.svg,
      filters: [{ name: 'SVG', extensions: ['svg'] }],
    })
  })

  ipcMain.handle(
    IpcChannel.EXPORT_PNG,
    async (event, args: { dataUrl: string; defaultName: string }) => {
      // dataUrl is like "data:image/png;base64,XXX"
      const base64 = args.dataUrl.replace(/^data:image\/png;base64,/, '')
      const buf = Buffer.from(base64, 'base64')
      return saveViaDialog(event, {
        defaultName: args.defaultName,
        data: buf,
        filters: [{ name: 'PNG', extensions: ['png'] }],
      })
    },
  )

  ipcMain.handle(
    IpcChannel.EXPORT_PDF,
    async (
      event,
      args: {
        defaultName: string
        pngDataUrl?: string
        widthPx?: number
        heightPx?: number
        // Multi-page: each entry becomes one PDF page in order. Takes
        // precedence over `pngDataUrl` when present.
        pages?: Array<{ pngDataUrl: string; widthPx: number; heightPx: number }>
      },
    ) => {
      const win = winFromEvent(event)
      if (!win) return { path: '', cancelled: true }

      const { PDFDocument } = await import('pdf-lib')

      // Multi-page export: embed each rasterised page in order. Each page
      // keeps its own dimensions, so a document mixing landscape and
      // portrait pages renders correctly.
      if (args.pages && args.pages.length > 0) {
        const pdf = await PDFDocument.create()
        for (const p of args.pages) {
          const base64 = p.pngDataUrl.replace(/^data:image\/png;base64,/, '')
          const png = await pdf.embedPng(Buffer.from(base64, 'base64'))
          const page = pdf.addPage([p.widthPx, p.heightPx])
          page.drawImage(png, { x: 0, y: 0, width: p.widthPx, height: p.heightPx })
        }
        const bytes = await pdf.save()
        return saveViaDialog(event, {
          defaultName: args.defaultName,
          data: Buffer.from(bytes),
          filters: [{ name: 'PDF', extensions: ['pdf'] }],
        })
      }

      // Single-page path (existing behaviour): one PNG → one-page PDF.
      if (args.pngDataUrl) {
        const base64 = args.pngDataUrl.replace(/^data:image\/png;base64,/, '')
        const pngBytes = Buffer.from(base64, 'base64')
        const pdf = await PDFDocument.create()
        const png = await pdf.embedPng(pngBytes)
        const width = args.widthPx ?? png.width
        const height = args.heightPx ?? png.height
        const page = pdf.addPage([width, height])
        page.drawImage(png, { x: 0, y: 0, width, height })
        const bytes = await pdf.save()
        return saveViaDialog(event, {
          defaultName: args.defaultName,
          data: Buffer.from(bytes),
          filters: [{ name: 'PDF', extensions: ['pdf'] }],
        })
      }

      // Fallback: print the whole window.
      const pdfBuffer = await win.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        landscape: true,
      })
      return saveViaDialog(event, {
        defaultName: args.defaultName,
        data: pdfBuffer,
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      })
    },
  )
}
