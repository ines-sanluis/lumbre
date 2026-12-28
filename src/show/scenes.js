/**
 * Scenes: saved combinations of content that can be recalled during the show.
 */
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { setLayerContent } from '../layers/content.js';
import { EFFECT_KINDS, coversCanvas } from '../layers/kinds.js';
import { mediaById } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

/** What every layer shows right now. */
export const captureScene = () =>
  state.layers.map((layer) => ({
    id: layer.id,
    mediaId: layer.mediaId,
    on: layer.on,
    opacity: layer.opacity,
  }));

/** Applies a saved scene. */
export function applyScene(k) {
  const c = state.scenes[k];
  if (!c) return;
  recordUndo();
  runtime.currentScene = k;
  for (const [id, on] of c.gr || []) {
    const g = state.groups.find((q) => q.id === id);
    if (g) g.on = on;
  }
  for (const q of c.st) {
    const layer = state.layers.find((i) => i.id === q.id);
    if (!layer) continue;
    const was = layer.on;
    layer.on = q.on;
    layer.opacity = q.opacity;
    if (layer.kind !== 'trazo' && layer.mediaId !== q.mediaId) {
      if (!layer.fit && !(coversCanvas(layer) && EFFECT_KINDS.includes(mediaById(q.mediaId).kind)))
        layer.fit = 'contain';
      setLayerContent(layer, mediaById(q.mediaId), was && q.on);
    }
  }
  render();
  scheduleSave();
}

/** Renders the list of scenes. */
export function renderScenes() {
  const b = $('#scs');
  b.textContent = '';
  state.scenes.forEach((c, k) => {
    const row = document.createElement('div');
    row.className = 'sc';
    const mk = (t, f, on) => {
      const button = document.createElement('button');
      button.className = 'sm' + (on ? ' on' : '');
      button.textContent = t;
      button.onclick = f;
      row.append(button);
      return button;
    };
    mk(
      tr('Escena {n}', {
        n: k + 1,
      }),
      () => applyScene(k),
      k === runtime.currentScene,
    );
    mk(tr('Actualizar'), () => {
      c.st = captureScene();
      c.gr = state.groups.map((g) => [g.id, g.on]);
      runtime.currentScene = k;
      render();
      scheduleSave();
    });
    const y = mk('×', () => {
      state.scenes.splice(k, 1);
      runtime.currentScene = -1;
      render();
      scheduleSave();
    });
    y.setAttribute('aria-label', tr('Borrar escena') + ' ' + (k + 1));
    b.append(row);
  });
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#scadd').onclick = () => {
    state.scenes.push({
      st: captureScene(),
      gr: state.groups.map((g) => [g.id, g.on]),
    });
    runtime.currentScene = state.scenes.length - 1;
    render();
    scheduleSave();
  };
}
