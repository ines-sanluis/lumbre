/**
 * Buttons around the stage: points, undo, preview brightness and alignment.
 */
import { $ } from '../core/dom.js';
import { recordUndo, undo } from '../core/history.js';
import { state } from '../core/state.js';
import { scheduleSave } from '../project/storage.js';
import { renderOverlay } from './overlay.js';
import { render } from '../ui/render.js';

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#pdel').onclick = () => {
    if (state.selectedPoint < 0) return;
    recordUndo();
    state.points.splice(state.selectedPoint, 1);
    state.selectedPoint = -1;
    render();
    scheduleSave();
  };
  $('#undo').onclick = () => {
    if (state.lineTool) {
      const h = state.lineTool.h.pop();
      if (h) {
        state.lineTool.L = JSON.parse(h);
        state.lineTool.a = null;
      }
      return renderOverlay();
    }
    if (state.brush) {
      state.brush.s.pop();
      return renderOverlay();
    }
    undo();
  };
  $('#dim').onclick = () => {
    state.darkPreview = !state.darkPreview;
    render();
  };
  $('#aprev').onclick = () => {
    state.selectedPoint =
      ((state.selectedPoint < 0 ? state.points.length : state.selectedPoint) -
        1 +
        state.points.length) %
      state.points.length;
    render();
  };
  $('#anext').onclick = () => {
    state.selectedPoint = (state.selectedPoint + 1) % state.points.length;
    render();
  };
  $('#aclr').onclick = () => {
    recordUndo();
    state.points.forEach((point) => (point.o = null));
    state.selectedPoint = 0;
    render();
    scheduleSave();
  };
}
