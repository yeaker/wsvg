import { app, ipcMain } from 'electron'
import { promises as fs } from 'node:fs'
import { join, dirname, resolve, relative } from 'node:path'
import { IpcChannel, type StencilPackInfo } from '@shared/ipc'

function builtInRoot(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'stencils')
  }
  // Dev: __dirname is out/main; reach back to repo root resources
  return join(__dirname, '../../resources/stencils')
}

function userRoot(): string {
  return join(app.getPath('userData'), 'stencils')
}

interface StencilPackPayload {
  info: StencilPackInfo
  manifest: Record<string, unknown>
  shapes: Array<{
    entry: Record<string, unknown>
    definition: Record<string, unknown>
    previewDataUrl?: string
  }>
}

async function readPackContents(
  dir: string,
  builtIn: boolean,
): Promise<StencilPackPayload | null> {
  try {
    const manifestPath = join(dir, 'manifest.json')
    const raw = await fs.readFile(manifestPath, 'utf-8')
    const manifest = JSON.parse(raw) as {
      id?: string
      name?: string
      version?: string
      shapes?: Array<{ file?: string; preview?: string }>
    }
    if (!manifest.id) return null

    const info: StencilPackInfo = {
      id: manifest.id,
      name: manifest.name ?? manifest.id,
      version: manifest.version ?? '0.0.0',
      installPath: dir,
      builtIn,
    }

    // Resolve each shape entry into its definition and optional preview.
    const shapes: StencilPackPayload['shapes'] = []
    for (const entry of manifest.shapes ?? []) {
      if (!entry.file) continue
      const safeRel = toSafeRelative(entry.file)
      if (!safeRel) continue
      const defPath = join(dir, safeRel)
      try {
        const defRaw = await fs.readFile(defPath, 'utf-8')
        const definition = JSON.parse(defRaw) as Record<string, unknown>

        let previewDataUrl: string | undefined
        if (entry.preview) {
          const previewRel = toSafeRelative(entry.preview)
          if (previewRel) {
            try {
              const pngBytes = await fs.readFile(join(dir, previewRel))
              previewDataUrl = `data:image/png;base64,${pngBytes.toString('base64')}`
            } catch {
              // preview is optional
            }
          }
        }

        shapes.push({
          entry: entry as unknown as Record<string, unknown>,
          definition,
          previewDataUrl,
        })
      } catch {
        // Skip malformed shape entries silently.
      }
    }

    return { info, manifest: manifest as Record<string, unknown>, shapes }
  } catch {
    return null
  }
}

/**
 * Prevent a malicious pack from escaping its install directory with
 * "../" segments.
 */
function toSafeRelative(rel: string): string | null {
  const resolved = resolve('/base', rel)
  const relBack = relative('/base', resolved)
  if (relBack.startsWith('..') || relBack.includes('..' + dirname('x').charAt(0))) {
    return null
  }
  return rel
}

async function listPacks(dir: string, builtIn: boolean): Promise<StencilPackPayload[]> {
  const out: StencilPackPayload[] = []
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const pack = await readPackContents(join(dir, entry.name), builtIn)
      if (pack) out.push(pack)
    }
  } catch {
    // Directory does not exist yet; that's fine.
  }
  return out
}

export function registerStencilIpc(): void {
  ipcMain.handle(IpcChannel.STENCIL_LIST_INSTALLED, async () => {
    const [builtIn, user] = await Promise.all([
      listPacks(builtInRoot(), true),
      listPacks(userRoot(), false),
    ])
    // If packs collide on id, user wins.
    const byId = new Map<string, StencilPackPayload>()
    for (const p of builtIn) byId.set(p.info.id, p)
    for (const p of user) byId.set(p.info.id, p)
    return [...byId.values()]
  })

  ipcMain.handle(IpcChannel.STENCIL_INSTALL, async (_event, _args: { zipPath: string }) => {
    // Pack install from zip: punted to a later milestone. We still accept the
    // IPC to keep the API surface stable.
    return { ok: false, reason: 'not_implemented' }
  })

  ipcMain.handle(IpcChannel.STENCIL_UNINSTALL, async (_event, args: { installPath: string }) => {
    await fs.rm(args.installPath, { recursive: true, force: true })
    return { ok: true }
  })
}
