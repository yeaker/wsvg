declare module 'svg-path-bounds' {
  /** Returns [minX, minY, maxX, maxY] for the given SVG path `d` string. */
  function getBounds(d: string): [number, number, number, number]
  export = getBounds
}
