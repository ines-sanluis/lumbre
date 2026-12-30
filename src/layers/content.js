/**
 * What a layer shows: creating layers and changing their content.
 */
import { startAnimation, stopAnimation } from '../claude/sandbox.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { DEFAULT_EFFECT_COLOR } from '../effects/effects.js';
import { tr } from '../i18n/index.js';
import { EFFECT_KINDS, coversCanvas, hasOwnColor } from './kinds.js';
import { quadAspect } from '../math/geometry.js';
import { defaultQuad } from '../media/files.js';
import { mediaById, effectCanvasOf, videoReady } from '../media/library.js';
import { isRestoring, scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

/** Pauses and frees whatever a layer is running. */
export function releaseLayer(layer) {
  if (layer.kind === 'video') layer.el.pause();
  stopAnimation(layer);
  stopMergedParts(layer);
}

export let contentVersion = 1;

/** Stops the layers inside a merged piece. */
export function stopMergedParts(layer) {
  if (layer.parts) layer.parts.forEach(releaseLayer);
  layer.parts = null;
}

/**
 * Points a layer at a library item and creates its canvas or video. With `swap`,
 * cross-fades from the old content.
 */
export function setLayerContent(layer, media, swap) {
  stopAnimation(layer);
  stopMergedParts(layer);
  if (layer.old) releaseOldContent(layer.old);
  layer.old =
    swap && layer.el && layer.on && layer.ready
      ? {
          el: layer.el,
          kind: layer.kind,
          w: layer.w,
          h: layer.h,
          mode: layer.mode,
          contentVersion: layer.contentVersion,
        }
      : null;
  if (!layer.old && layer.kind === 'video' && layer.el) layer.el.pause();
  layer.contentVersion = contentVersion++;
  layer.kind = media.kind;
  layer.mediaId = media.id;
  layer.w = layer.h = undefined;
  layer.code = media.code;
  layer.dur = media.dur;
  if (!layer.blendFixed) layer.mode = media.kind === 'vacia' ? 'over' : media.mode || 'key';
  const ok = () => {
    layer.ready = true;
    if (layer.old) layer.old.at = performance.now();
  };
  if (media.kind === 'image') {
    layer.el = media.el;
    layer.w = media.w;
    layer.h = media.h;
    ok();
  } else if (media.kind === 'video') {
    layer.ready = false;
    layer.w = media.w;
    layer.h = media.h;
    const v = (layer.el = document.createElement('video'));
    v.muted = !state.sound;
    v.loop = true;
    v.playsInline = true;
    v.src = media.url;
    videoReady(v)
      .then(() => {
        if (layer.el === v) {
          ok();
          if (state.playing) v.play().catch(() => {});
        }
      })
      .catch(() => {});
  } else {
    if (media.kind === 'texto') {
      layer.el = document.createElement('canvas');
      layer.el.width = layer.w = 1200;
      layer.el.height = layer.h = 300;
      layer.color = layer.color || '#ffc845';
      if (layer.text == null) layer.text = tr('Feliz Navidad');
    } else if (media.kind === 'mix') {
      layer.el = document.createElement('canvas');
      layer.el.width = layer.w = media.w;
      layer.el.height = layer.h = media.h;
      layer.parts = media.parts.map((q) => {
        const p = {
          ...JSON.parse(JSON.stringify(q)),
          id: runtime.nextId++,
          on: true,
        };
        setLayerContent(
          p,
          p.kind === 'trazo'
            ? {
                id: null,
                kind: 'trazo',
              }
            : mediaById(p.mediaId),
        );
        return p;
      });
    } else if (media.kind === 'vacia') {
      layer.el = document.createElement('canvas');
      layer.el.width = 640;
      layer.el.height = 400;
    } else layer.el = effectCanvasOf(media.kind === 'trazo' ? 2000 : 1280);
    resizeEffectCanvas(layer);
    if (
      DEFAULT_EFFECT_COLOR[media.kind] &&
      (!layer.color || layer.colorKind !== media.kind) &&
      !(isRestoring && layer.color)
    )
      layer.color = DEFAULT_EFFECT_COLOR[media.kind];
    layer.colorKind = media.kind;
    if (media.kind === 'gen') startAnimation(layer);
    ok();
  }
}

/**
 * Matches an effect canvas to the shape of its zone, so that particles are never
 * stretched.
 */
export function resizeEffectCanvas(layer) {
  if (!EFFECT_KINDS.includes(layer.kind) || !layer.fit || !layer.quad || !layer.el) return;
  const a = Math.max(0.05, Math.min(20, quadAspect(layer.quad))),
    k = 900 / Math.max(a, 1),
    w = Math.round(a * k),
    h = Math.round(k);
  if (Math.abs(layer.el.width - w) > 8 || Math.abs(layer.el.height - h) > 8) {
    layer.el.width = w;
    layer.el.height = h;
  }
  layer.w = w;
  layer.h = h;
}

/** Frees the content that has just faded out. */
export const releaseOldContent = (layer) => {
  if (layer.kind === 'video') layer.el.pause();
};

/** Creates a layer and selects it. */
export function addLayer(media, o = {}, at) {
  runtime.multiSelection = new Set();
  state.selectedGroup = null;
  const layer = {
    id: runtime.nextId++,
    name: '',
    on: true,
    opacity: 1,
    ...o,
  };
  state.layers.splice(at == null ? state.layers.length : at, 0, layer);
  if (o.mode) layer.blendFixed = o.blendFixed;
  if (!isRestoring && state.defaultBorder && media.kind === 'vacia' && !layer.border)
    layer.border = state.defaultBorder;
  setLayerContent(layer, media);
  if (!layer.quad) {
    layer.quad = defaultQuad(layer);
    if (state.viewTurn && coversCanvas(layer) && media.kind !== 'trazo') {
      // With a fit of its own, it takes the shape in which it is seen.
      layer.fit = 'cover';
      resizeEffectCanvas(layer);
    }
  }
  state.selectedLayer = state.layers.indexOf(layer);
  if (!isRestoring) {
    // An empty zone needs something from the library; the rest is ready to be edited.
    if (media.kind === 'vacia') state.sideTab = 'library';
    else if (media.kind === 'trazo') state.sideTab = 'layers';
    render();
  }
  return layer;
}

/** Adds an effect as a new layer. */
export const addEffect = (kind, o = {}, q) => {
  if (!q && !isRestoring) recordUndo();
  return addLayer(
    kind === 'trazo'
      ? {
          id: null,
          kind,
        }
      : mediaById('fx:' + kind),
    o,
  );
};

/** Puts a library item in a layer, as one undo step. */
export function replaceContent(layer, media) {
  if (!layer || layer.lock || layer.kind === 'trazo') return false;
  if (layer.mediaId === media.id) return true;
  recordUndo();
  placeContent(layer, media);
  state.selectedLayer = state.layers.indexOf(layer);
  render();
  scheduleSave();
  return true;
}

/** Changes the color of a layer, whatever its content. */
export function setLayerColor(layer, c) {
  if (hasOwnColor(layer)) layer.color = c;
  else if (layer.kind !== 'vacia') layer.tint = c;
}

/** Puts a library item in a layer without touching the undo history. */
export function placeContent(layer, media) {
  if (layer.kind === 'trazo' || layer.mediaId === media.id) return;
  const z = layer.kind === 'vacia',
    c = layer.tint;
  if (
    !layer.fit &&
    !(coversCanvas(layer) && EFFECT_KINDS.includes(media.kind) && media.kind !== 'texto')
  )
    layer.fit = EFFECT_KINDS.includes(media.kind) ? 'cover' : 'contain';
  setLayerContent(layer, media, !z);
  if (c && hasOwnColor(layer)) layer.color = c;
}

/** Everything that can go in a layer: the user's media, then the effects. */
export const allContent = () => [...state.media, ...EFFECT_KINDS.map((k) => mediaById('fx:' + k))];

/** Default action when a library card is clicked. */
export function useContent(media) {
  const layer = state.layers[state.selectedLayer];
  if (
    layer &&
    (layer.kind === 'vacia' || state.clickReplaces[state.live ? 'live' : 'edit']) &&
    replaceContent(layer, media)
  )
    return;
  recordUndo();
  addLayer(media);
  scheduleSave();
}

/** Changes a layer to the previous or next library item. */
export function cycleContent(d, layer = state.layers[state.selectedLayer]) {
  if (!layer) return;
  const A = allContent(),
    n = A.length,
    i = A.findIndex((m) => m.id === layer.mediaId);
  replaceContent(layer, A[i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n]);
}
