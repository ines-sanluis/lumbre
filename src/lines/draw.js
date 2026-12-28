/**
 * Draws lines and borders of light.
 */
import { zoneOutlines } from './geometry.js';
import { distance, modulo, quadAspect } from '../math/geometry.js';

/** How long a self-drawing line takes at normal speed. */
export const DRAWING_SECONDS = 5;

/**
 * Draws glowing lines with one of the styles: still, running light, self-drawing,
 * self-drawing once, pulsing or dashed. `reveal` (0..1) is how much of them has been drawn.
 */
export function drawLightLines(ctx, Ls, col, lw, sty, t, glowK = 1, sharp = false, reveal = 1) {
  const N = Ls.map((l) => {
      let L = 0;
      const a = l.p.map((p, i) => (L += i ? distance(p, l.p[i - 1]) : 0));
      if (l.c && l.p.length > 1) L += distance(l.p[0], l.p[l.p.length - 1]);
      return {
        p: l.p,
        c: l.c,
        a,
        L,
      };
    }),
    T = N.reduce((q, l) => q + l.L, 0) || 1;
  ctx.save();
  ctx.lineCap = sty === 'raya' || sharp ? 'butt' : 'round';
  ctx.lineJoin = sharp ? 'miter' : 'round';
  ctx.strokeStyle = col;
  const draws = sty === 'dibuja' || sty === 'unavez' || reveal < 1;
  let g = 1,
    D = T;
  if (sty === 'unavez') D = T * Math.min(1, t / DRAWING_SECONDS);
  D *= reveal;
  if (sty === 'late') g = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4));
  if (sty === 'dibuja') {
    const f = modulo(t, 8);
    D = T * Math.min(1, f / DRAWING_SECONDS, reveal);
    if (f > 7.2) g = Math.max(0, 1 - (f - 7.2) / 0.8);
  }
  const path = (l) => {
    ctx.beginPath();
    l.p.forEach((p) => ctx.lineTo(p[0], p[1]));
    if (l.c) ctx.closePath();
  };
  for (const [m, o] of [
    [4.2, 0.14 * glowK],
    [2.3, 0.3 * glowK],
    [1, sty === 'corre' ? 0.55 : 1],
  ]) {
    if (!o) continue;
    ctx.lineWidth = lw * m;
    ctx.globalAlpha = o * g;
    let u = 0;
    for (const l of N) {
      if (draws) {
        const v = Math.min(l.L, D - u);
        u += l.L;
        if (v <= 0) continue;
        // A finished line has no dashes, so that closed ones join up at the seam.
        ctx.setLineDash(v < l.L ? [v, l.L * 2 + 9] : []);
      } else if (sty === 'raya') {
        ctx.setLineDash([lw * 5, lw * 4]);
        ctx.lineDashOffset = -t * lw * 7;
      } else ctx.setLineDash([]);
      path(l);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  if (sty === 'corre' && reveal === 1) {
    ctx.globalCompositeOperation = 'lighter';
    for (const l of N) {
      if (l.L < 2) continue;
      const n = Math.max(1, Math.min(6, Math.round(l.L / (lw * 70)))),
        w = (l.L * 0.16) / n;
      for (let i = 0; i < n; i++) {
        const q = modulo(t * 0.13 + i / n, 1) * l.L;
        ctx.strokeStyle = '#ffffff';
        ctx.lineCap = 'round';
        for (const [m, o] of [
          [2.4, 0.3],
          [1.15, 1],
        ]) {
          ctx.lineWidth = lw * m;
          ctx.globalAlpha = o;
          ctx.setLineDash([w, l.L - w]);
          ctx.lineDashOffset = -q;
          path(l);
          ctx.stroke();
        }
      }
    }
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** Renders the border of a zone on its own canvas, clipped to the zone. */
export function drawZoneBorder(layer, t) {
  if (!layer.border) {
    layer.borderCanvas = null;
    return;
  }
  const a = Math.max(0.05, Math.min(20, quadAspect(layer.quad))),
    k = 1000 / Math.max(a, 1),
    w = Math.max(8, Math.round(a * k)),
    h = Math.max(8, Math.round(k));
  const c0 = layer.borderCanvas || (layer.borderCanvas = document.createElement('canvas'));
  if (Math.abs(c0.width - w) > 4 || Math.abs(c0.height - h) > 4) {
    c0.width = w;
    c0.height = h;
  }
  const W = c0.width,
    H = c0.height,
    ctx = c0.getContext('2d'),
    L = zoneOutlines(layer).map((l) => ({
      p: l.map((p) => [p[0] * W, p[1] * H]),
      c: true,
    }));
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  for (const l of L) {
    l.p.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
  }
  ctx.clip('evenodd');
  drawLightLines(
    ctx,
    L,
    layer.border.c,
    layer.border.w * Math.sqrt(W * H) * 2,
    layer.border.s,
    t - (layer.borderStart || 0),
    0.5,
  );
  ctx.restore();
}

/**
 * True when a line layer looks the same as the last time this was asked, so it does not
 * have to be drawn or sent to the graphics card again.
 */
export function linesAreSettled(layer) {
  const still =
      layer.style === 'fija' ||
      (layer.style === 'unavez' && layer.effectTime > DRAWING_SECONDS + 0.2),
    { lines, path, el } = layer,
    look = [
      layer.color,
      layer.lineWidth,
      layer.glow,
      layer.sharp,
      layer.join,
      layer.style,
      layer.reveal,
      el.width,
    ],
    last = layer.settledLook;
  layer.settledLook = still ? { lines, path, el, look: look.join() } : null;
  return (
    !!last &&
    still &&
    last.lines === lines &&
    last.path === path &&
    last.el === el &&
    last.look === look.join()
  );
}
