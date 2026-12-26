/**
 * The second window, shown by the projector: opening it, aligning in it and drawing
 * it.
 */
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { photoToProjector, projectedPosition } from './warp.js';
import { drawPointerOnWall } from '../show/pointer.js';

/** Instructions shown in the projector window until it is clicked. */
export const introHtml = () =>
  `<div>${tr('1. Arrastra esta ventana al proyector')}<br>${tr('2. Haz clic aquí para la pantalla completa')}<br><small>${tr('Si ya la ves en la pared, solo falta el clic.')}</small></div>`;

/** True when the projector window fills its screen. */
export const isProjectorFullscreen = () =>
  runtime.projectorWindow &&
  (runtime.projectorWindow.document.fullscreenElement ||
    (runtime.projectorWindow.innerWidth >= runtime.projectorWindow.screen.width - 2 &&
      runtime.projectorWindow.innerHeight >= runtime.projectorWindow.screen.height - 2));

/** Enters or leaves full screen in the projector window. */
export const toggleFullscreen = () => {
  const d = runtime.projectorWindow.document;
  d.fullscreenElement
    ? d.exitFullscreen()
    : d.documentElement
        .requestFullscreen()
        .catch(() =>
          toast(tr('Pon la ventana del proyector a pantalla completa con el botón verde.')),
        );
};

/** Draws one frame in the projector window. */
export function drawProjector() {
  const w = runtime.projectorWindow.innerWidth,
    h = runtime.projectorWindow.innerHeight,
    d = runtime.projectorWindow.devicePixelRatio || 1;
  for (const c of [runtime.projectorRenderer.canvas, runtime.projectorOverlay])
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
    }
  const al = state.step === 4,
    done = state.points.length && state.points.every((point) => point.o);
  runtime.projectorRenderer.draw(
    photoToProjector(),
    state.blackout && !al ? 0 : state.brightness * (al && !done ? 0.0 : 1),
  );
  const ctx = runtime.projectorOverlay.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  runtime.projectorOverlay.style.cursor = al
    ? state.selectedPoint >= 0
      ? 'none'
      : 'default'
    : 'none';
  drawPointerOnWall(ctx, w, h);
  if (al || state.showPoints)
    state.points.forEach((point, i) => {
      const o = projectedPosition(point),
        x = o[0] * w,
        y = o[1] * h,
        cur = al && i === state.selectedPoint;
      if (al && !point.o && !cur) return;
      if (cur && runtime.projectorMouse && !point.o) return;
      drawCrosshair(ctx, x, y, cur ? 26 : 15, point.o ? '#74e0b4' : '#ff6b86', i + 1, h);
    });
  if (al && state.selectedPoint >= 0 && runtime.projectorMouse) {
    const [x, y] = runtime.projectorMouse;
    ctx.strokeStyle = '#ffffff70';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    drawCrosshair(ctx, x, y, 30, '#ffc845', state.selectedPoint + 1, h);
  }
}

/** Numbered crosshair. */
export function drawCrosshair(ctx, x, y, r, q, n, h) {
  ctx.strokeStyle = q;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.7, 0, 7);
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.stroke();
  ctx.fillStyle = q;
  ctx.font = `700 ${Math.max(18, h * 0.035)}px system-ui`;
  ctx.fillText(n, x + r * 0.9, y - r * 0.8);
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  addEventListener(
    'beforeunload',
    () =>
      runtime.projectorWindow && !runtime.projectorWindow.closed && runtime.projectorWindow.close(),
  );
}
