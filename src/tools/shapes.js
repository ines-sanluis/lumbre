/**
 * Shape tool.
 */
import { isOnSide, uprightQuad } from '../layers/upright.js';
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { addLayer } from '../layers/content.js';
import { mediaById } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { finishBrush } from './brush.js';
import { finishLines } from './lines.js';
import { nextZoneName } from './zones.js';
import { render } from '../ui/render.js';

export const SHAPE_NAMES = {
  rect: 'Rectángulo',
  round: 'Círculo',
  tri: 'Triángulo',
  rr: 'Esquinas redondas',
  arch: 'Arco',
  star: 'Estrella',
  heart: 'Corazón',
  hex: 'Hexágono',
};

/** Points along an elliptical arc. */
export const arcPoints = (x, y, a, b, c, d, n = 14) =>
  Array.from(
    {
      length: n + 1,
    },
    (_, i) => {
      const t = c + ((d - c) * i) / n;
      return [x + a * Math.cos(t), y + b * Math.sin(t)];
    },
  );

/** Scales points to fill the 0..1 square. */
export const normalizePoints = (P) => {
  const X = P.map((p) => p[0]),
    Y = P.map((p) => p[1]),
    x = Math.min(...X),
    y = Math.min(...Y),
    w = Math.max(...X) - x,
    h = Math.max(...Y) - y;
  return P.map((p) => [(p[0] - x) / w, (p[1] - y) / h]);
};

/** Outline of a shape in 0..1 space. */
export function shapeOutline(k, asp = 1) {
  const H = Math.PI / 2;
  if (k === 'tri')
    return [
      [0.5, 0],
      [1, 1],
      [0, 1],
    ];
  if (k === 'hex') return normalizePoints(arcPoints(0, 0, 1, 1, 0, Math.PI * 2, 6).slice(0, 6));
  if (k === 'star')
    return normalizePoints(
      Array.from(
        {
          length: 10,
        },
        (_, i) => {
          const q = i % 2 ? 0.42 : 1,
            t = -H + (i * Math.PI) / 5;
          return [q * Math.cos(t), q * Math.sin(t)];
        },
      ),
    );
  if (k === 'heart')
    return normalizePoints(
      Array.from(
        {
          length: 70,
        },
        (_, i) => {
          const t = (i / 70) * Math.PI * 2;
          return [
            16 * Math.sin(t) ** 3,
            -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
          ];
        },
      ),
    );
  if (k === 'arch') {
    const b = Math.min(0.95, 0.5 * asp);
    return [...arcPoints(0.5, b, 0.5, b, Math.PI, Math.PI * 2, 40), [1, 1], [0, 1]];
  }
  if (k === 'rr') {
    const q = 0.18,
      a = asp > 1 ? q / asp : q,
      b = asp > 1 ? q : q * asp;
    return [
      ...arcPoints(a, b, a, b, 2 * H, 3 * H),
      ...arcPoints(1 - a, b, a, b, 3 * H, 4 * H),
      ...arcPoints(1 - a, 1 - b, a, b, 0, H),
      ...arcPoints(a, 1 - b, a, b, H, 2 * H),
    ];
  }
  return k === 'round'
    ? arcPoints(0.5, 0.5, 0.5, 0.5, 0, Math.PI * 2, 72).slice(0, 72)
    : [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
}

/** Box between two drag points. `even` makes it square. */
export function shapeBox(k, a, b, even) {
  let x = Math.min(a[0], b[0]),
    y = Math.min(a[1], b[1]),
    w = Math.abs(a[0] - b[0]),
    h = Math.abs(a[1] - b[1]);
  if (even) {
    w = h = Math.max(w, h);
    if (b[0] < a[0]) x = a[0] - w;
    if (b[1] < a[1]) y = a[1] - h;
  }
  return {
    x,
    y,
    w,
    h,
    k,
  };
}

/** Creates a zone with a shape. */
export function addShapeZone(k, q) {
  recordUndo();
  const o = {
    quad: uprightQuad(q.x, q.y, q.w, q.h),
    fit: 'cover',
    name: nextZoneName(),
  };
  if (k === 'round') o.round = true;
  else if (k !== 'rect') o.poly = shapeOutline(k, isOnSide() ? q.h / q.w : q.w / q.h);
  state.shapeTool = null;
  addLayer(mediaById(null), o);
  scheduleSave();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  for (const k in SHAPE_NAMES) {
    const button = document.createElement('button');
    button.dataset.sh = k;
    button.innerHTML =
      '<svg viewBox="-2 -2 28 28" aria-hidden="true"><polygon points="' +
      shapeOutline(k, k === 'arch' ? 0.8 : 1)
        .map((p) => {
          const X = k === 'arch' ? 0.1 + p[0] * 0.8 : p[0];
          return (
            (X * 24).toFixed(1) +
            ',' +
            (p[1] * (k === 'rect' ? 17 : 24) + (k === 'rect' ? 3.5 : 0)).toFixed(1)
          );
        })
        .join(' ') +
      '"/></svg>';
    button.onclick = () => {
      if (state.lineTool) finishLines('quiet');
      if (state.brush) finishBrush(state.brush.s.length > 0);
      state.areaPoints = state.freehandPath = null;
      state.drawingZone = false;
      state.shapeTool = runtime.lastShape = k;
      render();
    };
    $('#shs').append(button);
  }
}
