/**
 * The stage: size, zoom and conversions between screen and canvas.
 */
import {
  $,
  loupeCanvas,
  overlaySvg,
  guideCanvas,
  previewCanvas,
  stageBox,
  stageEl,
} from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { state } from '../core/state.js';
import { singleLayer } from '../layers/transform.js';
import { clamp, pointInPolygon } from '../math/geometry.js';
import { scheduleSave } from '../project/storage.js';
import { wallPosition } from '../projector/placement.js';
import { drawGrid } from '../projector/window.js';
import { render } from '../ui/render.js';
import { renderOverlay } from './overlay.js';

const TURN_KEY = 'lumbre-view-turn';

/** Where the canvas sits on the stage, in CSS pixels: x, y, w, h and s (scale). */
export let view = {
  x: 0,
  y: 0,
  s: 1,
  w: 0,
  h: 0,
};

/** Sizes and places the stage canvases for the current zoom, and redraws the photo of the wall. */
export function layoutStage() {
  // The bar on top grows with the options of some tools.
  const top = Math.max(62, $('#bar').offsetHeight + 20) + 'px';
  if (stageBox.style.top !== top) stageBox.style.top = top;
  const space = [stageBox.clientWidth, stageBox.clientHeight],
    // On its side, the stage is as wide as its space is high.
    [W, H] = state.viewTurn % 2 ? [space[1], space[0]] : space,
    a = state.canvasWidth / state.canvasHeight,
    z = state.zoom,
    // On its side it would take the whole height, with no room for the handle that rotates.
    room = state.viewTurn % 2 ? 80 : 0,
    w = Math.min(W - room, H * a) * z,
    h = w / a,
    ps = (v, D, d) => (d <= D ? (D - d) / 2 : Math.max(D - d, Math.min(0, D / 2 - v * d)));
  stageEl.style.cssText = `left:${(space[0] - W) / 2}px;top:${(space[1] - H) / 2}px;width:${W}px;height:${H}px;transform:rotate(${state.viewTurn * 90}deg)`;
  view = {
    x: ps(state.panX, W, w),
    y: ps(state.panY, H, h),
    w,
    h,
    s: w / state.canvasWidth,
  };
  if (w > W) state.panX = (W / 2 - view.x) / w;
  if (h > H) state.panY = (H / 2 - view.y) / h;
  stageBox.classList.toggle('zoom', z > 1);
  $('#z1').textContent = Math.round(z * 100) + '%';
  const d = Math.min(2, devicePixelRatio || 1, 3200 / Math.max(w, h));
  for (const c of [guideCanvas, previewCanvas]) {
    c.style.cssText = `left:${view.x}px;top:${view.y}px;width:${w}px;height:${h}px`;
    const q = [Math.round(w * d), Math.round(h * d)];
    if (c.width !== q[0] || c.height !== q[1]) {
      c.width = q[0];
      c.height = q[1];
    }
  }
  overlaySvg.setAttribute('width', W);
  overlaySvg.setAttribute('height', H);
  const ctx = guideCanvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, guideCanvas.width, guideCanvas.height);
  previewCanvas.style.visibility = state.step === 'projector' ? 'hidden' : '';
  if (state.step === 'projector' && !state.guide)
    drawGrid(ctx, guideCanvas.width, guideCanvas.height);
  if (state.guide) {
    ctx.filter = state.darkPreview && !state.lineTool && !state.brush ? 'brightness(.3)' : 'none';
    ctx.drawImage(state.guide.canvas, 0, 0, guideCanvas.width, guideCanvas.height);
    ctx.filter = 'none';
  }
  renderOverlay();
}

/** Zooms the stage keeping the point under (cx, cy) still. */
export function zoomAt(z, cx, cy) {
  z = Math.max(1, Math.min(12, z));
  const W = stageEl.clientWidth,
    H = stageEl.clientHeight,
    fx = (cx - view.x) / view.w,
    fy = (cy - view.y) / view.h,
    k = z / state.zoom;
  state.zoom = z;
  state.panX = (W / 2 - cx) / (view.w * k) + fx;
  state.panY = (H / 2 - cy) / (view.h * k) + fy;
  if (z === 1) state.panX = state.panY = 0.5;
  loupeCanvas.hidden = true;
  layoutStage();
}

/**
 * Draws a region of the wall, in canvas pixels, over another canvas. Without a photo of
 * the wall, it is whatever is being projected.
 */
export function drawScene(ctx, x, y, w, h, width, height) {
  const source = state.guide ? state.guide.canvas : previewCanvas;
  const scale = source.width / state.canvasWidth;
  ctx.drawImage(source, x * scale, y * scale, w * scale, h * scale, 0, 0, width, height);
}

/** Canvas pixels -> stage CSS pixels. */
export const canvasToStage = (x, y) => [view.x + x * view.s, view.y + y * view.s];

/** A direction on the screen of the computer -> the same one on the stage, if it is turned. */
export function screenToStage(dx, dy) {
  for (let i = 0; i < state.viewTurn; i++) [dx, dy] = [dy, -dx];
  return [dx, dy];
}

/** Pointer event -> stage CSS pixels. */
function eventToStage(event) {
  const { left, top, width, height } = stageBox.getBoundingClientRect(),
    [x, y] = screenToStage(event.clientX - left - width / 2, event.clientY - top - height / 2);
  return [x + stageEl.clientWidth / 2, y + stageEl.clientHeight / 2];
}

/** Pointer event -> canvas pixels. Works in both windows. */
export const eventToCanvas = (event) => {
  if (event.view && event.view !== window) {
    const [x, y] = wallPosition(event);
    return [x * state.canvasWidth, y * state.canvasHeight];
  }
  const [x, y] = eventToStage(event);
  return [(x - view.x) / view.s, (y - view.y) / view.s];
};

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  stageEl.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      {
        const o = state.editInside && !state.live && singleLayer();
        if (o && pointInPolygon(eventToCanvas(event), o.quad)) {
          if (!state.wheelTimer) recordUndo();
          clearTimeout(state.wheelTimer);
          state.wheelTimer = setTimeout(() => {
            state.wheelTimer = 0;
            scheduleSave();
          }, 500);
          const v = o.inner || [0, 0, 1, 0];
          o.inner = [v[0], v[1], clamp(v[2] * Math.exp(-event.deltaY * 0.004), 0.2, 6), v[3]];
          $('#inz').value = o.inner[2];
          return;
        }
      }
      if (event.ctrlKey || event.metaKey)
        zoomAt(state.zoom * Math.exp(-event.deltaY * 0.01), ...eventToStage(event));
      else if (state.zoom > 1) {
        const [dx, dy] = screenToStage(event.deltaX, event.deltaY);
        state.panX += dx / view.w;
        state.panY += dy / view.h;
        layoutStage();
      }
    },
    {
      passive: false,
    },
  );
  try {
    state.viewTurn = +localStorage.getItem(TURN_KEY) % 4 || 0;
  } catch (e) {}
  $('#trnv').onclick = () => {
    state.viewTurn = (state.viewTurn + 1) % 4;
    try {
      localStorage.setItem(TURN_KEY, state.viewTurn);
    } catch (e) {}
    loupeCanvas.hidden = true;
    render();
  };
  $('#z0').onclick = () =>
    zoomAt(state.zoom / 1.5, stageEl.clientWidth / 2, stageEl.clientHeight / 2);
  $('#z2').onclick = () =>
    zoomAt(state.zoom * 1.5, stageEl.clientWidth / 2, stageEl.clientHeight / 2);
  $('#z1').onclick = () => zoomAt(1, 0, 0);
}
