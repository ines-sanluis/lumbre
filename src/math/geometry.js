/**
 * Points, quads and transforms in 2D. A quad is [topLeft, topRight, bottomRight,
 * bottomLeft].
 */

/** Euclidean distance between two points. */
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Modulo that is always positive. */
export const modulo = (a, b) => ((a % b) + b) % b;

/** Average of the four corners. */
export const quadCenter = (q) => [0, 1].map((a) => q.reduce((t, v) => t + v[a], 0) / 4);

/** Returns a function that rotates points around `center`. */
export const rotationAbout = (c, a) => {
  const C = Math.cos(a),
    Z = Math.sin(a);
  return (v) => {
    const x = v[0] - c[0],
      y = v[1] - c[1];
    return [c[0] + x * C - y * Z, c[1] + x * Z + y * C];
  };
};

/** Returns a function that scales points from `center`. */
export const scaleAbout = (c, k) => (v) => [c[0] + (v[0] - c[0]) * k, c[1] + (v[1] - c[1]) * k];

/**
 * Returns a function that stretches a quad by dragging side `side` to `point`, keeping
 * the opposite side still.
 */
export function edgeStretch(q, i, p) {
  const m = (a, b) => [(q[a][0] + q[b][0]) / 2, (q[a][1] + q[b][1]) / 2],
    A = m(i, (i + 1) % 4),
    O = m((i + 2) % 4, (i + 3) % 4),
    n = [A[0] - O[0], A[1] - O[1]],
    L = n[0] * n[0] + n[1] * n[1] || 1,
    k = Math.max(0.03, ((p[0] - O[0]) * n[0] + (p[1] - O[1]) * n[1]) / L);
  return (v) => {
    const a = (((v[0] - O[0]) * n[0] + (v[1] - O[1]) * n[1]) / L) * (k - 1);
    return [v[0] + n[0] * a, v[1] + n[1] * a];
  };
}

/** Limits a value to a range. */
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Even-odd point-in-polygon test. */
export function pointInPolygon(p, q) {
  let r = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++)
    if (
      q[i][1] > p[1] !== q[j][1] > p[1] &&
      p[0] < ((q[j][0] - q[i][0]) * (p[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]
    )
      r = !r;
  return r;
}

/** Axis-aligned rectangle as a quad: top-left, top-right, bottom-right, bottom-left. */
export const rectQuad = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

/** Mean aspect ratio (width / height) of a quad. */
export const quadAspect = (q) =>
  (distance(q[0], q[1]) + distance(q[3], q[2])) /
  Math.max(1, distance(q[0], q[3]) + distance(q[1], q[2]));

/** Twice the area of a quad. Only used to compare sizes. */
export const quadArea = (q) =>
  Math.abs(
    q.reduce((t, a, i) => {
      const b = q[(i + 1) % 4];
      return t + a[0] * b[1] - b[0] * a[1];
    }, 0),
  );

/** Mean width and height of a quad. */
export const quadSize = (q) => [
  (distance(q[0], q[1]) + distance(q[3], q[2])) / 2,
  (distance(q[0], q[3]) + distance(q[1], q[2])) / 2,
];

/** Rotation of a quad, taken from its top side. */
export const quadAngle = (q) => Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]);
