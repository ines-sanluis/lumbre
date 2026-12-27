/**
 * Alignment: turns the points clicked on the wall into a mapping from photo to
 * projector.
 */
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { affineFit, homography, solveLinear } from '../math/linear.js';

/** Last mapping of each group, with the data it was made from. */
const warpCache = new Map();

/** True when a group has points of its own, so it does not follow the photo. */
export const hasOwnPoints = (groupId) =>
  !!groupId && state.points.some((point) => point.groupId === groupId);

/** Points that place a layer on the wall: those of its group, or those of the photo. */
const pointsFor = (groupId) =>
  hasOwnPoints(groupId)
    ? state.points.filter((point) => point.groupId === groupId)
    : state.points.filter((point) => !point.groupId);

/** True when every point that places the layer has been aligned. */
export const layerIsAligned = (layer) => {
  const points = pointsFor(layer.groupId);
  return points.length > 0 && points.every((point) => point.o);
};

/** Mapping for the renderer, where groups with their own points go their own way. */
export function sceneToProjector() {
  const map = (x, y) => photoToProjector()(x, y);
  map.forLayer = (layer) => photoToProjector(layer.groupId);
  return map;
}

/**
 * Builds the photo -> projector mapping from the points aligned so far. One point
 * gives a shift, two a similarity, three an affine map, and four or more a homography
 * plus a thin-plate-spline correction so that every point lands exactly. A group with
 * points of its own has its own mapping.
 */
export function photoToProjector(groupId) {
  const A = projectorAspect(),
    own = hasOwnPoints(groupId) ? groupId : null,
    al = pointsFor(own).filter((point) => point.o),
    key = JSON.stringify([
      al.map((p) => [p.x, p.y, p.o]),
      state.photoWidth,
      state.photoHeight,
      A,
      state.freeform,
    ]);
  const cached = warpCache.get(own);
  if (cached?.key === key) return cached.map;
  const k = 1 / state.photoHeight,
    pa = state.photoWidth / state.photoHeight,
    // Without a photo there is nothing to line up, so the scene fills the projector.
    s0 = Math.min(A / pa, 1) * (state.freeform ? 1 : 0.96),
    base = (x, y) => [(A - pa * s0) / 2 + x * k * s0, (1 - s0) / 2 + y * k * s0, 1];
  const src = al.map((p) => [p.x * k, p.y * k]),
    dst = al.map((p) => [p.o[0] * A, p.o[1]]);
  let f = null;
  const n = al.length;
  if (n === 1) {
    const b = base(al[0].x, al[0].y),
      dx = dst[0][0] - b[0],
      dy = dst[0][1] - b[1];
    f = (x, y) => [(A - pa * s0) / 2 + x * s0 + dx, (1 - s0) / 2 + y * s0 + dy, 1];
  } else if (n >= 2) {
    if (n >= 4) {
      f = homography(src, dst);
      if (f) {
        // A group is only drawn around its own points; the photo, everywhere.
        const c = [
          ...(own
            ? []
            : [
                [0, 0],
                [pa, 0],
                [0, 1],
                [pa, 1],
              ]),
          ...src,
        ].map((p) => f(p[0], p[1]));
        if (c.some((q) => !(q[2] > 0.25 && q[2] < 4))) f = null;
      }
    }
    if (!f && n >= 3) f = affineFit(src, dst);
    if (f && src.some((p) => !isFinite(f(p[0], p[1])[0]))) f = null;
    if (!f) {
      const [p, q] = [src[0], src[n - 1]],
        [u, v] = [dst[0], dst[n - 1]],
        dx = q[0] - p[0],
        dy = q[1] - p[1],
        L = dx * dx + dy * dy || 1e-9,
        ex = v[0] - u[0],
        ey = v[1] - u[1],
        a = (dx * ex + dy * ey) / L,
        b = (dx * ey - dy * ex) / L;
      f = (x, y) => [
        u[0] + a * (x - p[0]) - b * (y - p[1]),
        u[1] + b * (x - p[0]) + a * (y - p[1]),
        1,
      ];
    }
    if (n >= 4) {
      const g = f,
        U = (r2) => (r2 < 1e-14 ? 0 : r2 * Math.log(r2)),
        M = [],
        bx = [],
        by = [];
      for (let i = 0; i < n; i++) {
        M.push([
          ...src.map((p) => U((p[0] - src[i][0]) ** 2 + (p[1] - src[i][1]) ** 2)),
          1,
          src[i][0],
          src[i][1],
        ]);
        const q = g(...src[i]);
        bx.push(dst[i][0] - q[0]);
        by.push(dst[i][1] - q[1]);
      }
      for (let j = 0; j < 3; j++) {
        M.push([...src.map((p) => [1, p[0], p[1]][j]), 0, 0, 0]);
        bx.push(0);
        by.push(0);
      }
      const wx = solveLinear(M, bx),
        wy = solveLinear(M, by);
      if (wx && wy)
        f = (x, y) => {
          const q = g(x, y);
          let a = wx[n] + wx[n + 1] * x + wx[n + 2] * y,
            b = wy[n] + wy[n + 1] * x + wy[n + 2] * y;
          for (let i = 0; i < n; i++) {
            const u = U((x - src[i][0]) ** 2 + (y - src[i][1]) ** 2);
            a += wx[i] * u;
            b += wy[i] * u;
          }
          return [q[0] + a, q[1] + b, 1];
        };
    }
  }
  const map = f
    ? (x, y) => {
        const q = f(x * k, y * k);
        return [q[0] / A, q[1]];
      }
    : (x, y) => {
        const q = base(x, y);
        return [q[0] / A, q[1]];
      };
  warpCache.set(own, { key, map });
  return map;
}

/** Aspect ratio of the projector window, or 16:9 while it is closed. */
export const projectorAspect = () =>
  runtime.projectorWindow && !runtime.projectorWindow.closed && runtime.projectorWindow.innerHeight
    ? runtime.projectorWindow.innerWidth / runtime.projectorWindow.innerHeight
    : 16 / 9;

/**
 * Where a point falls on the projector (0..1): its aligned position, or a prediction
 * from the others.
 */
export const projectedPosition = (p) => p.o || photoToProjector(p.groupId)(p.x, p.y);
