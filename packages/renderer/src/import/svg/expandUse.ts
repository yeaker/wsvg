import type { INode } from './parse'

/**
 * Walk the AST and inline references to <symbol> / <defs> reached via <use>.
 * v1 handles the simple case: href points to an id inside the same document,
 * the symbol contains renderable primitives. External refs are dropped.
 *
 * We mutate a cloned tree to keep the source unaffected.
 */
export function expandUse(root: INode): INode {
  const index = indexIds(root)
  const cloned = JSON.parse(JSON.stringify(root)) as INode
  return expand(cloned, index)
}

function indexIds(root: INode): Map<string, INode> {
  const map = new Map<string, INode>()
  const stack: INode[] = [root]
  while (stack.length > 0) {
    const node = stack.pop()!
    if (node.attributes?.id) map.set(node.attributes.id, node)
    for (const c of node.children ?? []) stack.push(c)
  }
  return map
}

function expand(node: INode, index: Map<string, INode>): INode {
  if (!node.children) return node
  const next: INode[] = []
  for (const child of node.children) {
    if (child.type === 'element' && child.name === 'use') {
      const href =
        child.attributes?.href ?? child.attributes?.['xlink:href'] ?? ''
      const id = href.startsWith('#') ? href.slice(1) : ''
      const target = id ? index.get(id) : null
      if (!target) continue
      // For <symbol>, we inline its children. For any other element, we inline
      // a clone of the element itself so <use href="#rect"> renders the rect.
      const payload: INode[] =
        target.name === 'symbol' || target.name === 'defs'
          ? (target.children ?? []).map((c) => clone(c))
          : [clone(target)]
      const x = child.attributes?.x ?? '0'
      const y = child.attributes?.y ?? '0'
      const merged: INode = {
        name: 'g',
        type: 'element',
        value: '',
        attributes: {
          ...(child.attributes ?? {}),
          transform: composeTransform(
            `translate(${x} ${y})`,
            child.attributes?.transform,
          ),
        },
        children: payload,
      }
      delete (merged.attributes as Record<string, string>).href
      delete (merged.attributes as Record<string, string>)['xlink:href']
      // Re-expand in case the inlined content contains further <use>.
      next.push(expand(merged, index))
    } else if (child.type === 'element') {
      next.push(expand(child, index))
    } else {
      next.push(child)
    }
  }
  node.children = next
  return node
}

function clone(n: INode): INode {
  return JSON.parse(JSON.stringify(n)) as INode
}

function composeTransform(outer: string, inner?: string): string {
  return inner ? `${outer} ${inner}` : outer
}
