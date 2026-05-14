import { v4 as uuid } from 'uuid'
import {
  APP_NAME,
  DEFAULT_GRID_SIZE,
  DEFAULT_PAGE_SIZE,
  SCHEMA_VERSION,
} from '@shared/constants'
import type { DocSchema } from '@shared/index'

type Document = DocSchema.VisoDocument
type Page = DocSchema.Page
type Layer = DocSchema.Layer

/**
 * Create a fresh layer with sensible defaults.
 */
export function createLayer(partial: Partial<Layer> = {}): Layer {
  return {
    id: partial.id ?? `layer_${uuid()}`,
    name: partial.name ?? '默认图层',
    visible: partial.visible ?? true,
    locked: partial.locked ?? false,
    opacity: partial.opacity ?? 1,
  }
}

/**
 * Create a fresh page with a single default layer and no cells.
 */
export function createPage(partial: Partial<Page> = {}): Page {
  const layer = partial.layers?.[0] ?? createLayer({ name: '图层 1' })
  return {
    id: partial.id ?? `page_${uuid()}`,
    name: partial.name ?? '页 1',
    size: partial.size ?? {
      width: DEFAULT_PAGE_SIZE.width,
      height: DEFAULT_PAGE_SIZE.height,
    },
    background: partial.background,
    grid: partial.grid ?? {
      enabled: true,
      size: DEFAULT_GRID_SIZE,
      color: '#e6e6e6',
    },
    layers: partial.layers ?? [layer],
    nodes: partial.nodes ?? [],
    edges: partial.edges ?? [],
    viewState: partial.viewState,
  }
}

/**
 * Create a brand-new empty document. Used for File → New and for initial app
 * state before any file has been opened.
 */
export function createEmptyDocument(appVersion: string, title = '未命名文档'): Document {
  const now = new Date().toISOString()
  const page = createPage()
  return {
    schemaVersion: SCHEMA_VERSION,
    id: `doc_${uuid()}`,
    meta: {
      title,
      createdAt: now,
      updatedAt: now,
      appVersion,
    },
    settings: {
      defaultPageSize: {
        width: DEFAULT_PAGE_SIZE.width,
        height: DEFAULT_PAGE_SIZE.height,
        orientation: DEFAULT_PAGE_SIZE.orientation,
      },
      gridSize: DEFAULT_GRID_SIZE,
      snapToGrid: true,
      snapToObject: true,
      unit: 'px',
    },
    stencilRefs: [],
    pages: [page],
    assets: {},
  }
}

/**
 * Utility: the active layer id for a page (defaults to the top-most layer).
 */
export function topLayerId(page: Page): string {
  if (page.layers.length === 0) {
    const fallback = createLayer()
    page.layers.push(fallback)
    return fallback.id
  }
  return page.layers[page.layers.length - 1]!.id
}

export { APP_NAME }
