/**
 * Mesh of a layer: a grid of points, in 0..1 of its quad, that bends the content.
 *
 * The quad gives the four corners and the perspective. The mesh adds the fine detail on
 * top, so moving a corner carries the mesh along.
 */
import { homography } from '../math/linear.js';

export const UNIT_SQUARE = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** Flat mesh with n × n cells. */
export const flatMesh = (n, smooth = true) => ({
  n,
  smooth,
  p: Array.from({ length: (n + 1) ** 2 }, (_, i) => [
    (i % (n + 1)) / n,
    Math.floor(i / (n + 1)) / n,
  ]),
});

/** Weights of the four grid lines around position t (0..1) inside a cell. */
function weights(t, smooth) {
  if (!smooth) return [0, 1 - t, t, 0];
  const t2 = t * t,
    t3 = t2 * t;
  return [
    (-t3 + 2 * t2 - t) / 2,
    (3 * t3 - 5 * t2 + 2) / 2,
    (-3 * t3 + 4 * t2 + t) / 2,
    (t3 - t2) / 2,
  ];
}

/** Point of a mesh at (u, v). Accepts values outside 0..1. */
export function meshPoint(mesh, u, v) {
  const { n, p, smooth } = mesh,
    i = Math.max(0, Math.min(n - 1, Math.floor(u * n))),
    j = Math.max(0, Math.min(n - 1, Math.floor(v * n))),
    a = weights(u * n - i, smooth && u >= 0 && u <= 1),
    b = weights(v * n - j, smooth && v >= 0 && v <= 1);
  // Lines beyond the border continue in a straight line.
  const at = (x, y, k) => {
    if (x < 0) return 2 * at(0, y, k) - at(1, y, k);
    if (x > n) return 2 * at(n, y, k) - at(n - 1, y, k);
    if (y < 0) return 2 * at(x, 0, k) - at(x, 1, k);
    if (y > n) return 2 * at(x, n, k) - at(x, n - 1, k);
    return p[y * (n + 1) + x][k];
  };
  const out = [0, 0];
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const w = a[x] * b[y];
      if (!w) continue;
      out[0] += w * at(i + x - 1, j + y - 1, 0);
      out[1] += w * at(i + x - 1, j + y - 1, 1);
    }
  return out;
}

/** The same bend with another number of cells. */
export const resampleMesh = (mesh, n) => ({
  ...mesh,
  n,
  p: flatMesh(n).p.map(([u, v]) => meshPoint(mesh, u, v)),
});

/** Function from 0..1 of a layer to the canvas, or null if its quad is degenerate. */
export function layerMap({ quad, mesh }) {
  const project = homography(UNIT_SQUARE, quad);
  if (!project) return null;
  return mesh
    ? (u, v) => project(...meshPoint(mesh, u, v)).slice(0, 2)
    : (u, v) => project(u, v).slice(0, 2);
}

/** Outline of a layer on the canvas, following its mesh. */
export function layerOutline(layer) {
  if (!layer.mesh) return layer.quad;
  const map = layerMap(layer);
  if (!map) return layer.quad;
  const steps = 24,
    side = (f) => Array.from({ length: steps }, (_, i) => map(...f(i / steps)));
  return [
    ...side((t) => [t, 0]),
    ...side((t) => [1, t]),
    ...side((t) => [1 - t, 1]),
    ...side((t) => [0, 1 - t]),
  ];
}
