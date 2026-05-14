import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { AppVersionInfo, RecentFileEntry } from '@shared/ipc'

export const useAppStore = defineStore('app', () => {
  const versionInfo = ref<AppVersionInfo | null>(null)
  const recentFiles = ref<RecentFileEntry[]>([])
  const bootstrapped = ref(false)

  async function bootstrap() {
    if (bootstrapped.value) return
    try {
      versionInfo.value = await window.viso.app.getVersion()
    } catch (e) {
      console.error('[app] failed to fetch version info', e)
    }
    try {
      recentFiles.value = await window.viso.recent.list()
    } catch {
      // ignore — first launch
    }
    bootstrapped.value = true
  }

  return {
    versionInfo,
    recentFiles,
    bootstrapped,
    bootstrap,
  }
})
