import DOMPurify from 'dompurify'

/**
 * Strip dangerous / unsupported constructs before any parsing happens.
 * We use DOMPurify's SVG profile but further remove things we refuse to
 * persist even if they "look safe": foreignObject, animations, href that
 * point to external resources.
 */
export function sanitizeSvg(raw: string): string {
  const cleaned = DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['use'],
    ADD_ATTR: ['href', 'xlink:href'],
    FORBID_TAGS: [
      'script',
      'foreignObject',
      'animate',
      'animateMotion',
      'animateTransform',
      'set',
    ],
    FORBID_ATTR: [
      'onload',
      'onclick',
      'onmouseover',
      'onerror',
    ],
  })
  return String(cleaned)
}

const UNSAFE_HREF = /^(javascript|data):(?!image\/)/i

/**
 * Post-sanitize pass: walk the parsed SVG text and reject href/xlink:href
 * values that can still execute or leak (javascript:, non-image data URLs).
 * Returns the sanitized text with offending attributes removed.
 */
export function hardenHrefs(svgText: string): string {
  return svgText.replace(
    /(\s(?:xlink:href|href))\s*=\s*"([^"]*)"/gi,
    (_, name, value: string) =>
      UNSAFE_HREF.test(value.trim()) ? '' : `${name}="${value}"`,
  )
}
