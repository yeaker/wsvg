/**
 * Shape library for the SVG-native editor. Each template is a tiny SVG
 * fragment centred at (0, 0). When the user drags one onto the canvas we
 * parse it, shift it to the drop point, and append it to the active layer.
 */

export interface ShapeTemplate {
  key: string
  name: string
  category: string
  /** Rendered in the panel card preview (uses the same markup). */
  preview: string
  /** The XML that gets inserted into the canvas. */
  markup: string
  /** Default centre offset so the drop point matches the shape's centre. */
  width: number
  height: number
}

/** Common style applied to every built-in shape body. */
const BODY =
  'fill="#ffffff" stroke="#5a5e66" stroke-width="1.5"'
const TEXT =
  'text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, \'PingFang SC\', sans-serif" font-size="13" fill="#2c3e50"'

function card(inner: string, label: string, w: number, h: number): string {
  return `<g data-viso-shape="viso.shape">${inner}<text x="${w / 2}" y="${h / 2 + 4}" ${TEXT}>${label}</text></g>`
}

export const BUILTIN_SHAPES: ShapeTemplate[] = [
  {
    key: 'rect',
    name: '矩形',
    category: 'basic',
    preview: `<svg viewBox="0 0 50 30"><rect x="4" y="4" width="42" height="22" fill="#fff" stroke="#888" stroke-width="1.5"/></svg>`,
    markup: card(`<rect x="0" y="0" width="120" height="60" ${BODY}/>`, '矩形', 120, 60),
    width: 120,
    height: 60,
  },
  {
    key: 'round-rect',
    name: '圆角矩形',
    category: 'basic',
    preview: `<svg viewBox="0 0 50 30"><rect x="4" y="4" width="42" height="22" rx="6" ry="6" fill="#fff" stroke="#888" stroke-width="1.5"/></svg>`,
    markup: card(`<rect x="0" y="0" width="140" height="56" rx="12" ry="12" ${BODY}/>`, '圆角矩形', 140, 56),
    width: 140,
    height: 56,
  },
  {
    key: 'ellipse',
    name: '椭圆',
    category: 'basic',
    preview: `<svg viewBox="0 0 50 30"><ellipse cx="25" cy="15" rx="21" ry="11" fill="#fff" stroke="#888" stroke-width="1.5"/></svg>`,
    markup: card(`<ellipse cx="60" cy="35" rx="60" ry="35" ${BODY}/>`, '椭圆', 120, 70),
    width: 120,
    height: 70,
  },
  {
    key: 'diamond',
    name: '菱形',
    category: 'basic',
    preview: `<svg viewBox="0 0 50 30"><polygon points="25,3 47,15 25,27 3,15" fill="#fff" stroke="#888" stroke-width="1.5"/></svg>`,
    markup: card(`<polygon points="60,0 120,40 60,80 0,40" ${BODY}/>`, '菱形', 120, 80),
    width: 120,
    height: 80,
  },
  {
    key: 'triangle',
    name: '三角形',
    category: 'basic',
    preview: `<svg viewBox="0 0 50 30"><polygon points="25,3 47,27 3,27" fill="#fff" stroke="#888" stroke-width="1.5"/></svg>`,
    markup: card(`<polygon points="50,0 100,90 0,90" ${BODY}/>`, '三角形', 100, 90),
    width: 100,
    height: 90,
  },
  {
    key: 'text',
    name: '文本',
    category: 'basic',
    preview: `<svg viewBox="0 0 50 30"><text x="25" y="20" text-anchor="middle" font-size="14" fill="#333">T</text></svg>`,
    markup: `<text x="0" y="18" text-anchor="start" font-family="-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif" font-size="18" fill="#2c3e50" data-viso-shape="viso.text">文本</text>`,
    width: 80,
    height: 24,
  },
  {
    key: 'terminator',
    name: '开始 / 结束',
    category: 'flow',
    preview: `<svg viewBox="0 0 50 30"><rect x="4" y="6" width="42" height="18" rx="9" fill="#e6f4ff" stroke="#409eff" stroke-width="1.5"/></svg>`,
    markup: card(
      `<rect x="0" y="0" width="140" height="46" rx="23" ry="23" fill="#e6f4ff" stroke="#409eff" stroke-width="1.5"/>`,
      '开始 / 结束',
      140,
      46,
    ),
    width: 140,
    height: 46,
  },
  {
    key: 'decision',
    name: '判断',
    category: 'flow',
    preview: `<svg viewBox="0 0 50 30"><polygon points="25,3 47,15 25,27 3,15" fill="#fff8e1" stroke="#f0a020" stroke-width="1.5"/></svg>`,
    markup: card(
      `<polygon points="70,0 140,45 70,90 0,45" fill="#fff8e1" stroke="#f0a020" stroke-width="1.5"/>`,
      '判断',
      140,
      90,
    ),
    width: 140,
    height: 90,
  },
  {
    key: 'data',
    name: '数据',
    category: 'flow',
    preview: `<svg viewBox="0 0 50 30"><polygon points="10,4 48,4 40,26 2,26" fill="#f3f4f6" stroke="#888" stroke-width="1.5"/></svg>`,
    markup: card(
      `<polygon points="21,0 140,0 119,60 0,60" fill="#f3f4f6" stroke="#5a5e66" stroke-width="1.5"/>`,
      '数据',
      140,
      60,
    ),
    width: 140,
    height: 60,
  },
  {
    key: 'note',
    name: '便签',
    category: 'basic',
    preview: `<svg viewBox="0 0 50 30"><rect x="4" y="4" width="42" height="22" fill="#fff9c4" stroke="#c9bc39" stroke-width="1"/></svg>`,
    markup: `<g data-viso-shape="viso.note"><rect x="0" y="0" width="160" height="70" fill="#fff9c4" stroke="#c9bc39" stroke-width="1"/><text x="10" y="22" font-family="-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif" font-size="13" fill="#5b5427">便签</text></g>`,
    width: 160,
    height: 70,
  },
  {
    key: 'line',
    name: '直线',
    category: 'line',
    preview: `<svg viewBox="0 0 50 30"><line x1="4" y1="15" x2="46" y2="15" stroke="#5a5e66" stroke-width="1.8"/></svg>`,
    markup: `<line x1="0" y1="0" x2="120" y2="0" stroke="#5a5e66" stroke-width="1.8" fill="none"/>`,
    width: 120,
    height: 2,
  },
  {
    key: 'polyline',
    name: '折线',
    category: 'line',
    preview: `<svg viewBox="0 0 50 30"><polyline points="4,22 18,8 32,22 46,8" fill="none" stroke="#5a5e66" stroke-width="1.8"/></svg>`,
    markup: `<polyline points="0,60 40,0 80,60 120,0" fill="none" stroke="#5a5e66" stroke-width="1.8"/>`,
    width: 120,
    height: 60,
  },
  {
    key: 'curve',
    name: '曲线',
    category: 'line',
    preview: `<svg viewBox="0 0 50 30"><path d="M 4 22 C 14 4, 36 4, 46 22" fill="none" stroke="#5a5e66" stroke-width="1.8"/></svg>`,
    markup: `<path d="M 0 60 C 30 0, 90 0, 120 60" fill="none" stroke="#5a5e66" stroke-width="1.8"/>`,
    width: 120,
    height: 60,
  },
  {
    key: 'arrow',
    name: '箭头',
    category: 'line',
    preview: `<svg viewBox="0 0 50 30"><defs><marker id="p_arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="#5a5e66"/></marker></defs><line x1="4" y1="15" x2="44" y2="15" stroke="#5a5e66" stroke-width="1.8" marker-end="url(#p_arrow)"/></svg>`,
    markup: `<g data-viso-shape="viso.arrow"><line x1="0" y1="0" x2="108" y2="0" stroke="#5a5e66" stroke-width="1.8" fill="none"/><polygon points="120,0 108,-5 108,5" fill="#5a5e66" stroke="#5a5e66" stroke-width="1"/></g>`,
    width: 120,
    height: 10,
  },
  {
    key: 'arrow-block-right',
    name: '块状箭头',
    category: 'arrow',
    preview: `<svg viewBox="0 0 50 30"><polygon points="4,11 30,11 30,5 46,15 30,25 30,19 4,19" fill="#e6f4ff" stroke="#409eff" stroke-width="1.5"/></svg>`,
    markup: `<polygon points="0,22 80,22 80,8 120,40 80,72 80,58 0,58" fill="#e6f4ff" stroke="#409eff" stroke-width="1.5"/>`,
    width: 120,
    height: 80,
  },
  {
    key: 'arrow-block-double',
    name: '双向箭头',
    category: 'arrow',
    preview: `<svg viewBox="0 0 50 30"><polygon points="4,15 12,5 12,11 38,11 38,5 46,15 38,25 38,19 12,19 12,25" fill="#e6f4ff" stroke="#409eff" stroke-width="1.5"/></svg>`,
    markup: `<polygon points="0,40 30,8 30,22 90,22 90,8 120,40 90,72 90,58 30,58 30,72" fill="#e6f4ff" stroke="#409eff" stroke-width="1.5"/>`,
    width: 120,
    height: 80,
  },
  {
    key: 'arrow-curved',
    name: '弯曲箭头',
    category: 'arrow',
    preview: `<svg viewBox="0 0 50 30"><path d="M 6 25 Q 6 6 30 6 L 30 2 L 46 8 L 30 14 L 30 10 Q 10 10 10 25 Z" fill="#fff7e6" stroke="#fa8c16" stroke-width="1.5"/></svg>`,
    markup: `<path d="M 0 100 Q 0 0 80 0 L 80 -12 L 120 12 L 80 36 L 80 24 Q 24 24 24 100 Z" fill="#fff7e6" stroke="#fa8c16" stroke-width="1.5" transform="translate(0 12)"/>`,
    width: 120,
    height: 112,
  },
]

export const SHAPE_CATEGORIES: Record<string, string> = {
  basic: '基础图形',
  flow: '流程图',
  line: '线条',
  arrow: '箭头',
}
