/**
 * Applies a transform to the nodes of a line layer, instead of to its picture. Lines stay
 * sharp however much they are bent.
 */
import { quadArea, rectQuad } from '../math/geometry.js';
import { homography } from '../math/linear.js';

/**
 * Returns the fields of a line layer after moving it with `map`.
 *
 * @param {object} layer  Its nodes are in pixels of a `from` canvas, then moved by its quad.
 * @param {(p: Point) => Point} map  From the old canvas to the new one.
 * @param {{from: Point, to: Point, scale: number}} size  Canvas sizes, and how much
 *   thicker the lines get.
 */
export function bakeLines(layer, map, { from, to, scale }) {
  const own = homography(rectQuad(0, 0, ...from), layer.quad),
    move = (p) => map(own(p[0], p[1]).slice(0, 2)).map((v) => +v.toFixed(2)),
    // The quad may already scale the lines. quadArea gives twice the area.
    before = Math.sqrt(quadArea(layer.quad) / 2 / (from[0] * from[1])) || 1;
  return {
    quad: rectQuad(0, 0, ...to),
    path: layer.path?.map(move),
    lines: layer.lines?.map((l) => ({ ...l, n: l.n.map(move), s: l.s?.map((q) => q.map(move)) })),
    lineWidth: ((layer.lineWidth || 0.003) * Math.max(...from) * before * scale) / Math.max(...to),
  };
}
