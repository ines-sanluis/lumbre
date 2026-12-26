/**
 * The stage: size, zoom and conversions between screen, photo and projector.
 */
import { $, loupeCanvas, overlaySvg, photoCanvas, previewCanvas, stageEl } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { singleLayer } from '../layers/transform.js';
import { clamp, pointInPolygon } from '../math/geometry.js';
import { scheduleSave } from '../project/storage.js';
import { projectorAspect } from '../projector/warp.js';
import { renderOverlay } from './overlay.js';

/** Where the photo sits on the stage, in CSS pixels: x, y, w, h and s (scale). */
export let view = {
  x: 0,
  y: 0,
  s: 1,
  w: 0,
  h: 0,
};

/**
 * True while the stage shows what the projector sees (Line up step with the window
 * open).
 */
export const isAligning = () =>
  state.step === 4 && runtime.projectorWindow && !runtime.projectorWindow.closed;

/** Sizes and places the stage canvases for the current zoom, and redraws the photo. */
export function layoutStage() {
  if (!state.photo) return;
  const W = stageEl.clientWidth,
    H = stageEl.clientHeight,
    io = isAligning(),
    a = io ? projectorAspect() : state.photoWidth / state.photoHeight,
    z = io ? 1 : state.zoom,
    w = Math.min(W, H * a) * z,
    h = w / a,
    ps = (v, D, d) => (d <= D ? (D - d) / 2 : Math.max(D - d, Math.min(0, D / 2 - v * d)));
  view = {
    x: ps(state.panX, W, w),
    y: ps(state.panY, H, h),
    w,
    h,
    s: w / state.photoWidth,
  };
  if (w > W) state.panX = (W / 2 - view.x) / w;
  if (h > H) state.panY = (H / 2 - view.y) / h;
  stageEl.classList.toggle('zoom', z > 1);
  $('#zm').hidden = io;
  $('#z1').textContent = Math.round(z * 100) + '%';
  const d = Math.min(2, devicePixelRatio || 1, 3200 / Math.max(w, h));
  for (const c of [photoCanvas, previewCanvas]) {
    c.style.cssText = `left:${view.x}px;top:${view.y}px;width:${w}px;height:${h}px`;
    const q = [Math.round(w * d), Math.round(h * d)];
    if (c.width !== q[0] || c.height !== q[1]) {
      c.width = q[0];
      c.height = q[1];
    }
  }
  overlaySvg.setAttribute('width', W);
  overlaySvg.setAttribute('height', H);
  const ctx = photoCanvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, photoCanvas.width, photoCanvas.height);
  if (!isAligning()) {
    ctx.filter =
      state.step >= 3 && !state.lineTool && !state.brush
        ? state.darkPreview
          ? 'brightness(.3)'
          : 'brightness(.75)'
        : 'none';
    ctx.drawImage(state.photo, 0, 0, photoCanvas.width, photoCanvas.height);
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
 * Draws a region of the scene, in photo pixels, over a canvas of the given size. Without
 * a photo, the scene is whatever is being projected.
 */
export function drawScene(ctx, x, y, w, h, width, height) {
  const source = state.freeform ? previewCanvas : state.photo;
  const scale = source.width / state.photoWidth;
  ctx.drawImage(source, x * scale, y * scale, w * scale, h * scale, 0, 0, width, height);
}

/** Photo pixels -> stage CSS pixels. */
export const photoToStage = (x, y) => [view.x + x * view.s, view.y + y * view.s];

/** Pointer event -> photo pixels. */
export const eventToPhoto = (event) => {
  const bounds = stageEl.getBoundingClientRect();
  return [
    (event.clientX - bounds.left - view.x) / view.s,
    (event.clientY - bounds.top - view.y) / view.s,
  ];
};

/** Pointer event -> projector coordinates (0..1), while aligning. */
export const eventToProjector = (event) => {
  const bounds = stageEl.getBoundingClientRect();
  return [
    (event.clientX - bounds.left - view.x) / view.w,
    (event.clientY - bounds.top - view.y) / view.h,
  ];
};

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  stageEl.addEventListener(
    'wheel',
    (event) => {
      if (!state.photo || isAligning()) return;
      event.preventDefault();
      {
        const o = state.editInside && state.step === 3 && singleLayer();
        if (o && pointInPolygon(eventToPhoto(event), o.quad)) {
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
