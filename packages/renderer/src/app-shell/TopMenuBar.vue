<template>
  <div class="top-menu-bar">
    <img class="logo" :src="logoUrl" alt="Viso" />
    <span class="brand">Viso</span>
    <span class="sep">·</span>
    <span class="file-name">{{ documentTitle }}</span>
    <span v-if="isDirty" class="dirty" title="有未保存的修改">●</span>
    <div class="grow" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useDocumentStore } from '@/stores/useDocumentStore'
// `?url` keeps this as a runtime URL string — if `logo.jpg` is later replaced
// (or swapped to PNG), only this import line needs to change.
import logoUrl from '@/assets/logo.png?url'

const doc = useDocumentStore()
const documentTitle = computed(() => doc.title || '未命名文档')
const isDirty = computed(() => doc.dirty)
</script>

<style scoped lang="scss">
.top-menu-bar {
  height: 36px;
  background: #2d2d2d;
  border-bottom: 1px solid var(--viso-panel-border);
  display: flex;
  align-items: center;
  padding: 0 12px;
  gap: 8px;
  font-size: 13px;
}

.logo {
  height: 22px;
  width: 22px;
  object-fit: contain;
  border-radius: 3px;
}

.brand {
  font-weight: 600;
  color: var(--viso-accent);
}

.sep {
  color: var(--viso-text-muted);
}

.file-name {
  color: var(--viso-text);
}

.dirty {
  color: #f0a020;
  font-size: 11px;
  margin-left: 2px;
}

.grow {
  flex: 1;
}
</style>
