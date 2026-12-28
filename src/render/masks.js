/**
 * Masks that limit where a layer is drawn, and how content fits its zone.
 */
import { state } from '../core/state.js';
import { distance } from '../math/geometry.js';

/** White-on-black mask of a zone in its own 0..1 space: polygon, circle or painted. */
export function drawZoneMask(layer, n = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  ctx.scale(n / 512, n / 512);
  if (!layer.poly && !layer.round && !layer.paint) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 512, 512);
    return canvas;
  }
  if (layer.paint) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 512);
    const P = layer.paint;
    ctx.scale(512 / P.w, 512 / P.h);
    drawBrushStrokes(ctx, P.s);
    return canvas;
  }
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  if (layer.poly) layer.poly.forEach((p) => ctx.lineTo(p[0] * 512, p[1] * 512));
  else ctx.arc(256, 256, 254, 0, 7);
  ctx.fill();
  return canvas;
}

/** Paints brush strokes; erasing strokes are drawn in black. */
export function drawBrushStrokes(ctx, S0) {
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const q of S0) {
    ctx.strokeStyle = ctx.fillStyle = q.e ? '#000' : '#fff';
    ctx.lineWidth = q.r * 2;
    ctx.beginPath();
    if (q.p.length < 2) {
      ctx.arc(q.p[0][0], q.p[0][1], q.r, 0, 7);
      ctx.fill();
    } else {
      q.p.forEach((p) => ctx.lineTo(p[0], p[1]));
      ctx.stroke();
    }
  }
}

/**
 * Points along the edge of a zone, with their angle. Works for any shape. Cached on
 * the layer.
 */
export function zoneEdgePoints(layer) {
  if (layer.edge) return layer.edge;
  const n = 150,
    ctx = drawZoneMask(layer, n).getContext('2d').getImageData(0, 0, n, n).data,
    on = (x, y) => x >= 0 && y >= 0 && x < n && y < n && ctx[(y * n + x) * 4] > 127,
    o = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (on(x, y) && !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1)))
        o.push([(x + 0.5) / n, (y + 0.5) / n, Math.atan2(y / n - 0.5, x / n - 0.5)]);
  return (layer.edge = o);
}

/** Texture scale that makes the content cover, fit inside, or stretch to its zone. */
export function fitScale(layer, src) {
  const f = layer.fit || 'stretch';
  if (f === 'stretch' || src.kind === 'vacia') return [1, 1];
  const q = layer.quad,
    az =
      (distance(q[0], q[1]) + distance(q[3], q[2])) /
      Math.max(1, distance(q[0], q[3]) + distance(q[1], q[2])),
    am = (src.w || src.el.width) / (src.h || src.el.height);
  return f === 'cover'
    ? am > az
      ? [az / am, 1]
      : [1, am / az]
    : am > az
      ? [1, am / az]
      : [az / am, 1];
}

export let blockMask = null;

export let blockMaskVersion = -1;

/** Mask of the areas the user has blocked out, in photo space. */
export function blockedAreasMask() {
  if (blockMaskVersion === state.maskVersion && blockMask) return blockMask;
  blockMask = document.createElement('canvas');
  blockMask.width = 1024;
  blockMask.height = Math.round((1024 * state.canvasHeight) / state.canvasWidth);
  const ctx = blockMask.getContext('2d'),
    k = 1024 / state.canvasWidth;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, blockMask.width, blockMask.height);
  ctx.fillStyle = '#000';
  for (const m of state.blockedAreas) {
    ctx.beginPath();
    m.forEach((p) => ctx.lineTo(p[0] * k, p[1] * k));
    ctx.fill();
  }
  blockMaskVersion = state.maskVersion;
  return blockMask;
}
