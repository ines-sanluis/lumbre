/**
 * The canvas is the projector's screen: same shape, and every position on it is a fixed
 * position on the wall.
 */
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { bakeLines } from '../layers/bake.js';
import { resizeEffectCanvas } from '../layers/content.js';
import { rebuildGuide } from './guide-photo.js';

/** Height of the canvas. The width depends on the projector. */
export const CANVAS_HEIGHT = 1080;

/** Sets the size of the canvas without touching what is on it. */
export function setCanvasSize(w, h) {
  state.canvasWidth = w;
  state.canvasHeight = h;
  state.maskVersion++;
}

/** Gives the canvas the shape of the projector, keeping everything whole and centered. */
export function fitCanvasTo(aspect) {
  const from = [state.canvasWidth, state.canvasHeight],
    to = [Math.round(CANVAS_HEIGHT * aspect), CANVAS_HEIGHT];
  if (!(aspect > 0.3 && aspect < 6) || (Math.abs(from[0] - to[0]) < 6 && from[1] === to[1]))
    return false;
  const scale = Math.min(to[0] / from[0], to[1] / from[1]),
    move = (p) => [0, 1].map((k) => (p[k] - from[k] / 2) * scale + to[k] / 2);
  setCanvasSize(...to);
  for (const layer of state.layers) {
    if (layer.kind === 'trazo') Object.assign(layer, bakeLines(layer, move, { from, to, scale }));
    else layer.quad = layer.quad.map(move);
    resizeEffectCanvas(layer);
  }
  state.blockedAreas = state.blockedAreas.map((area) => area.map(move));
  // Old steps are in the previous size.
  runtime.undoStack = [];
  runtime.redoStack = [];
  runtime.cage = null;
  rebuildGuide();
  return true;
}
