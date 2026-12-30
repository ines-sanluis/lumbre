/**
 * Freehand tool: every stroke made without leaving it goes to the same layer.
 */
import { recordUndo } from '../core/history.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { addLayer } from '../layers/content.js';
import { simplifyStroke } from '../lines/simplify.js';
import { rectQuad } from '../math/geometry.js';

/** How far, in canvas pixels, the line can be from where the hand went. */
const TOLERANCE = 1.5;

/** Layer that takes the strokes, until the tool is left. */
let drawing = null;

/** Turns the tool on, with a new layer for what comes next, or off. */
export function setFreehand(on) {
  state.freehandPath = on ? [] : null;
  drawing = null;
}

/** Adds a stroke, given as points on the canvas. */
export function addStroke(points) {
  const line = {
    n: simplifyStroke(points, TOLERANCE).map((p) => p.map((v) => +v.toFixed(1))),
    c: false,
  };
  recordUndo();
  if (drawing && state.layers.includes(drawing)) {
    drawing.lines = [...drawing.lines, line];
    return;
  }
  drawing = addLayer(
    { id: null, kind: 'trazo' },
    {
      lines: [line],
      join: 'curva',
      style: 'fija',
      lineWidth: 0.0035,
      color: '#ffc845',
      quad: rectQuad(0, 0, state.canvasWidth, state.canvasHeight),
      name: tr('Dibujo a mano'),
    },
  );
}
