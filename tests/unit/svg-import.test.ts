/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest'
import { importSvgToNodes } from '../../packages/renderer/src/import/svg'

const SIMPLE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
  <rect x="10" y="20" width="80" height="40" fill="#ff0000" stroke="#000" stroke-width="2"/>
  <circle cx="150" cy="50" r="30" fill="blue"/>
  <text x="50" y="150" font-size="16">Hello</text>
</svg>
`

const SVG_WITH_STYLE = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
  <style>
    .box { fill: green; stroke: #333; stroke-width: 1.5; }
  </style>
  <rect class="box" x="0" y="0" width="100" height="60"/>
  <rect class="box" x="120" y="0" width="100" height="60"/>
</svg>
`

const SVG_WITH_TRANSFORM = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <g transform="translate(50, 50)">
    <rect x="0" y="0" width="100" height="80" fill="#ccc"/>
  </g>
</svg>
`

const SVG_WITH_USE = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
  <defs>
    <rect id="myRect" width="40" height="30" fill="orange"/>
  </defs>
  <use href="#myRect" x="10" y="10"/>
  <use href="#myRect" x="60" y="60"/>
</svg>
`

const SVG_WITH_SCRIPT = `
<svg xmlns="http://www.w3.org/2000/svg">
  <script>alert('xss')</script>
  <rect x="0" y="0" width="50" height="50" fill="red"/>
</svg>
`

describe('SVG import pipeline', () => {
  it('imports basic shapes (rect, circle, text)', async () => {
    const result = await importSvgToNodes(SIMPLE_SVG, { layerId: 'l1' })
    expect(result.nodes.length).toBe(3)
    const shapes = result.nodes.map((n) => n.shape)
    expect(shapes).toContain('viso.svg.rect')
    expect(shapes).toContain('viso.svg.ellipse')
    expect(shapes).toContain('viso.svg.text')
  })

  it('resolves CSS class styles', async () => {
    const result = await importSvgToNodes(SVG_WITH_STYLE, { layerId: 'l1' })
    expect(result.nodes.length).toBe(2)
    for (const n of result.nodes) {
      expect(n.style?.fill).toBe('green')
      expect(n.style?.stroke).toBe('#333')
    }
  })

  it('applies transforms to position', async () => {
    const result = await importSvgToNodes(SVG_WITH_TRANSFORM, { layerId: 'l1' })
    expect(result.nodes.length).toBe(1)
    const node = result.nodes[0]!
    expect(node.x).toBeCloseTo(50, 0)
    expect(node.y).toBeCloseTo(50, 0)
    expect(node.width).toBeCloseTo(100, 0)
    expect(node.height).toBeCloseTo(80, 0)
  })

  it('expands <use> references', async () => {
    const result = await importSvgToNodes(SVG_WITH_USE, { layerId: 'l1' })
    expect(result.nodes.length).toBe(2)
  })

  it('strips <script> tags (sanitize)', async () => {
    const result = await importSvgToNodes(SVG_WITH_SCRIPT, { layerId: 'l1' })
    expect(result.nodes.length).toBe(1)
    expect(result.nodes[0]!.shape).toBe('viso.svg.rect')
  })

  it('rejects oversized files', async () => {
    await expect(
      importSvgToNodes(SIMPLE_SVG, { layerId: 'l1', maxBytes: 10 }),
    ).rejects.toThrow(/过大/)
  })

  it('assigns the given layerId to all nodes', async () => {
    const result = await importSvgToNodes(SIMPLE_SVG, { layerId: 'my-layer' })
    for (const n of result.nodes) {
      expect(n.layerId).toBe('my-layer')
    }
  })

  it('offsets nodes to the given origin', async () => {
    const result = await importSvgToNodes(SIMPLE_SVG, {
      layerId: 'l1',
      origin: { x: 500, y: 500 },
    })
    for (const n of result.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(500)
      expect(n.y).toBeGreaterThanOrEqual(500)
    }
  })

  it('inherits fill from parent <g>', async () => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
  <g fill="#336699" stroke="#000">
    <rect x="10" y="10" width="40" height="30"/>
    <text x="60" y="40" font-size="14">Inherited</text>
  </g>
</svg>`
    const result = await importSvgToNodes(svg, { layerId: 'l1' })
    const rect = result.nodes.find((n) => n.shape === 'viso.svg.rect')!
    const text = result.nodes.find((n) => n.shape === 'viso.svg.text')!
    expect(rect.style?.fill).toBe('#336699')
    expect(rect.style?.stroke).toBe('#000')
    // text inherits the parent fill as its text colour.
    expect(text.style?.fill).toBe('#336699')
  })

  it('honours text-anchor middle/end by shifting x', async () => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
  <text x="100" y="50" text-anchor="middle" font-size="14">Centered</text>
  <text x="100" y="100" text-anchor="end" font-size="14">RightAligned</text>
</svg>`
    const result = await importSvgToNodes(svg, { layerId: 'l1' })
    const centered = result.nodes[0]!
    const rightAligned = result.nodes[1]!
    // Centered: x should be less than 100 (shifted left by half width).
    expect(centered.x).toBeLessThan(100)
    // End: x should be significantly less than 100 (shifted left by full width).
    expect(rightAligned.x).toBeLessThan(centered.x)
  })

  it('localises path d to node-origin (0,0) after bbox', async () => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
  <path d="M 50 60 L 120 60 L 120 140 L 50 140 Z"/>
</svg>`
    const result = await importSvgToNodes(svg, { layerId: 'l1' })
    const path = result.nodes[0]!
    expect(path.shape).toBe('viso.svg.path')
    // Node x/y should reflect world bbox minX/minY.
    expect(path.x).toBeCloseTo(50, 0)
    expect(path.y).toBeCloseTo(60, 0)
    expect(path.width).toBeCloseTo(70, 0)
    expect(path.height).toBeCloseTo(80, 0)
    // data.d should be translated so its first M command sits near (0, 0).
    const d = path.data?.d as string
    expect(d).toMatch(/^M\s*0\b/)
  })

  it('preserves fill="none" instead of dropping it', async () => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect x="0" y="0" width="50" height="50" fill="none" stroke="red"/>
</svg>`
    const result = await importSvgToNodes(svg, { layerId: 'l1' })
    const rect = result.nodes[0]!
    expect(rect.style?.fill).toBe('none')
    expect(rect.style?.stroke).toBe('red')
  })
})
