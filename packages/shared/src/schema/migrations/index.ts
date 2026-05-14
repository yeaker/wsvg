/**
 * Schema migration registry.
 *
 * Each entry upgrades a document from `from` to `from + 1`.
 * Migrations run sequentially until the document reaches the current
 * SCHEMA_VERSION. Keep migrations idempotent and side-effect free.
 */

export type Migration = {
  from: number
  migrate: (raw: unknown) => unknown
}

export const migrations: Migration[] = [
  // v0 → v1: accept old documents with missing `stencilRefs` / `schemaVersion`
  {
    from: 0,
    migrate: (raw) => {
      const doc = raw as Record<string, unknown>
      return {
        ...doc,
        schemaVersion: 1,
        stencilRefs: Array.isArray(doc.stencilRefs) ? doc.stencilRefs : [],
      }
    },
  },
]

export function runMigrations(raw: unknown, targetVersion: number): unknown {
  let current: { schemaVersion?: number } = raw as { schemaVersion?: number }
  let version = current?.schemaVersion ?? 0
  while (version < targetVersion) {
    const step = migrations.find((m) => m.from === version)
    if (!step) break
    current = step.migrate(current) as { schemaVersion?: number }
    version = current?.schemaVersion ?? version + 1
  }
  return current
}
