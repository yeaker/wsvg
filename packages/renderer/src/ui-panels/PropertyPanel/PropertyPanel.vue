<template>
  <div class="property-panel">
    <div class="panel-header">属性</div>
    <div v-if="!target" class="empty">
      <div class="hint">未选中任何对象</div>
      <div class="hint muted">单击画布上的图形以编辑属性</div>
    </div>
    <el-scrollbar v-else class="scroll">
      <div class="section">
        <div class="section-title">元素</div>
        <div class="row">
          <label>标签</label>
          <span class="mono">&lt;{{ target.tagName }}&gt;</span>
        </div>
        <div class="row">
          <label>ID</label>
          <el-input
            :model-value="form.id"
            size="small"
            @update:model-value="onId"
          />
        </div>
      </div>

      <div v-if="showGeometry" class="section">
        <div class="section-title">几何</div>
        <template v-if="hasAttr('x')">
          <div class="row">
            <label>x</label>
            <el-input-number
              :model-value="numAttr('x')"
              :controls="false"
              size="small"
              @update:model-value="onX"
            />
          </div>
          <div class="row">
            <label>y</label>
            <el-input-number
              :model-value="numAttr('y')"
              :controls="false"
              size="small"
              @update:model-value="onY"
            />
          </div>
        </template>
        <template v-if="hasAttr('width')">
          <div class="row">
            <label>宽</label>
            <el-input-number
              :model-value="numAttr('width')"
              :min="1"
              :controls="false"
              size="small"
              @update:model-value="onWidth"
            />
          </div>
          <div class="row">
            <label>高</label>
            <el-input-number
              :model-value="numAttr('height')"
              :min="1"
              :controls="false"
              size="small"
              @update:model-value="onHeight"
            />
          </div>
        </template>
        <template v-if="hasAttr('cx')">
          <div class="row">
            <label>cx</label>
            <el-input-number
              :model-value="numAttr('cx')"
              :controls="false"
              size="small"
              @update:model-value="onCx"
            />
          </div>
          <div class="row">
            <label>cy</label>
            <el-input-number
              :model-value="numAttr('cy')"
              :controls="false"
              size="small"
              @update:model-value="onCy"
            />
          </div>
          <div v-if="hasAttr('r')" class="row">
            <label>r</label>
            <el-input-number
              :model-value="numAttr('r')"
              :min="1"
              :controls="false"
              size="small"
              @update:model-value="onR"
            />
          </div>
          <template v-if="hasAttr('rx')">
            <div class="row">
              <label>rx</label>
              <el-input-number
                :model-value="numAttr('rx')"
                :min="0"
                :controls="false"
                size="small"
                @update:model-value="onRx"
              />
            </div>
            <div class="row">
              <label>ry</label>
              <el-input-number
                :model-value="numAttr('ry')"
                :min="0"
                :controls="false"
                size="small"
                @update:model-value="onRy"
              />
            </div>
          </template>
        </template>
      </div>

      <div class="section">
        <div class="section-title">样式</div>
        <div class="row">
          <label>填充</label>
          <div class="inline">
            <el-color-picker
              :model-value="form.fill"
              size="small"
              show-alpha
              @change="onFillPick"
            />
            <el-input
              :model-value="form.fill"
              size="small"
              placeholder="none"
              @update:model-value="onFillText"
            />
          </div>
        </div>
        <div class="row">
          <label>描边</label>
          <div class="inline">
            <el-color-picker
              :model-value="form.stroke"
              size="small"
              show-alpha
              @change="onStrokePick"
            />
            <el-input
              :model-value="form.stroke"
              size="small"
              placeholder="none"
              @update:model-value="onStrokeText"
            />
          </div>
        </div>
        <div class="row">
          <label>线宽</label>
          <el-slider
            :model-value="numAttr('stroke-width')"
            :min="0"
            :max="20"
            :step="0.5"
            size="small"
            style="flex: 1"
            @input="onStrokeWidth"
          />
        </div>
        <div class="row">
          <label>虚线</label>
          <el-input
            :model-value="form.dash"
            size="small"
            placeholder="例如: 4 2"
            @update:model-value="onDash"
          />
        </div>
        <div class="row">
          <label>不透明</label>
          <el-slider
            :model-value="form.opacity"
            :min="0"
            :max="1"
            :step="0.05"
            size="small"
            style="flex: 1"
            @input="onOpacity"
          />
        </div>
      </div>

      <div v-if="isEdge" class="section">
        <div class="section-title">连线</div>
        <div class="row">
          <label>样式</label>
          <el-select
            v-model="form.edgeStyle"
            size="small"
            style="flex: 1"
            @change="onEdgeStyle"
          >
            <el-option label="直线" value="line" />
            <el-option label="折线" value="orthogonal" />
            <el-option label="曲线" value="bezier" />
          </el-select>
        </div>
        <div class="row">
          <label>起点</label>
          <div class="inline">
            <el-tag :type="form.srcAttached ? 'success' : 'info'" size="small">
              {{ form.srcAttached ? '粘连节点' : '自由端点' }}
            </el-tag>
            <el-button
              v-if="form.srcAttached"
              size="small"
              @click="onDetachEndpoint('source')"
            >断开</el-button>
          </div>
        </div>
        <div class="row">
          <label>终点</label>
          <div class="inline">
            <el-tag :type="form.dstAttached ? 'success' : 'info'" size="small">
              {{ form.dstAttached ? '粘连节点' : '自由端点' }}
            </el-tag>
            <el-button
              v-if="form.dstAttached"
              size="small"
              @click="onDetachEndpoint('target')"
            >断开</el-button>
          </div>
        </div>
        <div class="row">
          <label>顶点</label>
          <div class="inline">
            <el-button size="small" @click="clearVertices">清除</el-button>
            <span class="mono">{{ vertexCount }} 个</span>
          </div>
        </div>
        <div class="row hint-row">
          <label></label>
          <span class="hint-text">拖动绿色端点到节点可粘连，拖到空白处可断开</span>
        </div>
      </div>

      <div v-if="isText" class="section">
        <div class="section-title">文本</div>
        <div class="row full">
          <label>内容</label>
          <el-input
            :model-value="form.text"
            type="textarea"
            size="small"
            :autosize="{ minRows: 1, maxRows: 4 }"
            @update:model-value="setText"
          />
        </div>
        <div class="row">
          <label>字号</label>
          <el-input-number
            :model-value="numAttr('font-size')"
            :min="6"
            :max="96"
            :controls="false"
            size="small"
            @update:model-value="onFontSize"
          />
        </div>
        <div class="row">
          <label>字体</label>
          <el-input
            :model-value="form.fontFamily"
            size="small"
            @update:model-value="onFontFamily"
          />
        </div>
        <div class="row">
          <label>对齐</label>
          <el-select
            :model-value="form.textAnchor"
            size="small"
            style="flex: 1"
            @change="onTextAnchor"
          >
            <el-option label="左 (start)" value="start" />
            <el-option label="中 (middle)" value="middle" />
            <el-option label="右 (end)" value="end" />
          </el-select>
        </div>
      </div>
    </el-scrollbar>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useSelectionStore } from '@/svg-core/selection/useSelection'
import { syncEdgesToNodes, parseVertices } from '@/svg-core/tools/port'

type Nullable<T> = T | null | undefined

const selection = useSelectionStore()

const target = computed<SVGGraphicsElement | null>(() => {
  void selection.version
  return selection.single
})

const isText = computed(() => target.value?.tagName === 'text')
const isEdge = computed(() => {
  void selection.version
  return target.value?.getAttribute?.('data-viso-shape') === 'viso.edge'
})
const vertexCount = computed(() => {
  void selection.version
  if (!isEdge.value || !target.value) return 0
  return parseVertices(target.value.getAttribute('data-viso-vertices')).length
})
const showGeometry = computed(() => {
  const t = target.value
  if (!t) return false
  return (
    t.tagName === 'rect' ||
    t.tagName === 'image' ||
    t.tagName === 'use' ||
    t.tagName === 'circle' ||
    t.tagName === 'ellipse'
  )
})

const form = reactive({
  id: '',
  fill: '',
  stroke: '',
  dash: '',
  opacity: 1,
  text: '',
  fontFamily: '',
  textAnchor: 'start',
  edgeStyle: 'orthogonal',
  srcAttached: false,
  dstAttached: false,
})

watch(
  [target, () => selection.version],
  () => {
    const el = target.value
    if (!el) return
    form.id = el.getAttribute('id') ?? ''
    form.fill = el.getAttribute('fill') ?? ''
    form.stroke = el.getAttribute('stroke') ?? ''
    form.dash = el.getAttribute('stroke-dasharray') ?? ''
    form.opacity = parseFloat(el.getAttribute('opacity') ?? '1') || 1
    form.text = isText.value ? el.textContent ?? '' : ''
    form.fontFamily = el.getAttribute('font-family') ?? ''
    form.textAnchor = el.getAttribute('text-anchor') ?? 'start'
    form.edgeStyle = el.getAttribute('data-viso-edge-style') ?? 'orthogonal'
    form.srcAttached = !!el.getAttribute('data-viso-source')
    form.dstAttached = !!el.getAttribute('data-viso-target')
  },
  { immediate: true },
)

function hasAttr(name: string): boolean {
  const el = target.value
  if (!el) return false
  if (el.hasAttribute(name)) return true
  if (el.tagName === 'rect' && (name === 'x' || name === 'y' || name === 'width' || name === 'height')) return true
  if ((el.tagName === 'circle' || el.tagName === 'ellipse') && (name === 'cx' || name === 'cy')) return true
  if (el.tagName === 'circle' && name === 'r') return true
  if (el.tagName === 'ellipse' && (name === 'rx' || name === 'ry')) return true
  return false
}

function numAttr(name: string): number {
  const el = target.value
  if (!el) return 0
  const v = el.getAttribute(name)
  const n = v === null ? NaN : parseFloat(v)
  return Number.isFinite(n) ? n : 0
}

function setAttr(name: string, value: Nullable<string>) {
  const el = target.value
  if (!el) return
  if (value === undefined || value === null || value === '') {
    el.removeAttribute(name)
  } else {
    el.setAttribute(name, value)
  }
  selection.version++
}

function setNumAttr(name: string, value: Nullable<number>) {
  if (value === undefined || value === null || Number.isNaN(value)) return
  setAttr(name, String(value))
}

function onId(v: string) { setAttr('id', v) }
function onX(v: Nullable<number>) { setNumAttr('x', v) }
function onY(v: Nullable<number>) { setNumAttr('y', v) }
function onWidth(v: Nullable<number>) { setNumAttr('width', v) }
function onHeight(v: Nullable<number>) { setNumAttr('height', v) }
function onCx(v: Nullable<number>) { setNumAttr('cx', v) }
function onCy(v: Nullable<number>) { setNumAttr('cy', v) }
function onR(v: Nullable<number>) { setNumAttr('r', v) }
function onRx(v: Nullable<number>) { setNumAttr('rx', v) }
function onRy(v: Nullable<number>) { setNumAttr('ry', v) }
function onFillPick(v: Nullable<string>) { setAttr('fill', v ?? '') }
function onFillText(v: string) { setAttr('fill', v) }
function onStrokePick(v: Nullable<string>) { setAttr('stroke', v ?? '') }
function onStrokeText(v: string) { setAttr('stroke', v) }
function onStrokeWidth(v: number | number[]) {
  if (Array.isArray(v)) return
  setAttr('stroke-width', String(v))
}
function onDash(v: string) { setAttr('stroke-dasharray', v) }
function onOpacity(v: number | number[]) {
  if (Array.isArray(v)) return
  setAttr('opacity', String(v))
}
function onFontSize(v: Nullable<number>) { setNumAttr('font-size', v) }
function onFontFamily(v: string) { setAttr('font-family', v) }
function onTextAnchor(v: string | number | boolean | unknown) {
  setAttr('text-anchor', String(v))
}

function onEdgeStyle(v: string | number | boolean | unknown) {
  const el = target.value
  if (!el) return
  const style = String(v)
  el.setAttribute('data-viso-edge-style', style)
  form.edgeStyle = style
  const canvas = (el.ownerSVGElement ?? el.closest('svg')) as SVGSVGElement | null
  if (canvas) {
    syncEdgesToNodes(canvas)
  }
  selection.version++
}

function clearVertices() {
  const el = target.value
  if (!el) return
  el.removeAttribute('data-viso-vertices')
  const canvas = (el.ownerSVGElement ?? el.closest('svg')) as SVGSVGElement | null
  if (canvas) {
    syncEdgesToNodes(canvas)
  }
  selection.version++
}

/**
 * Break the "sticky" link between one of the edge's endpoints and its node.
 * We copy the endpoint's current port position into `data-viso-{end}-point`
 * so the edge visually stays put, then drop the node-id / side attributes
 * so the endpoint becomes free and no longer follows the node around.
 */
function onDetachEndpoint(end: 'source' | 'target') {
  const el = target.value as SVGPathElement | null
  if (!el) return
  const d = el.getAttribute('d') || ''
  const nums = [...d.matchAll(/(-?[\d.]+)/g)].map((m) => parseFloat(m[1]!))
  if (nums.length >= 2) {
    const x = end === 'source' ? nums[0]! : nums[nums.length - 2]!
    const y = end === 'source' ? nums[1]! : nums[nums.length - 1]!
    el.setAttribute(`data-viso-${end}-point`, `${x},${y}`)
  }
  el.removeAttribute(`data-viso-${end}`)
  el.removeAttribute(`data-viso-${end}-side`)
  const canvas = (el.ownerSVGElement ?? el.closest('svg')) as SVGSVGElement | null
  if (canvas) syncEdgesToNodes(canvas)
  if (end === 'source') form.srcAttached = false
  else form.dstAttached = false
  selection.version++
}

function setText(v: string) {
  const el = target.value
  if (!el) return
  el.textContent = v
  form.text = v
  selection.version++
}
</script>

<style scoped lang="scss">
.property-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 10px;
  gap: 8px;
  overflow: hidden;
}

.panel-header {
  font-weight: 600;
  font-size: 13px;
  color: var(--viso-text);
  padding-bottom: 4px;
  border-bottom: 1px solid #3a3a3a;
}

.empty {
  padding: 20px 8px;
  color: var(--viso-text-muted);

  .hint {
    font-size: 12px;
    margin-bottom: 4px;

    &.muted {
      opacity: 0.7;
    }
  }
}

.scroll {
  flex: 1;
}

.section {
  padding: 8px 0;
  border-bottom: 1px dashed #3a3a3a;

  &:last-child {
    border-bottom: none;
  }

  .section-title {
    font-size: 12px;
    color: var(--viso-text-muted);
    margin-bottom: 8px;
  }
}

.row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;

  label {
    flex: 0 0 56px;
    font-size: 12px;
    color: var(--viso-text-muted);
  }

  .mono {
    font-family: 'Consolas', 'Menlo', monospace;
    color: var(--viso-text);
    font-size: 12px;
  }

  .inline {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
  }

  &.full {
    align-items: flex-start;

    label {
      padding-top: 6px;
    }
  }

  &.hint-row {
    margin-top: 2px;
    margin-bottom: 2px;

    .hint-text {
      font-size: 11px;
      color: var(--viso-text-muted);
      line-height: 1.4;
    }
  }
}

:deep(.el-input-number) {
  width: 100%;
}

:deep(.el-input__wrapper),
:deep(.el-textarea__inner) {
  background: #2e2e2e !important;
  box-shadow: 0 0 0 1px #3a3a3a inset !important;
  color: var(--viso-text) !important;
}

:deep(.el-input__inner),
:deep(.el-textarea__inner) {
  color: var(--viso-text) !important;
}
</style>
