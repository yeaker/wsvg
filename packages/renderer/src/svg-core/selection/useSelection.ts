import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'

/**
 * Selection model for the SVG editor. We store plain SVG DOM references; the
 * shallowRef + manual reactivity trigger keeps Vue from trying to proxy SVG
 * nodes (which would be catastrophic for perf).
 */
export const useSelectionStore = defineStore('selection', () => {
  const elementsRef = shallowRef<Set<SVGGraphicsElement>>(new Set())
  const version = ref(0)

  const hasSelection = computed(() => {
    void version.value
    return elementsRef.value.size > 0
  })
  const count = computed(() => {
    void version.value
    return elementsRef.value.size
  })
  const single = computed<SVGGraphicsElement | null>(() => {
    void version.value
    if (elementsRef.value.size !== 1) return null
    return [...elementsRef.value][0]!
  })

  function replace(next: SVGGraphicsElement[]): void {
    elementsRef.value = new Set(next)
    version.value++
  }

  function add(el: SVGGraphicsElement): void {
    const s = new Set(elementsRef.value)
    s.add(el)
    elementsRef.value = s
    version.value++
  }

  function toggle(el: SVGGraphicsElement): void {
    const s = new Set(elementsRef.value)
    if (s.has(el)) s.delete(el)
    else s.add(el)
    elementsRef.value = s
    version.value++
  }

  function clear(): void {
    if (elementsRef.value.size === 0) return
    elementsRef.value = new Set()
    version.value++
  }

  function has(el: SVGGraphicsElement): boolean {
    return elementsRef.value.has(el)
  }

  function list(): SVGGraphicsElement[] {
    return [...elementsRef.value]
  }

  return {
    version, // expose so external code can watch for changes
    hasSelection,
    count,
    single,
    replace,
    add,
    toggle,
    clear,
    has,
    list,
  }
})
