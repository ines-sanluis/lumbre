/**
 * Brush tool: zones painted by hand.
 */
import { isOnSide, uprightPoint, uprightQuad } from '../layers/upright.js';
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { addLayer, resizeEffectCanvas } from '../layers/content.js';
import { quadArea } from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { mediaById } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { drawBrushStrokes } from '../render/masks.js';
import { nextZoneName } from './zones.js';
import { render } from '../ui/render.js';

/** Brush radius in photo pixels. */
export const brushRadius = () => +$('#bs').value * Math.max(state.canvasWidth, state.canvasHeight);

/** Starts painting a zone, or edits a painted one. */
export function startBrush(edit) {
  state.areaPoints = state.freehandPath = null;
  state.drawingZone = false;
  state.brush = {
    s: [],
    e: false,
    edit,
  };
  if (edit) {
    const P = edit.paint,
      project = homography(
        [
          [0, 0],
          [P.w, 0],
          [P.w, P.h],
          [0, P.h],
        ],
        edit.quad,
      ),
      z = Math.sqrt(quadArea(edit.quad) / 2 / (P.w * P.h));
    state.brush.s = P.s.map((q) => ({
      e: q.e,
      r: q.r * z,
      p: q.p.map((p) => project(p[0], p[1]).slice(0, 2)),
    }));
    edit.wasVisible = edit.on;
    edit.on = false;
  }
  render();
}

/** Finishes painting. With `keep`, creates or updates the zone. */
export function finishBrush(ok) {
  const tool = state.brush;
  if (!tool) return;
  if (ok) {
    const k = Math.min(1, 900 / Math.max(state.canvasWidth, state.canvasHeight)),
      canvas = document.createElement('canvas');
    canvas.width = Math.round(state.canvasWidth * k);
    canvas.height = Math.round(state.canvasHeight * k);
    const ctx = canvas.getContext('2d', {
      willReadFrequently: true,
    });
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(k, k);
    drawBrushStrokes(ctx, tool.s);
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let a = 1e9,
      b = 1e9,
      m = -1,
      n = -1;
    for (let j = 0; j < canvas.height; j++)
      for (let i = 0; i < canvas.width; i++)
        if (d[(j * canvas.width + i) * 4] > 127) {
          a = Math.min(a, i);
          m = Math.max(m, i);
          b = Math.min(b, j);
          n = Math.max(n, j);
        }
    if (m < 0) return toast(tr('Pinta algo antes de terminar.'));
    const x0 = a / k,
      y0 = b / k,
      w = (m + 1) / k - x0,
      h = (n + 1) / k - y0,
      paint = {
        w: isOnSide() ? h : w,
        h: isOnSide() ? w : h,
        s: tool.s.map((q) => ({
          e: q.e,
          r: q.r,
          p: q.p.map((p) => uprightPoint([p[0] - x0, p[1] - y0], w, h).map((v) => +v.toFixed(1))),
        })),
      },
      quad = uprightQuad(x0, y0, w, h);
    state.brush = null;
    if (tool.edit) {
      const e = tool.edit;
      e.on = e.wasVisible;
      recordUndo();
      e.paint = paint;
      e.quad = quad;
      e.paintVersion = runtime.nextId++;
      e.edge = null;
      resizeEffectCanvas(e);
    } else {
      recordUndo();
      addLayer(mediaById(null), {
        quad,
        paint,
        fit: 'cover',
        name: nextZoneName(),
      });
      toast(tr('Zona lista. Elige un efecto o un vídeo de la biblioteca.'));
    }
    scheduleSave();
  } else {
    if (tool.edit) tool.edit.on = tool.edit.wasVisible;
    state.brush = null;
  }
  render();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#zpaint').onclick = () => (state.brush ? finishBrush(false) : startBrush());
  $('#repaint').onclick = () => {
    const layer = state.layers[state.selectedLayer];
    if (layer && layer.paint) startBrush(layer);
  };
  $('#bok').onclick = () => finishBrush(true);
  $('#bno').onclick = () => finishBrush(false);
  $('#bp').onclick = () => {
    state.brush.e = false;
    render();
  };
  $('#be').onclick = () => {
    state.brush.e = true;
    render();
  };
}
