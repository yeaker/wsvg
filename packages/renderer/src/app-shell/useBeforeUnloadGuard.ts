import { onMounted, onBeforeUnmount } from 'vue'
import { ElMessageBox } from 'element-plus'
import { useDocumentStore } from '@/stores/useDocumentStore'

/**
 * Intercept the window-close signal from the main process. When the
 * document is dirty we show a confirmation dialog; only after the user
 * clicks "关闭" do we tell main to actually destroy the window.
 */
export function useBeforeUnloadGuard() {
  const doc = useDocumentStore()
  let unsub: (() => void) | null = null
  let prompting = false

  async function onBeforeClose() {
    if (prompting) return
    if (!doc.dirty) {
      window.viso.window.respondBeforeClose({ canClose: true })
      return
    }
    prompting = true
    try {
      await ElMessageBox.confirm(
        '当前文档有未保存的修改，关闭后将会丢失。是否继续？',
        '未保存的修改',
        {
          confirmButtonText: '关闭',
          cancelButtonText: '取消',
          type: 'warning',
        },
      )
      window.viso.window.respondBeforeClose({ canClose: true })
    } catch {
      // User cancelled — leave the window open.
      window.viso.window.respondBeforeClose({ canClose: false })
    } finally {
      prompting = false
    }
  }

  onMounted(() => {
    unsub = window.viso.window.onBeforeClose(onBeforeClose)
  })

  onBeforeUnmount(() => {
    unsub?.()
    unsub = null
  })
}
