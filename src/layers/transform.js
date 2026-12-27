/**
 * Moving, scaling, stretching and rotating whatever is selected.
 */
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { resizeEffectCanvas } from './content.js';
import { isLocked, isShown, selectedLayers } from './groups.js';
import { coversPhoto } from './kinds.js';
import { layerPolylines } from '../lines/geometry.js';
import {
  distance,
  edgeStretch,
  pointInPolygon,
  quadArea,
  quadCenter,
  rectQuad,
} from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { scheduleSave } from '../project/storage.js';
import { renderOverlay } from '../stage/overlay.js';
import { view } from '../stage/view.js';
import { render } from '../ui/render.js';

/** The selected layer when it is only one and is not a line layer. */
export const singleLayer = () => {
  const selected = selectedLayers();
  return selected.length === 1 && !state.selectedGroup && selected[0].kind !== 'trazo'
    ? selected[0]
    : null;
};

/** Transform box of the selection, as a quad. */
export function selectionBox() {
  if (runtime.drag && runtime.drag.kind === 'transform')
    return {
      quad: runtime.drag.box,
      lock: false,
    };
  const selected = selectedLayers();
  if (!selected.length) return null;
  const one = singleLayer();
  if (one)
    return {
      quad: one.quad,
      lock: isLocked(one),
    };
  const P = selected
    .filter(isShown)
    .flatMap((layer) =>
      layer.kind === 'trazo' ? linePoints(layer) : coversPhoto(layer) ? [] : layer.quad,
    );
  if (!P.length) return null;
  const X = P.map((p) => p[0]),
    Y = P.map((p) => p[1]),
    x = Math.min(...X),
    y = Math.min(...Y);
  return {
    quad: rectQuad(x, y, Math.max(8, Math.max(...X) - x), Math.max(8, Math.max(...Y) - y)),
    lock: selected.every(isLocked),
  };
}

/** Polylines of a line layer after its own transform. */
export const placedLines = (layer) => {
  const project = homography(rectQuad(0, 0, state.photoWidth, state.photoHeight), layer.quad);
  return layerPolylines(layer).map((l) => ({ c: l.c, p: l.p.map((p) => project(p[0], p[1])) }));
};

/** Points of a line layer after its own transform. */
export const linePoints = (layer) => placedLines(layer).flatMap((l) => l.p);

/** Thickness of a line layer after its own transform, in photo pixels. */
export const placedLineWidth = (layer) =>
  (layer.lineWidth || 0.003) *
  Math.max(state.photoWidth, state.photoHeight) *
  Math.sqrt(quadArea(layer.quad) / 2 / (state.photoWidth * state.photoHeight));

/** Alignment points that move along with the selected group. */
const groupPoints = () =>
  state.selectedGroup
    ? [
        ...state.points.filter((point) => point.groupId === state.selectedGroup),
        ...(state.groups.find((g) => g.id === state.selectedGroup)?.points || []),
      ]
    : [];

const movePoint = (point, [x, y]) => Object.assign(point, { x, y });

/** True when a photo point is close enough to a line to select it. */
export const isNearLine = (i, p) => {
  const L = linePoints(i),
    d = 12 / view.s + (i.lineWidth || 0.003) * state.photoWidth;
  for (let k = 0; k < L.length; k++) if (distance(L[k], p) < d) return true;
  return false;
};

/** Selected layers that a transform should affect. */
export const transformableLayers = () => {
  const selected = selectedLayers();
  return selected.filter(
    (layer) =>
      !layer.lock && (selected.length === 1 || !coversPhoto(layer) || layer.kind === 'trazo'),
  );
};

/** Applies a point transform to the selection as one undo step. */
export function transformSelection(T) {
  const M = transformableLayers();
  if (!M.length) return;
  recordUndo();
  M.forEach((layer) => {
    layer.quad = layer.quad.map(T);
    resizeEffectCanvas(layer);
  });
  groupPoints().forEach((point) => movePoint(point, T([point.x, point.y])));
  render();
  scheduleSave();
}

/**
 * Starts moving, scaling, stretching or rotating, if the pointer is on a handle or in
 * the box.
 */
export function startTransform(event, p, only) {
  const box = selectionBox(),
    t = event.target.dataset;
  if (!box || box.lock) return false;
  const m =
    t.c != null
      ? 'c'
      : t.e != null
        ? 'e'
        : t.r
          ? 'r'
          : !only && pointInPolygon(p, box.quad)
            ? 'm'
            : null;
  if (!m) return false;
  recordUndo();
  const c = quadCenter(box.quad);
  runtime.drag = {
    kind: 'transform',
    m,
    i: +(m === 'e' ? t.e : t.c),
    q: box.quad,
    box: box.quad,
    p,
    c,
    a: Math.atan2(p[1] - c[1], p[0] - c[0]),
    M: transformableLayers().map((layer) => [layer, layer.quad.map((v) => [...v])]),
    points: groupPoints().map((point) => [point, [point.x, point.y]]),
  };
  return true;
}

/** Updates the running transform while dragging. */
export function updateTransform(event, p) {
  let T;
  const d = runtime.drag;
  if (d.m === 'm') T = (v) => [v[0] + p[0] - d.p[0], v[1] + p[1] - d.p[1]];
  else if (d.m === 'r') {
    let a = Math.atan2(p[1] - d.c[1], p[0] - d.c[0]) - d.a;
    if (event.shiftKey) a = (Math.round(a / (Math.PI / 12)) * Math.PI) / 12;
    const C = Math.cos(a),
      Z = Math.sin(a);
    T = (v) => {
      const x = v[0] - d.c[0],
        y = v[1] - d.c[1];
      return [d.c[0] + x * C - y * Z, d.c[1] + x * Z + y * C];
    };
  } else if (d.m === 'e') T = edgeStretch(d.q, d.i, p);
  else if (event.shiftKey) {
    const A = edgeStretch(d.q, d.i, p),
      B = edgeStretch(d.q, (d.i + 3) % 4, p);
    T = (v) => B(A(v));
  } else {
    const f = d.q[(d.i + 2) % 4],
      a = d.q[d.i],
      x = a[0] - f[0],
      y = a[1] - f[1],
      k = Math.max(0.04, ((p[0] - f[0]) * x + (p[1] - f[1]) * y) / (x * x + y * y));
    T = (v) => [f[0] + (v[0] - f[0]) * k, f[1] + (v[1] - f[1]) * k];
  }
  d.box = d.q.map(T);
  for (const [i, q] of d.M) i.quad = q.map(T);
  for (const [point, from] of d.points) movePoint(point, T(from));
  renderOverlay();
}

/** Smallest unlocked zone under a photo point. */
export function layerAt(p) {
  let k = null;
  state.layers.forEach((layer) => {
    if (
      isShown(layer) &&
      !isLocked(layer) &&
      !coversPhoto(layer) &&
      pointInPolygon(p, layer.quad) &&
      (!k || quadArea(layer.quad) <= quadArea(k.quad))
    )
      k = layer;
  });
  return k;
}

/** Center of the selection box. */
export const selectionCenter = () => quadCenter(selectionBox().quad);
