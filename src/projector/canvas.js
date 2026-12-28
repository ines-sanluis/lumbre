/**
 * The canvas is the projector's screen: same shape, and every position on it is a fixed
 * position on the wall.
 */
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { bakeLines } from '../layers/bake.js';
import { coversCanvas } from '../layers/kinds.js';
import { linePoints } from '../layers/transform.js';
import { rectQuad } from '../math/geometry.js';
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

/** How far from the center, sideways, the content reaches. */
function contentReach() {
  const half = state.canvasWidth / 2;
  return Math.max(
    1,
    ...state.layers
      .filter((layer) => !coversCanvas(layer) || layer.kind === 'trazo')
      .flatMap((layer) => (layer.kind === 'trazo' ? linePoints(layer) : layer.quad))
      // What was already outside does not count.
      .map(([x]) => Math.min(half, Math.abs(x - half))),
  );
}

/**
 * Gives the canvas the shape of the projector. Everything stays centered and at the same
 * size, unless it would no longer fit.
 */
export function fitCanvasTo(aspect) {
  const from = [state.canvasWidth, state.canvasHeight],
    to = [Math.round(CANVAS_HEIGHT * aspect), CANVAS_HEIGHT];
  if (!(aspect > 0.3 && aspect < 6) || (Math.abs(from[0] - to[0]) < 6 && from[1] === to[1]))
    return false;
  const scale = Math.min(1, to[0] / 2 / contentReach()),
    move = (p) => [0, 1].map((k) => (p[k] - from[k] / 2) * scale + to[k] / 2);
  setCanvasSize(...to);
  for (const layer of state.layers) {
    if (layer.kind === 'trazo') Object.assign(layer, bakeLines(layer, move, { from, to, scale }));
    else if (coversCanvas(layer)) layer.quad = rectQuad(0, 0, ...to);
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
