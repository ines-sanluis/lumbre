/**
 * Importing files, from a dialog or by dropping them.
 */
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { addLayer, replaceContent } from '../layers/content.js';
import { isGenerated } from '../layers/kinds.js';
import { layerAt } from '../layers/transform.js';
import { rectQuad } from '../math/geometry.js';
import { importMedia } from './library.js';
import { addDrawings, isCopyFile } from '../project/import.js';
import { scheduleSave } from '../project/storage.js';
import { renderOverlay } from '../stage/overlay.js';
import { eventToCanvas } from '../stage/view.js';
import { render } from '../ui/render.js';
import { showWorkspace } from '../ui/steps.js';

/** Loads an image from a URL. */
export const loadImage = (u) =>
  new Promise((r, j) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = j;
    i.src = u;
  });

/** Where new content is placed: whole and as large as the projector allows. */
export function defaultQuad(layer, pw = state.canvasWidth, ph = state.canvasHeight) {
  if (isGenerated(layer) && layer.kind !== 'texto' && layer.kind !== 'mix')
    return rectQuad(0, 0, pw, ph);
  const s = Math.min(pw / layer.w, ph / layer.h) * (layer.kind === 'texto' ? 0.6 : 1),
    w = layer.w * s,
    h = layer.h * s;
  return rectQuad((pw - w) / 2, (ph - h) / 2, w, h);
}

/** Imports files and places them: in the target, in empty zones, or as a new layer. */
export async function addFiles(files, target) {
  const added = [];
  for (const file of files) {
    const media = await importMedia(file);
    if (media) added.push(media);
  }
  if (!added.length) return;
  showWorkspace();
  recordUndo();
  const selected = state.layers[state.selectedLayer];
  if (added.length === 1) {
    const zone = target || (selected?.kind === 'vacia' ? selected : null);
    // A locked zone does not take it, so it goes in a layer of its own.
    if (!zone || !replaceContent(zone, added[0])) addLayer(added[0]);
  } else {
    const rest = [...added];
    for (const zone of state.layers.filter((layer) => layer.kind === 'vacia' && !layer.lock)) {
      if (!rest.length) break;
      replaceContent(zone, rest.shift());
    }
    if (rest.length && !state.layers.length) addLayer(rest.shift());
    toast(tr('{n} en la biblioteca. Arrástralos a sus zonas.', { n: added.length }));
  }
  render();
  scheduleSave();
}

const chosenFiles = (event) => {
  const files = [...event.target.files];
  // So that choosing the same file again also counts as a change.
  event.target.value = '';
  return files;
};

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  for (const id of ['#f3', '#e3']) $(id).onchange = (event) => addFiles(chosenFiles(event));
  for (const id of ['#fj', '#ej']) $(id).onchange = (event) => addDrawings(chosenFiles(event));
  addEventListener('dragover', (event) => {
    event.preventDefault();
    if (runtime.draggedRowMark >= 0) return;
    const target = event.target.closest?.('#stage') ? layerAt(eventToCanvas(event)) : null;
    if (target !== runtime.dropTarget) {
      runtime.dropTarget = target;
      renderOverlay();
    }
  });
  addEventListener('drop', async (event) => {
    event.preventDefault();
    const media = runtime.draggedMedia,
      target = runtime.dropTarget;
    runtime.draggedMedia = runtime.dropTarget = null;
    renderOverlay();
    if (media) {
      if (!event.target.closest?.('#stage')) return;
      if (target) replaceContent(target, media);
      else {
        recordUndo();
        addLayer(media);
        scheduleSave();
      }
      return;
    }
    const files = [...event.dataTransfer.files],
      copies = files.filter(isCopyFile),
      others = files.filter((file) => !isCopyFile(file));
    if (copies.length) await addDrawings(copies);
    if (others.length) await addFiles(others, target);
  });
}
