<template>
  <div class="layer-panel">
    <div class="panel-header">
      <span>图层</span>
      <el-button size="small" text @click="onAdd">+ 新建</el-button>
    </div>
    <ul class="layer-list">
      <li
        v-for="l in reversedLayers"
        :key="l.id"
        :class="['layer-item', { active: l.id === activeId }]"
        :title="l.id === activeId ? '当前活跃图层' : '点击设为活跃图层'"
        @click="setActive(l.id)"
      >
        <button
          class="icon"
          :title="l.visible ? '隐藏' : '显示'"
          @click.stop="toggleVisible(l.id)"
        >
          {{ l.visible ? '👁' : '—' }}
        </button>
        <span class="name" @dblclick.stop="startRename(l.id, l.name)">
          <template v-if="renameId === l.id">
            <el-input
              v-model="renameValue"
              size="small"
              autofocus
              @keyup.enter="commitRename"
              @blur="commitRename"
            />
          </template>
          <template v-else>{{ l.name }}</template>
        </span>
        <button
          class="icon"
          :title="selectionCount > 0 ? '把选中对象移到此层' : '先选中对象再操作'"
          :disabled="selectionCount === 0"
          @click.stop="moveSelectionTo(l.id)"
        >
          ⇪
        </button>
        <button
          class="icon danger"
          title="删除"
          :disabled="layers.length <= 1"
          @click.stop="remove(l.id)"
        >
          ✕
        </button>
      </li>
    </ul>
    <div class="footer-hint">点击图层名设为活跃，新插入的形状会落到活跃图层</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getCanvasElements } from '@/svg-core/canvas/useCanvas'
import { SVG_NS } from '@/svg-core/canvas/createCanvas'
import { withHistory } from '@/svg-core/commands/history'
import { useSelectionStore } from '@/svg-core/selection/useSelection'
import { getActivePage } from '@/svg-core/dom/svgElement'

interface LayerInfo {
  id: string
  name: string
  visible: boolean
}

const selection = useSelectionStore()
const renameId = ref<string | null>(null)
const renameValue = ref('')
const bump = ref(0)

const selectionCount = computed(() => {
  void selection.version
  return selection.count
})

watch(
  () => selection.version,
  () => {
    bump.value++
  },
)

function activePage(): SVGGElement | null {
  const elements = getCanvasElements()
  if (!elements) return null
  return getActivePage(elements.canvas)
}

const layers = computed<LayerInfo[]>(() => {
  void bump.value
  const page = activePage()
  if (!page) return []
  return Array.from(page.querySelectorAll<SVGGElement>(':scope > g[data-viso-layer]')).map(
    (g) => ({
      id: g.getAttribute('data-viso-layer') ?? '',
      name: g.getAttribute('data-viso-layer-name') ?? '未命名',
      visible: g.style.display !== 'none',
    }),
  )
})

const reversedLayers = computed(() => [...layers.value].reverse())

const activeId = computed<string>(() => {
  void bump.value
  const page = activePage()
  if (!page) return ''
  const stored = page.getAttribute('data-viso-active-layer')
  if (stored && layers.value.some((l) => l.id === stored)) return stored
  // Default to the topmost visible layer (matches `ensureDefaultLayer`'s
  // fallback) so the highlight never points at a layer the inserter wouldn't
  // actually pick.
  for (let i = layers.value.length - 1; i >= 0; i--) {
    if (layers.value[i]!.visible) return layers.value[i]!.id
  }
  return layers.value[0]?.id ?? ''
})

function layerEl(id: string): SVGGElement | null {
  const page = activePage()
  if (!page) return null
  return page.querySelector<SVGGElement>(
    `:scope > g[data-viso-layer="${CSS.escape(id)}"]`,
  )
}

function setActive(id: string) {
  const page = activePage()
  if (!page) return
  page.setAttribute('data-viso-active-layer', id)
  bump.value++
}

function onAdd() {
  const page = activePage()
  if (!page) return
  const id = 'l_' + Math.random().toString(36).slice(2, 8)
  const layer = document.createElementNS(SVG_NS, 'g')
  layer.setAttribute('data-viso-layer', id)
  layer.setAttribute('data-viso-layer-name', `图层 ${layers.value.length + 1}`)
  withHistory('add-layer', () => {
    page.appendChild(layer)
  })
  // Newly-created layers feel most useful when they become the immediate
  // target for the next insertion.
  page.setAttribute('data-viso-active-layer', id)
  bump.value++
}

function toggleVisible(id: string) {
  const g = layerEl(id)
  if (!g) return
  withHistory('toggle-layer', () => {
    g.style.display = g.style.display === 'none' ? '' : 'none'
  })
  bump.value++
}

function remove(id: string) {
  if (layers.value.length <= 1) return
  const g = layerEl(id)
  if (!g) return
  withHistory('remove-layer', () => g.remove())
  // If we just removed the active layer, fall back to whatever the next
  // ensureDefaultLayer pass would pick.
  const page = activePage()
  if (page?.getAttribute('data-viso-active-layer') === id) {
    page.removeAttribute('data-viso-active-layer')
  }
  bump.value++
}

function moveSelectionTo(layerId: string) {
  if (selection.count === 0) return
  const target = layerEl(layerId)
  if (!target) return
  const cells = selection.list()
  withHistory('move-to-layer', () => {
    for (const c of cells) target.appendChild(c)
  })
  selection.version++
  bump.value++
}

function startRename(id: string, name: string) {
  renameId.value = id
  renameValue.value = name
}

function commitRename() {
  if (!renameId.value) return
  const g = layerEl(renameId.value)
  const next = renameValue.value.trim()
  if (g && next) {
    withHistory('rename-layer', () => g.setAttribute('data-viso-layer-name', next))
  }
  renameId.value = null
  bump.value++
}
</script>

<style scoped lang="scss">
.layer-panel {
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

.layer-list {
  list-style: none;
  padding: 4px 0;
  margin: 0;
  overflow: auto;
  flex: 1;
}

.layer-item {
  display: flex;
  align-items: center;
  padding: 4px 8px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  color: var(--viso-text);
  gap: 4px;
  border-left: 3px solid transparent;

  &:hover {
    background: #333;
  }

  &.active {
    background: #3a4b5e;
    color: #ffffff;
    border-left-color: var(--viso-accent);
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
      color: var(--viso-text);
    }

    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }

    &.danger:hover:not(:disabled) {
      color: #ff6b6b;
    }
  }
}

.footer-hint {
  font-size: 11px;
  color: var(--viso-text-muted);
  padding: 6px 8px;
  border-top: 1px solid #3a3a3a;
  line-height: 1.4;
}
</style>
