/**
 * Settings of the selected layer.
 */
import { isOnSide, uprightQuad } from '../layers/upright.js';
import { borderWidthFor, setLineThickness, typedPixels } from '../layers/thickness.js';
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { restartDrawing } from '../show/playback.js';
import { contentFromValue } from '../layers/bulk.js';
import { cycleContent, replaceContent } from '../layers/content.js';
import { coversCanvas } from '../layers/kinds.js';
import {
  selectionBox,
  selectionCenter,
  singleLayer,
  transformSelection,
} from '../layers/transform.js';
import { quadAngle, quadCenter, quadSize, rotationAbout, scaleAbout } from '../math/geometry.js';
import { scheduleSave } from '../project/storage.js';
import { render } from './render.js';

/** Connects an input to the selected layer, with one undo step per interaction. */
export const bindLayerInput = (q, ev, fn) => {
  const e = $(q);
  let m = false;
  e.addEventListener('focus', () => (m = false));
  e.addEventListener(ev, () => {
    const layer = state.layers[state.selectedLayer];
    if (!layer) return;
    if (!m) {
      recordUndo();
      m = true;
    }
    fn(layer, e);
    scheduleSave();
    if (ev === 'change') render();
  });
  e.addEventListener('change', () => {
    m = false;
    render();
  });
};

/** Changes part of a layer's border. */
export const setBorder = (layer, o) => {
  layer.border = {
    ...layer.border,
    ...o,
  };
  if (o.s) layer.borderStart = runtime.playhead;
  if (state.defaultBorder) state.defaultBorder = layer.border;
};

/** Changes part of a border, adding one if there was none. */
export const setBorderOrCreate = (layer, o) => {
  if (o.s) layer.borderStart = runtime.playhead;
  if (!coversCanvas(layer))
    layer.border = {
      c: '#ff4fd8',
      w: 0.035,
      s: 'fija',
      ...layer.border,
      ...o,
    };
};

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  bindLayerInput('#op', 'input', (layer, input) => (layer.opacity = +input.value));
  bindLayerInput('#tst', 'change', (layer, input) => {
    layer.style = input.value;
    restartDrawing(layer);
  });
  $('#tagain').onclick = () => {
    const layer = state.layers[state.selectedLayer];
    // Layers of the same group are usually one drawing.
    for (const other of state.layers)
      if (other === layer || (layer.groupId && other.groupId === layer.groupId))
        restartDrawing(other);
  };
  bindLayerInput('#tw', 'input', (layer, input) => {
    const px = typedPixels(input);
    if (px) setLineThickness(layer, px);
  });
  bindLayerInput('#tsharp', 'change', (layer, input) => (layer.sharp = input.checked));
  bindLayerInput('#tg', 'input', (layer, input) => (layer.glow = +input.value));
  $('#bon').onchange = (event) => {
    const layer = state.layers[state.selectedLayer];
    if (!layer) return;
    recordUndo();
    layer.border = event.target.checked
      ? state.defaultBorder || {
          c: '#ff4fd8',
          w: 0.035,
          s: 'fija',
        }
      : undefined;
    render();
    scheduleSave();
  };
  bindLayerInput('#bcol', 'input', (layer, input) =>
    setBorder(layer, {
      c: input.value,
    }),
  );
  bindLayerInput('#bst', 'change', (layer, input) =>
    setBorder(layer, {
      s: input.value,
    }),
  );
  bindLayerInput('#bw', 'input', (layer, input) => {
    const px = typedPixels(input);
    if (px) setBorder(layer, { w: borderWidthFor(layer, px) });
  });
  $('#bau').onchange = (event) => {
    const layer = state.layers[state.selectedLayer];
    state.defaultBorder = event.target.checked && layer ? layer.border : null;
    scheduleSave();
  };
  for (const c of ['#ffffff', '#ff4fd8', '#ff5a6a', '#ffc845', '#6fe58c', '#38e0d0', '#49b8ff']) {
    const button = document.createElement('button');
    button.style.background = c;
    button.dataset.c = c;
    button.title = c;
    button.setAttribute('aria-label', c);
    button.onclick = () => {
      const layer = state.layers[state.selectedLayer];
      if (!layer) return;
      recordUndo();
      setBorder(layer, {
        c,
      });
      render();
      scheduleSave();
    };
    $('#bsw').insertBefore(button, $('#bcol'));
  }
  bindLayerInput('#sp', 'input', (layer, input) => (layer.speed = +input.value));
  bindLayerInput('#nm', 'input', (layer, input) => (layer.name = input.value));
  bindLayerInput('#txt', 'input', (layer, input) => (layer.text = input.value));
  bindLayerInput('#colr', 'input', (layer, input) => (layer.color = input.value));
  bindLayerInput('#bl', 'change', (layer, input) => {
    layer.mode = input.value;
    layer.blendFixed = true;
  });
  bindLayerInput('#fit', 'change', (layer, input) => (layer.fit = input.value));
  for (const k of ['a', 'b'])
    bindLayerInput(
      '#t' + k,
      'input',
      (layer, input) => (layer[k] = input.value === '' ? undefined : Math.max(0, +input.value)),
    );
  $('#xs0').onclick = () =>
    selectionBox() && transformSelection(scaleAbout(selectionCenter(), 1 / 1.1));
  $('#xs1').onclick = () =>
    selectionBox() && transformSelection(scaleAbout(selectionCenter(), 1.1));
  $('#xr0').onclick = () =>
    selectionBox() && transformSelection(rotationAbout(selectionCenter(), -Math.PI / 12));
  $('#xr1').onclick = () =>
    selectionBox() && transformSelection(rotationAbout(selectionCenter(), Math.PI / 12));
  $('#xce').onclick = () => {
    if (!selectionBox()) return;
    const c = selectionCenter();
    transformSelection((v) => [
      v[0] + state.canvasWidth / 2 - c[0],
      v[1] + state.canvasHeight / 2 - c[1],
    ]);
  };
  $('#xfl').onclick = () => {
    const box = selectionBox();
    if (!box) return;
    const c = quadCenter(box.quad),
      a = quadAngle(box.quad),
      R = rotationAbout(c, -a),
      B = rotationAbout(c, a);
    transformSelection((v) => {
      const q = R(v);
      return B([2 * c[0] - q[0], q[1]]);
    });
  };
  $('#xw').onchange = $('#xh').onchange = (event) => {
    const box = selectionBox(),
      v = +event.target.value;
    if (!box || !(v > 0)) return render();
    const w = event.target.id === 'xw',
      n = quadSize(box.quad),
      k = ((v / 100) * (w ? state.canvasWidth : state.canvasHeight)) / n[w ? 0 : 1];
    transformSelection(scaleAbout(selectionCenter(), k));
  };
  $('#xr').onchange = (event) => {
    const box = selectionBox();
    if (!box) return;
    transformSelection(
      rotationAbout(
        selectionCenter(),
        ((+event.target.value || 0) * Math.PI) / 180 - (singleLayer() ? quadAngle(box.quad) : 0),
      ),
    );
  };
  $('#ins').onclick = () => {
    state.editInside = !state.editInside;
    render();
  };
  $('#inr').onclick = () => {
    const layer = state.layers[state.selectedLayer];
    if (!layer) return;
    recordUndo();
    layer.inner = undefined;
    render();
    scheduleSave();
  };
  bindLayerInput('#inz', 'input', (layer, input) => {
    const v = layer.inner || [0, 0, 1, 0];
    layer.inner = [v[0], v[1], +input.value, v[3]];
  });
  bindLayerInput('#ina', 'input', (layer, input) => {
    const v = layer.inner || [0, 0, 1, 0];
    layer.inner = [v[0], v[1], v[2], (+input.value * Math.PI) / 180];
  });
  $('#cn').onchange = (event) => {
    const layer = state.layers[state.selectedLayer],
      media = contentFromValue(event.target.value);
    event.target.blur();
    if (layer && media) replaceContent(layer, media);
  };
  $('#tion').onchange = (event) => {
    const layer = state.layers[state.selectedLayer];
    if (!layer) return;
    recordUndo();
    layer.tint = event.target.checked ? $('#ticl').value : undefined;
    render();
    scheduleSave();
  };
  bindLayerInput('#ticl', 'input', (layer, input) => {
    layer.tint = input.value;
    $('#tion').checked = true;
  });
  $('#cp').onclick = () => cycleContent(-1);
  $('#cx').onclick = () => cycleContent(1);
  $('#fill').onclick = () => {
    const layer = state.layers[state.selectedLayer];
    recordUndo();
    layer.mesh = undefined;
    const w = layer.w || state.canvasWidth,
      h = layer.h || state.canvasHeight,
      [W, H] = [state.canvasWidth, state.canvasHeight],
      // As it is seen, which may be on its side.
      [across, down] = isOnSide() ? [H, W] : [W, H],
      s = Math.max(across / w, down / h),
      [bw, bh] = isOnSide() ? [h * s, w * s] : [w * s, h * s];
    layer.quad = uprightQuad((W - bw) / 2, (H - bh) / 2, bw, bh);
    render();
    scheduleSave();
  };
}
