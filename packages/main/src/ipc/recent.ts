import { app, ipcMain } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { IpcChannel, type RecentFileEntry } from '@shared/ipc'

const FILE_NAME = 'recent-files.json'
const LIMIT = 20

function storePath(): string {
  return join(app.getPath('userData'), FILE_NAME)
}

async function read(): Promise<RecentFileEntry[]> {
  try {
    const raw = await fs.readFile(storePath(), 'utf-8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function write(list: RecentFileEntry[]): Promise<void> {
  await fs.writeFile(storePath(), JSON.stringify(list, null, 2), 'utf-8')
}

export function registerRecentIpc(): void {
  ipcMain.handle(IpcChannel.RECENT_LIST, () => read())

  ipcMain.handle(IpcChannel.RECENT_ADD, async (_event, entry: RecentFileEntry) => {
    const list = await read()
    const filtered = list.filter((e) => e.path !== entry.path)
    filtered.unshift(entry)
    const trimmed = filtered.slice(0, LIMIT)
    await write(trimmed)
    return trimmed
  })

  ipcMain.handle(IpcChannel.RECENT_CLEAR, async () => {
    await write([])
    return []
  })
}
