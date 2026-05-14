<template>
  <div class="status-bar">
    <span class="slot">就绪</span>
    <span class="slot">页 1 / 1</span>
    <span class="slot">{{ Math.round(tool.zoom * 100) }}%</span>
    <span v-if="selection.hasSelection" class="slot">已选中 {{ selection.count }}</span>
    <div class="grow" />
    <span class="slot version" v-if="versionInfo">
      App v{{ versionInfo.app }} · Electron {{ versionInfo.electron }} · Chromium
      {{ versionInfo.chrome }} · Node {{ versionInfo.node }}
    </span>
    <span class="slot version" v-else>版本信息获取中…</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores/useAppStore'
import { useSelectionStore } from '@/stores/useSelectionStore'
import { useToolStore } from '@/stores/useToolStore'

const appStore = useAppStore()
const selection = useSelectionStore()
const tool = useToolStore()
const versionInfo = computed(() => appStore.versionInfo)
</script>

<style scoped lang="scss">
.status-bar {
  height: 24px;
  background: #007acc;
  color: #fff;
  display: flex;
  align-items: center;
  padding: 0 12px;
  font-size: 12px;
  gap: 12px;
  flex-shrink: 0;
}

.slot {
  display: inline-flex;
  align-items: center;
  height: 100%;
  white-space: nowrap;
}

.grow {
  flex: 1;
}

.version {
  opacity: 0.9;
  font-family: 'Consolas', 'Menlo', monospace;
}
</style>
