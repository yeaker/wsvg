<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="ctx-menu"
      :style="{ left: pos.x + 'px', top: pos.y + 'px' }"
      @contextmenu.prevent
    >
      <div
        v-for="(item, i) in items"
        :key="i"
        :class="['ctx-item', { sep: item.sep, disabled: item.disabled }]"
        @click="onClick(item)"
      >
        <template v-if="!item.sep">
          <span class="label">{{ item.label }}</span>
          <span v-if="item.shortcut" class="shortcut">{{ item.shortcut }}</span>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { getCanvasElements } from '@/svg-core/canvas/useCanvas'
import { useSelectionStore } from '@/svg-core/selection/useSelection'
import { withHistory } from '@/svg-core/commands/history'
import {
  alignSelection,
  distributeSelection,
  reorderSelection,
} from '@/svg-core/commands/arrange'
import { undo, redo } from '@/svg-core/commands/history'

interface CtxItem {
  id: string
  label: string
  shortcut?: string
  disabled?: boolean
  sep?: boolean
  run?: () => void
}

const visible = ref(false)
const pos = ref({ x: 0, y: 0 })
const items = ref<CtxItem[]>([])
const selection = useSelectionStore()

function build(): CtxItem[] {
  const has = selection.hasSelection
  const multi = selection.count >= 2
  const trio = selection.count >= 3
  const elements = getCanvasElements()
  return [
    { id: 'undo', label: '撤销', shortcut: 'Ctrl+Z', run: undo },
    { id: 'redo', label: '重做', shortcut: 'Ctrl+Y', run: redo },
    { id: '', label: '', sep: true },
    { id: 'copy', label: '复制', shortcut: 'Ctrl+C', disabled: !has, run: synth('c') },
    { id: 'cut', label: '剪切', shortcut: 'Ctrl+X', disabled: !has, run: synth('x') },
    { id: 'paste', label: '粘贴', shortcut: 'Ctrl+V', run: synth('v') },
    {
      id: 'duplicate',
      label: '再制',
      shortcut: 'Ctrl+D',
      disabled: !has,
      run: synth('d'),
    },
    { id: '', label: '', sep: true },
    {
      id: 'del',
      label: '删除',
      shortcut: 'Del',
      disabled: !has,
      run: () => {
        const els = selection.list()
        withHistory('delete', () => els.forEach((e) => e.remove()))
        selection.clear()
      },
    },
    { id: '', label: '', sep: true },
    {
      id: 'front',
      label: '置于顶层',
      disabled: !has,
      run: () => elements && reorderSelection(elements, 'front'),
    },
    {
      id: 'back',
      label: '置于底层',
      disabled: !has,
      run: () => elements && reorderSelection(elements, 'back'),
    },
    { id: '', label: '', sep: true },
    {
      id: 'alignLeft',
      label: '左对齐',
      disabled: !multi,
      run: () => elements && alignSelection(elements, 'left'),
    },
    {
      id: 'alignCenterH',
      label: '水平居中',
      disabled: !multi,
      run: () => elements && alignSelection(elements, 'centerH'),
    },
    {
      id: 'alignRight',
      label: '右对齐',
      disabled: !multi,
      run: () => elements && alignSelection(elements, 'right'),
    },
    {
      id: 'alignTop',
      label: '顶对齐',
      disabled: !multi,
      run: () => elements && alignSelection(elements, 'top'),
    },
    {
      id: 'alignCenterV',
      label: '垂直居中',
      disabled: !multi,
      run: () => elements && alignSelection(elements, 'centerV'),
    },
    {
      id: 'alignBottom',
      label: '底对齐',
      disabled: !multi,
      run: () => elements && alignSelection(elements, 'bottom'),
    },
    { id: '', label: '', sep: true },
    {
      id: 'distH',
      label: '水平等距分布',
      disabled: !trio,
      run: () => elements && distributeSelection(elements, 'horizontal'),
    },
    {
      id: 'distV',
      label: '垂直等距分布',
      disabled: !trio,
      run: () => elements && distributeSelection(elements, 'vertical'),
    },
  ]
}

/** Simulate Ctrl+C/X/V/D so the clipboard module handles the action. */
function synth(key: string) {
  return () => {
    const ev = new KeyboardEvent('keydown', { key, ctrlKey: true })
    window.dispatchEvent(ev)
  }
}

function onContextMenu(e: MouseEvent) {
  const target = e.target as Element | null
  // Only react to right-clicks that land on a canvas or overlay element.
  const inCanvas =
    target?.closest('.viso-canvas') || target?.closest('.viso-overlay')
  if (!inCanvas) return
  e.preventDefault()
  items.value = build()
  pos.value = { x: e.clientX, y: e.clientY }
  visible.value = true
}

function hide() {
  visible.value = false
}

function onClick(item: CtxItem) {
  if (item.disabled || item.sep || !item.run) return
  hide()
  item.run()
}

onMounted(() => {
  window.addEventListener('contextmenu', onContextMenu)
  window.addEventListener('click', hide)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide()
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('contextmenu', onContextMenu)
  window.removeEventListener('click', hide)
})
</script>

<style scoped lang="scss">
.ctx-menu {
  position: fixed;
  z-index: 9999;
  background: #2b2b2b;
  border: 1px solid #444;
  border-radius: 6px;
  padding: 4px 0;
  min-width: 180px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}

.ctx-item {
  display: flex;
  align-items: center;
  padding: 6px 14px;
  font-size: 12px;
  color: var(--viso-text);
  cursor: pointer;
  user-select: none;

  &:hover:not(.disabled):not(.sep) {
    background: #3a3a3a;
  }

  &.disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &.sep {
    height: 1px;
    background: #3a3a3a;
    margin: 4px 8px;
    padding: 0;
    cursor: default;
  }

  .label {
    flex: 1;
  }

  .shortcut {
    color: var(--viso-text-muted);
    font-size: 11px;
    margin-left: 24px;
  }
}
</style>
