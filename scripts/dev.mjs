#!/usr/bin/env node
// Dev launcher that strips Trae/VSCode injected env vars which would otherwise
// force our bundled Electron into ELECTRON_RUN_AS_NODE mode.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

const stripKeys = [
  'ELECTRON_RUN_AS_NODE',
  'ELECTRON_FORCE_IS_PACKAGED',
  'VSCODE_RUN_IN_ELECTRON',
  'VSCODE_PID',
  'VSCODE_IPC_HOOK',
  'VSCODE_NLS_CONFIG',
  'VSCODE_HANDLES_UNCAUGHT_ERRORS',
  'VSCODE_CODE_CACHE_PATH',
  'ICUBE_IS_ELECTRON',
  'ICUBE_ELECTRON_PATH',
  'ICUBE_PID',
  'ICUBE_IPC_HOOK',
  'ICUBE_NLS_CONFIG',
  'ICUBE_HANDLES_UNCAUGHT_ERRORS',
  'ICUBE_CODE_CACHE_PATH',
]

const env = { ...process.env }
for (const key of stripKeys) delete env[key]

const mode = process.argv[2] ?? 'dev'
const cli = resolve(__dirname, '../node_modules/electron-vite/bin/electron-vite.js')

const ps = spawn(process.execPath, [cli, mode], {
  stdio: 'inherit',
  env,
  shell: false,
  cwd: resolve(__dirname, '..'),
})
ps.on('exit', (code) => process.exit(code ?? 0))
