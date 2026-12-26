/**
 * Light that follows the mouse, to point things out on the wall.
 */
import { $, pointerCanvas, stageEl } from '../core/dom.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { photoToProjector } from '../projector/warp.js';
import { eventToPhoto, photoToStage, view } from '../stage/view.js';
import { render } from '../ui/render.js';

/** Recent pointer positions, in the photo or in the projector window. */
export const trail = {
  src: null,
  T: [],
};

/** Records a pointer position. */
export function movePointer(src, x, y) {
  if (!state.pointer.on) return;
  if (trail.src !== src) {
    trail.src = src;
    trail.T = [];
  }
  trail.T.push([x, y, performance.now()]);
  if (trail.T.length > 90) trail.T.shift();
}

/** Forgets the pointer when it leaves a window. */
export const hidePointer = (src) => {
  if (trail.src === src) {
    trail.src = null;
    trail.T = [];
  }
};

/** Turns the light pointer on or off. */
export function togglePointer() {
  state.pointer.on = !state.pointer.on;
  trail.src = null;
  trail.T = [];
  if (state.pointer.on) {
    toast(tr('Puntero encendido. Pulsa L para apagarlo.'), 2600);
  }
  render();
}

/** Draws the light pointer: soft spotlight, ring or trail. */
export function drawPointer(ctx, P, r, col, sty) {
  if (!P.length) return;
  const now = performance.now(),
    [x, y] = P[P.length - 1],
    G = (X, Y, R, a) => {
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, R);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.3, col);
      g.addColorStop(0.62, col + '9a');
      g.addColorStop(1, col + '00');
      ctx.globalAlpha = a;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(X, Y, R, 0, 7);
      ctx.fill();
    };
  ctx.save();
  if (sty === 'anillo') {
    for (const [w, a] of [
      [0.34, 0.22],
      [0.17, 1],
    ]) {
      ctx.globalAlpha = a;
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(2, r * w);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.86, 0, 7);
      ctx.stroke();
    }
  } else if (sty === 'estela') {
    for (const [X, Y, t] of P) {
      const k = 1 - (now - t) / 750;
      if (k > 0) G(X, Y, r * (0.18 + 0.42 * k), k * 0.55);
    }
    G(x, y, r * 0.62, 1);
  } else G(x, y, r, 1);
  ctx.restore();
}

/** Light pointer in the preview. */
export function drawPointerOnStage() {
  const w = stageEl.clientWidth,
    h = stageEl.clientHeight,
    on = state.pointer.on && trail.T.length && (state.step === 3 || state.step === 5);
  if (!on) {
    if (pointerCanvas.width !== 1) {
      pointerCanvas.width = pointerCanvas.height = 1;
    }
    return;
  }
  if (pointerCanvas.width !== w || pointerCanvas.height !== h) {
    pointerCanvas.width = w;
    pointerCanvas.height = h;
  }
  const ctx = pointerCanvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (trail.src !== 'foto') return;
  drawPointer(
    ctx,
    trail.T.map((p) => [...photoToStage(p[0], p[1]), p[2]]),
    state.pointer.z * state.photoWidth * view.s,
    state.pointer.c,
    state.pointer.s,
  );
}

/** Light pointer in the projector window, through the same warp as the layers. */
export function drawPointerOnWall(c, w, h) {
  if (!state.pointer.on || state.step === 4 || !trail.T.length) return;
  if (trail.src === 'proy')
    return drawPointer(
      c,
      trail.T.map((p) => [p[0] * w, p[1] * h, p[2]]),
      state.pointer.z * Math.max(w, h),
      state.pointer.c,
      state.pointer.s,
    );
  const f = photoToProjector(),
    q = trail.T[trail.T.length - 1],
    a = f(q[0], q[1]),
    e = state.photoWidth * 0.02,
    b = f(q[0] + e, q[1]),
    d = f(q[0], q[1] + e),
    k =
      (Math.hypot((b[0] - a[0]) * w, (b[1] - a[1]) * h) +
        Math.hypot((d[0] - a[0]) * w, (d[1] - a[1]) * h)) /
      2 /
      e;
  drawPointer(
    c,
    trail.T.map((p) => {
      const o = f(p[0], p[1]);
      return [o[0] * w, o[1] * h, p[2]];
    }),
    state.pointer.z * state.photoWidth * k,
    state.pointer.c,
    state.pointer.s,
  );
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  stageEl.addEventListener('pointermove', (event) => {
    if (state.photo && state.step !== 4) {
      const point = eventToPhoto(event);
      point[0] >= 0 &&
      point[1] >= 0 &&
      point[0] <= state.photoWidth &&
      point[1] <= state.photoHeight
        ? movePointer('foto', point[0], point[1])
        : hidePointer('foto');
    }
  });
  stageEl.addEventListener('pointerleave', () => hidePointer('foto'));
  $('#ptr').onclick = $('#ptrb').onclick = togglePointer;
  $('#ptrc').oninput = (event) => (state.pointer.c = event.target.value);
  $('#ptrs').onchange = (event) => (state.pointer.s = event.target.value);
  $('#ptrz').oninput = (event) => (state.pointer.z = +event.target.value);
}
