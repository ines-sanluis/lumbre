/**
 * The four steps at the top. Each one shows only what it needs, and any of them can be
 * opened at any time.
 */
import { $, $$, loupeCanvas } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { selectGroup, selectedLayers } from '../layers/groups.js';
import { coversCanvas, isEmptyZone } from '../layers/kinds.js';
import { isProjectorReady } from '../projector/placement.js';
import { startShow } from '../show/playback.js';
import { switchPointerOff } from '../show/pointer.js';
import { cancelTools } from '../tools/tools.js';
import { render } from './render.js';

const STEPS = ['projector', 'add', 'fit', 'show'];

/** Opens a step. */
export function setStep(step) {
  cancelTools();
  // The light pointer belongs to the step where it was switched on.
  const showBegins = step === 'show' && state.step !== 'show';
  if (state.pointer.on && step !== state.step) switchPointerOff();
  state.step = step;
  state.live = step === 'show';
  state.warping = step === 'fit';
  state.wall = 'show';
  state.blackout = false;
  state.editInside = false;
  loupeCanvas.hidden = true;
  if (step !== 'add') $('#ai').hidden = true;
  if (step === 'fit' && !selectedLayers().length) {
    // With a single thing on the canvas there is nothing to choose.
    const ids = new Set(state.layers.map((layer) => layer.groupId || layer.id));
    if (ids.size === 1) {
      if (state.layers[0].groupId) selectGroup(state.layers[0].groupId);
      else state.selectedLayer = 0;
    }
  }
  if (step === 'show') {
    if (state.selectedLayer < 0)
      state.selectedLayer = state.layers.findIndex((layer) => !coversCanvas(layer));
    if (state.layers.length && state.layers.every(isEmptyZone))
      toast(tr('Pon algo en tus zonas: están vacías.'));
  }
  if (showBegins) startShow();
  else render();
}

/** Leaves the projector step when something is added from it. */
export const showWorkspace = () => state.step === 'projector' && setStep('add');

/** Step bar, and the panel of the current step. */
export function renderSteps() {
  const done = {
    projector: isProjectorReady(),
    add: state.layers.some((layer) => !isEmptyZone(layer)),
    fit: runtime.fitted,
  };
  document.body.dataset.step = state.step;
  $$('#nav button').forEach((b, i) => {
    const step = STEPS[i],
      current = step === state.step;
    b.className = current ? 'cur' : done[step] ? 'done' : '';
    b.toggleAttribute('aria-current', current);
    b.firstElementChild.textContent = done[step] && !current ? '✓' : i + 1;
  });
  for (const [id, step] of [
    ['#pproj', 'projector'],
    ['#tools', 'add'],
    ['#pfit', 'fit'],
    ['#showp', 'show'],
  ])
    $(id).hidden = state.step !== step;
  $('#lay').hidden = state.step === 'projector';
  // There is nothing to add while fitting.
  const library = state.step !== 'fit' && state.sideTab === 'library';
  $('#tablib').hidden = state.step === 'fit';
  $('#tray').hidden = !library;
  $('#layp').hidden = library;
  for (const [id, on] of [
    ['#tablib', library],
    ['#tablay', !library],
  ]) {
    $(id).classList.toggle('on', on);
    $(id).setAttribute('aria-selected', on);
  }
  $('#tablay').textContent =
    tr('Capas') + (state.layers.length ? ' (' + state.layers.length + ')' : '');
  const next = STEPS[STEPS.indexOf(state.step) + 1];
  $('#next').hidden = !next;
  if (next)
    $('#next').textContent = {
      add: tr('Siguiente: añadir'),
      fit: tr('Siguiente: ajustar'),
      show: tr('Siguiente: función'),
    }[next];
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#edraw').onclick = () => $('#pen').click();
  $('#eclose').onclick = () => {
    runtime.welcomed = true;
    render();
  };
  $$('#nav button').forEach((b, i) => (b.onclick = () => setStep(STEPS[i])));
  $('#next').onclick = () => setStep(STEPS[STEPS.indexOf(state.step) + 1]);
  for (const [id, tab] of [
    ['#tablay', 'layers'],
    ['#tablib', 'library'],
  ])
    $(id).onclick = () => {
      state.sideTab = tab;
      render();
    };
  $('#pchip').onclick = () => setStep('projector');
  // The project menu closes after choosing something, or when clicking elsewhere.
  addEventListener('click', (event) => {
    if (!event.target.closest('#menu summary') && !event.target.closest('#lang'))
      $('#menu').open = false;
    if (!event.target.closest('#wmenu')) $('#wmenu').open = false;
  });
}
