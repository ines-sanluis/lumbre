/**
 * Groups and selection.
 */
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

/** Group of a layer, or null. */
export const groupOf = (layer) =>
  layer.groupId ? state.groups.find((g) => g.id === layer.groupId) : null;

/** Visible, taking its group into account. */
export const isShown = (layer) =>
  layer.on &&
  (!layer.groupId ||
    (
      groupOf(layer) || {
        on: true,
      }
    ).on);

/** Locked, taking its group into account. */
export const isLocked = (layer) => !!(layer.lock || (groupOf(layer) || {}).lock);

/** Opacity set on the layer's group. */
export const groupOpacity = (i) => {
  const g = groupOf(i);
  return g && g.opacity != null ? g.opacity : 1;
};

/** Layers of a group, back to front. */
export const groupMembers = (id) => state.layers.filter((layer) => layer.groupId === id);

/**
 * Keeps the members of each group together, drops empty groups and repairs the
 * selection.
 */
export function normalizeLayers() {
  const cur = state.layers[state.selectedLayer],
    seen = new Set(),
    o = [];
  for (let i = state.layers.length - 1; i >= 0; i--) {
    const layer = state.layers[i];
    if (layer.groupId && !groupOf(layer)) layer.groupId = undefined;
    if (!layer.groupId) o.push(layer);
    else if (!seen.has(layer.groupId)) {
      seen.add(layer.groupId);
      o.push(...groupMembers(layer.groupId).reverse());
    }
  }
  state.layers = o.reverse();
  state.selectedLayer = cur ? state.layers.indexOf(cur) : -1;
  state.groups = state.groups.filter((g) => seen.has(g.id));
  if (state.points.some((point) => point.groupId && !seen.has(point.groupId)))
    state.points = state.points.filter((point) => !point.groupId || seen.has(point.groupId));
  if (state.selectedLayer >= 0 || !state.groups.some((g) => g.id === state.selectedGroup))
    state.selectedGroup = null;
  for (const m of [...runtime.multiSelection])
    if (!state.layers.some((layer) => layer.id === m)) runtime.multiSelection.delete(m);
}

/** Selected layers: a group, a multi-selection or a single layer. */
export const selectedLayers = () =>
  state.selectedGroup
    ? groupMembers(state.selectedGroup)
    : runtime.multiSelection.size > 1
      ? state.layers.filter((layer) => runtime.multiSelection.has(layer.id))
      : state.layers[state.selectedLayer]
        ? [state.layers[state.selectedLayer]]
        : [];

/** Selects a whole group. */
export function selectGroup(id) {
  state.selectedGroup = id;
  state.selectedLayer = -1;
  runtime.multiSelection = new Set();
}

/** Puts the selected layers in a new group. */
export function groupSelection() {
  if (state.selectedGroup) return;
  const selected = selectedLayers();
  if (!selected.length) return;
  recordUndo();
  const id = runtime.nextId++;
  let n = 1;
  while (
    state.groups.some(
      (g) =>
        g.name ===
        tr('Grupo {n}', {
          n,
        }),
    )
  )
    n++;
  state.groups.push({
    id,
    name: tr('Grupo {n}', {
      n,
    }),
    on: true,
    open: true,
    opacity: 1,
  });
  selected.forEach((layer) => (layer.groupId = id));
  selectGroup(id);
  render();
  scheduleSave();
}

/** Dissolves the selected group and keeps its layers selected. */
export function ungroupSelection() {
  const id = state.selectedGroup || (state.layers[state.selectedLayer] || {}).groupId;
  if (!id) return;
  recordUndo();
  const m = groupMembers(id),
    k = groupOpacity(m[0]);
  m.forEach((layer) => {
    layer.groupId = undefined;
    layer.opacity *= k;
  });
  state.groups = state.groups.filter((g) => g.id !== id);
  state.selectedGroup = null;
  runtime.multiSelection = new Set(m.map((i) => i.id));
  state.selectedLayer = state.layers.indexOf(m[m.length - 1]);
  render();
  scheduleSave();
}

/**
 * Chooses whether a group is lined up with its own points or placed by hand like the
 * rest. The points it is not using wait in the group.
 */
export function setOwnPoints(id, own) {
  const group = state.groups.find((g) => g.id === id);
  if (!group) return;
  recordUndo();
  if (own) {
    state.points.push(...(group.points || []));
    group.points = undefined;
  } else {
    group.points = state.points.filter((point) => point.groupId === id);
    state.points = state.points.filter((point) => point.groupId !== id);
  }
  render();
  scheduleSave();
}
