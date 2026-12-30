/**
 * Working with the projector upside down.
 */
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { bakeLines } from '../layers/bake.js';
import { coversCanvas } from '../layers/kinds.js';
import { scheduleSave } from '../project/storage.js';
import { cancelTools } from '../tools/tools.js';
import { render } from '../ui/render.js';
import { rebuildGuide } from './guide-photo.js';

/**
 * Turns the canvas half a turn, together with the projector window. What is on the wall
 * stays where it is, and Lumbre shows it as it is seen there. Effects that fill the whole
 * canvas are left alone, so that snow falls down on the wall.
 */
export function turnAround() {
  cancelTools();
  const size = [state.canvasWidth, state.canvasHeight],
    turn = ([x, y]) => [size[0] - x, size[1] - y];
  state.turned = !state.turned;
  for (const layer of state.layers) {
    if (layer.kind === 'trazo')
      Object.assign(layer, bakeLines(layer, turn, { from: size, to: size, scale: 1 }));
    else if (layer.kind === 'gen' || !coversCanvas(layer)) {
      // With a fit of its own, it is no longer tied to the canvas.
      if (coversCanvas(layer)) layer.fit = 'cover';
      layer.quad = layer.quad.map(turn);
    }
  }
  state.blockedAreas = state.blockedAreas.map((area) => area.map(turn));
  state.maskVersion++;
  if (state.guide) {
    const [a, b, c, d] = state.guide.marks;
    state.guide.marks = [c, d, a, b];
    rebuildGuide();
  }
  // Old steps are the other way up.
  runtime.undoStack = [];
  runtime.redoStack = [];
  runtime.cage = null;
  render();
  scheduleSave();
}
