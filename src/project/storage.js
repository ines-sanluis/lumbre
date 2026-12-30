/**
 * Saving and loading: autosave in IndexedDB and copies as a JSON file.
 */
import { turnContent } from './turn.js';
import { stopAnimation } from '../claude/sandbox.js';
import { LAYER_FIELDS } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { addLayer } from '../layers/content.js';
import { addAnimation, importMedia, mediaById, mediaRegistry } from '../media/library.js';
import { setCanvasSize } from '../projector/canvas.js';
import { setGuide } from '../projector/guide-photo.js';
import { render } from '../ui/render.js';
import { DRAWING_SECONDS } from '../lines/draw.js';
import { convertPhotoProject } from './convert.js';
import { PROJECT_VERSION, renameOldFields } from './migrate.js';

/** Returns the project in the current format, whatever its version. */
async function upgradeProject(saved) {
  const project =
    (saved.v ?? 0) >= PROJECT_VERSION ? saved : await convertPhotoProject(renameOldFields(saved));
  return { ...project, items: project.items.map(withLineStyle) };
}

/** An earlier version kept "drawn once" as an animation of the layer instead of a line style. */
const withLineStyle = (item) =>
  item.kind === 'trazo' && item.anim?.in?.k === 'draw'
    ? { ...item, style: 'unavez', speed: DRAWING_SECONDS / item.anim.in.d }
    : item;

/** Encodes a blob as a data URL. */
export const blobToDataUrl = (b) =>
  new Promise((r) => {
    const f = new FileReader();
    f.onload = () => r(f.result);
    f.readAsDataURL(b);
  });

/** Decodes a data URL into a file. */
export function dataUrlToFile(url, name) {
  const [header, data] = url.split(','),
    text = atob(data),
    bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
  return new File([bytes], name, { type: header.slice(5).split(';')[0] });
}

/** Reads a saved copy, in the current format. Throws if the file is something else. */
export async function readCopy(file) {
  const data = JSON.parse(await file.text());
  if (!data.lumbre) throw new Error('Not a Lumbre copy');
  if (data.photo) data.photo = dataUrlToFile(data.photo, 'foto');
  if (data.guide) data.guide.blob = dataUrlToFile(data.guide.blob, 'foto');
  for (const i of data.media || data.items) if (i.blob) i.blob = dataUrlToFile(i.blob, i.name);
  return upgradeProject(data);
}

/** Everything needed to rebuild the project. */
export const serializeProject = () => ({
  v: PROJECT_VERSION,
  w: state.canvasWidth,
  h: state.canvasHeight,
  guide: state.guide && { blob: state.guide.blob, marks: state.guide.marks },
  masks: state.blockedAreas,
  groups: state.groups,
  scenes: state.scenes,
  backLight: state.backLight,
  autoB: state.defaultBorder,
  media: state.media.map(({ id, kind, name, blob, code, dur, ...m }) =>
    kind === 'mix'
      ? {
          id,
          kind,
          name,
          w: m.w,
          h: m.h,
          parts: m.parts,
          mode: 'key',
        }
      : {
          id,
          kind,
          name,
          blob,
          code,
          dur,
        },
  ),
  items: state.layers.map((layer) => {
    const o = {
      id: layer.id,
      kind: layer.kind,
      quad: layer.quad,
      path: layer.path,
      poly: layer.poly,
      round: layer.round,
    };
    for (const k of LAYER_FIELDS) o[k] = layer[k];
    return o;
  }),
});

export let isRestoring = false;

/** Rebuilds a project from a saved copy or from the autosave. */
export async function restoreProject(saved) {
  const o = await upgradeProject(saved);
  isRestoring = true;
  try {
    state.layers.forEach((layer) => {
      stopAnimation(layer);
      if (layer.kind === 'video') layer.el.pause();
    });
    state.layers = [];
    state.media = [];
    state.scenes = [];
    state.groups = [];
    state.selectedGroup = null;
    runtime.currentScene = -1;
    state.selectedLayer = -1;
    setCanvasSize(o.w, o.h);
    state.guide = null;
    if (o.guide) await setGuide(o.guide.blob, o.guide.marks);
    state.blockedAreas = o.masks || [];
    state.backLight = { on: false, level: 1, ...o.backLight };
    if (o.media) {
      state.groups = o.groups || [];
      runtime.nextId =
        1 +
        Math.max(
          runtime.nextId,
          0,
          ...state.groups.map((g) => g.id),
          ...o.media.map((m) => m.id),
          ...o.items.map((i) => i.id),
        );
      for (const m of o.media)
        if (m.kind === 'mix') {
          state.media.push(m);
          mediaRegistry.set(m.id, m);
        } else m.blob ? await importMedia(m.blob, m) : addAnimation(m);
      for (const { id, kind, mediaId: mid, ...i } of o.items) {
        const layer = addLayer(
          kind === 'trazo'
            ? {
                id: null,
                kind,
              }
            : mediaById(mid),
          {
            ...i,
            quad: i.quad,
          },
        );
        layer.id = id;
      }
      state.scenes = o.scenes || [];
      state.defaultBorder = o.autoB || null;
    } else
      for (const { blob, kind, code, dur, ...i } of o.items) {
        for (const k in i) if (i[k] == null) delete i[k];
        let M =
          kind === 'trazo'
            ? {
                id: null,
                kind,
              }
            : mediaById('fx:' + kind);
        if (blob)
          M = await importMedia(blob, {
            name: i.name,
          });
        else if (kind === 'gen')
          M = addAnimation({
            code,
            dur,
            name: i.name,
          });
        if (M)
          addLayer(M, {
            ...i,
            blendFixed: true,
          });
      }
  } finally {
    isRestoring = false;
  }
  // Version 1.6 turned the projector window instead of the view.
  if (o.turned) {
    turnContent();
    state.viewTurn = 2;
  }
  runtime.undoStack = [];
  runtime.redoStack = [];
  runtime.cage = null;
  state.selectedLayer = -1;
  render();
  scheduleSave();
}

/** Opens the IndexedDB database used for autosave. */
export const openDatabase = () =>
  new Promise((r, j) => {
    const q = indexedDB.open('lumbre', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('p');
    q.onsuccess = () => r(q.result);
    q.onerror = j;
  });

export let saveTimer;

/** Autosaves shortly after the last change. */
export function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const d = await openDatabase();
      d.transaction('p', 'readwrite').objectStore('p').put(serializeProject(), 'actual');
    } catch (e) {}
  }, 600);
}

/** Reads the autosaved project, if any. */
export const loadAutosave = async () => {
  try {
    const d = await openDatabase();
    return await new Promise((r) => {
      const q = d.transaction('p').objectStore('p').get('actual');
      q.onsuccess = () => r(q.result);
      q.onerror = () => r(null);
    });
  } catch (e) {
    return null;
  }
};
