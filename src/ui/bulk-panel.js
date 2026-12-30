/**
 * Settings applied to several layers at once.
 */
import { $ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { DEFAULT_EFFECT_COLOR } from '../effects/effects.js';
import { contentFromValue, editSelected } from '../layers/bulk.js';
import { placeContent, setLayerColor } from '../layers/content.js';
import { selectedLayers } from '../layers/groups.js';
import { hasOwnColor } from '../layers/kinds.js';
import { borderWidthFor, setLineThickness, typedPixels } from '../layers/thickness.js';
import { restartDrawing } from '../show/playback.js';
import { setBorderOrCreate } from './properties.js';
import { render } from './render.js';

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  for (const q of ['#kcol', '#kop', '#ksp', '#kbc', '#kbw', '#klw']) {
    $(q).addEventListener('focus', () => (runtime.bulkUndoRecorded = false));
    $(q).addEventListener('change', () => {
      runtime.bulkUndoRecorded = false;
      render();
    });
  }
  $('#kcol').oninput = (event) =>
    editSelected((layer) => setLayerColor(layer, event.target.value), true);
  $('#kop').oninput = (event) =>
    editSelected((layer) => (layer.opacity = +event.target.value), true);
  $('#ksp').oninput = (event) => editSelected((layer) => (layer.speed = +event.target.value), true);
  $('#kbc').oninput = (event) =>
    editSelected(
      (layer) =>
        setBorderOrCreate(layer, {
          c: event.target.value,
        }),
      true,
    );
  $('#kbw').oninput = (event) => {
    const px = typedPixels(event.target);
    if (px)
      editSelected((layer) => setBorderOrCreate(layer, { w: borderWidthFor(layer, px) }), true);
  };
  $('#klw').oninput = (event) => {
    const px = typedPixels(event.target);
    if (px) editSelected((layer) => layer.kind === 'trazo' && setLineThickness(layer, px), true);
  };
  $('#korig').onclick = () =>
    editSelected((layer) => {
      layer.tint = undefined;
      if (hasOwnColor(layer)) layer.color = DEFAULT_EFFECT_COLOR[layer.kind] || '#ffc845';
    });
  $('#kcon').onchange = (event) => {
    const media = contentFromValue(event.target.value);
    event.target.blur();
    if (media) editSelected((layer) => placeContent(layer, media));
  };
  $('#kbon').onchange = (event) =>
    editSelected((layer) =>
      event.target.checked ? setBorderOrCreate(layer, {}) : (layer.border = undefined),
    );
  $('#klst').onchange = (event) =>
    editSelected((layer) => {
      if (layer.kind !== 'trazo') return;
      layer.style = event.target.value;
      restartDrawing(layer);
    });
  $('#klagain').onclick = () => selectedLayers().forEach(restartDrawing);
  $('#kbs').onchange = (event) =>
    editSelected((layer) =>
      setBorderOrCreate(layer, {
        s: event.target.value,
      }),
    );
  $('#kbl').onchange = (event) =>
    editSelected((layer) => {
      layer.mode = event.target.value;
      layer.blendFixed = true;
    });
  for (const [box, inp, fn] of [
    ['#ksw', '#kcol', (i, c) => setLayerColor(i, c)],
    [
      '#kbsw',
      '#kbc',
      (i, c) =>
        setBorderOrCreate(i, {
          c,
        }),
    ],
  ])
    for (const c of ['#ffffff', '#ff4fd8', '#ff5a6a', '#ffc845', '#6fe58c', '#38e0d0', '#49b8ff']) {
      const button = document.createElement('button');
      button.style.background = c;
      button.dataset.k = c;
      button.title = c;
      button.setAttribute('aria-label', c);
      button.onclick = () => editSelected((layer) => fn(layer, c));
      $(box).insertBefore(button, $(inp));
    }
}
