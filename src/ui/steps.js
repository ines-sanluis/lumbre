/**
 * The five steps at the top.
 */
import { $$, loupeCanvas } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { coversPhoto, isEmptyZone } from '../layers/kinds.js';
import { finishBrush } from '../tools/brush.js';
import { finishLines } from '../tools/lines.js';
import { render } from './render.js';

/**
 * Steps of this scene. Without a photo there is nothing to mark, and only drawings that
 * bring their own points need lining up.
 */
export const sceneSteps = () =>
  !state.freeform ? [1, 2, 3, 4, 5] : state.points.length ? [1, 3, 4, 5] : [1, 3, 5];

/** True when a step has everything it needs. */
export const canOpenStep = (n) =>
  n === 1 ||
  (state.freeform &&
    !!state.photo &&
    (n === 3 ||
      (n === 4 && state.points.length > 0 && state.layers.length > 0) ||
      (n === 5 && state.layers.length > 0))) ||
  (!!state.photo &&
    !state.freeform &&
    (n === 2 ||
      (state.points.length >= 4 &&
        (n === 3 ||
          (state.layers.length > 0 &&
            (n === 4 || state.points.filter((point) => point.o).length >= 4))))));

/** Changes step. */
export function goToStep(n) {
  if (state.brush) finishBrush(false);
  if (state.lineTool) finishLines('quiet');
  if (!canOpenStep(n)) {
    toast(
      [
        '',
        '',
        tr('Primero sube una foto.'),
        tr('Marca al menos 4 puntos.'),
        tr('Marca una zona o añade algo que proyectar.'),
        state.freeform
          ? tr('Marca una zona o añade algo que proyectar.')
          : tr('Alinea al menos 4 puntos.'),
      ][n],
    );
    return;
  }
  if (n === 5 && state.layers.length && state.layers.every(isEmptyZone))
    toast(tr('Pon algo en tus zonas: están vacías.'));
  if (n !== state.step && !([3, 5].includes(n) && [3, 5].includes(state.step))) {
    runtime.undoStack = [];
    runtime.redoStack = [];
  }
  state.step = n;
  state.shapeTool = state.areaPoints = state.freehandPath = null;
  state.drawingZone = false;
  loupeCanvas.hidden = true;
  if (n === 2) state.selectedPoint = -1;
  if (n === 5 && state.selectedLayer < 0)
    state.selectedLayer = state.layers.findIndex((layer) => !coversPhoto(layer));
  if (n === 4) state.selectedPoint = state.points.findIndex((point) => !point.o);
  if (n === 5) state.blackout = false;
  render();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $$('#nav button').forEach((b) => (b.onclick = () => goToStep(+b.dataset.n)));
  $$('[data-go]').forEach((b) => (b.onclick = () => goToStep(+b.dataset.go)));
}
