/**
 * Cross-platform basename helper that accepts both "/" and "\\" separators.
 * The renderer cannot import Node's `path` module directly (sandbox), so we
 * do the trivial slicing ourselves.
 */
export function basename(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  const idx = normalized.lastIndexOf('/')
  return idx >= 0 ? normalized.slice(idx + 1) : normalized
}

export function stripExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0) return fileName
  return fileName.slice(0, dot)
}
