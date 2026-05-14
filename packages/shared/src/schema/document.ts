import { z } from 'zod'

/**
 * .viso file schema v1.
 * Top level: Document → Page → Layer / Node / Edge.
 * Node/Edge are kept here as a discriminated structure; X6 runtime fields
 * (markup, parent, etc.) are stripped at the persistence mapper layer.
 */

// --- primitives ----------------------------------------------------

export const Point = z.object({
  x: z.number(),
  y: z.number(),
})
export type Point = z.infer<typeof Point>

export const Size = z.object({
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
})
export type Size = z.infer<typeof Size>

export const StyleAttrs = z
  .object({
    fill: z.string().optional(),
    stroke: z.string().optional(),
    strokeWidth: z.number().optional(),
    strokeDasharray: z.string().optional(),
    strokeLinecap: z.string().optional(),
    strokeLinejoin: z.string().optional(),
    strokeMiterlimit: z.number().optional(),
    fillRule: z.string().optional(),
    opacity: z.number().min(0).max(1).optional(),
    fillOpacity: z.number().min(0).max(1).optional(),
    strokeOpacity: z.number().min(0).max(1).optional(),
    fontFamily: z.string().optional(),
    fontSize: z.number().optional(),
    fontWeight: z.union([z.string(), z.number()]).optional(),
    fontStyle: z.string().optional(),
    fontVariant: z.string().optional(),
    textDecoration: z.string().optional(),
    color: z.string().optional(),
    textAlign: z.enum(['left', 'center', 'right']).optional(),
    verticalAlign: z.enum(['top', 'middle', 'bottom']).optional(),
    textAnchor: z.string().optional(),
    dominantBaseline: z.string().optional(),
  })
  .passthrough()
export type StyleAttrs = z.infer<typeof StyleAttrs>

// --- label ---------------------------------------------------------

export const Label = z.object({
  text: z.string(),
  position: z
    .object({
      distance: z.number().optional(), // 0..1 along edge
      offset: z.number().optional(),
    })
    .optional(),
  style: StyleAttrs.optional(),
})
export type Label = z.infer<typeof Label>

// --- ports ---------------------------------------------------------

export const PortConfig = z.object({
  id: z.string(),
  group: z.string().optional(),
  args: z.record(z.unknown()).optional(),
})
export type PortConfig = z.infer<typeof PortConfig>

// --- node / edge ---------------------------------------------------

export const NodeShape = z.object({
  id: z.string(),
  layerId: z.string(),
  shape: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  angle: z.number().optional(),
  zIndex: z.number().optional(),
  label: z.union([z.string(), Label, z.array(Label)]).optional(),
  style: StyleAttrs.optional(),
  ports: z.array(PortConfig).optional(),
  data: z.record(z.unknown()).optional(),
  locked: z.boolean().optional(),
  visible: z.boolean().optional(),
})
export type NodeShape = z.infer<typeof NodeShape>

export const EdgeEndpoint = z.union([
  z.object({ cell: z.string(), port: z.string().optional() }),
  Point,
])
export type EdgeEndpoint = z.infer<typeof EdgeEndpoint>

export const EdgeShape = z.object({
  id: z.string(),
  layerId: z.string(),
  shape: z.string().default('viso.edge'),
  source: EdgeEndpoint,
  target: EdgeEndpoint,
  vertices: z.array(Point).optional(),
  router: z
    .object({
      name: z.enum(['normal', 'orth', 'manhattan', 'er']).default('manhattan'),
      args: z.record(z.unknown()).optional(),
    })
    .optional(),
  connector: z
    .object({
      name: z.enum(['normal', 'rounded', 'smooth', 'jumpover']).default('rounded'),
      args: z.record(z.unknown()).optional(),
    })
    .optional(),
  labels: z.array(Label).optional(),
  style: StyleAttrs.optional(),
  data: z.record(z.unknown()).optional(),
})
export type EdgeShape = z.infer<typeof EdgeShape>

// --- layer / page --------------------------------------------------

export const Layer = z.object({
  id: z.string(),
  name: z.string(),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  opacity: z.number().min(0).max(1).default(1),
})
export type Layer = z.infer<typeof Layer>

export const PageBackground = z
  .object({
    color: z.string().optional(),
    imageAssetId: z.string().optional(),
    pattern: z.string().optional(),
  })
  .optional()

export const PageGrid = z.object({
  enabled: z.boolean().default(true),
  size: z.number().positive().default(10),
  color: z.string().default('#e6e6e6'),
})

export const PageViewState = z
  .object({
    zoom: z.number().positive(),
    translate: Point,
  })
  .optional()

export const Page = z.object({
  id: z.string(),
  name: z.string(),
  size: Size,
  background: PageBackground,
  grid: PageGrid,
  layers: z.array(Layer).min(1),
  nodes: z.array(NodeShape),
  edges: z.array(EdgeShape),
  viewState: PageViewState,
})
export type Page = z.infer<typeof Page>

// --- document ------------------------------------------------------

export const DocumentMeta = z.object({
  title: z.string(),
  author: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  appVersion: z.string(),
})

export const DocumentSettings = z.object({
  defaultPageSize: Size.extend({
    orientation: z.enum(['portrait', 'landscape']),
  }),
  gridSize: z.number().positive(),
  snapToGrid: z.boolean(),
  snapToObject: z.boolean(),
  unit: z.enum(['px', 'mm', 'in']).default('px'),
  theme: z.enum(['light', 'dark']).optional(),
})

export const StencilRef = z.object({
  packId: z.string(),
  version: z.string(),
})

export const Asset = z.object({
  mime: z.string(),
  data: z.string(), // base64
})

export const VisoDocument = z.object({
  schemaVersion: z.number().int().positive(),
  id: z.string(),
  meta: DocumentMeta,
  settings: DocumentSettings,
  stencilRefs: z.array(StencilRef).default([]),
  pages: z.array(Page).min(1),
  assets: z.record(Asset).optional(),
  customVariables: z.record(z.unknown()).optional(),
})

export type VisoDocument = z.infer<typeof VisoDocument>
export type DocumentMeta = z.infer<typeof DocumentMeta>
export type DocumentSettings = z.infer<typeof DocumentSettings>
