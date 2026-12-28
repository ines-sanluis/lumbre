/**
 * The stage: size, zoom and conversions between screen and canvas.
 */
import { $, loupeCanvas, overlaySvg, guideCanvas, previewCanvas, stageEl } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { state } from '../core/state.js';
import { singleLayer } from '../layers/transform.js';
import { clamp, pointInPolygon } from '../math/geometry.js';
import { scheduleSave } from '../project/storage.js';
import { canvasRect } from '../projector/placement.js';
import { drawGrid } from '../projector/window.js';
import { renderOverlay } from './overlay.js';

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
  if (stageEl.style.top !== top) stageEl.style.top = top;
  const W = stageEl.clientWidth,
    H = stageEl.clientHeight,
    a = state.canvasWidth / state.canvasHeight,
    z = state.zoom,
    w = Math.min(W, H * a) * z,
    h = w / a,
    ps = (v, D, d) => (d <= D ? (D - d) / 2 : Math.max(D - d, Math.min(0, D / 2 - v * d)));
  view = {
    x: ps(state.panX, W, w),
    y: ps(state.panY, H, h),
    w,
    h,
    s: w / state.canvasWidth,
  };
  if (w > W) state.panX = (W / 2 - view.x) / w;
  if (h > H) state.panY = (H / 2 - view.y) / h;
  stageEl.classList.toggle('zoom', z > 1);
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

/** Pointer event -> canvas pixels. Works in both windows. */
export const eventToCanvas = (event) => {
  if (event.view && event.view !== window) {
    const { x, y, w, h } = canvasRect(event.view);
    return [
      ((event.clientX - x) / w) * state.canvasWidth,
      ((event.clientY - y) / h) * state.canvasHeight,
    ];
  }
  const bounds = stageEl.getBoundingClientRect();
  return [
    (event.clientX - bounds.left - view.x) / view.s,
    (event.clientY - bounds.top - view.y) / view.s,
  ];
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
      const bounds = stageEl.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey)
        zoomAt(
          state.zoom * Math.exp(-event.deltaY * 0.01),
          event.clientX - bounds.left,
          event.clientY - bounds.top,
        );
      else if (state.zoom > 1) {
        state.panX += event.deltaX / view.w;
        state.panY += event.deltaY / view.h;
        layoutStage();
      }
    },
    {
      passive: false,
    },
  );
  $('#z0').onclick = () =>
    zoomAt(state.zoom / 1.5, stageEl.clientWidth / 2, stageEl.clientHeight / 2);
  $('#z2').onclick = () =>
    zoomAt(state.zoom * 1.5, stageEl.clientWidth / 2, stageEl.clientHeight / 2);
  $('#z1').onclick = () => zoomAt(1, 0, 0);
}
