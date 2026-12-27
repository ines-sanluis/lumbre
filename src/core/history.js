/**
 * Undo and redo, based on snapshots of the whole scene.
 */
import { startAnimation } from '../claude/sandbox.js';
import { runtime } from './runtime.js';
import { state } from './state.js';
import { releaseLayer, resizeEffectCanvas, setLayerContent } from '../layers/content.js';
import { mediaById } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { renderOverlay } from '../stage/overlay.js';
import { render } from '../ui/render.js';

/** Every layer ever created, by id, so that undo can bring deleted ones back. */
export const layerRegistry = new Map();

/** Layer fields that are saved and tracked by undo. */
export const LAYER_FIELDS = [
  'on',
  'opacity',
  'mode',
  'blendFixed',
  'fit',
  'speed',
  'paint',
  'groupId',
  'tint',
  'inner',
  'border',
  'lines',
  'join',
  'style',
  'lineWidth',
  'glow',
  'sharp',
  'name',
  'text',
  'color',
  'a',
  'b',
  'lock',
  'mediaId',
];

/** Serializes everything that undo can restore. */
export const snapshot = () =>
  JSON.stringify({
    p: state.points,
    m: state.blockedAreas,
    gr: state.groups,
    q: state.layers.map((layer) => [
      layer.id,
      layer.quad,
      LAYER_FIELDS.map((k) => (layer[k] === undefined ? null : layer[k])),
    ]),
    s: state.layers[state.selectedLayer] ? state.layers[state.selectedLayer].id : 0,
  });

/** Stores the current state. Call it before every change. */
export function recordUndo() {
  state.layers.forEach((layer) => layerRegistry.set(layer.id, layer));
  const h = snapshot();
  if (
    !runtime.undoStack.length ||
    withoutSelection(runtime.undoStack[runtime.undoStack.length - 1]) !== withoutSelection(h)
  )
    runtime.undoStack.push(h);
  if (runtime.undoStack.length > 200) runtime.undoStack.shift();
  runtime.redoStack = [];
}

/** Snapshot without the selection, to skip steps that changed nothing. */
export const withoutSelection = (h) => h.slice(0, h.lastIndexOf(',"s":'));

/** Moves one step between the undo and redo stacks. */
export function travel(from, to) {
  state.layers.forEach((layer) => layerRegistry.set(layer.id, layer));
  const now = snapshot();
  let h;
  do h = from.pop();
  while (h && withoutSelection(h) === withoutSelection(now));
  if (!h) return render();
  to.push(now);
  state.shapeTool = null;
  const data = JSON.parse(h),
    old = state.layers;
  const kg = state.selectedGroup;
  state.groups = data.gr || [];
  state.points = data.p;
  state.blockedAreas = data.m;
  state.layers = data.q
    .map(([id, q, v]) => {
      const layer = layerRegistry.get(id);
      if (!layer) return null;
      const c = layer.mediaId;
      layer.quad = q;
      LAYER_FIELDS.forEach((k, i) => (layer[k] = v[i] === null ? undefined : v[i]));
      if (layer.paint) {
        layer.paintVersion = runtime.nextId++;
        layer.edge = null;
      }
      if (
        layer.kind !== 'trazo' &&
        (layer.mediaId == null ? null : layer.mediaId) !== (c == null ? null : c)
      )
        setLayerContent(layer, mediaById(layer.mediaId), true);
      else if (layer.kind === 'gen' && !layer.run) startAnimation(layer);
      else if (layer.kind === 'mix' && !layer.parts)
        setLayerContent(layer, mediaById(layer.mediaId));
      resizeEffectCanvas(layer);
      return layer;
    })
    .filter(Boolean);
  old.filter((i) => !state.layers.includes(i)).forEach(releaseLayer);
  state.layers.forEach((layer) => {
    if (layer.kind === 'video' && state.playing) layer.el.play().catch(() => {});
  });
  state.selectedLayer =
    kg && state.groups.some((g) => g.id === kg)
      ? -1
      : state.layers.findIndex((layer) => layer.id === data.s);
  state.selectedGroup = state.selectedLayer < 0 ? kg : null;
  state.selectedPoint = Math.min(state.selectedPoint, state.points.length - 1);
  state.areaPoints = state.freehandPath = null;
  state.maskVersion++;
  if (document.activeElement && document.activeElement !== document.body)
    document.activeElement.blur();
  render();
  scheduleSave();
}

/** Undoes one step, or one corner while drawing a zone. */
export const undo = () => {
  if (state.areaPoints && state.areaPoints.length) {
    state.areaPoints.pop();
    return renderOverlay();
  }
  travel(runtime.undoStack, runtime.redoStack);
};
