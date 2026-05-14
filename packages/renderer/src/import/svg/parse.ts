import { parse as parseSvgson, type INode } from 'svgson'

/**
 * Parse a sanitized SVG string into a JSON AST. svgson is async-iterator
 * friendly and gives us a simple `{name, attributes, children}` tree.
 */
export async function parseSvg(raw: string): Promise<INode> {
  return parseSvgson(raw, { camelcase: false })
}

export type { INode }

export function isElement(node: INode, name: string): boolean {
  return node.type === 'element' && node.name === name
}

/**
 * Depth-first walk yielding every element node.
 */
export function* walk(root: INode): Generator<INode> {
  if (root.type === 'element') yield root
  for (const child of root.children ?? []) yield* walk(child)
}
