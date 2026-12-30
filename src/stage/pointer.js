/**
 * Mouse, pen and touch, on the stage and in the projector window.
 *
 * A press starts a drag, stored in `runtime.drag` with a `kind`. DRAG_MOVES and
 * DRAG_ENDS say what each kind does, so a new gesture needs one entry in each.
 */
import { loupeCanvas, overlaySvg } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { resizeEffectCanvas } from '../layers/content.js';
import { groupMembers, isLocked, isShown, selectGroup, selectedLayers } from '../layers/groups.js';
import { coversCanvas } from '../layers/kinds.js';
import { UNIT_SQUARE, layerOutline } from '../layers/mesh.js';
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
import { onLinesPointerDown, startNewLine } from '../tools/lines.js';
import { addStroke } from '../tools/freehand.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { addShapeZone, shapeBox } from '../tools/shapes.js';
import { chooseHandlesIn, shiftHandles, warpHandles, warpTarget } from '../tools/warp.js';
import { closeArea } from '../tools/zones.js';
import { pressedElement } from '../projector/placement.js';
import { render } from '../ui/render.js';
import { renderOverlay, showLoupe } from './overlay.js';
import { eventToCanvas, view } from './view.js';

const DOUBLE_CLICK_MS = 420;
const DOUBLE_CLICK_PX = 8;
/** Pressing this close to the first corner closes the area being drawn. */
const CLOSE_AREA_PX = 16;
/** Shorter drags count as a click, and drop the shape at its default size. */
const MIN_SHAPE_DRAG_PX = 12;

const copyQuad = (quad) => quad.map((corner) => [...corner]);

const isInsideCanvas = ([x, y]) =>
  x >= 0 && y >= 0 && x <= state.canvasWidth && y <= state.canvasHeight;

const clampToCanvas = ([x, y]) => [clamp(x, 0, state.canvasWidth), clamp(y, 0, state.canvasHeight)];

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

/** Zone being drawn corner by corner. */
function pressOnArea(point) {
  const corners = state.areaPoints;
  if (corners.length > 2 && distance(point, corners[0]) * view.s < CLOSE_AREA_PX) closeArea();
  else corners.push(point);
  renderOverlay();
}

/** Topmost layer under the pointer. Zones win over layers that cover the whole canvas. */
function pickLayer(point) {
  const isHit = (layer) =>
    isShown(layer) &&
    !isLocked(layer) &&
    (layer.kind === 'trazo'
      ? isNearLine(layer, point)
      : pointInPolygon(point, layerOutline(layer)));
  const isSmall = (layer) => !coversCanvas(layer) || layer.kind === 'trazo';
  const current = state.layers[state.selectedLayer];
  const top = state.layers.findLastIndex((layer) => isHit(layer) && isSmall(layer));
  if (current && isHit(current) && (!coversCanvas(current) || top < 0)) return state.selectedLayer;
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

/** With the Move tool or in the Fit step. */
function pressOnLayers(event, point) {
  const pressed = pressedElement(event).dataset,
    { c: corner, e: side, r: rotate } = pressed;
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
  if (pressed.w != null) {
    const handle = +pressed.w,
      wasChosen = state.warpPoints.includes(handle);
    recordUndo();
    if (!wasChosen) state.warpPoints = event.shiftKey ? [...state.warpPoints, handle] : [handle];
    runtime.drag = {
      kind: 'warp',
      from: warpHandles(warpTarget()),
      start: point,
      // A click without dragging leaves only this point, or takes it out.
      click: wasChosen && (event.shiftKey ? 'remove' : 'only'),
      handle,
    };
    return true;
  }
  if (state.warping && event.shiftKey && warpTarget()) {
    runtime.drag = { kind: 'choose', from: point, to: point };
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

/** Decides what a press does. Tools go first. */
function press(event) {
  if (state.step === 'projector') {
    if (event.view !== window) toast(tr('Para dibujar en la pared, pasa a Añadir.'), 5000);
    return false;
  }
  const point = eventToCanvas(event);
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
  if (state.live) {
    state.selectedLayer = state.layers.indexOf(layerAt(point));
    render();
    return false;
  }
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
    [node[0], node[1]] = clampToCanvas(point);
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

  warp(point) {
    const { from, start } = runtime.drag,
      [dx, dy] = [point[0] - start[0], point[1] - start[1]];
    // A shaky click is still a click.
    if (runtime.drag.click && Math.hypot(dx, dy) * view.s < 4) return;
    runtime.drag.click = false;
    shiftHandles(from, dx, dy);
    renderOverlay();
  },

  choose(point) {
    runtime.drag.to = point;
    renderOverlay();
  },

  move(point) {
    const { quad, start } = runtime.drag;
    const [dx, dy] = [point[0] - start[0], point[1] - start[1]];
    state.layers[state.selectedLayer].quad = quad.map(([x, y]) => [x + dx, y + dy]);
    renderOverlay();
  },
};

function onPointerMove(event) {
  const point = eventToCanvas(event);
  DRAG_MOVES[runtime.drag?.kind]?.(point, event);

  // These tools also follow the pointer while nothing is being dragged.
  if (state.lineTool) state.lineTool.at = point;
  if (state.brush) state.brush.at = point;
  if (state.lineTool || state.brush) renderOverlay();

  const marking = state.lineTool && state.zoom < 3 && event.view === window;
  if (marking && isInsideCanvas(point)) showLoupe(...point);
  else loupeCanvas.hidden = true;
}

/* ---------- Releasing ---------- */

/** Size of a shape dropped with a single click. */
function defaultShapeBox(shape, [x, y]) {
  const h = Math.min(state.canvasWidth, state.canvasHeight) * 0.3;
  const ratio = { rect: 1.5, rr: 1.5, arch: 0.7 }[shape] ?? 1;
  return { x: x - (h * ratio) / 2, y: y - h / 2, w: h * ratio, h };
}

const DRAG_ENDS = {
  warp({ click, handle }) {
    if (click === 'only') state.warpPoints = [handle];
    if (click === 'remove') state.warpPoints = state.warpPoints.filter((i) => i !== handle);
  },
  choose({ from, to }) {
    chooseHandlesIn(from, to);
  },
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
  freehand() {
    const stroke = state.freehandPath;
    // The tool goes on: a drawing is usually more than one stroke.
    state.freehandPath = [];
    if (stroke.length > 1) addStroke(stroke);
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

/** Listens to a surface: the stage, or the projector window. */
export function connectSurface(svg) {
  svg.addEventListener('pointerdown', (event) => {
    // On macOS, Ctrl with a click is the right button.
    const isRight = event.button !== 0 || (event.ctrlKey && !!state.lineTool);
    if (!isRight && press(event)) svg.setPointerCapture(event.pointerId);
  });
  // The right button, or two fingers on a trackpad, starts another line without having to
  // go for the button.
  svg.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (state.lineTool) startNewLine();
  });
  svg.addEventListener('pointermove', onPointerMove);
  svg.addEventListener('pointerup', onPointerUp);
  svg.addEventListener('pointercancel', onPointerUp);
}

/** Connects the stage. Called once at start-up. */
export function init() {
  connectSurface(overlaySvg);
  overlaySvg.addEventListener('pointerleave', () => {
    if (!runtime.drag) loupeCanvas.hidden = true;
  });
}
