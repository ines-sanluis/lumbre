/**
 * Toolbar: choosing and cancelling tools.
 */
import { isGenerating } from '../claude/panel.js';
import { $ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { selectGroup, selectedLayers } from '../layers/groups.js';
import { finishBrush } from './brush.js';
import { finishLines } from './lines.js';
import { render } from '../ui/render.js';

/** Finishes or cancels the active tool. */
export function cancelTools() {
  if (state.lineTool) finishLines('quiet');
  if (state.brush) finishBrush(state.brush.s.length > 0);
  state.shapeTool = state.areaPoints = state.freehandPath = null;
  state.drawingZone = state.warping = false;
  state.warpHandle = -1;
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
  $('#twarp').onclick = () => {
    const on = state.warping;
    cancelTools();
    state.warping = !on;
    // With a single thing on the canvas there is nothing to choose.
    if (state.warping && !selectedLayers().length) {
      const ids = new Set(state.layers.map((layer) => layer.groupId || layer.id));
      if (ids.size === 1) {
        if (state.layers[0].groupId) selectGroup(state.layers[0].groupId);
        else state.selectedLayer = 0;
      }
    }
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
        state.warping = false;
        if (state.lineTool && q !== '#nodes') finishLines('quiet');
        if (state.brush && q !== '#zpaint') finishBrush(state.brush.s.length > 0);
      },
      true,
    );
}
