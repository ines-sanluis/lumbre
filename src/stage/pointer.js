/**
 * Mouse, pen and touch on the stage.
 *
 * A press starts a drag, stored in `runtime.drag` with a `kind`. DRAG_MOVES and
 * DRAG_ENDS say what each kind does, so a new gesture needs one entry in each.
 */
import { loupeCanvas, overlaySvg } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { addEffect, resizeEffectCanvas } from '../layers/content.js';
import { groupMembers, isLocked, isShown, selectGroup, selectedLayers } from '../layers/groups.js';
import { coversPhoto } from '../layers/kinds.js';
import {
  isNearLine,
  layerAt,
  singleLayer,
  startTransform,
  updateTransform,
} from '../layers/transform.js';
import { clamp, distance, pointInPolygon } from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { scheduleSave } from '../project/storage.js';
import { brushRadius } from '../tools/brush.js';
import { onLinesPointerDown } from '../tools/lines.js';
import { addShapeZone, shapeBox } from '../tools/shapes.js';
import { closeArea } from '../tools/zones.js';
import { render } from '../ui/render.js';
import { renderOverlay, showLoupe } from './overlay.js';
import { eventToPhoto, eventToProjector, isAligning, view } from './view.js';

const DOUBLE_CLICK_MS = 420;
const DOUBLE_CLICK_PX = 8;
/** Pressing this close to the first corner closes the area being drawn. */
const CLOSE_AREA_PX = 16;
/** Shorter drags count as a click, and drop the shape at its default size. */
const MIN_SHAPE_DRAG_PX = 12;

const UNIT_SQUARE = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

const copyQuad = (quad) => quad.map((corner) => [...corner]);

const isInsidePhoto = ([x, y]) =>
  x >= 0 && y >= 0 && x <= state.photoWidth && y <= state.photoHeight;

const clampToPhoto = ([x, y]) => [clamp(x, 0, state.photoWidth), clamp(y, 0, state.photoHeight)];

const rememberPress = (event) => {
  runtime.lastPress = [performance.now(), event.clientX, event.clientY];
};

/** True when this press follows another one at the same place. */
function isDoubleClick(event) {
  const [time, x, y] = runtime.lastPress;
  return (
    performance.now() - time < DOUBLE_CLICK_MS &&
    Math.hypot(event.clientX - x, event.clientY - y) < DOUBLE_CLICK_PX
  );
}

function clearSelection() {
  state.selectedLayer = -1;
  state.selectedGroup = null;
  runtime.multiSelection = new Set();
}

/* ---------- Pressing ----------
   These return true when a drag has started and the pointer must be captured. */

function pressWithBrush(point) {
  state.brush.s.push({ e: state.brush.e, r: brushRadius(), p: [point] });
  runtime.drag = { kind: 'brush' };
  renderOverlay();
  return true;
}

/** Mark the points step: selects a point, or adds one. */
function pressOnPoints(point, marker) {
  if (!marker && !isInsidePhoto(point)) return false;
  recordUndo();
  if (marker) state.selectedPoint = +marker.dataset.p;
  else {
    state.points.push({ x: point[0], y: point[1], o: null });
    state.selectedPoint = state.points.length - 1;
  }
  runtime.drag = { kind: 'point' };
  const { x, y } = state.points[state.selectedPoint];
  showLoupe(x, y);
  render();
  return true;
}

/** Zone being drawn corner by corner. */
function pressOnArea(point) {
  const corners = state.areaPoints;
  if (corners.length > 2 && distance(point, corners[0]) * view.s < CLOSE_AREA_PX) closeArea();
  else corners.push(point);
  renderOverlay();
}

/** Topmost layer under the pointer. Zones win over layers that cover the whole photo. */
function pickLayer(point) {
  const isHit = (layer) =>
    isShown(layer) &&
    !isLocked(layer) &&
    (layer.kind === 'trazo' ? isNearLine(layer, point) : pointInPolygon(point, layer.quad));
  const isSmall = (layer) => !coversPhoto(layer) || layer.kind === 'trazo';
  const current = state.layers[state.selectedLayer];
  const top = state.layers.findLastIndex((layer) => isHit(layer) && isSmall(layer));
  if (current && isHit(current) && (!coversPhoto(current) || top < 0)) return state.selectedLayer;
  return top >= 0 ? top : state.layers.findLastIndex(isHit);
}

/** Shift adds a layer, or its whole group, to the selection. Again, it removes it. */
function toggleInSelection(index, wholeGroup) {
  const layer = state.layers[index];
  const current = state.layers[state.selectedLayer];
  const selection = runtime.multiSelection;
  if (!selection.size && current) selection.add(current.id);
  const targets = wholeGroup ? groupMembers(layer.groupId) : [layer];
  const allSelected = targets.every(({ id }) => selection.has(id));
  targets.forEach(({ id }) => (allSelected ? selection.delete(id) : selection.add(id)));
  state.selectedGroup = null;
  state.selectedLayer = index;
}

/** Create step, with the Move tool. */
function pressOnLayers(event, point) {
  const { c: corner, e: side, r: rotate } = event.target.dataset;
  const onHandle = corner != null || side != null || rotate;
  const single = singleLayer();
  const current = state.layers[state.selectedLayer];

  if (state.editInside && single && !onHandle && pointInPolygon(point, single.quad)) {
    recordUndo();
    runtime.drag = {
      kind: 'inner',
      layer: single,
      start: point,
      inner: single.inner || [0, 0, 1, 0],
      toZone: homography(single.quad, UNIT_SQUARE),
    };
    return true;
  }
  if (corner != null && state.bendCorners && single && !isLocked(single)) {
    recordUndo();
    runtime.drag = {
      kind: 'corner',
      index: +corner,
      quad: copyQuad(single.quad),
      start: point,
    };
    return true;
  }
  if (onHandle && startTransform(event, point, true)) return true;

  // A double click goes into a group and selects just the layer.
  const doubleClick = isDoubleClick(event);
  if (state.selectedGroup && !event.shiftKey && doubleClick && layerAt(point)) {
    runtime.lastPress = [0, 0, 0];
    state.selectedGroup = null;
    state.selectedLayer = state.layers.indexOf(layerAt(point));
    return false;
  }
  const hasBox = !single && selectedLayers().length > 0;
  if (
    hasBox &&
    !event.shiftKey &&
    !(doubleClick && state.selectedGroup) &&
    startTransform(event, point)
  ) {
    rememberPress(event);
    return true;
  }

  const index = pickLayer(point);
  if (index < 0) {
    clearSelection();
    return false;
  }
  const layer = state.layers[index];
  const fromOutsideGroup = !!layer.groupId && current?.groupId !== layer.groupId;
  if (event.shiftKey) {
    toggleInSelection(index, fromOutsideGroup);
    return false;
  }
  if (fromOutsideGroup) {
    rememberPress(event);
    selectGroup(layer.groupId);
    return startTransform(event, point);
  }
  clearSelection();
  state.selectedLayer = index;
  recordUndo();
  runtime.drag = { kind: 'move', quad: copyQuad(layer.quad), start: point };
  return true;
}

/** Decides what a press does. Tools go first, then the current step. */
function press(event) {
  const point = eventToPhoto(event);
  if (state.shapeTool) {
    runtime.drag = { kind: 'shape', from: point, to: point };
    renderOverlay();
    return true;
  }
  if (state.lineTool) {
    onLinesPointerDown(event);
    return !!runtime.drag;
  }
  if (state.brush) return pressWithBrush(point);
  if (state.freehandPath) {
    state.freehandPath.push(point);
    runtime.drag = { kind: 'freehand' };
    return true;
  }
  const marker = event.target.closest('[data-p]');
  if (state.step === 2) return pressOnPoints(point, marker);
  if (isAligning()) {
    if (!marker) return false;
    recordUndo();
    state.selectedPoint = +marker.dataset.p;
    runtime.drag = { kind: 'alignment' };
    render();
    return true;
  }
  if (state.step === 5) {
    state.selectedLayer = state.layers.indexOf(layerAt(point));
    render();
    return false;
  }
  if (state.step !== 3) return false;
  if (state.areaPoints) {
    pressOnArea(point);
    return false;
  }
  const dragging = pressOnLayers(event, point);
  render();
  return dragging;
}

/* ---------- Dragging ---------- */

const DRAG_MOVES = {
  transform: (point, event) => updateTransform(event, point),

  inner({ 0: x, 1: y }) {
    const { layer, start, inner, toZone } = runtime.drag;
    const a = toZone(start[0], start[1]);
    const b = toZone(x, y);
    layer.inner = [inner[0] + b[0] - a[0], inner[1] + b[1] - a[1], inner[2], inner[3]];
  },

  shape(point, event) {
    runtime.drag.to = point;
    runtime.drag.even = event.shiftKey;
    renderOverlay();
  },

  node(point) {
    const [line, index] = state.lineTool.a;
    const node = state.lineTool.L[line].n[index];
    [node[0], node[1]] = clampToPhoto(point);
  },

  brush(point) {
    const stroke = state.brush.s.at(-1);
    if (distance(stroke.p.at(-1), point) > Math.max(1.5, stroke.r * 0.12)) stroke.p.push(point);
  },

  freehand(point) {
    const last = state.freehandPath.at(-1);
    if (!last || distance(point, last) * view.s > 3) state.freehandPath.push(point);
    renderOverlay();
  },

  point(position) {
    const point = state.points[state.selectedPoint];
    [point.x, point.y] = clampToPhoto(position);
    showLoupe(point.x, point.y);
    renderOverlay();
  },

  alignment(_, event) {
    state.points[state.selectedPoint].o = eventToProjector(event);
    renderOverlay();
  },

  move(point) {
    const { quad, start } = runtime.drag;
    const [dx, dy] = [point[0] - start[0], point[1] - start[1]];
    state.layers[state.selectedLayer].quad = quad.map(([x, y]) => [x + dx, y + dy]);
    renderOverlay();
  },

  corner(point) {
    const { quad, start, index } = runtime.drag;
    const [dx, dy] = [point[0] - start[0], point[1] - start[1]];
    state.layers[state.selectedLayer].quad = quad.map(([x, y], i) =>
      i === index ? [x + dx, y + dy] : [x, y],
    );
    renderOverlay();
  },
};

function onPointerMove(event) {
  if (!state.photo) return;
  const point = eventToPhoto(event);
  DRAG_MOVES[runtime.drag?.kind]?.(point, event);

  // These tools also follow the pointer while nothing is being dragged.
  if (state.lineTool) state.lineTool.at = point;
  if (state.brush) state.brush.at = point;
  if (state.lineTool || state.brush) renderOverlay();

  const marking = state.step === 2 || (state.lineTool && state.zoom < 3);
  if (runtime.drag?.kind === 'point') return;
  if (marking && isInsidePhoto(point)) showLoupe(...point);
  else loupeCanvas.hidden = true;
}

/* ---------- Releasing ---------- */

/** Size of a shape dropped with a single click. */
function defaultShapeBox(shape, [x, y]) {
  const h = Math.min(state.photoWidth, state.photoHeight) * 0.3;
  const ratio = { rect: 1.5, rr: 1.5, arch: 0.7 }[shape] ?? 1;
  return { x: x - (h * ratio) / 2, y: y - h / 2, w: h * ratio, h };
}

const DRAG_ENDS = {
  transform({ M: members }) {
    members.forEach(([layer]) => resizeEffectCanvas(layer));
  },
  shape({ from, to, even }) {
    const shape = state.shapeTool;
    const box = shapeBox(shape, from, to, even);
    if (Math.max(box.w, box.h) * view.s < MIN_SHAPE_DRAG_PX)
      return addShapeZone(shape, defaultShapeBox(shape, from));
    box.w = Math.max(box.w, 6 / view.s);
    box.h = Math.max(box.h, 6 / view.s);
    addShapeZone(shape, box);
  },
  corner() {
    resizeEffectCanvas(state.layers[state.selectedLayer]);
  },
  freehand() {
    const path = state.freehandPath;
    state.freehandPath = null;
    if (path.length > 3) addEffect('trazo', { path, color: '#ffc845' });
  },
};

/** Ends whatever was being dragged. */
function onPointerUp() {
  const { drag } = runtime;
  if (!drag) return;
  runtime.drag = null;
  DRAG_ENDS[drag.kind]?.(drag);
  // The brush and the Lines tool are still working: nothing is final yet.
  if (drag.kind === 'brush' || drag.kind === 'node') return renderOverlay();
  render();
  scheduleSave();
}

/** Connects the stage. Called once at start-up. */
export function init() {
  overlaySvg.addEventListener('pointerdown', (event) => {
    if (event.button === 0 && press(event)) overlaySvg.setPointerCapture(event.pointerId);
  });
  overlaySvg.addEventListener('pointermove', onPointerMove);
  overlaySvg.addEventListener('pointerup', onPointerUp);
  overlaySvg.addEventListener('pointercancel', onPointerUp);
  overlaySvg.addEventListener('pointerleave', () => {
    if (!runtime.drag) loupeCanvas.hidden = true;
  });
}
