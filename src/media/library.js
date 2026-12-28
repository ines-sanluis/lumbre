/**
 * The library: imported files and generated animations. Layers point at its items by
 * id.
 */
import { requestFrame, startAnimation, stopAnimation } from '../claude/sandbox.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { KIND_NAMES } from '../layers/kinds.js';
import { loadImage } from './files.js';
import { render } from '../ui/render.js';

/** Every library item ever created, by id, so that undo can bring removed ones back. */
export const mediaRegistry = new Map();

/**
 * Library item by id. Built-in effects use ids such as 'fx:nieve'; null means an empty
 * zone.
 */
export const mediaById = (id) =>
  id == null
    ? {
        id: null,
        kind: 'vacia',
      }
    : String(id).startsWith('fx:')
      ? {
          id,
          kind: id.slice(3),
        }
      : mediaRegistry.get(id) || {
          id: null,
          kind: 'vacia',
        };

/** Display name of a library item. */
export const mediaName = (layer) =>
  layer.kind === 'vacia' ? tr('Vacía') : layer.name || tr(KIND_NAMES[layer.kind] || layer.kind);

/**
 * Videos and images with a black edge get transparent black; the rest cover what is
 * below.
 */
export function guessBlend(el) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 32;
    const ctx = canvas.getContext('2d', {
      willReadFrequently: true,
    });
    ctx.drawImage(el, 0, 0, 48, 32);
    const d = ctx.getImageData(0, 0, 48, 32).data;
    let n = 0,
      k = 0;
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 48; j++)
        if (!i || !j || i === 31 || j === 47) {
          const q = (i * 48 + j) * 4;
          n++;
          if (Math.max(d[q], d[q + 1], d[q + 2]) < 24) k++;
        }
    return k / n > 0.75 ? 'key' : 'over';
  } catch (e) {
    return 'over';
  }
}

/** Resolves when a video has its first frame. */
export const videoReady = (v) =>
  new Promise((r, j) => {
    v.onloadeddata = () => (v.videoWidth ? r() : j());
    v.onerror = j;
    setTimeout(j, 15000);
  });

/** Adds an image or video file to the library. */
export async function importMedia(f, o = {}) {
  const M = {
    id: o.id || runtime.nextId++,
    name: o.name || f.name.replace(/\.[^.]+$/, ''),
    blob: f,
    url: URL.createObjectURL(f),
  };
  try {
    if ((f.type || '').startsWith('image')) {
      M.kind = 'image';
      M.el = await loadImage(M.url);
      M.w = M.el.naturalWidth;
      M.h = M.el.naturalHeight;
    } else {
      M.kind = 'video';
      const v = (M.el = document.createElement('video'));
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.src = M.url;
      await videoReady(v);
      M.w = v.videoWidth;
      M.h = v.videoHeight;
      v.currentTime = Math.min(1.5, (v.duration || 3) / 3);
    }
  } catch (e) {
    toast(
      tr(
        'El navegador no puede leer «{n}». Usa la versión .mp4; los .mov para MapMap no sirven aquí.',
        {
          n: f.name || M.name,
        },
      ),
      10000,
    );
    return null;
  }
  M.mode = guessBlend(M.el);
  state.media.push(M);
  mediaRegistry.set(M.id, M);
  return M;
}

/** Adds an animation written by Claude to the library. */
export function addAnimation(g) {
  const M = {
    id: g.id || runtime.nextId++,
    kind: 'gen',
    name: g.name,
    code: g.code,
    dur: g.dur,
    mode: 'key',
    th: g.th,
  };
  state.media.push(M);
  mediaRegistry.set(M.id, M);
  if (!M.th) makeAnimationThumb(M);
  return M;
}

/** Runs an animation for a moment to get its thumbnail. */
export async function makeAnimationThumb(media) {
  const canvas = effectCanvasOf(1280);
  const layer = {
    kind: 'gen',
    code: media.code,
    el: canvas,
  };
  startAnimation(layer);
  let n = 0;
  const iv = setInterval(() => requestFrame(layer, 1 + n++ * 0.03), 40);
  try {
    await layer.run.accepted;
  } catch (e) {}
  clearInterval(iv);
  stopAnimation(layer);
  media.th = canvas;
  render();
}

/** Canvas with the aspect ratio of the photo and its long side at `size` pixels. */
export const effectCanvasOf = (n) => {
  const canvas = document.createElement('canvas'),
    k = n / Math.max(state.canvasWidth, state.canvasHeight);
  canvas.width = Math.round(state.canvasWidth * k);
  canvas.height = Math.round(state.canvasHeight * k);
  return canvas;
};
