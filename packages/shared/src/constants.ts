export const APP_ID = 'com.wsvg.app'
export const APP_NAME = 'WSVG'

export const FILE_EXT = 'wsvg'
export const SCHEMA_VERSION = 1

export const STENCIL_USER_PACK_ID = 'com.wsvg.user'

export const DEFAULT_PAGE_SIZE = {
  width: 1169, // A4 横向 @96dpi
  height: 826,
  orientation: 'landscape' as const,
}

export const DEFAULT_GRID_SIZE = 10

export const SVG_IMPORT_LIMITS = {
  maxFileSizeBytes: 10 * 1024 * 1024,
  maxElementCount: 5000,
} as const

export const SUPPORTED_SVG_TAGS = [
  'svg',
  'g',
  'defs',
  'symbol',
  'use',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'tspan',
  'image',
  'style',
  'title',
  'desc',
] as const
