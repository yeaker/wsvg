<template>
  <div class="stencil-panel">
    <div class="panel-header">形状库</div>
    <div class="search-wrap">
      <el-input v-model="keyword" placeholder="搜索…" size="small" clearable />
    </div>
    <div class="categories">
      <div v-for="group in visibleCategories" :key="group.id" class="category">
        <div class="cat-title">{{ group.name }}</div>
        <div class="cat-body">
          <div
            v-for="s in group.shapes"
            :key="s.key"
            class="shape-card"
            :title="s.name"
            draggable="true"
            @dragstart="(e) => onDragStart(e, s)"
            @dblclick="insertAtCenter(s)"
          >
            <div class="shape-preview" v-html="s.preview" />
            <div class="shape-name">{{ s.name }}</div>
          </div>
        </div>
      </div>
      <div v-if="visibleCategories.length === 0" class="empty">
        没有匹配的形状
      </div>
    </div>
    <div class="footer">按住拖入画布或双击插入</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BUILTIN_SHAPES,
  SHAPE_CATEGORIES,
  type ShapeTemplate,
} from '@/svg-core/shapes/registry'
import { getCanvasElements } from '@/svg-core/canvas/useCanvas'
import { ensureDefaultLayer, isSelectable } from '@/svg-core/dom/svgElement'
import { withHistory } from '@/svg-core/commands/history'
import { useSelectionStore } from '@/svg-core/selection/useSelection'
import { SVG_NS } from '@/svg-core/canvas/createCanvas'

const keyword = ref('')
const selection = useSelectionStore()

interface Category {
  id: string
  name: string
  shapes: ShapeTemplate[]
}

const visibleCategories = computed<Category[]>(() => {
  const kw = keyword.value.trim().toLowerCase()
  const groups = new Map<string, Category>()
  for (const s of BUILTIN_SHAPES) {
    if (kw && !s.name.toLowerCase().includes(kw) && !s.key.toLowerCase().includes(kw)) continue
    const name = SHAPE_CATEGORIES[s.category] ?? s.category
    let g = groups.get(s.category)
    if (!g) {
      g = { id: s.category, name, shapes: [] }
      groups.set(s.category, g)
    }
    g.shapes.push(s)
  }
  return [...groups.values()]
})

function onDragStart(e: DragEvent, s: ShapeTemplate) {
  if (!e.dataTransfer) return
  e.dataTransfer.setData('application/x-viso-shape', s.key)
  e.dataTransfer.effectAllowed = 'copy'
}

function insertAtCenter(s: ShapeTemplate) {
  const elements = getCanvasElements()
  if (!elements) return
  const canvas = elements.canvas
  const viewBox = canvas.viewBox.baseVal
  const cx = viewBox.x + viewBox.width / 2
  const cy = viewBox.y + viewBox.height / 2
  placeShape(s, cx - s.width / 2, cy - s.height / 2)
}

function placeShape(s: ShapeTemplate, x: number, y: number) {
  const elements = getCanvasElements()
  if (!elements) return
  const layer = ensureDefaultLayer(elements.canvas)
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="${SVG_NS}">${s.markup}</svg>`,
    'image/svg+xml',
  )
  const fragment = doc.documentElement.firstElementChild
  if (!fragment) return
  const imported = elements.canvas.ownerDocument.importNode(
    fragment,
    true,
  ) as SVGGraphicsElement
  // Wrap in a transform to place. Simpler than rewriting all child coords.
  const wrapper = elements.canvas.ownerDocument.createElementNS(SVG_NS, 'g')
  wrapper.setAttribute('transform', `translate(${x} ${y})`)
  wrapper.setAttribute('data-viso-id', 'n_' + Math.random().toString(36).slice(2, 10))
  wrapper.appendChild(imported)
  withHistory('insert-shape', () => {
    layer.appendChild(wrapper)
  })
  if (isSelectable(wrapper)) {
    selection.replace([wrapper])
  }
}

// Expose a hook so the canvas-level drop handler can call us.
;(window as unknown as { __visoPlaceShape?: (key: string, x: number, y: number) => void }).__visoPlaceShape = (
  key,
  x,
  y,
) => {
  const s = BUILTIN_SHAPES.find((sh) => sh.key === key)
  if (!s) return
  placeShape(s, x - s.width / 2, y - s.height / 2)
}
</script>

<style scoped lang="scss">
.stencil-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 8px;
  gap: 8px;
}

.panel-header {
  font-weight: 600;
  color: var(--viso-text);
  font-size: 13px;
}

.categories {
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.category {
  .cat-title {
    font-size: 12px;
    color: var(--viso-text-muted);
    margin-bottom: 6px;
  }

  .cat-body {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }
}

.shape-card {
  background: #2e2e2e;
  border: 1px solid #3a3a3a;
  border-radius: 4px;
  padding: 6px 4px;
  text-align: center;
  cursor: grab;

  &:hover {
    background: #3a3a3a;
    border-color: #4a4a4a;
  }

  &:active {
    cursor: grabbing;
  }
}

.shape-preview {
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;

  :deep(svg) {
    max-width: 100%;
    max-height: 100%;
  }
}

.shape-name {
  font-size: 11px;
  color: var(--viso-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.footer {
  font-size: 11px;
  color: var(--viso-text-muted);
  text-align: center;
  padding: 4px 0;
}

.empty {
  font-size: 12px;
  color: var(--viso-text-muted);
  text-align: center;
  padding: 24px 0;
}
</style>
