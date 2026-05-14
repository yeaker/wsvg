import { defineStore } from 'pinia'
import { computed, markRaw, ref, shallowRef } from 'vue'
import { basename } from '@/utils/pathutil'
import type { DocSchema } from '@shared/index'
import { createEmptyDocument, createLayer, createPage } from '@/domain/factories'

type Document = DocSchema.VisoDocument
type Page = DocSchema.Page
type Layer = DocSchema.Layer

/**
 * Document store holds the full serialisable Document, the current file path,
 * and the active page / layer. The graph is *not* stored here — it is the
 * source of truth for cells on the active page. On page switch or save, we
 * project the graph back into the document.
 *
 * Document itself is wrapped in shallowRef+markRaw so Vue does not recursively
 * proxy every node/edge in memory.
 */
export const useDocumentStore = defineStore('document', () => {
  const docRef = shallowRef<Document>(markRaw(createEmptyDocument('0.0.1')))
  const filePath = ref<string | null>(null)
  const dirty = ref(false)
  const activePageId = ref<string>(docRef.value.pages[0]!.id)
  const activeLayerId = ref<string>(
    docRef.value.pages[0]!.layers[docRef.value.pages[0]!.layers.length - 1]!.id,
  )

  const document = computed(() => docRef.value)
  const title = computed(() => {
    if (filePath.value) return basename(filePath.value)
    return docRef.value.meta.title
  })
  const pages = computed(() => docRef.value.pages)
  const activePage = computed<Page>(() => {
    const page = docRef.value.pages.find((p) => p.id === activePageId.value)
    return page ?? docRef.value.pages[0]!
  })
  const layers = computed<Layer[]>(() => activePage.value.layers)

  function mutate(fn: (doc: Document) => Document | void) {
    const next = fn(docRef.value)
    docRef.value = markRaw(next ?? docRef.value)
  }

  function replaceDocument(next: Document, path: string | null = null) {
    docRef.value = markRaw(next)
    filePath.value = path
    dirty.value = false
    activePageId.value = next.pages[0]!.id
    activeLayerId.value =
      next.pages[0]!.layers[next.pages[0]!.layers.length - 1]!.id
  }

  /**
   * Replace a single page's cells (used after projecting the graph back).
   * Does NOT mark dirty — cell-level dirty comes from X6 events elsewhere.
   */
  function commitPage(pageId: string, next: Page) {
    mutate((doc) => ({
      ...doc,
      pages: doc.pages.map((p) => (p.id === pageId ? next : p)),
    }))
  }

  function addPage(name?: string) {
    const next = createPage({ name: name ?? `页 ${pages.value.length + 1}` })
    mutate((doc) => ({ ...doc, pages: [...doc.pages, next] }))
    dirty.value = true
    return next
  }

  function removePage(pageId: string) {
    if (pages.value.length <= 1) return false
    const idx = pages.value.findIndex((p) => p.id === pageId)
    if (idx < 0) return false
    mutate((doc) => ({ ...doc, pages: doc.pages.filter((p) => p.id !== pageId) }))
    if (activePageId.value === pageId) {
      activePageId.value = pages.value[Math.min(idx, pages.value.length - 1)]!.id
    }
    dirty.value = true
    return true
  }

  function renamePage(pageId: string, name: string) {
    mutate((doc) => ({
      ...doc,
      pages: doc.pages.map((p) => (p.id === pageId ? { ...p, name } : p)),
    }))
    dirty.value = true
  }

  function setActivePage(pageId: string) {
    activePageId.value = pageId
    const page = pages.value.find((p) => p.id === pageId)
    if (page && page.layers.length > 0) {
      activeLayerId.value = page.layers[page.layers.length - 1]!.id
    }
  }

  function addLayer(name?: string) {
    const layer = createLayer({ name: name ?? `图层 ${layers.value.length + 1}` })
    mutate((doc) => ({
      ...doc,
      pages: doc.pages.map((p) =>
        p.id === activePageId.value ? { ...p, layers: [...p.layers, layer] } : p,
      ),
    }))
    activeLayerId.value = layer.id
    dirty.value = true
    return layer
  }

  function removeLayer(layerId: string) {
    if (layers.value.length <= 1) return false
    mutate((doc) => ({
      ...doc,
      pages: doc.pages.map((p) =>
        p.id === activePageId.value
          ? { ...p, layers: p.layers.filter((l) => l.id !== layerId) }
          : p,
      ),
    }))
    if (activeLayerId.value === layerId) {
      const next = layers.value[layers.value.length - 1]
      if (next) activeLayerId.value = next.id
    }
    dirty.value = true
    return true
  }

  function updateLayer(layerId: string, patch: Partial<Layer>) {
    mutate((doc) => ({
      ...doc,
      pages: doc.pages.map((p) =>
        p.id === activePageId.value
          ? { ...p, layers: p.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)) }
          : p,
      ),
    }))
    dirty.value = true
  }

  function setActiveLayer(layerId: string) {
    activeLayerId.value = layerId
  }

  function setTitle(next: string) {
    mutate((doc) => ({ ...doc, meta: { ...doc.meta, title: next } }))
    dirty.value = true
  }

  function setFilePath(path: string | null) {
    filePath.value = path
  }

  function markDirty() {
    dirty.value = true
  }

  function markClean() {
    dirty.value = false
  }

  return {
    document,
    filePath,
    dirty,
    activePageId,
    activeLayerId,
    title,
    pages,
    activePage,
    layers,
    replaceDocument,
    commitPage,
    addPage,
    removePage,
    renamePage,
    setActivePage,
    addLayer,
    removeLayer,
    updateLayer,
    setActiveLayer,
    setTitle,
    setFilePath,
    markDirty,
    markClean,
  }
})
