import { ref } from 'vue'

/**
 * Undo / redo history driven by MutationObserver. Each "transaction" wraps
 * a burst of DOM mutations on the canvas and stores before/after snapshots
 * so undo() can replay them in reverse.
 *
 * Strategy:
 *  - Call `begin()` at the start of a user action (pointerdown, key command).
 *  - Work on the canvas DOM directly — our MutationObserver records the diff.
 *  - Call `commit()` at the end (pointerup, end of a command). If the diff is
 *    non-empty, it becomes a new entry in the undo stack.
 *
 * For simplicity v1 stores the whole canvas HTML before/after. This is O(N)
 * memory per action but trivially correct and sufficient for documents up to
 * a few thousand elements. A node-level diff is a known upgrade path.
 */

interface HistoryEntry {
  before: string
  after: string
  label: string
}

const stack: HistoryEntry[] = []
let cursor = -1 // index of the "current" state; -1 means "empty"
let beforeSnapshot: string | null = null
let currentLabel = ''
let target: SVGSVGElement | null = null
/** Listeners notified whenever a transaction commits a non-empty diff (used
 *  by the document store to flip its dirty flag). */
const changeListeners = new Set<() => void>()

export const canUndo = ref(false)
export const canRedo = ref(false)

/** Subscribe to canvas mutations. Returns an unsubscribe function. */
export function onCanvasChange(cb: () => void): () => void {
  changeListeners.add(cb)
  return () => changeListeners.delete(cb)
}

function updateFlags() {
  canUndo.value = cursor >= 0
  canRedo.value = cursor + 1 < stack.length
}

export function attachHistory(canvas: SVGSVGElement): () => void {
  target = canvas
  stack.length = 0
  cursor = -1
  beforeSnapshot = null
  updateFlags()
  return () => {
    target = null
    stack.length = 0
    cursor = -1
    beforeSnapshot = null
    updateFlags()
  }
}

/** Snapshot the canvas before a mutation burst. */
export function begin(label = ''): void {
  if (!target) return
  if (beforeSnapshot !== null) return // already in a transaction; nest silently
  beforeSnapshot = target.innerHTML
  currentLabel = label
}

/** Close the transaction; if the DOM actually changed, push an entry. */
export function commit(): void {
  if (!target || beforeSnapshot === null) return
  const after = target.innerHTML
  if (after !== beforeSnapshot) {
    // Discard any redo entries beyond current cursor.
    stack.splice(cursor + 1)
    stack.push({ before: beforeSnapshot, after, label: currentLabel })
    cursor = stack.length - 1
    // Notify subscribers (document store flips its dirty flag here).
    for (const cb of changeListeners) {
      try {
        cb()
      } catch {
        /* keep going — one bad listener shouldn't break commit */
      }
    }
  }
  beforeSnapshot = null
  currentLabel = ''
  updateFlags()
}

/** Abort the transaction without pushing. */
export function rollback(): void {
  if (!target || beforeSnapshot === null) return
  target.innerHTML = beforeSnapshot
  beforeSnapshot = null
  currentLabel = ''
}

export function undo(): void {
  if (!target || cursor < 0) return
  const entry = stack[cursor]!
  target.innerHTML = entry.before
  cursor--
  updateFlags()
  notifyChange()
}

export function redo(): void {
  if (!target || cursor + 1 >= stack.length) return
  cursor++
  const entry = stack[cursor]!
  target.innerHTML = entry.after
  updateFlags()
  notifyChange()
}

function notifyChange() {
  for (const cb of changeListeners) {
    try {
      cb()
    } catch {
      /* keep going */
    }
  }
}

/**
 * Convenience wrapper: run `fn` inside a transaction. Any thrown error
 * triggers rollback.
 */
export function withHistory(label: string, fn: () => void): void {
  begin(label)
  try {
    fn()
    commit()
  } catch (err) {
    rollback()
    throw err
  }
}
