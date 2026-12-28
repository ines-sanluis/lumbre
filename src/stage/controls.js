/**
 * Buttons above the stage: undo, redo and preview brightness.
 */
import { $ } from '../core/dom.js';
import { travel, undo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { renderOverlay } from './overlay.js';
import { render } from '../ui/render.js';

/** Connects the controls of this module. Called once at start-up. */
export function init() {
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
  $('#redo').onclick = () => travel(runtime.redoStack, runtime.undoStack);
  $('#dim').onclick = () => {
    state.darkPreview = !state.darkPreview;
    render();
  };
}
