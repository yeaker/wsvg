/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}

import type { VisoApi } from '../main/src/preload/index'

declare global {
  interface Window {
    viso: VisoApi
  }
}

export {}
