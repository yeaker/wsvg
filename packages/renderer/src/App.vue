<template>
  <div class="viso-app">
    <ToolBar />
    <div class="viso-body">
      <StencilPanel class="viso-sidebar viso-sidebar--left" />
      <Workspace class="viso-center" />
      <div class="viso-sidebar viso-sidebar--right">
        <div class="tabs">
          <button
            v-for="t in tabs"
            :key="t.id"
            :class="['tab', { active: activeTab === t.id }]"
            @click="activeTab = t.id"
          >
            {{ t.label }}
          </button>
        </div>
        <div class="tab-body">
          <PropertyPanel v-show="activeTab === 'property'" />
          <LayerPanel v-show="activeTab === 'layer'" />
          <PagePanel v-show="activeTab === 'page'" />
        </div>
      </div>
    </div>
    <StatusBar />
    <ContextMenu />
    <AboutDialog ref="aboutRef" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import ToolBar from '@/app-shell/ToolBar.vue'
import StatusBar from '@/app-shell/StatusBar.vue'
import Workspace from '@/app-shell/Workspace.vue'
import StencilPanel from '@/ui-panels/StencilPanel/StencilPanel.vue'
import PropertyPanel from '@/ui-panels/PropertyPanel/PropertyPanel.vue'
import LayerPanel from '@/ui-panels/LayerPanel/LayerPanel.vue'
import PagePanel from '@/ui-panels/PagePanel/PagePanel.vue'
import ContextMenu from '@/ui-panels/ContextMenu/ContextMenu.vue'
import AboutDialog from '@/ui-panels/AboutDialog/AboutDialog.vue'
import { useAppStore } from '@/stores/useAppStore'
import { useStencilStore } from '@/stores/useStencilStore'
import { useBeforeUnloadGuard } from '@/app-shell/useBeforeUnloadGuard'

const appStore = useAppStore()
const stencilStore = useStencilStore()
useBeforeUnloadGuard()

type TabId = 'property' | 'layer' | 'page'
const tabs: { id: TabId; label: string }[] = [
  { id: 'property', label: '属性' },
  { id: 'layer', label: '图层' },
  { id: 'page', label: '页面' },
]
const activeTab = ref<TabId>('property')

const aboutRef = ref<InstanceType<typeof AboutDialog> | null>(null)
function openAbout() {
  aboutRef.value?.open()
}
// Expose globally so the menu-command path in Workspace.vue (running its
// own callback) can pop the dialog without having to thread an emit
// through every nested component.
;(window as unknown as Record<string, unknown>)['__visoOpenAbout'] = openAbout

onMounted(async () => {
  await appStore.bootstrap()
  // Load stencil packs after we have an app version (needed for engines check).
  void stencilStore.refresh()
})
</script>

<style scoped lang="scss">
.viso-app {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
}

.viso-body {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: hidden;
}

.viso-sidebar {
  flex: 0 0 auto;
  background: var(--viso-panel-bg);
  border-left: 1px solid var(--viso-panel-border);
  border-right: 1px solid var(--viso-panel-border);
  overflow: hidden;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.viso-sidebar--left {
  width: 260px;
  border-left: none;
}

.viso-sidebar--right {
  width: 300px;
  border-right: none;
}

.viso-center {
  flex: 1;
  min-width: 0;
  background: var(--viso-canvas-bg);
}

.tabs {
  display: flex;
  border-bottom: 1px solid var(--viso-panel-border);
  background: #252526;
}

.tab {
  flex: 1;
  height: 30px;
  background: transparent;
  border: none;
  color: var(--viso-text-muted);
  font-size: 12px;
  cursor: pointer;
  transition: color 0.12s;

  &:hover {
    color: var(--viso-text);
  }

  &.active {
    color: var(--viso-accent);
    box-shadow: inset 0 -2px 0 var(--viso-accent);
  }
}

.tab-body {
  flex: 1;
  overflow: auto;
  padding: 8px;
  min-height: 0;
}
</style>
