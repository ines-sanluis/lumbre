/**
 * Toolbar: choosing and cancelling tools.
 */
import { isGenerating } from '../claude/panel.js';
import { $ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { finishBrush } from './brush.js';
import { finishLines } from './lines.js';
import { render } from '../ui/render.js';

/** Finishes or cancels the active tool. */
export function cancelTools() {
  if (state.lineTool) finishLines('quiet');
  if (state.brush) finishBrush(state.brush.s.length > 0);
  state.shapeTool = state.areaPoints = state.freehandPath = null;
  state.drawingZone = false;
  state.warpPoints = [];
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#tools').addEventListener(
    'click',
    () => {
      if (!isGenerating) $('#ai').hidden = true;
    },
    true,
  );
  $('#tsel').onclick = () => {
    cancelTools();
    render();
  };
  $('#tshape').onclick = () => {
    const w = state.shapeTool;
    cancelTools();
    state.shapeTool = w ? null : runtime.lastShape;
    render();
  };
  for (const q of ['#zone', '#zpaint', '#nodes', '#aib', '#pen', '#mask', '#repaint'])
    $(q).addEventListener(
      'click',
      () => {
        state.shapeTool = null;
        if (state.lineTool && q !== '#nodes') finishLines('quiet');
        if (state.brush && q !== '#zpaint') finishBrush(state.brush.s.length > 0);
      },
      true,
    );
}
