/**
 * New things come out upright as they are seen on the computer, whose view can be turned.
 */
import { state } from '../core/state.js';
import { rectQuad } from '../math/geometry.js';

/** True when the view is on its side, so what is wide there is high on the canvas. */
export const isOnSide = () => state.viewTurn % 2 === 1;

/** Corners of a box of the canvas, starting at the one seen at the top left. */
export function uprightQuad(x, y, w, h) {
  const corners = rectQuad(x, y, w, h);
  return corners.map((_, i) => corners[(i - state.viewTurn + 4) % 4]);
}

/** Point of a box w × h of the canvas, seen from the corners of `uprightQuad`. */
export function uprightPoint([x, y], w = 1, h = 1) {
  for (let i = 0; i < state.viewTurn; i++) [x, y, w, h] = [h - y, x, h, w];
  return [x, y];
}

/** How far down and to the right a point of the canvas is seen. */
export function seenAt([x, y]) {
  for (let i = 0; i < state.viewTurn; i++) [x, y] = [-y, x];
  return [x, y];
}
