/**
 * Fit step: drags the corners or the mesh of the selection while looking at the wall.
 *
 * A picture or a zone keeps its own mesh. Lines and groups are fitted with a cage around
 * them: the cage bends, and every layer inside is recalculated from how it was before.
 */
import { $, $$ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { bakeLines } from '../layers/bake.js';
import { resizeEffectCanvas } from '../layers/content.js';
import { isLocked, selectedLayers } from '../layers/groups.js';
import { layerName } from '../layers/kinds.js';
import { UNIT_SQUARE, flatMesh, layerMap, resampleMesh } from '../layers/mesh.js';
import { selectionBox, singleLayer, transformableLayers } from '../layers/transform.js';
import { quadArea } from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { scheduleSave } from '../project/storage.js';
import { canvasToStage } from '../stage/view.js';
import { render } from '../ui/render.js';

/** Mesh sizes offered, in cells per side. */
const MESH_SIZES = [2, 3, 4, 6];

/** What tells that the layers in the cage were changed by something else. */
const signature = (layers) => JSON.stringify(layers.map((l) => [l.id, l.quad, l.mesh, l.lines]));

/** Cage around the selected lines or group. It is kept while nothing else changes them. */
function currentCage() {
  const layers = transformableLayers(),
    sign = signature(layers);
  if (runtime.cage?.sign === sign) return runtime.cage;
  const box = selectionBox();
  if (!box) return (runtime.cage = null);
  const [[x, y], , [right, bottom]] = box.quad;
  return (runtime.cage = {
    sign,
    layers,
    quad: box.quad,
    mesh: undefined,
    box: { x, y, w: right - x, h: bottom - y, area: quadArea(box.quad) },
    before: layers.map(({ quad, mesh, lines, path, lineWidth }) => ({
      quad,
      mesh,
      lines,
      path,
      lineWidth,
    })),
  });
}

/** The layer or the cage being fitted, or null. Both have a quad and maybe a mesh. */
export function warpTarget() {
  if (!state.warping || state.live) return null;
  const selected = selectedLayers();
  if (!selected.length || selected.every(isLocked)) return null;
  return singleLayer() || currentCage();
}

/** Recalculates the layers inside the cage. */
function applyCage(cage) {
  const map = layerMap(cage);
  if (!map) return;
  const { x, y, w, h, area } = cage.box,
    move = (p) => map((p[0] - x) / w, (p[1] - y) / h),
    size = [state.canvasWidth, state.canvasHeight],
    scale = Math.sqrt(quadArea(cage.quad) / area);
  cage.layers.forEach((layer, i) => {
    const old = cage.before[i];
    if (layer.kind === 'trazo')
      return Object.assign(layer, bakeLines(old, move, { from: size, to: size, scale }));
    const quad = old.quad.map(move),
      back = homography(quad, UNIT_SQUARE);
    if (!back) return;
    layer.quad = quad;
    if (!old.mesh && !cage.mesh) layer.mesh = undefined;
    else {
      const n = Math.max(old.mesh?.n || 0, cage.mesh?.n || 0),
        own = layerMap(old);
      layer.mesh = {
        n,
        smooth: (cage.mesh || old.mesh).smooth,
        p: flatMesh(n).p.map(([u, v]) => back(...move(own(u, v))).slice(0, 2)),
      };
    }
    resizeEffectCanvas(layer);
  });
  cage.sign = signature(cage.layers);
}

/** After moving or scaling the selection, takes the cage along. */
export function moveCage(T) {
  const cage = runtime.cage;
  if (!cage) return;
  cage.quad = cage.quad.map(T);
  cage.sign = signature(cage.layers);
}

const meshOf = (target) => target.mesh || flatMesh(state.meshSize, state.meshSmooth);

/** Positions of the handles, on the canvas. */
export function warpHandles(target) {
  if (!state.meshMode) return target.quad;
  const project = homography(UNIT_SQUARE, target.quad);
  return project ? meshOf(target).p.map((p) => project(p[0], p[1]).slice(0, 2)) : [];
}

const isConvex = (q) =>
  q.every((a, i) => {
    const b = q[(i + 1) % 4],
      c = q[(i + 2) % 4];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 1;
  });

/** Moves some handles to points of the canvas, given as a Map from handle to point. */
export function moveHandles(moves) {
  const target = warpTarget();
  if (!target) return;
  runtime.fitted = true;
  if (state.meshMode) {
    const back = homography(target.quad, UNIT_SQUARE);
    if (!back) return;
    const mesh = meshOf(target);
    target.mesh = {
      ...mesh,
      p: mesh.p.map((p, i) => (moves.has(i) ? back(...moves.get(i)).slice(0, 2) : p)),
    };
  } else {
    const quad = target.quad.map((p, i) => moves.get(i) ?? p);
    // A corner that crosses the others would turn the picture inside out.
    if (isConvex(quad) || !isConvex(target.quad)) target.quad = quad;
  }
  if (target === runtime.cage) applyCage(target);
  else resizeEffectCanvas(target);
}

/** Moves the chosen points from where they were, in `from`. */
export const shiftHandles = (from, dx, dy) =>
  moveHandles(new Map(state.warpPoints.map((i) => [i, [from[i][0] + dx, from[i][1] + dy]])));

/** Moves the chosen points with the arrow keys. Returns false if there are none. */
export function nudgeHandle(dx, dy) {
  const target = warpTarget(),
    handles = target ? warpHandles(target) : [];
  if (!state.warpPoints.length || state.warpPoints.some((i) => !handles[i])) return false;
  recordUndo();
  shiftHandles(handles, dx, dy);
  render();
  scheduleSave();
  return true;
}

/** Chooses the points inside a box of the canvas, besides the ones already chosen. */
export function chooseHandlesIn([ax, ay], [bx, by]) {
  const target = warpTarget();
  if (!target) return;
  const isInside = ([x, y]) =>
      x >= Math.min(ax, bx) &&
      x <= Math.max(ax, bx) &&
      y >= Math.min(ay, by) &&
      y <= Math.max(ay, by),
    inside = warpHandles(target).flatMap((p, i) => (isInside(p) ? [i] : []));
  state.warpPoints = [...new Set([...state.warpPoints, ...inside])];
}

/** Changes the mesh of the selection as one undo step. */
function changeMesh(change) {
  const target = warpTarget();
  if (target?.mesh) {
    recordUndo();
    target.mesh = change(target.mesh);
    if (target === runtime.cage) applyCage(target);
    scheduleSave();
  }
  state.warpPoints = [];
  render();
}

/** Grid and handles, as SVG. */
export function warpOverlay() {
  const target = warpTarget();
  if (!target) return '';
  const map = layerMap(target);
  if (!map) return '';
  const mesh = state.meshMode ? meshOf(target) : target.mesh,
    n = state.meshMode ? mesh.n : 1,
    steps = target.mesh ? 24 : 1,
    line = (f) =>
      Array.from({ length: steps + 1 }, (_, i) =>
        canvasToStage(...map(...f(i / steps))).map((v) => v.toFixed(1)),
      ).join(' ');
  let h = '';
  for (let i = 0; i <= n; i++)
    for (const f of [(t) => [i / n, t], (t) => [t, i / n]]) {
      const edge = i === 0 || i === n;
      for (const [color, width] of [
        ['#000', edge ? 5 : 3],
        ['#74e0b4', edge ? 2.5 : 1.2],
      ])
        h += `<polyline points="${line(f)}" fill="none" stroke="${color}" stroke-width="${width}" pointer-events="none"/>`;
    }
  warpHandles(target).forEach((p, i) => {
    const [x, y] = canvasToStage(...p),
      on = state.warpPoints.includes(i),
      r = state.meshMode ? 8 : 11;
    h += `<g data-w="${i}" style="cursor:grab"><circle data-w="${i}" cx="${x}" cy="${y}" r="20" fill="transparent"/><circle data-w="${i}" cx="${x}" cy="${y}" r="${r}" fill="${on ? '#ffc845' : '#0f1719'}" stroke="${on ? '#fff' : '#74e0b4'}" stroke-width="3"/></g>`;
  });
  return h;
}

/** Options of the tool. */
export function renderWarp() {
  if (!state.warping) return;
  const target = warpTarget(),
    group = state.groups.find((g) => g.id === state.selectedGroup),
    names = selectedLayers(),
    mesh = target?.mesh,
    n = mesh?.n || state.meshSize;
  $('#fwho').textContent = !target
    ? tr('Haz clic en lo que quieras ajustar.')
    : tr('Ajustando: {n}', {
        n:
          group?.name ||
          (names.length > 1 ? tr('{n} capas', { n: names.length }) : layerName(names[0])),
      });
  $$('#wrp [data-mesh]').forEach((b) =>
    b.classList.toggle('on', !!+b.dataset.mesh === state.meshMode),
  );
  $('#mshn').hidden = !state.meshMode;
  $('#msh').textContent = n + ' × ' + n;
  $('#msh0').disabled = n <= MESH_SIZES[0];
  $('#msh1').disabled = n >= MESH_SIZES.at(-1);
  $('#mshs').checked = mesh ? mesh.smooth : state.meshSmooth;
  $('#mshr').disabled = !target;
}

/** One line of help. */
export const warpHint = () =>
  !warpTarget()
    ? tr('Haz clic en lo que quieras ajustar.')
    : state.warpPoints.length > 1
      ? tr('{n} puntos elegidos: arrastra uno y se mueven todos. También con las flechas.', {
          n: state.warpPoints.length,
        })
      : tr('Mira la pared y arrastra los puntos. Con Mayúsculas eliges varios.');

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $$('#wrp [data-mesh]').forEach(
    (b) =>
      (b.onclick = () => {
        state.meshMode = !!+b.dataset.mesh;
        state.warpPoints = [];
        render();
      }),
  );
  const resize = (d) => {
    const n = warpTarget()?.mesh?.n || state.meshSize,
      sizes = d > 0 ? MESH_SIZES.filter((s) => s > n) : MESH_SIZES.filter((s) => s < n).reverse();
    if (!sizes.length) return;
    state.meshSize = sizes[0];
    changeMesh((mesh) => resampleMesh(mesh, state.meshSize));
  };
  $('#msh0').onclick = () => resize(-1);
  $('#msh1').onclick = () => resize(1);
  $('#mshs').onchange = (event) => {
    event.target.blur();
    state.meshSmooth = event.target.checked;
    changeMesh((mesh) => ({ ...mesh, smooth: state.meshSmooth }));
  };
  $('#mshr').onclick = () => {
    const target = warpTarget();
    if (!target) return;
    recordUndo();
    if (target === runtime.cage) {
      // Back to how everything was before the cage.
      target.layers.forEach((layer, i) => {
        Object.assign(layer, target.before[i]);
        resizeEffectCanvas(layer);
      });
      runtime.cage = null;
    } else {
      const X = target.quad.map((p) => p[0]),
        Y = target.quad.map((p) => p[1]),
        [x, y, r, b] = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)];
      target.mesh = undefined;
      target.quad = [
        [x, y],
        [r, y],
        [r, b],
        [x, b],
      ];
      resizeEffectCanvas(target);
    }
    state.warpPoints = [];
    render();
    scheduleSave();
  };
}
