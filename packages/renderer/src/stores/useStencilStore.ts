import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * M1 stub: shape packs will be rewired to SVG-template registration in M6.
 */
export const useStencilStore = defineStore('stencil', () => {
  const loaded = ref(false)
  const loading = ref(false)
  const errors = ref<string[]>([])
  const packs = ref<unknown[]>([])

  async function refresh() {
    loaded.value = true
  }

  function hasPack(_id: string): boolean {
    void _id
    return false
  }

  return { loaded, loading, errors, packs, refresh, hasPack }
})
