#!/usr/bin/env node
/**
 * Generate `build/logo.ico` from `build/logo.png`.
 *
 * Windows 10/11 only renders truly crisp taskbar icons when the source is
 * a multi-size `.ico` file. PNG-as-icon is acceptable for the in-process
 * BrowserWindow header, but the taskbar / start menu shortcuts pick up the
 * `.ico` and use GDI's nearest-neighbour resize on anything else — which
 * is why a single high-res PNG looks fuzzy at 16/24/32 px.
 *
 * Run with `pnpm icons` (or directly via node). The output overwrites any
 * existing `build/logo.ico`. Safe to commit the result.
 */
import { promises as fs } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import pngToIco from 'png-to-ico'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const projectRoot = join(__dirname, '..')

const sourcePng = join(projectRoot, 'build/logo.png')
const outIco = join(projectRoot, 'build/logo.ico')

try {
  await fs.access(sourcePng)
} catch {
  console.error(`[icons] source not found: ${sourcePng}`)
  process.exit(1)
}

/**
 * png-to-ico packs the PNG itself into the icon container at one size only
 * unless we feed it multiple buffers. We give it the single source and let
 * the library generate the 16/24/32/48/64/128/256 representations.
 */
const icoBuffer = await pngToIco([sourcePng])
await fs.writeFile(outIco, icoBuffer)
console.log(`[icons] wrote ${outIco} (${(icoBuffer.length / 1024).toFixed(1)} KB)`)
