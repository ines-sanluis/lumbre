/**
 * The two modes: setting up, where everything can be edited, and the show.
 */
import { $, loupeCanvas } from '../core/dom.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { coversCanvas, isEmptyZone } from '../layers/kinds.js';
import { cancelTools } from '../tools/tools.js';
import { render } from './render.js';

/** Switches between setting up (false) and the show (true). */
export function setLive(live) {
  if (live === state.live) return;
  cancelTools();
  state.live = live;
  state.wall = 'show';
  state.blackout = false;
  loupeCanvas.hidden = true;
  if (live) {
    $('#ai').hidden = true;
    if (state.selectedLayer < 0)
      state.selectedLayer = state.layers.findIndex((layer) => !coversCanvas(layer));
    if (state.layers.length && state.layers.every(isEmptyZone))
      toast(tr('Pon algo en tus zonas: están vacías.'));
  }
  render();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#medit').onclick = () => setLive(false);
  $('#mlive').onclick = () => setLive(true);
}
