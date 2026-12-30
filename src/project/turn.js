/**
 * Projects of version 1.6 with the projector upside down. Their window was turned; now it
 * never is, so the content turns instead and the wall stays the same.
 */
import { state } from '../core/state.js';
import { bakeLines } from '../layers/bake.js';
import { coversCanvas } from '../layers/kinds.js';
import { rebuildGuide } from '../projector/guide-photo.js';

/** Turns everything on the canvas half a turn. */
export function turnContent() {
  const size = [state.canvasWidth, state.canvasHeight],
    turn = ([x, y]) => [size[0] - x, size[1] - y];
  for (const layer of state.layers) {
    if (layer.kind === 'trazo')
      Object.assign(layer, bakeLines(layer, turn, { from: size, to: size, scale: 1 }));
    else {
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
}
