/**
 * "Follow groove": finds the path of a carved groove between two points of the photo.
 */
import { state } from '../core/state.js';
import { drawScene } from '../stage/view.js';

export let ridgeCache = null;

/**
 * Local-contrast map of the photo: positive where it is darker than its surroundings,
 * so grooves stand out.
 */
export function ridgeMap() {
  if (ridgeCache && ridgeCache.ph === state.guide?.canvas) return ridgeCache;
  const k = Math.min(1, 900 / Math.max(state.canvasWidth, state.canvasHeight)),
    w = Math.round(state.canvasWidth * k),
    h = Math.round(state.canvasHeight * k),
    canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', {
    willReadFrequently: true,
  });
  drawScene(ctx, 0, 0, state.canvasWidth, state.canvasHeight, w, h);
  const d = ctx.getImageData(0, 0, w, h).data,
    I = new Float64Array((w + 1) * (h + 1));
  for (let j = 0; j < h; j++) {
    let q = 0;
    for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 4;
      q += d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11;
      I[(j + 1) * (w + 1) + i + 1] = I[j * (w + 1) + i + 1] + q;
    }
  }
  const box = (i, j, R) => {
      const a = Math.max(0, i - R),
        b = Math.min(w, i + R + 1),
        e = Math.max(0, j - R),
        f = Math.min(h, j + R + 1);
      return (
        (I[f * (w + 1) + b] - I[e * (w + 1) + b] - I[f * (w + 1) + a] + I[e * (w + 1) + a]) /
        ((b - a) * (f - e))
      );
    },
    D = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      D[j * w + i] =
        0.3 * (box(i, j, 9) - box(i, j, 2)) +
        0.4 * (box(i, j, 14) - box(i, j, 3)) +
        0.3 * (box(i, j, 21) - box(i, j, 5));
  return (ridgeCache = {
    ph: state.guide?.canvas,
    k,
    w,
    h,
    D,
  });
}

export const grooveCache = new Map();

/** Forgets everything traced. Needed whenever the picture underneath changes. */
export function resetGrooves() {
  ridgeCache = null;
  grooveCache.clear();
}

/**
 * Joins two points along a groove in the photo: Dijkstra over the contrast map, then
 * smoothing.
 */
export function traceGroove(a, b) {
  const key = a.map((v) => v.toFixed(1)) + '>' + b.map((v) => v.toFixed(1));
  if (grooveCache.has(key)) return grooveCache.get(key);
  const { k, w, h, D } = ridgeMap(),
    cl2 = (v, m) => Math.max(0, Math.min(m - 1, Math.round(v))),
    ax = cl2(a[0] * k, w),
    ay = cl2(a[1] * k, h),
    bx = cl2(b[0] * k, w),
    by = cl2(b[1] * k, h),
    L = Math.hypot(ax - bx, ay - by),
    m = Math.max(14, Math.min(130, L * 0.7)),
    x0 = Math.max(0, Math.floor(Math.min(ax, bx) - m)),
    x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + m)),
    y0 = Math.max(0, Math.floor(Math.min(ay, by) - m)),
    y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + m)),
    W = x1 - x0 + 1,
    H = y1 - y0 + 1;
  let sg = 0;
  for (const [x, y] of [
    [ax, ay],
    [bx, by],
  ]) {
    let v = 0;
    for (let j = -3; j <= 3; j++)
      for (let i = -3; i <= 3; i++) {
        const X = x + i,
          Y = y + j;
        if (X >= 0 && Y >= 0 && X < w && Y < h && Math.abs(D[Y * w + X]) > Math.abs(v))
          v = D[Y * w + X];
      }
    sg += v;
  }
  sg = sg < 0 ? -1 : 1;
  let mx = 6;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) mx = Math.max(mx, sg * D[y * w + x]);
  mx = Math.max(4, mx * 0.8);
  const G = new Float64Array(W * H).fill(1e9),
    P = new Int32Array(W * H).fill(-1),
    Q = [],
    put = (c, i) => {
      let n = Q.length;
      Q.push([c, i]);
      while (n) {
        const q = (n - 1) >> 1;
        if (Q[q][0] <= c) break;
        Q[n] = Q[q];
        n = q;
      }
      Q[n] = [c, i];
    },
    pop1 = () => {
      const t = Q[0],
        l = Q.pop();
      if (Q.length) {
        let n = 0;
        for (;;) {
          let q = 2 * n + 1;
          if (q >= Q.length) break;
          if (q + 1 < Q.length && Q[q + 1][0] < Q[q][0]) q++;
          if (Q[q][0] >= l[0]) break;
          Q[n] = Q[q];
          n = q;
        }
        Q[n] = l;
      }
      return t;
    };
  const S0 = (ay - y0) * W + ax - x0,
    E = (by - y0) * W + bx - x0;
  G[S0] = 0;
  put(0, S0);
  while (Q.length) {
    const [c, i] = pop1();
    if (c > G[i]) continue;
    if (i === E) break;
    const x = i % W,
      y = (i - x) / W;
    for (let v = -1; v <= 1; v++)
      for (let u = -1; u <= 1; u++) {
        if (!u && !v) continue;
        const X = x + u,
          Y = y + v;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const q = 1 - Math.max(0, Math.min(1, (sg * D[(Y + y0) * w + X + x0]) / mx)),
          n = Y * W + X,
          z = c + (0.035 + q * q * q) * (u && v ? 1.414 : 1);
        if (z < G[n]) {
          G[n] = z;
          P[n] = i;
          put(z, n);
        }
      }
  }
  let o = [];
  for (let i = E; i >= 0; i = P[i]) {
    o.push([((i % W) + x0 + 0.5) / k, (Math.floor(i / W) + y0 + 0.5) / k]);
    if (i === S0) break;
  }
  o.reverse();
  if (o.length < 2) o = [a, b];
  o[0] = a;
  o[o.length - 1] = b;
  for (let t = 0; t < 26; t++)
    o = o.map((p, i) =>
      i && i < o.length - 1
        ? [(o[i - 1][0] + 2 * p[0] + o[i + 1][0]) / 4, (o[i - 1][1] + 2 * p[1] + o[i + 1][1]) / 4]
        : p,
    );
  o = o.filter((p, i) => i % 4 === 0 || i === o.length - 1);
  if (grooveCache.size > 600) grooveCache.clear();
  grooveCache.set(key, o);
  return o;
}
