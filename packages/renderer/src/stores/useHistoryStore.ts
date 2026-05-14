import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useHistoryStore = defineStore('history', () => {
  const canUndo = ref(false)
  const canRedo = ref(false)

  function update(next: { canUndo: boolean; canRedo: boolean }) {
    canUndo.value = next.canUndo
    canRedo.value = next.canRedo
  }

  return { canUndo, canRedo, update }
})
