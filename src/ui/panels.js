/**
 * One function per panel. Each one only reads the state and updates its own elements.
 */
import { isGenerating } from '../claude/panel.js';
import { $, $$ } from '../core/dom.js';
import { travel } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { DEFAULT_EFFECT_COLOR } from '../effects/effects.js';
import { tr } from '../i18n/index.js';
import { fillContentSelect, isBulkSelection } from '../layers/bulk.js';
import { groupMembers, groupOf, selectedLayers } from '../layers/groups.js';
import { EFFECT_KINDS, coversPhoto, hasOwnColor, isGenerated, layerName } from '../layers/kinds.js';
import { layersToMerge } from '../layers/merge.js';
import { placedLineWidth, placedLines, selectionBox, singleLayer } from '../layers/transform.js';
import { quadAngle, quadSize } from '../math/geometry.js';
import { isRecording } from '../media/record.js';
import { drawCrosshair, renderProjectorInfo } from '../projector/window.js';
import { hasOwnPoints } from '../projector/warp.js';
import { hasTiming, showLength, showLoops } from '../show/playback.js';
import { renderScenes } from '../show/scenes.js';
import { isAligning } from '../stage/view.js';
import { SHAPE_NAMES } from '../tools/shapes.js';
import { renderLayerList } from './layers-panel.js';
import { renderLibrary } from './library.js';
import { canOpenStep, sceneSteps } from './steps.js';

/** Sets the value of a field, unless the user is typing in it. */
function setValue(selector, value) {
  const field = $(selector);
  if (document.activeElement !== field) field.value = value;
}

const isMultiSelection = () => runtime.multiSelection.size > 1 && !state.selectedGroup;
const isProjectorOpen = () => !!runtime.projectorWindow && !runtime.projectorWindow.closed;

/** Id of the toolbar button that matches the tool in use. */
function activeTool() {
  if (state.shapeTool) return 'tshape';
  if (state.brush) return 'zpaint';
  if (state.lineTool) return 'nodes';
  if (state.freehandPath) return 'pen';
  if (state.areaPoints) return state.drawingZone ? 'zone' : 'mask';
  return 'tsel';
}

/** Steps at the top, and the panels that belong to only one of them. */
export function renderSteps() {
  renderProjectorInfo();
  $$('#steps>li').forEach((l) => (l.className = +l.dataset.s === state.step ? 'cur' : ''));
  const steps = sceneSteps();
  $$('#nav button').forEach((b) => {
    const n = +b.dataset.n,
      position = steps.indexOf(n),
      current = n === state.step,
      done = !current && n < 5 && position >= 0 && canOpenStep(steps[position + 1]);
    b.hidden = position < 0;
    b.className = current ? 'cur' : done ? 'done' : '';
    b.disabled = !canOpenStep(n);
    b.toggleAttribute('aria-current', current);
    b.firstChild.textContent = done ? '✓' : position + 1;
  });
  document.body.classList.toggle('s3', state.step === 3 && !!state.photo);
  $('#tools').hidden = state.step !== 3 || !state.photo;
  $('#next').hidden = state.step !== 3;
  $('#next').dataset.go = steps.includes(4) ? 4 : 5;
  $('#next').textContent = steps.includes(4) ? tr('Siguiente: alinear') : tr('Siguiente: función');
  $('#next').disabled = !state.layers.length;
  if (state.step !== 3) $('#ai').hidden = true;
}

/** Mark the points step. */
export function renderPoints() {
  const n = state.points.length;
  $('#pcount').textContent =
    n === 1
      ? tr('1 punto')
      : tr('{n} puntos', {
          n,
        });
  $('#ptip').textContent =
    n < 4
      ? tr('Marca al menos {n} más.', {
          n: 4 - n,
        })
      : n < 7
        ? tr('Ya puedes seguir. Con 7 o más, bien repartidos, encaja mejor.')
        : tr('Muy bien. Comprueba que estén repartidos por arriba, abajo y los lados.');
  $('[data-go="3"]').disabled = n < 4;
  $('#pdel').disabled = state.selectedPoint < 0;
  $('#guide').disabled = !n;
}

/** Library and layer list, shared by the Create and Show steps. */
export function renderWorkspace() {
  const live = state.step === 5,
    library = !!state.photo && (state.step === 3 || live);
  document.body.classList.toggle('p3', library);
  document.body.classList.toggle('tray', library);
  document.body.classList.toggle('live', live);
  $('#lay').hidden = $('#tray').hidden = !library;
  if (library) renderLibrary();
  renderScenes();
  $('#lhint').hidden = state.layers.length && !live;
  $('#lhint').textContent = state.layers.length
    ? live
      ? tr('Elige una zona y cambia su vídeo con la biblioteca o con las flechas del teclado.')
      : tr(
          'Lo de arriba tapa lo de abajo. Arrastra para cambiar el orden. Con Mayúsculas eliges varias para fusionarlas.',
        )
    : tr('Dibuja una zona con una forma o elige algo de la biblioteca.');
  if (!runtime.isDraggingRow) renderLayerList(live);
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
    $('#gown').checked = hasOwnPoints(group.id);
    $('#gownl').hidden = !hasOwnPoints(group.id) && !group.points?.length;
  }
  $('#grpb').disabled = !!group || !selectedLayers().length;
}

/** Position and size of the selection. */
export function renderTransform() {
  const box = state.step === 3 ? selectionBox() : null;
  $('#xf').hidden = !box;
  if (box) {
    const size = quadSize(box.quad);
    setValue('#xw', Math.round((size[0] / state.photoWidth) * 100));
    setValue('#xh', Math.round((size[1] / state.photoHeight) * 100));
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
      !coversPhoto(layer);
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
  const bk = isBulkSelection() && state.step !== 5;
  $('#bulk').hidden = !bk;
  if (bk) {
    const selected = selectedLayers(),
      same = (f) => {
        const a = f(selected[0]);
        return selected.every((i) => f(i) === a) ? a : undefined;
      },
      colOf = (layer) => (hasOwnColor(layer) ? layer.color : layer.tint),
      c = same(colOf),
      B = selected.filter((i) => !coversPhoto(i)),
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
    $('#kcon').disabled = selected.every((layer) => layer.kind === 'trazo');
    const nb = B.filter((layer) => layer.border).length;
    $('#kbon').checked = nb > 0 && nb === B.length;
    $('#kbon').indeterminate = nb > 0 && nb < B.length;
    $('#kbon').disabled = !B.length;
    $('#kbo').hidden = !nb;
    if (nb) {
      const f = B.find((layer) => layer.border).border;
      setValue('#kbw', f.w);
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
    setValue('#tw', layer.lineWidth || 0.003);
    setValue('#tg', layer.glow ?? 1);
    $('#tsharp').checked = !!layer.sharp;
    $('#bdbox').hidden = coversPhoto(layer);
    $('#bon').checked = !!layer.border;
    $('#bdo').hidden = !layer.border;
    if (layer.border) {
      setValue('#bcol', layer.border.c);
      setValue('#bst', layer.border.s);
      setValue('#bw', layer.border.w);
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
    $('#fitl').hidden = coversPhoto(layer) && !layer.fit;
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
  $('#free').classList.toggle('on', state.bendCorners);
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

/** Line up the projector step. */
export function renderAlignment() {
  const open = isProjectorOpen(),
    n = state.points.length;
  $('#a0').hidden = open;
  $('#a1').hidden = !open;
  if (open && state.step === 4) {
    const p = state.points[state.selectedPoint],
      intro = runtime.projectorWindow.document.getElementById('i');
    $('#crop').hidden = !p;
    $('#ago').disabled = !canOpenStep(5);
    if (intro) {
      $('#atit').textContent = tr('Haz clic en la ventana del proyector');
      $('#atxt').textContent = tr('Antes, arrástrala a la pantalla del proyector si no está ahí.');
    } else if (p) {
      $('#atit').textContent = tr('Busca el punto {i} de {n} en la pared', {
        i: state.selectedPoint + 1,
        n,
      });
      const group = state.groups.find((g) => g.id === p.groupId);
      if (group) $('#atit').textContent = group.name + ': ' + $('#atit').textContent;
      $('#atxt').innerHTML = tr(
        'Lleva el ratón hasta el proyector, pon la cruz amarilla <b>encima del objeto real</b> y haz clic. Pasará solo al siguiente.',
      );
    } else {
      $('#atit').textContent = tr('Todo alineado');
      $('#atxt').innerHTML = tr(
        'Mira la pared. Si algo no cae en su sitio, elige ese punto con <b>Anterior</b> o en la vista de la derecha y haz clic otra vez, o muévelo con las flechas del teclado.',
      );
    }
    if (p) {
      const c = $('#crop');
      c.width = 640;
      c.height = 300;
      const r = Math.max(state.photoWidth, state.photoHeight) * 0.09,
        ctx = c.getContext('2d');
      ctx.fillRect(0, 0, 640, 300);
      ctx.drawImage(
        state.photo,
        p.x - (r * 640) / 300,
        p.y - r,
        (2 * r * 640) / 300,
        2 * r,
        0,
        0,
        640,
        300,
      );
      if (p.groupId) {
        // The drawing is not part of the photo, so it is added here.
        const z = 300 / (2 * r);
        ctx.save();
        ctx.setTransform(z, 0, 0, z, 320 - p.x * z, 150 - p.y * z);
        ctx.strokeStyle = '#8a8a8a';
        for (const layer of groupMembers(p.groupId)) {
          if (layer.kind !== 'trazo') continue;
          ctx.lineWidth = placedLineWidth(layer);
          for (const line of placedLines(layer)) {
            ctx.beginPath();
            line.p.forEach((q) => ctx.lineTo(q[0], q[1]));
            if (line.c) ctx.closePath();
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      drawCrosshair(ctx, 320, 150, 30, '#ffc845', state.selectedPoint + 1, 700);
    }
  }
}

/** Controls of the Show step. */
export function renderShow() {
  $('#play').textContent = state.playing ? tr('Pausar') : tr('Reanudar');
  $('#black').textContent = state.blackout ? tr('Encender luz') : tr('Apagar luz');
  for (const [i, v] of [
    ['#black', state.blackout],
    ['#marks', state.showPoints],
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
    : tr('Abre la ventana del proyector, arrástrala a su pantalla y haz clic dentro.');
  $('#open2').hidden = isProjectorOpen();
  $('#marks').hidden = !state.points.length;
}

/** Buttons to the right of the help line. */
export function renderStageButtons() {
  $('#dim').hidden = state.step < 3 || isAligning();
  $('#redo').hidden = state.step < 2;
  $('#redo').disabled = !runtime.redoStack.length;
  $('#redo').onclick = () => travel(runtime.redoStack, runtime.undoStack);
  $('#ptr').hidden = state.step !== 3 && state.step !== 5;
  $('#ptr').classList.toggle('on', state.pointer.on);
  $('#ptr').setAttribute('aria-pressed', state.pointer.on);
  $('#ptrb').classList.toggle('on', state.pointer.on);
  $('#ptrb').textContent = state.pointer.on ? tr('Apagar puntero') : tr('Encender puntero');
  $('#undo').hidden = state.step < 2;
  $('#undo').disabled = !runtime.undoStack.length && !state.brush && !state.lineTool;
}

/** One line of help for the current tool or step. */
function hintText() {
  if (state.shapeTool)
    return tr('Arrastra sobre la foto para dibujar la forma. Con Mayúsculas, sale proporcionada.');
  if (state.lineTool)
    return tr('Clic para marcar. Arrastra un punto para moverlo. Pellizca o usa + para acercarte.');
  if (state.brush) return tr('Pinta sobre la foto la forma que quieras iluminar.');
  if (state.freehandPath) return tr('Mantén pulsado y dibuja sobre la foto.');
  if (state.areaPoints)
    return state.drawingZone
      ? tr('Haz clic en las esquinas de la zona. Ciérrala en el primer punto o con Intro.')
      : tr('Haz clic en las esquinas de la zona y ciérrala en el primer punto.');
  if (state.step === 2) return tr('Clic para añadir. Arrastra para corregir.');
  if (state.step === 3) {
    if (!state.layers.length)
      return tr('Dibuja una zona con una forma o elige algo de la biblioteca.');
    if (state.editInside && singleLayer())
      return tr('Arrastra para mover el contenido dentro de la zona. Rueda: zoom.');
    return tr(
      'Arrastra para mover. Esquinas: tamaño. Lados: estirar. Círculo de arriba: girar. Flechas: ajustar.',
    );
  }
  if (isAligning()) return tr('Esto es lo que ve el proyector.');
  if (state.step === 5) return tr('Así debería verse en la pared.');
  return '';
}

/** Help line above the photo. */
export function renderHint() {
  $('#hint').textContent = hintText();
}
