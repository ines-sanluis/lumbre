/**
 * Saving and loading: autosave in IndexedDB and copies as a JSON file.
 */
import { stopAnimation } from '../claude/sandbox.js';
import { LAYER_FIELDS } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { addLayer } from '../layers/content.js';
import { setPhoto } from '../media/files.js';
import { addAnimation, importMedia, mediaById, mediaRegistry } from '../media/library.js';
import { goToStep } from '../ui/steps.js';
import { PROJECT_VERSION, migrateProject } from './migrate.js';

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
  data.photo = dataUrlToFile(data.photo, 'foto');
  for (const i of data.media || data.items) if (i.blob) i.blob = dataUrlToFile(i.blob, i.name);
  return migrateProject(data);
}

/** Everything needed to rebuild the project. */
export const serializeProject = () => ({
  v: PROJECT_VERSION,
  photo: state.photoBlob,
  freeform: state.freeform,
  pts: state.points,
  masks: state.blockedAreas,
  groups: state.groups,
  scenes: state.scenes,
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
  const o = migrateProject(saved);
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
    await setPhoto(o.photo, { freeform: !!o.freeform });
    state.points = o.pts;
    state.blockedAreas = o.masks;
    state.maskVersion++;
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
  runtime.undoStack = [];
  runtime.redoStack = [];
  goToStep(!state.freeform && state.points.length < 4 ? 2 : 3);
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
