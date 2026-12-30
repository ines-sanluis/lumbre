/**
 * List of layers and groups, with drag and drop.
 */
import { $, $$ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { tr, translatable } from '../i18n/index.js';
import {
  deleteSelection,
  duplicateLayer,
  duplicateSelection,
  moveSelection,
} from '../layers/actions.js';
import { cycleContent } from '../layers/content.js';
import {
  groupMembers,
  groupOf,
  groupSelection,
  isLocked,
  isShown,
  selectGroup,
  selectedLayers,
  ungroupSelection,
} from '../layers/groups.js';
import { layerName } from '../layers/kinds.js';
import { mergeSelection, splitMerged } from '../layers/merge.js';
import { mediaById, mediaName } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { restartDrawing } from '../show/playback.js';
import { ICON_HIDDEN, ICON_LOCKED, ICON_UNLOCKED, ICON_VISIBLE } from './icons.js';
import { isDoubleClick, isTypingName, renameField, startRename } from './rename.js';
import { render } from './render.js';

export let thumbsDrawnAt = 0;

/** Refreshes the thumbnails of the layer list. */
export function drawLayerThumbs() {
  const now = performance.now();
  if (now - thumbsDrawnAt < 350) return;
  thumbsDrawnAt = now;
  $$('#items canvas').forEach((c) => {
    const i = state.layers.find((layer) => layer.id == c.dataset.id);
    if (!i || !i.ready) return;
    const ctx = c.getContext('2d'),
      w = i.w || i.el.width,
      h = i.h || i.el.height,
      k = Math.min(96 / w, 64 / h);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 96, 64);
    try {
      ctx.drawImage(i.el, 48 - (w * k) / 2, 32 - (h * k) / 2, w * k, h * k);
    } catch (e) {}
  });
}

export let draggedRow = null;

/** Renders the list of layers and groups. */
export function renderLayerList(lv) {
  if (isTypingName()) return;
  thumbsDrawnAt = 0;
  const box = $('#items'),
    sc = box.scrollTop;
  box.textContent = '';
  const ib = (svg, lab, nm, on, fn, q) => {
    const button = document.createElement('button');
    button.className = 'ic' + (on ? '' : ' no');
    button.title = lab;
    button.setAttribute('aria-label', lab + ': ' + nm);
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + svg + '</svg>';
    button.onclick = (event) => {
      event.stopPropagation();
      if (!q) recordUndo();
      fn();
      if (!q) scheduleSave();
      render();
    };
    return button;
  };
  const row = (cls, pay, tgt, click) => {
    const d = document.createElement('div');
    d.className = 'it ' + cls;
    d.draggable = !lv;
    d.tabIndex = 0;
    d.onclick = click;
    d.onkeydown = (event) => {
      if (event.target === d && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
        click(event);
      }
    };
    d.ondragstart = (event) => {
      runtime.isDraggingRow = true;
      runtime.draggedRowMark = 0;
      draggedRow = pay;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', 'capa');
    };
    d.ondragend = () => {
      runtime.draggedRowMark = -1;
      runtime.isDraggingRow = false;
      draggedRow = null;
      render();
    };
    d.ondragover = (event) => {
      if (!draggedRow) return;
      event.preventDefault();
      event.stopPropagation();
      const bounds = d.getBoundingClientRect(),
        u = event.clientY < bounds.top + bounds.height * (tgt.groupId && draggedRow.i ? 0.35 : 0.5),
        into = tgt.groupId && draggedRow.i && !u;
      d.classList.toggle('up', u);
      d.classList.toggle('into', !!into);
      d.classList.toggle('dn', !u && !into);
    };
    d.ondragleave = () => d.classList.remove('up', 'dn', 'into');
    d.ondrop = (event) => {
      if (!draggedRow) return;
      event.preventDefault();
      event.stopPropagation();
      const u = d.classList.contains('up'),
        P = draggedRow;
      draggedRow = null;
      runtime.draggedRowMark = -1;
      runtime.isDraggingRow = false;
      dropRow(P, tgt, u);
    };
    box.append(d);
    return d;
  };
  /** Name of a row, or the field to change it. */
  const nameOrField = (d, target, label) => {
    const field = renameField(target, 'list');
    if (field) d.draggable = false;
    d.append(field || label);
  };
  const pencil = (target, name) =>
    ib(
      '<path d="M4 20l1-5L16 4l4 4L9 19z"/>',
      tr('Cambiar el nombre'),
      name,
      true,
      () => startRename(target, 'list'),
      true,
    );
  const pickRow = (ids, go, target) => (event) => {
    const isPlain = !(event.shiftKey || event.metaKey || event.ctrlKey);
    if (isPlain && isDoubleClick(target)) return startRename(target, 'list');
    if ((event.shiftKey || event.metaKey || event.ctrlKey) && !lv) {
      if (!runtime.multiSelection.size)
        selectedLayers().forEach((layer) => runtime.multiSelection.add(layer.id));
      const h = ids.every((i) => runtime.multiSelection.has(i));
      ids.forEach((i) => (h ? runtime.multiSelection.delete(i) : runtime.multiSelection.add(i)));
      state.selectedGroup = null;
      state.selectedLayer = state.layers.findIndex((layer) => layer.id === ids[ids.length - 1]);
    } else {
      runtime.multiSelection = new Set();
      go();
    }
    render();
  };
  let last = null;
  for (let i = state.layers.length - 1; i >= 0; i--) {
    const layer = state.layers[i],
      g = groupOf(layer);
    if (g && g.id !== last) {
      last = g.id;
      const M = groupMembers(g.id),
        d = row(
          'g' + (state.selectedGroup === g.id ? ' sel' : '') + (g.on ? '' : ' off'),
          {
            groupId: g.id,
          },
          {
            groupId: g.id,
          },
          pickRow(
            M.map((q) => q.id),
            () => selectGroup(g.id),
            g,
          ),
        ),
        s = document.createElement('span'),
        c = document.createElement('small');
      d.dataset.g = g.id;
      s.textContent = g.name;
      c.textContent = M.length;
      s.append(c);
      d.append(
        ib(
          g.open ? '<path d="M6 9l6 6 6-6"/>' : '<path d="M9 6l6 6-6 6"/>',
          g.open ? tr('Cerrar grupo') : tr('Abrir grupo'),
          g.name,
          true,
          () => {
            g.open = !g.open;
            scheduleSave();
          },
          true,
        ),
      );
      nameOrField(d, g, s);
      if (!lv && state.selectedGroup === g.id) d.append(pencil(g, g.name));
      if (!lv)
        d.append(
          ib(
            g.lock ? ICON_LOCKED : ICON_UNLOCKED,
            g.lock ? tr('Desbloquear') : tr('Bloquear'),
            g.name,
            g.lock,
            () => (g.lock = !g.lock),
          ),
        );
      d.append(
        ib(
          g.on ? ICON_VISIBLE : ICON_HIDDEN,
          g.on ? tr('Ocultar') : tr('Mostrar'),
          g.name,
          g.on,
          () => (g.on = !g.on),
        ),
      );
    }
    if (g && !g.open) continue;
    const d = row(
      (g ? 'in ' : '') +
        ((i === state.selectedLayer && runtime.multiSelection.size < 2) ||
        runtime.multiSelection.has(layer.id)
          ? 'sel '
          : '') +
        (isShown(layer) ? '' : 'off'),
      {
        i: layer.id,
      },
      {
        i: layer.id,
      },
      pickRow(
        [layer.id],
        () => {
          state.selectedGroup = null;
          state.selectedLayer = state.layers.indexOf(layer);
        },
        layer,
      ),
    );
    d.dataset.i = i;
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    canvas.dataset.id = layer.id;
    const sp = document.createElement('span');
    sp.textContent = sp.title = layerName(layer);
    if (
      layer.name &&
      layer.kind !== 'trazo' &&
      layer.name !== mediaName(mediaById(layer.mediaId))
    ) {
      const m = document.createElement('small');
      m.textContent = mediaName(mediaById(layer.mediaId));
      sp.append(m);
    }
    d.append(canvas);
    nameOrField(d, layer, sp);
    if (!lv && i === state.selectedLayer && runtime.multiSelection.size < 2)
      d.append(pencil(layer, layerName(layer)));
    if (lv && i === state.selectedLayer && layer.kind !== 'trazo' && !isLocked(layer))
      d.append(
        ib(
          '<path d="M15 5l-7 7 7 7"/>',
          tr('Contenido anterior'),
          layerName(layer),
          true,
          () => cycleContent(-1, layer),
          true,
        ),
        ib(
          '<path d="M9 5l7 7-7 7"/>',
          tr('Contenido siguiente'),
          layerName(layer),
          true,
          () => cycleContent(1, layer),
          true,
        ),
      );
    if (!lv)
      d.append(
        ib(
          layer.lock ? ICON_LOCKED : ICON_UNLOCKED,
          layer.lock ? tr('Desbloquear') : tr('Bloquear'),
          layerName(layer),
          layer.lock,
          () => (layer.lock = !layer.lock),
        ),
      );
    d.append(
      ib(
        layer.on ? ICON_VISIBLE : ICON_HIDDEN,
        layer.on ? tr('Ocultar') : tr('Mostrar'),
        layerName(layer),
        layer.on,
        () => (layer.on = !layer.on),
      ),
    );
  }
  box.scrollTop = sc;
}

/** Drops a dragged layer or group on another row. */
export function dropRow(P, t, up) {
  const B = P.groupId ? groupMembers(P.groupId) : state.layers.filter((layer) => layer.id === P.i),
    ti = t.i ? state.layers.find((layer) => layer.id === t.i) : null;
  if (
    !B.length ||
    (P.groupId && (t.groupId === P.groupId || (ti && ti.groupId === P.groupId))) ||
    (ti && B.includes(ti))
  )
    return render();
  recordUndo();
  const cur = state.layers[state.selectedLayer];
  state.layers = state.layers.filter((layer) => !B.includes(layer));
  let R = ti ? [ti] : groupMembers(t.groupId);
  if (P.groupId && ti && ti.groupId) R = groupMembers(ti.groupId);
  if (!R.length) {
    state.layers.push(...B);
    return render();
  }
  const top1 = state.layers.indexOf(R[R.length - 1]) + 1,
    bot = state.layers.indexOf(R[0]);
  if (P.i) {
    B[0].groupId = ti ? ti.groupId : up ? undefined : t.groupId;
    state.layers.splice(up || (t.groupId && !ti) ? top1 : bot, 0, B[0]);
  } else state.layers.splice(up ? top1 : bot, 0, ...B);
  state.selectedLayer = cur ? state.layers.indexOf(cur) : -1;
  if (P.i) {
    state.selectedLayer = state.layers.indexOf(B[0]);
    state.selectedGroup = null;
  } else selectGroup(P.groupId);
  render();
  scheduleSave();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#lup1').onclick = () => moveSelection(1);
  $('#ldn1').onclick = () => moveSelection(-1);
  {
    const src = [
      ['lup1', () => moveSelection(1)],
      ['ldn1', () => moveSelection(-1)],
      ['dup', duplicateSelection],
      ['del', deleteSelection],
    ];
    for (const [q, f] of src) {
      const b = $('#' + q).cloneNode(true);
      b.id = 'g' + q;
      b.onclick = f;
      $('#gacts').append(b);
      translatable.push([b, b.getAttribute('aria-label'), 'aria-label']);
    }
  }
  $('#dupb').onclick = duplicateSelection;
  $('#grpb').onclick = groupSelection;
  $('#mgrp').onclick = groupSelection;
  $('#mmrg').onclick = $('#gmrg').onclick = () => mergeSelection();
  $('#mdup').onclick = duplicateSelection;
  $('#mdel').onclick = deleteSelection;
  $('#gun').onclick = ungroupSelection;
  $('#gord').onchange = (event) => {
    const group = state.groups.find((g) => g.id === state.selectedGroup);
    event.target.blur();
    if (!group) return;
    recordUndo();
    group.inOrder = event.target.checked;
    groupMembers(group.id).forEach(restartDrawing);
    render();
    scheduleSave();
  };
  for (const [q, k] of [
    ['#gnm', 'name'],
    ['#gopa', 'opacity'],
  ]) {
    let m = false;
    const e = $(q);
    e.addEventListener('focus', () => (m = false));
    e.addEventListener('input', () => {
      const g = groupOf({
        groupId: state.selectedGroup,
      });
      if (!g) return;
      if (!m) {
        recordUndo();
        m = true;
      }
      g[k] = k === 'opacity' ? +e.value : e.value;
      scheduleSave();
    });
    e.addEventListener('change', () => {
      m = false;
      render();
    });
  }
  $('#dup').onclick = duplicateLayer;
  $('#mrg').onclick = mergeSelection;
  $('#spl').onclick = splitMerged;
  $('#del').onclick = deleteSelection;
}
