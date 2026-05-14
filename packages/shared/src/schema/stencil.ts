import { z } from 'zod'

/**
 * Stencil Pack manifest schema.
 * A pack is either a directory or a zip containing manifest.json + shape JSONs.
 */

export const StencilCategory = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string().optional(),
})
export type StencilCategory = z.infer<typeof StencilCategory>

export const StencilShapeEntry = z.object({
  key: z.string(),
  name: z.string(),
  category: z.string(),
  file: z.string(), // relative path to the shape JSON within the pack
  preview: z.string().optional(), // relative path to preview png
  tags: z.array(z.string()).optional(),
  defaultSize: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
})
export type StencilShapeEntry = z.infer<typeof StencilShapeEntry>

export const StencilManifest = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9.\-_]*$/i, 'id must be reverse-domain style'),
  name: z.string(),
  version: z.string(), // semver, validated loosely here
  engines: z
    .object({
      viso: z.string(),
    })
    .optional(),
  author: z.string().optional(),
  license: z.string().optional(),
  description: z.string().optional(),
  categories: z.array(StencilCategory).min(1),
  shapes: z.array(StencilShapeEntry).min(1),
  permissions: z.array(z.string()).default([]),
})
export type StencilManifest = z.infer<typeof StencilManifest>

/**
 * Individual shape JSON mirrors the X6 registerNode() config with a couple of
 * extra fields used by the shape picker. v1 is strictly declarative — NO JS.
 */
export const StencilShapeDef = z
  .object({
    inherit: z.string().optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
    markup: z.array(z.record(z.unknown())).optional(),
    attrs: z.record(z.unknown()).optional(),
    ports: z.record(z.unknown()).optional(),
    propHooks: z.never().optional(), // disallow runtime hooks in v1
  })
  .passthrough()
export type StencilShapeDef = z.infer<typeof StencilShapeDef>
