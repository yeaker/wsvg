import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'

const sharedAlias = {
  '@shared': resolve(__dirname, 'packages/shared/src'),
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/main',
      lib: {
        entry: resolve(__dirname, 'packages/main/src/index.ts'),
      },
    },
    resolve: { alias: sharedAlias },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/preload',
      lib: {
        entry: resolve(__dirname, 'packages/main/src/preload/index.ts'),
      },
    },
    resolve: { alias: sharedAlias },
  },
  renderer: {
    root: 'packages/renderer',
    plugins: [vue()],
    build: {
      outDir: resolve(__dirname, 'out/renderer'),
      emptyOutDir: true,
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'packages/renderer/index.html'),
        },
      },
    },
    resolve: {
      alias: {
        ...sharedAlias,
        '@': resolve(__dirname, 'packages/renderer/src'),
      },
    },
    server: {
      port: 5173,
    },
  },
})
