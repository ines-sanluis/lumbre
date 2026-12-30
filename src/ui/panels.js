/**
 * One function per panel. Each one only reads the state and updates its own elements.
 */
import { isGenerating } from '../claude/panel.js';
import { $, $$ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { DEFAULT_EFFECT_COLOR } from '../effects/effects.js';
import { tr } from '../i18n/index.js';
import { fillContentSelect, isBulkSelection } from '../layers/bulk.js';
import { groupOf, selectedLayers } from '../layers/groups.js';
import {
  EFFECT_KINDS,
  coversCanvas,
  hasOwnColor,
  isGenerated,
  layerName,
} from '../layers/kinds.js';
import { borderThickness, lineThickness } from '../layers/thickness.js';
import { layersToMerge } from '../layers/merge.js';
import { selectionBox, singleLayer } from '../layers/transform.js';
import { quadAngle, quadSize } from '../math/geometry.js';
import { isRecording } from '../media/record.js';
import { isProjectorOpen } from '../projector/placement.js';
import { turnsOf } from '../show/sequence.js';
import { hasTiming, showLength, showLoops } from '../show/playback.js';
import { warpHint } from '../tools/warp.js';
import { SHAPE_NAMES } from '../tools/shapes.js';
import { renderLayerList } from './layers-panel.js';
import { renderLibrary } from './library.js';

/** Sets the value of a field, unless the user is typing in it. */
function setValue(selector, value) {
  const field = $(selector);
  if (document.activeElement !== field) field.value = value;
}

/** Thickness shared by several layers, or nothing if they do not have the same. */
function showPixels(selector, px) {
  setValue(selector, px || '');
  $(selector).placeholder = tr('Varios');
}

const isMultiSelection = () => runtime.multiSelection.size > 1 && !state.selectedGroup;

/** Id of the toolbar button that matches the tool in use. */
function activeTool() {
  if (state.shapeTool) return 'tshape';
  if (state.brush) return 'zpaint';
  if (state.lineTool) return 'nodes';
  if (state.freehandPath) return 'pen';
  if (state.areaPoints) return state.drawingZone ? 'zone' : 'mask';
  return 'tsel';
}

/** Library, layer list and the card of an empty project. */
export function renderWorkspace() {
  renderLibrary();
  const busy =
    state.shapeTool || state.lineTool || state.brush || state.freehandPath || state.areaPoints;
  // Once something is under way, it does not come back to get in the way.
  if (busy || state.layers.length || runtime.projectorMouse) runtime.welcomed = true;
  $('#empty').hidden = runtime.welcomed || state.step !== 'add';
  $('#lhint').hidden = state.layers.length && !state.live;
  $('#lhint').textContent = state.layers.length
    ? tr('Elige una zona y cambia su vídeo con la biblioteca o con las flechas del teclado.')
    : tr('Aquí aparecerá todo lo que añadas. Lo de arriba tapa lo de abajo.');
  if (!runtime.isDraggingRow) renderLayerList(state.live);
}

/** Settings of a group or of several selected layers. */
export function renderGroup() {
  const multiple = isMultiSelection(),
    group =
      state.selectedGroup &&
      groupOf({
        groupId: state.selectedGroup,
      });
  $('#mopt').hidden = !multiple;
  if (multiple)
    $('#mtit').textContent = tr('{n} capas elegidas', {
      n: runtime.multiSelection.size,
    });
  $('#gopt').hidden = !group;
  if (group) {
    setValue('#gnm', group.name);
    setValue('#gopa', group.opacity == null ? 1 : group.opacity);
    $('#gordl').hidden = turnsOf(group.id).length < 2;
    $('#gord').checked = !!group.inOrder;
  }
  // With several layers chosen, their own box has these buttons.
  $('#lacts').hidden = multiple || state.live || !selectedLayers().length;
  $('#grpb').hidden = !!group;
}

/** Position and size of the selection. */
export function renderTransform() {
  const box = !state.live ? selectionBox() : null;
  $('#xf').hidden = !box;
  if (box) {
    const size = quadSize(box.quad);
    setValue('#xw', Math.round((size[0] / state.canvasWidth) * 100));
    setValue('#xh', Math.round((size[1] / state.canvasHeight) * 100));
    setValue('#xr', singleLayer() ? Math.round((quadAngle(box.quad) * 180) / Math.PI) : 0);
    $$('#xf input,#xf button').forEach((b) => (b.disabled = box.lock));
  }
}

/** Moving the content inside its zone. */
export function renderInnerContent() {
  const layer = singleLayer(),
    movable =
      layer &&
      (layer.kind === 'video' ||
        layer.kind === 'image' ||
        layer.kind === 'mix' ||
        layer.kind === 'gen') &&
      !coversCanvas(layer);
  if (!movable) state.editInside = false;
  $('#inb').hidden = !movable;
  $('#ins').classList.toggle('on', state.editInside);
  $('#ino').hidden = !state.editInside;
  $('#inr').hidden = !(layer && layer.inner);
  if (movable) {
    const v = layer.inner || [0, 0, 1, 0];
    setValue('#inz', v[2]);
    setValue('#ina', (v[3] * 180) / Math.PI);
  }
}

/** Settings applied to every selected layer. */
export function renderBulk() {
  const bk = isBulkSelection() && !state.live;
  $('#bulk').hidden = !bk;
  if (bk) {
    const selected = selectedLayers(),
      same = (f) => {
        const a = f(selected[0]);
        return selected.every((i) => f(i) === a) ? a : undefined;
      },
      colOf = (layer) => (hasOwnColor(layer) ? layer.color : layer.tint),
      c = same(colOf),
      B = selected.filter((i) => !coversCanvas(i)),
      bc = B.length
        ? B.every((layer) => layer.border && layer.border.c === (B[0].border || {}).c) &&
          B[0].border.c
        : null;
    $('#kopl').hidden = !!state.selectedGroup;
    setValue('#kop', selected[0].opacity);
    setValue('#ksp', selected[0].speed == null ? 1 : selected[0].speed);
    if (c) setValue('#kcol', c);
    $$('#ksw button').forEach((b) => b.classList.toggle('on', b.dataset.k === c));
    fillContentSelect($('#kcon'), true);
    const md = same((layer) =>
      layer.kind === 'trazo' ? '~' : layer.mediaId == null ? '' : String(layer.mediaId),
    );
    $('#kcon').value = md === undefined || md === '~' ? '?' : md;
    $('#kconl').hidden = selected.every((layer) => layer.kind === 'trazo');
    const L = selected.filter((layer) => layer.kind === 'trazo'),
      style = L[0]?.style || 'corre';
    $('#kln').hidden = !L.length;
    $('#klst').value = L.every((layer) => (layer.style || 'corre') === style) ? style : '';
    if (L.length) {
      const px = lineThickness(L[0]);
      showPixels('#klw', L.every((layer) => lineThickness(layer) === px) && px);
    }
    $('#klagain').hidden = !L.some((layer) => layer.style === 'unavez');
    const nb = B.filter((layer) => layer.border).length;
    $('#kbon').checked = nb > 0 && nb === B.length;
    $('#kbon').indeterminate = nb > 0 && nb < B.length;
    $('#kbon').disabled = !B.length;
    $('#kbo').hidden = !nb;
    if (nb) {
      const first = B.find((layer) => layer.border),
        f = first.border,
        px = borderThickness(first);
      showPixels('#kbw', B.every((layer) => layer.border && borderThickness(layer) === px) && px);
      if (bc) setValue('#kbc', bc);
      $('#kbs').value = B.every((layer) => layer.border && layer.border.s === f.s) ? f.s : '';
      $$('#kbsw button').forEach((b) => b.classList.toggle('on', b.dataset.k === bc));
    }
    const mo = same((i) => i.mode || 'key');
    $('#kbl').value = mo || '';
  }
}

/** Settings of the selected layer. */
export function renderLayer() {
  const layer = state.layers[state.selectedLayer];
  $('#iopt').hidden = !layer || isMultiSelection();
  if (layer) {
    setValue('#op', layer.opacity);
    setValue('#sp', layer.speed == null ? 1 : layer.speed);
    $('#spl2').hidden =
      !(EFFECT_KINDS.includes(layer.kind) || layer.kind === 'trazo') || layer.kind === 'liso';
    $('#lnbox').hidden = layer.kind !== 'trazo';
    $('#nedit').hidden = !layer.lines;
    setValue('#tst', layer.style || 'corre');
    $('#tagain').hidden = layer.style !== 'unavez';
    if (layer.kind === 'trazo') setValue('#tw', lineThickness(layer));
    setValue('#tg', layer.glow ?? 1);
    $('#tsharp').checked = !!layer.sharp;
    $('#bdbox').hidden = coversCanvas(layer);
    $('#bon').checked = !!layer.border;
    $('#bdo').hidden = !layer.border;
    if (layer.border) {
      setValue('#bcol', layer.border.c);
      setValue('#bst', layer.border.s);
      setValue('#bw', borderThickness(layer));
      $('#bau').checked = !!state.defaultBorder;
      $$('#bsw button').forEach((b) => b.classList.toggle('on', b.dataset.c === layer.border.c));
    }
    $('#repaint').hidden = !layer.paint;
    setValue('#nm', layerName(layer));
    setValue('#bl', layer.mode || 'key');
    setValue('#fit', layer.fit || 'stretch');
    $('#cntl').hidden = layer.kind === 'trazo';
    fillContentSelect($('#cn'), false);
    $('#cn').value = layer.mediaId == null ? '' : String(layer.mediaId);
    $('#tintr').hidden = hasOwnColor(layer) || layer.kind === 'vacia';
    $('#tion').checked = !!layer.tint;
    if (layer.tint) setValue('#ticl', layer.tint);
    $('#fitl').hidden = coversCanvas(layer) && !layer.fit;
    setValue('#ta', layer.a || '');
    setValue('#tb', layer.b || '');
    $('#lup1').disabled = state.selectedLayer === state.layers.length - 1 && !layer.groupId;
    $('#ldn1').disabled = state.selectedLayer === 0 && !layer.groupId;
    $('#mrg').disabled = layersToMerge().length < 2;
    $('#spl').hidden = layer.kind !== 'mix';
    $('#tcol').hidden = !(
      layer.kind === 'texto' ||
      layer.kind === 'trazo' ||
      DEFAULT_EFFECT_COLOR[layer.kind]
    );
    $('#txt').hidden = layer.kind !== 'texto';
    setValue('#txt', layer.text || '');
    $('#colr').value = layer.color || '#ffc845';
    $('#rec').hidden = !isGenerated(layer) || layer.kind === 'vacia';
    if (!isRecording) $('#rec').textContent = tr('Guardar como vídeo');
  }
  $('#aib').classList.toggle('on', !$('#ai').hidden);
  $('#aigo').disabled = $('#aied').disabled = isGenerating;
  $('#aied').hidden = !(layer && layer.kind === 'gen');
}

/** Toolbar and the options of the active tool. */
export function renderTools() {
  const active = activeTool();
  $$('#tools button').forEach((b) => {
    b.classList.toggle('on', b.id === active);
    b.setAttribute('aria-pressed', b.id === active);
  });
  $('#shs').hidden = !state.shapeTool;
  $$('#shs button').forEach((b) => {
    const n = tr(SHAPE_NAMES[b.dataset.sh]);
    b.classList.toggle('on', b.dataset.sh === state.shapeTool);
    b.title = n;
    b.setAttribute('aria-label', n);
    b.setAttribute('aria-pressed', b.dataset.sh === state.shapeTool);
  });
  $('#unmask').hidden = !state.blockedAreas.length || !(state.areaPoints && !state.drawingZone);
  $('#brush').hidden = !state.brush;
  $('#ndp').hidden = !state.lineTool;
  if (state.brush) {
    $('#bp').classList.toggle('on', !state.brush.e);
    $('#be').classList.toggle('on', state.brush.e);
  }
}

/** Controls of the show. */
export function renderShow() {
  $('#play').textContent = state.playing ? tr('Pausar') : tr('Reanudar');
  $('#wbg').checked = state.backLight.on;
  $('#wbll').hidden = !state.backLight.on;
  setValue('#wbl', state.backLight.level);
  $('#black').textContent = state.blackout ? tr('Encender luz') : tr('Apagar luz');
  for (const [i, v] of [
    ['#black', state.blackout],
    ['#snd', state.sound],
    ['#dim', state.darkPreview],
  ])
    $(i).classList.toggle('on', v);
  $('#stxt').textContent = isProjectorOpen()
    ? tr('Apaga las luces y baja las persianas. Esta ventana no aparece en la pared.') +
      (hasTiming() && showLoops()
        ? ' ' +
          tr('La función dura {n} s y se repite.', {
            n: Math.round(showLength()),
          })
        : '')
    : tr('El proyector está cerrado. Ábrelo en el paso 1.');
}

/** Buttons to the right of the help line. */
export function renderStageButtons() {
  $('#dim').hidden = !state.guide;
  $('#trnv').classList.toggle('on', state.viewTurn > 0);
  $('#redo').disabled = !runtime.redoStack.length;
  $('#ptr').classList.toggle('on', state.pointer.on);
  $('#ptr').setAttribute('aria-pressed', state.pointer.on);
  $('#ptrb').classList.toggle('on', state.pointer.on);
  $('#ptrb').textContent = state.pointer.on ? tr('Apagar puntero') : tr('Encender puntero');
  $('#undo').disabled = !runtime.undoStack.length && !state.brush && !state.lineTool;
}

/** One line of help for the current tool. */
function hintText() {
  if (state.shapeTool)
    return tr('Arrastra para dibujar la forma. Con Mayúsculas, sale proporcionada.');
  if (state.lineTool)
    return tr(
      'Clic para marcar. Clic derecho (dos dedos): otra línea. Intro: listo. Arrastra un punto para moverlo.',
    );
  if (state.brush) return tr('Pinta la forma que quieras iluminar. Intro: listo.');
  if (state.freehandPath)
    return tr(
      'Mantén pulsado y dibuja, aquí o en la pared, todos los trazos que quieras. Intro para terminar.',
    );
  if (state.areaPoints)
    return state.drawingZone
      ? tr('Haz clic en las esquinas de la zona. Ciérrala en el primer punto o con Intro.')
      : tr('Haz clic en las esquinas de la zona y ciérrala en el primer punto.');
  if (state.step === 'projector')
    return state.guide
      ? tr('Esto es lo que cubre el proyector.')
      : tr('Así se ve la rejilla. En la pared tiene que verse entera.');
  if (state.live) return tr('Así se ve en la pared.');
  if (state.warping) return warpHint();
  if (state.editInside && singleLayer())
    return tr('Arrastra para mover el contenido dentro de la zona. Rueda: zoom.');
  if (!state.layers.length)
    return isProjectorOpen()
      ? tr('Elige una herramienta y úsala aquí o directamente en la pared.')
      : tr('Este rectángulo es la pantalla del proyector.');
  if (state.layers[state.selectedLayer]?.kind === 'vacia')
    return tr('La zona está vacía: elige en la biblioteca con qué rellenarla.');
  return tr('Arrastra para mover. Esquinas: tamaño. Para encajarlo en la pared, pasa a Ajustar.');
}

/** Help line above the stage. */
export function renderHint() {
  $('#hint').textContent = $('#hint').title = hintText();
}
