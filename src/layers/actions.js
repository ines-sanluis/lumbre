/**
 * Commands on layers: delete, duplicate and reorder.
 */
import { LAYER_FIELDS, recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { addLayer, releaseLayer } from './content.js';
import { groupMembers, groupOf, selectGroup, selectedLayers } from './groups.js';
import { coversPhoto, layerName } from './kinds.js';
import { mediaById } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

/** Deletes the selected layers. */
export function deleteSelection() {
  const selected = selectedLayers();
  if (!selected.length) return;
  recordUndo();
  selected.forEach(releaseLayer);
  const k = state.layers.indexOf(selected[0]);
  state.layers = state.layers.filter((layer) => !selected.includes(layer));
  state.selectedGroup = null;
  runtime.multiSelection = new Set();
  state.selectedLayer = Math.min(Math.max(0, k - 1), state.layers.length - 1);
  render();
  scheduleSave();
}

/** Duplicates the selected layers or group. */
export function duplicateSelection() {
  const selected = selectedLayers();
  if (!selected.length) return;
  if (selected.length === 1 && !state.selectedGroup) return duplicateLayer();
  recordUndo();
  const src = groupOf({
      groupId: state.selectedGroup,
    }),
    id = src ? runtime.nextId++ : null,
    n = [];
  if (src)
    state.groups.push({
      ...src,
      id,
      name: src.name + ' 2',
      points: src.points?.map((point) => ({ ...point, groupId: id, o: null })),
    });
  if (src) {
    // The same shift as its layers. Lines do not shift, so their points stay as well.
    const own = state.points.filter((point) => point.groupId === src.id);
    state.points.push(...own.map((point) => ({ ...point, groupId: id, o: null })));
  }
  let at = state.layers.indexOf(selected[selected.length - 1]) + 1;
  for (const i of selected) {
    const layer = duplicateAt(i, at++, id);
    n.push(layer.id);
  }
  if (id) selectGroup(id);
  else runtime.multiSelection = new Set(n);
  render();
  scheduleSave();
}

/** Moves the selection one place up (1) or down (-1), jumping over whole groups. */
export function moveSelection(d) {
  const B = state.selectedGroup
    ? groupMembers(state.selectedGroup)
    : [state.layers[state.selectedLayer]].filter(Boolean);
  if (!B.length) return;
  const e = d > 0 ? state.layers.indexOf(B[B.length - 1]) : state.layers.indexOf(B[0]),
    layer = state.layers[e + d],
    me = B[0];
  recordUndo();
  if (!state.selectedGroup && me.groupId) {
    if (layer && layer.groupId === me.groupId) {
      state.layers.splice(e, 1);
      state.layers.splice(e + d, 0, me);
    } else me.groupId = undefined;
  } else if (layer) {
    const T = layer.groupId ? groupMembers(layer.groupId) : [layer];
    state.layers = state.layers.filter((i) => !B.includes(i));
    const k = d > 0 ? state.layers.indexOf(T[T.length - 1]) + 1 : state.layers.indexOf(T[0]);
    state.layers.splice(k, 0, ...B);
    if (!state.selectedGroup) state.selectedLayer = k;
  }
  render();
  scheduleSave();
}

/** Moves a layer to another index. */
export function moveLayer(i, j) {
  if (i < 0 || j < 0 || j >= state.layers.length || i === j) return;
  recordUndo();
  const [x] = state.layers.splice(i, 1);
  state.layers.splice(j, 0, x);
  state.selectedLayer = j;
  render();
  scheduleSave();
}

/** Deletes the selected layer. */
export function deleteLayer() {
  const layer = state.layers[state.selectedLayer];
  if (!layer) return;
  recordUndo();
  releaseLayer(layer);
  state.layers.splice(state.selectedLayer, 1);
  state.selectedLayer = Math.min(state.selectedLayer, state.layers.length - 1);
  render();
  scheduleSave();
}

/** Inserts a copy of a layer at an index. */
export function duplicateAt(layer, at, gid) {
  const d = Math.min(state.photoWidth, state.photoHeight) * 0.04,
    o = {
      quad: layer.quad.map((p) => (coversPhoto(layer) ? [...p] : [p[0] + d, p[1] + d])),
      path: layer.path,
      poly: layer.poly,
      round: layer.round,
    };
  for (const k of LAYER_FIELDS) if (layer[k] !== undefined) o[k] = layer[k];
  o.name = layerName(layer) + ' 2';
  o.lock = false;
  if (gid) o.groupId = gid;
  return addLayer(
    layer.kind === 'trazo'
      ? {
          id: null,
          kind: 'trazo',
        }
      : mediaById(layer.mediaId),
    o,
    at,
  );
}

/** Duplicates the selected layer. */
export function duplicateLayer() {
  const layer = state.layers[state.selectedLayer];
  if (!layer) return;
  recordUndo();
  duplicateAt(layer, state.selectedLayer + 1);
  scheduleSave();
}
