<template>
  <div class="page-panel">
    <div class="panel-header">
      <span>页面</span>
      <el-button size="small" text @click="onAdd">+ 新建</el-button>
    </div>
    <ul class="page-list">
      <li
        v-for="p in pages"
        :key="p.id"
        :class="['page-item', { active: p.id === activeId }]"
        @click="select(p.id)"
      >
        <span class="name" @dblclick="startRename(p.id, p.name)">
          <template v-if="renameId === p.id">
            <el-input
              v-model="renameValue"
              size="small"
              autofocus
              @keyup.enter="commitRename"
              @blur="commitRename"
            />
          </template>
          <template v-else>{{ p.name }}</template>
        </span>
        <button
          class="icon"
          title="删除"
          :disabled="pages.length <= 1"
          @click.stop="remove(p.id)"
        >
          ✕
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getCanvasElements, getViewController } from '@/svg-core/canvas/useCanvas'
import { SVG_NS } from '@/svg-core/canvas/createCanvas'
import { withHistory } from '@/svg-core/commands/history'
import { useSelectionStore } from '@/svg-core/selection/useSelection'

interface PageInfo {
  id: string
  name: string
}

const selection = useSelectionStore()
const renameId = ref<string | null>(null)
const renameValue = ref('')
const bump = ref(0)
const activeId = ref<string>('')

/** Per-page pan/zoom snapshots so users can hop between pages without
 *  losing where they were. Keyed by `data-viso-page` id. */
const viewByPage = new Map<string, { zoom: number; x: number; y: number }>()

const pages = computed<PageInfo[]>(() => {
  void bump.value
  const elements = getCanvasElements()
  if (!elements) return []
  return Array.from(elements.canvas.querySelectorAll<SVGGElement>(':scope > g[data-viso-page]')).map(
    (g) => ({
      id: g.getAttribute('data-viso-page') ?? '',
      name: g.getAttribute('data-viso-page-name') ?? '未命名',
    }),
  )
})

watch(
  () => selection.version,
  () => {
    bump.value++
  },
)

watch(
  pages,
  (list) => {
    if (!list.length) return
    if (!list.find((p) => p.id === activeId.value)) {
      activeId.value = list[0]!.id
      applyActive()
    }
  },
  { immediate: true },
)

function applyActive() {
  const elements = getCanvasElements()
  if (!elements) return
  // Mark the active page on the canvas root so `getActivePage()` (and
  // therefore every "insert here" code path) agrees with the panel.
  elements.canvas.setAttribute('data-viso-active-page', activeId.value)
  const all = elements.canvas.querySelectorAll<SVGGElement>(':scope > g[data-viso-page]')
  for (const g of Array.from(all)) {
    g.style.display = g.getAttribute('data-viso-page') === activeId.value ? '' : 'none'
  }
}

function select(id: string) {
  if (id === activeId.value) return
  // Snapshot the current page's pan/zoom before switching so we can put the
  // user back exactly where they were when they return.
  const view = getViewController()
  if (view && activeId.value) {
    viewByPage.set(activeId.value, view.get())
  }
  activeId.value = id
  applyActive()
  selection.clear()
  // Restore the new page's saved view, or reset to the default if we've
  // never visited it. Run on next tick so the page's display swap finishes
  // before panzoom recomputes.
  if (view) {
    queueMicrotask(() => {
      const saved = viewByPage.get(id)
      if (saved) {
        view.set(saved.zoom, saved.x, saved.y)
      } else {
        view.zoomReset()
      }
    })
  }
}

function onAdd() {
  const elements = getCanvasElements()
  if (!elements) return
  const id = 'p_' + Math.random().toString(36).slice(2, 8)
  const page = document.createElementNS(SVG_NS, 'g')
  page.setAttribute('data-viso-page', id)
  page.setAttribute('data-viso-page-name', `页 ${pages.value.length + 1}`)
  const layer = document.createElementNS(SVG_NS, 'g')
  layer.setAttribute('data-viso-layer', 'l1')
  layer.setAttribute('data-viso-layer-name', '图层 1')
  page.appendChild(layer)
  withHistory('add-page', () => {
    elements.canvas.appendChild(page)
  })
  bump.value++
  // Snapshot the previous page's view before jumping to the brand new one.
  const view = getViewController()
  if (view && activeId.value) {
    viewByPage.set(activeId.value, view.get())
  }
  activeId.value = id
  applyActive()
  if (view) {
    queueMicrotask(() => view.zoomReset())
  }
}

function remove(id: string) {
  if (pages.value.length <= 1) return
  const elements = getCanvasElements()
  if (!elements) return
  const page = elements.canvas.querySelector(
    `:scope > g[data-viso-page="${CSS.escape(id)}"]`,
  )
  if (!page) return
  withHistory('remove-page', () => page.remove())
  viewByPage.delete(id)
  bump.value++
  if (activeId.value === id) {
    activeId.value = pages.value[0]?.id ?? ''
    applyActive()
  }
}

function startRename(id: string, name: string) {
  renameId.value = id
  renameValue.value = name
}

function commitRename() {
  if (!renameId.value) return
  const elements = getCanvasElements()
  if (!elements) return
  const page = elements.canvas.querySelector(
    `:scope > g[data-viso-page="${CSS.escape(renameId.value)}"]`,
  )
  const next = renameValue.value.trim()
  if (page && next) {
    withHistory('rename-page', () =>
      page.setAttribute('data-viso-page-name', next),
    )
  }
  renameId.value = null
  bump.value++
}
</script>

<style scoped lang="scss">
.page-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--viso-text-muted);
  padding: 6px 2px;
  border-bottom: 1px solid #3a3a3a;
}

.page-list {
  list-style: none;
  padding: 4px 0;
  margin: 0;
  overflow: auto;
  flex: 1;
}

.page-item {
  display: flex;
  align-items: center;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  color: var(--viso-text);

  &:hover {
    background: #333;
  }

  &.active {
    background: #3a4b5e;
    color: #ffffff;
  }

  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .icon {
    width: 22px;
    height: 22px;
    background: transparent;
    border: none;
    color: var(--viso-text-muted);
    cursor: pointer;
    border-radius: 3px;

    &:hover {
      background: #444;
      color: #ff6b6b;
    }

    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
  }
}
</style>
