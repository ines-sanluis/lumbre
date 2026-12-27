/**
 * Loading the photo and importing files, from a dialog or by dropping them.
 */
import { $, previewCanvas, stageEl } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { addLayer, replaceContent } from '../layers/content.js';
import { isGenerated } from '../layers/kinds.js';
import { layerAt } from '../layers/transform.js';
import { resetGrooves } from '../lines/groove.js';
import { rectQuad } from '../math/geometry.js';
import { importMedia } from './library.js';
import { addDrawings, isCopyFile } from '../project/import.js';
import { readCopy, restoreProject, scheduleSave } from '../project/storage.js';
import { Renderer } from '../render/renderer.js';
import { renderOverlay } from '../stage/overlay.js';
import { eventToPhoto } from '../stage/view.js';
import { render } from '../ui/render.js';
import { goToStep } from '../ui/steps.js';

/** Loads an image from a URL. */
export const loadImage = (u) =>
  new Promise((r, j) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = j;
    i.src = u;
  });

/** Photos larger than 2600 pixels are reduced by this factor. */
export const photoScale = (image) =>
  Math.min(1, 2600 / Math.max(image.naturalWidth, image.naturalHeight));

/** Size of the blank canvas used when projecting without a photo. */
const FREEFORM_SIZE = [1920, 1080];

/** Starts a scene without a photo: nothing to match, so it goes straight to Create. */
export async function startFreeform() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = FREEFORM_SIZE;
  canvas.getContext('2d').fillRect(0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve));
  await setPhoto(blob, { freeform: true });
}

/**
 * Uses a file as the scene photo and moves on to marking points. With `freeform`, the
 * image is only a blank canvas and there are no points.
 */
export async function setPhoto(blob, { freeform = false } = {}) {
  let im;
  try {
    im = await loadImage(URL.createObjectURL(blob));
  } catch (e) {
    return toast(
      tr(
        'No puedo abrir esa foto. Si es HEIC del iPhone, ábrela en Vista Previa y expórtala como JPEG.',
      ),
      9000,
    );
  }
  const k = photoScale(im),
    canvas = document.createElement('canvas');
  canvas.width = Math.round(im.naturalWidth * k);
  canvas.height = Math.round(im.naturalHeight * k);
  canvas.getContext('2d').drawImage(im, 0, 0, canvas.width, canvas.height);
  if (state.photo && (canvas.width !== state.photoWidth || canvas.height !== state.photoHeight)) {
    state.points = [];
    state.blockedAreas = [];
    state.layers.forEach((layer) => (layer.quad = defaultQuad(layer, canvas.width, canvas.height)));
  }
  state.zoom = 1;
  state.panX = state.panY = 0.5;
  state.photo = canvas;
  state.freeform = freeform;
  if (freeform) state.points = [];
  state.photoBlob = blob;
  resetGrooves();
  state.photoWidth = canvas.width;
  state.photoHeight = canvas.height;
  state.maskVersion++;
  runtime.undoStack = [];
  openStage();
  goToStep(freeform ? 3 : 2);
  scheduleSave();
}

/** Replaces the welcome screen with the stage. */
export function openStage() {
  $('#drop').hidden = true;
  stageEl.hidden = false;
  $('#bar').hidden = false;
  $('#file').hidden = false;
  if (!runtime.mainRenderer)
    try {
      runtime.mainRenderer = new Renderer(previewCanvas);
    } catch (e) {
      toast(tr('Este navegador no tiene WebGL activado. Prueba con Chrome.'), 20000);
    }
}

/** Where new content is placed on the photo. */
export function defaultQuad(layer, pw = state.photoWidth, ph = state.photoHeight) {
  if (isGenerated(layer) && layer.kind !== 'texto' && layer.kind !== 'mix')
    return rectQuad(0, 0, pw, ph);
  const w = layer.w,
    h = layer.h,
    a = pw / ph;
  // Two videos made from the author's own photos go back to the spot they were cut from.
  if (w === 1386 && h === 1920 && Math.abs(a - 0.5625) < 0.01) {
    layer.auto = 1;
    return rectQuad(0.0276 * pw, 0.1048 * ph, 0.8967 * pw, 0.6988 * ph);
  }
  if (w === 1920 && h === 1540 && Math.abs(a - 1.7778) < 0.02) {
    layer.auto = 1;
    return rectQuad(0.31056 * pw, 0.06556 * ph, 0.37267 * pw, 0.5314 * ph);
  }
  const s = Math.min(pw / w, ph / h) * (state.freeform ? 1 : 0.8);
  return rectQuad((pw - w * s) / 2, (ph - h * s) / 2, w * s, h * s);
}

/** Imports files and places them: in the target, in empty zones, or as a new layer. */
export async function addFiles(l, target) {
  const n = [];
  for (const f of l) {
    const M = await importMedia(f);
    if (M) n.push(M);
  }
  if (!n.length) return;
  recordUndo();
  const E = state.layers.filter((layer) => layer.kind === 'vacia');
  if (n.length === 1) {
    const t =
      target ||
      (state.layers[state.selectedLayer] && state.layers[state.selectedLayer].kind === 'vacia'
        ? state.layers[state.selectedLayer]
        : null);
    t ? replaceContent(t, n[0]) : addLayer(n[0]);
  } else {
    const L2 = [...n];
    for (const e of E) {
      if (!L2.length) break;
      replaceContent(e, L2.shift());
    }
    if (L2.length && !state.layers.length) addLayer(L2.shift());
    toast(
      tr('{n} en la biblioteca. Arrástralos a sus zonas.', {
        n: n.length,
      }),
    );
  }
  render();
  scheduleSave();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#free0').onclick = $('#free1').onclick = startFreeform;
  $('#f0').onchange = $('#f1').onchange = (event) => {
    const f = event.target.files[0];
    if (f) setPhoto(f);
    event.target.value = '';
  };
  $('#f3').onchange = async (event) => {
    const l = [...event.target.files];
    event.target.value = '';
    await addFiles(l);
  };
  $('#fj').onchange = async (event) => {
    const l = [...event.target.files];
    event.target.value = '';
    await addDrawings(l);
  };
  addEventListener('dragover', (event) => {
    event.preventDefault();
    if (!state.photo) return $('#drop').classList.add('over');
    if (runtime.draggedRowMark >= 0) return;
    const t =
      (state.step === 3 || state.step === 5) && event.target.closest('#stage')
        ? layerAt(eventToPhoto(event))
        : null;
    if (t !== runtime.dropTarget) {
      runtime.dropTarget = t;
      renderOverlay();
    }
  });
  addEventListener('dragleave', () => $('#drop').classList.remove('over'));
  addEventListener('drop', async (event) => {
    event.preventDefault();
    $('#drop').classList.remove('over');
    const m = runtime.draggedMedia,
      t = runtime.dropTarget;
    runtime.draggedMedia = runtime.dropTarget = null;
    if (m) {
      renderOverlay();
      if (event.target.closest('#stage')) {
        t ? replaceContent(t, m) : (recordUndo(), addLayer(m), scheduleSave());
      }
      return;
    }
    let l = [...event.dataTransfer.files];
    const copies = l.filter(isCopyFile);
    l = l.filter((f) => !isCopyFile(f));
    if (copies.length) {
      // With nothing open, a single copy is opened as a project.
      if (!state.photo && copies.length === 1 && !l.length)
        try {
          return await restoreProject(await readCopy(copies[0]));
        } catch (e) {
          return toast(tr('Ese archivo no es una copia de Lumbre.'));
        }
      if (!state.photo) await startFreeform();
      await addDrawings(copies);
    }
    if (!l.length) return;
    if (!state.photo || (state.step === 1 && l[0].type.startsWith('image')))
      await setPhoto(l.shift());
    if (l.length) {
      if (state.step < 3) state.step = 3;
      await addFiles(l, t);
    }
  });
}
