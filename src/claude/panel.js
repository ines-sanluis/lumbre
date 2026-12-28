/**
 * "Ask Claude" panel.
 */
import { requestAnimation } from './api.js';
import { requestFrame, startAnimation, stopAnimation } from './sandbox.js';
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { addLayer, replaceContent, setLayerContent } from '../layers/content.js';
import { addAnimation } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

export let isGenerating = false;

/**
 * Full flow of the Ask Claude panel: request, test, up to two automatic fixes, then
 * add it.
 */
export async function generateAnimation(edit) {
  if (isGenerating) return;
  const q = $('#aiq').value.trim(),
    stt = $('#aist'),
    say = (m) => {
      stt.hidden = false;
      stt.textContent = m;
    };
  if (!q) return say(edit ? tr('Escribe qué quieres cambiar.') : tr('Escribe qué quieres ver.'));
  if (!$('#key').value.trim()) {
    $('#aik').open = true;
    $('#key').focus();
    return say(tr('Pega tu clave de API de Claude para empezar.'));
  }
  try {
    $('#kr').checked
      ? localStorage.setItem('lumbre-key', $('#key').value.trim())
      : localStorage.removeItem('lumbre-key');
  } catch (e) {}
  isGenerating = true;
  render();
  const now = performance.now(),
    base = edit ? state.layers[state.selectedLayer] : null;
  let g, layer;
  const pr = (o) =>
    say(
      o
        ? tr('Claude está dibujando: {l} líneas, {s} s', {
            l: o.split('\n').length,
            s: Math.round((performance.now() - now) / 1000),
          })
        : tr('Claude está mirando la foto y pensando…'),
    );
  pr('');
  try {
    g = await requestAnimation(q, base && base.code, null, pr);
    for (let n = 0; ; n++) {
      layer = {
        kind: 'gen',
        code: g.code,
        el: document.createElement('canvas'),
      };
      const k = 1280 / Math.max(state.canvasWidth, state.canvasHeight);
      layer.el.width = Math.round(state.canvasWidth * k);
      layer.el.height = Math.round(state.canvasHeight * k);
      say(tr('Probando la animación…'));
      startAnimation(layer);
      const iv = setInterval(() => requestFrame(layer, (performance.now() - now) / 1000), 30);
      let bad = null;
      try {
        await layer.run.accepted;
      } catch (e) {
        bad = e.message;
      }
      clearInterval(iv);
      stopAnimation(layer);
      if (!bad) break;
      if (n >= 2)
        throw Error(
          tr('No ha salido bien: {e}. Inténtalo otra vez.', {
            e: bad,
          }),
        );
      say(tr('Tenía un fallo; Claude lo está arreglando…'));
      g = await requestAnimation(q, g.code, bad, pr);
    }
    g.th = layer.el;
    recordUndo();
    const M = addAnimation(g);
    if (base && state.layers.includes(base)) {
      setLayerContent(base, M, true);
      state.selectedLayer = state.layers.indexOf(base);
    } else if (
      state.layers[state.selectedLayer] &&
      state.layers[state.selectedLayer].kind === 'vacia'
    )
      replaceContent(state.layers[state.selectedLayer], M);
    else addLayer(M);
    $('#aiq').value = '';
    say(tr('Lista. Para retocarla, escribe el cambio y pulsa «Cambiar la seleccionada».'));
    scheduleSave();
  } catch (e) {
    say(e.message);
  }
  isGenerating = false;
  render();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#aib').onclick = () => {
    $('#ai').hidden = !$('#ai').hidden;
    render();
    if (!$('#ai').hidden) $('#aiq').focus();
  };
  $('#aigo').onclick = () => generateAnimation(false);
  $('#aied').onclick = () => generateAnimation(true);
  try {
    const k = localStorage.getItem('lumbre-key');
    if (k) {
      $('#key').value = k;
      $('#kr').checked = true;
    }
  } catch (e) {}
  $('#kr').onchange = (event) => {
    if (!event.target.checked)
      try {
        localStorage.removeItem('lumbre-key');
      } catch (e) {}
  };
  $('#aix').onclick = () => {
    $('#ai').hidden = true;
    render();
  };
}
