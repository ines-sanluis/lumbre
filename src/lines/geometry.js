/**
 * Turns nodes and zones into polylines.
 */
import { grooveCache, traceGroove } from './groove.js';
import { distance } from '../math/geometry.js';
import { drawZoneMask } from '../render/masks.js';

/**
 * One polyline per pair of nodes, joined straight, as a curve (centripetal
 * Catmull-Rom) or along the groove.
 */
export function lineSegments(l, join, lazy) {
  const n = l.n,
    m = n.length,
    o = [];
  for (let i = 0; i < m - 1 + (l.c && m > 2 ? 1 : 0); i++) {
    const a = n[i],
      b = n[(i + 1) % m];
    if (join === 'surco') {
      const key = a.map((v) => v.toFixed(1)) + '>' + b.map((v) => v.toFixed(1));
      o.push(l.s && l.s[i] ? l.s[i] : lazy && !grooveCache.has(key) ? [a, b] : traceGroove(a, b));
    } else if (join === 'recta' || m < 3) o.push([a, b]);
    else {
      const p = l.c ? n[(i - 1 + m) % m] : n[i - 1] || a,
        q = l.c ? n[(i + 2) % m] : n[i + 2] || b,
        c = [],
        A = Math.sqrt(distance(p, a)) || 1e-3,
        B = Math.sqrt(distance(a, b)) || 1e-3,
        E = Math.sqrt(distance(b, q)) || 1e-3;
      const T = (k) => {
          const t1 =
              p === a
                ? b[k] - a[k]
                : B * ((a[k] - p[k]) / A - (b[k] - p[k]) / (A + B) + (b[k] - a[k]) / B),
            t2 =
              q === b
                ? b[k] - a[k]
                : B * ((b[k] - a[k]) / B - (q[k] - a[k]) / (B + E) + (q[k] - b[k]) / E);
          return [t1, t2];
        },
        X = T(0),
        Y = T(1);
      for (let j = 0; j <= 14; j++) {
        const t = j / 14,
          t2 = t * t,
          t3 = t2 * t,
          h1 = 2 * t3 - 3 * t2 + 1,
          h2 = t3 - 2 * t2 + t,
          h3 = 3 * t2 - 2 * t3,
          h4 = t3 - t2;
        c.push([
          h1 * a[0] + h2 * X[0] + h3 * b[0] + h4 * X[1],
          h1 * a[1] + h2 * Y[0] + h3 * b[1] + h4 * Y[1],
        ]);
      }
      o.push(c);
    }
  }
  return o;
}

/** Concatenates segments without repeating the shared points. */
export const joinSegments = (l) => l.flatMap((q, i) => (i ? q.slice(1) : q));

/** Polylines of a line layer, in photo pixels. Cached until its nodes change. */
export function layerPolylines(layer) {
  if (layer.lines) {
    if (
      layer.polylineCache &&
      layer.polylineCacheLines === layer.lines &&
      layer.polylineCacheJoin === layer.join
    )
      return layer.polylineCache;
    layer.polylineCacheLines = layer.lines;
    layer.polylineCacheJoin = layer.join;
    return (layer.polylineCache = layer.lines
      .map((l) =>
        l.n.length < 2
          ? null
          : {
              p: joinSegments(lineSegments(l, layer.join || 'curva')),
              c: !!l.c,
            },
      )
      .filter(Boolean));
  }
  return [
    {
      p: layer.path || [],
      c: false,
    },
  ];
}

/** Closed outlines of a zone in 0..1 space. Painted zones are traced from their mask. */
export function zoneOutlines(layer) {
  if (layer.poly) return [layer.poly];
  if (layer.round)
    return [
      Array.from(
        {
          length: 90,
        },
        (_, i) => [
          0.5 + 0.496 * Math.cos((i / 90) * 6.28319),
          0.5 + 0.496 * Math.sin((i / 90) * 6.28319),
        ],
      ),
    ];
  if (!layer.paint)
    return [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    ];
  if (layer.outlineCachePaint === layer.paint) return layer.outlineCache;
  const n = 240,
    ctx = drawZoneMask(layer, n).getContext('2d').getImageData(0, 0, n, n).data,
    on = (x, y) => x >= 0 && y >= 0 && x < n && y < n && ctx[(y * n + x) * 4] > 127,
    M = new Map(),
    K = n + 1,
    add = (a, b, c, e) => {
      const k = b * K + a;
      M.has(k) ? M.get(k).push([c, e]) : M.set(k, [[c, e]]);
    };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (on(x, y)) {
        if (!on(x, y - 1)) add(x, y, x + 1, y);
        if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
        if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
        if (!on(x - 1, y)) add(x, y + 1, x, y);
      }
  const o = [];
  while (M.size) {
    const k0 = M.keys().next().value;
    let k = k0,
      l = [];
    for (;;) {
      const q = M.get(k);
      if (!q) break;
      const p = q.pop();
      if (!q.length) M.delete(k);
      l.push([k % K, Math.floor(k / K)]);
      k = p[1] * K + p[0];
      if (k === k0) break;
    }
    if (l.length > 12) {
      for (let t = 0; t < 5; t++)
        l = l.map((p, i) => {
          const a = l[(i + l.length - 1) % l.length],
            b = l[(i + 1) % l.length];
          return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
        });
      o.push(l.filter((_, i) => i % 2 === 0).map((p) => [p[0] / n, p[1] / n]));
    }
  }
  layer.outlineCachePaint = layer.paint;
  return (layer.outlineCache = o);
}
