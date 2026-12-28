/**
 * Panel of the Animate step: how the selection comes in, moves and leaves.
 */
import { $, $$ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { groupOf, selectedLayers } from '../layers/groups.js';
import { layerName } from '../layers/kinds.js';
import { scheduleSave } from '../project/storage.js';
import { ANIMATIONS, endOf, partOf, rampsOf, startOf } from '../show/animation.js';
import { seek, setPlaying, showLength } from '../show/playback.js';
import { arrange } from './timeline.js';

/** Name of an animation, which depends on whether it comes in or leaves. */
export const animationName = (where, kind) =>
  ({
    in: {
      none: tr('De golpe'),
      fade: tr('Poco a poco'),
      draw: tr('Se dibuja'),
      wipe: tr('Se destapa'),
      grow: tr('Crece'),
      slide: tr('Entra de lado'),
    },
    loop: {
      none: tr('Quieta'),
      pulse: tr('Late'),
      float: tr('Flota'),
    },
    out: {
      stay: tr('Se queda'),
      fade: tr('Se apaga'),
      none: tr('Desaparece'),
    },
  })[where][kind];

const secondsOf = (kind) => (kind === 'draw' ? 5 : 1);

/** Gives an animation to every selected layer, and plays it. */
function choose(part, kind) {
  const layers = selectedLayers();
  if (!layers.length) return;
  recordUndo();
  const length = showLength();
  for (const layer of layers) {
    // Only lines can be drawn; the closest thing for the rest is to uncover them.
    const k = kind === 'draw' && layer.kind !== 'trazo' ? 'wipe' : kind,
      old = partOf(layer, part),
      // The time set on the timeline is kept.
      d = old.d && (old.k === 'draw') === (k === 'draw') ? old.d : secondsOf(k);
    layer.anim = {
      ...layer.anim,
      [part]: part === 'loop' ? { k } : { k, d },
      g: !!state.selectedGroup,
    };
    if (part === 'out') layer.b = kind === 'stay' ? undefined : layer.b || length;
  }
  scheduleSave();
  const [first] = layers,
    [enter, leave] = rampsOf(first);
  let from = startOf(first) - 0.25;
  if (part === 'loop') from = startOf(first) + enter;
  if (part === 'out') from = Math.min(endOf(first), showLength()) - leave - 0.6;
  seek(Math.max(0, from));
  setPlaying(true);
}

/** Renders the panel. */
export function renderAnimatePanel() {
  $('#panim').hidden = state.step !== 'animate';
  if (state.step !== 'animate') return;
  const layers = selectedLayers(),
    [layer] = layers;
  $('#awho').textContent = !layer
    ? tr('Elige una capa en la línea de tiempo o en la imagen.')
    : tr('Animando: {n}', {
        n: state.selectedGroup ? groupOf(layer).name : layerName(layer),
      });
  $('#asort').textContent = state.selectedGroup
    ? tr('Ordenar las capas del grupo')
    : tr('Ordenarlas todas');
  $('#abox').hidden = !layer;
  if (!layer) return;
  const hasLines = layers.some((one) => one.kind === 'trazo');
  for (const grid of $$('#abox .agrid')) {
    const { part } = grid.dataset,
      now = partOf(layer, part).k;
    grid.textContent = '';
    for (const kind of ANIMATIONS[part]) {
      if (kind === 'draw' && !hasLines) continue;
      const button = document.createElement('button'),
        icon = document.createElement('span');
      button.dataset.anim = kind;
      button.className = now === kind ? 'on' : '';
      button.setAttribute('aria-pressed', now === kind);
      icon.append(document.createElement('i'));
      button.append(icon, animationName(part, kind));
      grid.append(button);
    }
  }
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#abox').onclick = (event) => {
    const button = event.target.closest('[data-anim]');
    if (button) choose(button.parentElement.dataset.part, button.dataset.anim);
  };
  $('#aseq').onclick = () => arrange(true);
  $('#aall').onclick = () => arrange(false);
}
