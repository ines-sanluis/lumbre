/**
 * Merging layers into a single reusable piece, and splitting it again.
 */
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { layerOutline } from './mesh.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { addLayer, releaseLayer } from './content.js';
import { groupMembers } from './groups.js';
import { isEmptyZone, layerName } from './kinds.js';
import { rectQuad } from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { mediaById, mediaRegistry } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { Renderer } from '../render/renderer.js';
import { render } from '../ui/render.js';

export let mergeRenderer = null;

/** Renders the parts of a merged piece on its canvas. */
export function drawMergedLayer(layer) {
  if (!mergeRenderer) mergeRenderer = new Renderer(document.createElement('canvas'));
  const c = mergeRenderer.canvas,
    w = layer.w,
    h = layer.h;
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  mergeRenderer.draw((x, y) => [x / w, y / h], 1, layer.parts, true);
  layer.el.getContext('2d').drawImage(c, 0, 0);
  layer.dur =
    Math.max(
      0,
      ...layer.parts.map((p) => (p.kind === 'video' ? p.el.duration || 0 : p.dur || 0)),
    ) || 12;
  const media = mediaById(layer.mediaId);
  if (
    !media.th &&
    layer.parts.every((p) => p.ready) &&
    (layer.framesDrawn = (layer.framesDrawn || 0) + 1) > 40
  ) {
    const t = (media.th = document.createElement('canvas'));
    t.width = 320;
    t.height = Math.max(1, Math.round((320 * h) / w));
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    render();
  }
}

/** Parts of a merged piece, in photo coordinates. */
export function mergedPartsAsLayers(layer) {
  if (!layer.parts) return [layer];
  const project = homography(
    [
      [0, 0],
      [layer.w, 0],
      [layer.w, layer.h],
      [0, layer.h],
    ],
    layer.quad,
  );
  return layer.parts.map((p) => ({
    ...p,
    opacity: p.opacity * layer.opacity,
    quad: p.quad.map((q) => project(q[0], q[1]).slice(0, 2)),
  }));
}

/** Layers the Merge command would use. */
export const layersToMerge = () => {
  if (state.selectedGroup) return groupMembers(state.selectedGroup);
  const m = state.layers.filter((layer) => runtime.multiSelection.has(layer.id));
  if (m.length > 1) return m;
  return state.selectedLayer > 0
    ? [state.layers[state.selectedLayer - 1], state.layers[state.selectedLayer]]
    : [];
};

/** Merges layers into one library item. Texts always end up in front. */
export function mergeSelection() {
  const src = layersToMerge().filter((i) => !isEmptyZone(i));
  if (src.length < 2) return toast(tr('Elige al menos dos capas con contenido.'));
  recordUndo();
  const P = src.flatMap(mergedPartsAsLayers),
    T = P.filter((layer) => layer.kind === 'texto'),
    O = [...P.filter((layer) => layer.kind !== 'texto'), ...T];
  const X = O.flatMap((layer) => layerOutline(layer).map((q) => q[0])),
    Y = O.flatMap((layer) => layerOutline(layer).map((q) => q[1])),
    x = Math.min(...X),
    y = Math.min(...Y),
    w = Math.max(...X) - x,
    h = Math.max(...Y) - y,
    k = 1600 / Math.max(w, h);
  const M = {
    id: runtime.nextId++,
    kind: 'mix',
    name: src.map(layerName).join(' + ').slice(0, 60),
    mode: 'key',
    w: Math.round(w * k),
    h: Math.round(h * k),
    parts: O.map((layer) => {
      const o = {
        kind: layer.kind,
        mediaId: layer.mediaId,
        opacity: layer.opacity,
        mode: layer.mode,
        blendFixed: true,
        fit: layer.fit,
        path: layer.path,
        poly: layer.poly,
        round: layer.round,
        paint: layer.paint,
        speed: layer.speed,
        tint: layer.tint,
        inner: layer.inner,
        mesh: layer.mesh,
        border: layer.border,
        lines: layer.lines,
        join: layer.join,
        style: layer.style,
        lineWidth: layer.lineWidth,
        glow: layer.glow,
        sharp: layer.sharp,
        text: layer.text,
        color: layer.color,
        quad: layer.quad.map((q) => [(q[0] - x) * k, (q[1] - y) * k]),
      };
      return o;
    }),
  };
  state.media.push(M);
  mediaRegistry.set(M.id, M);
  const at = state.layers.indexOf(src[src.length - 1]) - src.length + 1;
  src.forEach(releaseLayer);
  state.layers = state.layers.filter((layer) => !src.includes(layer));
  const cg =
    !state.selectedGroup && src.every((layer) => layer.groupId === src[0].groupId)
      ? src[0].groupId
      : undefined;
  runtime.multiSelection = new Set();
  state.selectedGroup = null;
  addLayer(
    M,
    {
      quad: rectQuad(x, y, w, h),
      groupId: cg,
    },
    Math.max(0, Math.min(at, state.layers.length)),
  );
  toast(tr('Fusionadas. La pieza nueva también está en la biblioteca.'));
  scheduleSave();
}

/** Turns a merged piece back into separate layers. */
export function splitMerged() {
  const layer = state.layers[state.selectedLayer];
  if (!layer || !layer.parts) return;
  recordUndo();
  const at = state.selectedLayer,
    P = mergedPartsAsLayers(layer),
    pg = layer.groupId;
  releaseLayer(layer);
  state.layers.splice(at, 1);
  P.forEach((p, n) => {
    const o = {
      groupId: pg,
      quad: p.quad,
      opacity: p.opacity,
      mode: p.mode,
      blendFixed: true,
      fit: p.fit,
      path: p.path,
      poly: p.poly,
      round: p.round,
      paint: p.paint,
      speed: p.speed,
      tint: p.tint,
      inner: p.inner,
      mesh: p.mesh,
      border: p.border,
      lines: p.lines,
      join: p.join,
      style: p.style,
      lineWidth: p.lineWidth,
      glow: p.glow,
      sharp: p.sharp,
      text: p.text,
      color: p.color,
    };
    addLayer(
      p.kind === 'trazo'
        ? {
            id: null,
            kind: 'trazo',
          }
        : mediaById(p.mediaId),
      o,
      at + n,
    );
  });
  render();
  scheduleSave();
}
