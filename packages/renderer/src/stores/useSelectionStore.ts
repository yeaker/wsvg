import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export type SelectedKind = 'node' | 'edge'

export interface SelectionEntry {
  id: string
  kind: SelectedKind
}

export const useSelectionStore = defineStore('selection', () => {
  const entries = ref<SelectionEntry[]>([])

  const ids = computed(() => entries.value.map((e) => e.id))
  const count = computed(() => entries.value.length)
  const single = computed(() => (entries.value.length === 1 ? entries.value[0]! : null))
  const hasSelection = computed(() => entries.value.length > 0)
  const hasNode = computed(() => entries.value.some((e) => e.kind === 'node'))
  const hasEdge = computed(() => entries.value.some((e) => e.kind === 'edge'))

  function replace(next: SelectionEntry[]) {
    entries.value = next
  }

  function clear() {
    entries.value = []
  }

  return {
    entries,
    ids,
    count,
    single,
    hasSelection,
    hasNode,
    hasEdge,
    replace,
    clear,
  }
})
