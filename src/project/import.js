/**
 * Adds a saved copy to the open project as a group of layers, instead of replacing the
 * project.
 */
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { addLayer } from '../layers/content.js';
import { groupMembers, selectGroup } from '../layers/groups.js';
import { linePoints } from '../layers/transform.js';
import { rectQuad } from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { loadImage, photoScale } from '../media/files.js';
import { addAnimation, importMedia, mediaById, mediaRegistry } from '../media/library.js';
import { restartDrawing } from '../show/playback.js';
import { goToStep } from '../ui/steps.js';
import { render } from '../ui/render.js';
import { readCopy, scheduleSave } from './storage.js';

/** True for files that hold a saved copy. */
export const isCopyFile = (file) => /\.(json|lumbre)$/i.test(file.name);

/** Widest vertical strip of the canvas with nothing in it, or all of it if too narrow. */
function freeBox() {
  const all = [0, state.photoWidth];
  if (!state.freeform) return all;
  const spans = state.layers
    .map((layer) => (layer.kind === 'trazo' ? linePoints(layer) : layer.quad).map((p) => p[0]))
    .filter((xs) => xs.length)
    .map((xs) => [Math.min(...xs), Math.max(...xs)])
    .sort((a, b) => a[0] - b[0]);
  let best = [0, 0],
    from = 0;
  for (const [a, b] of [...spans, [state.photoWidth, state.photoWidth]]) {
    if (a - from > best[1] - best[0]) best = [from, a];
    from = Math.max(from, b);
  }
  return best[1] - best[0] >= state.photoWidth * 0.2 ? best : all;
}

/** Adds the media of a copy to the library. Returns the new id of each old one. */
async function importLibrary(media) {
  const ids = new Map();
  const newId = (id) => (ids.has(id) ? ids.get(id) : id);
  for (const m of media) {
    if (m.kind === 'mix') continue;
    const { id, ...rest } = m;
    const added = m.blob
      ? await importMedia(m.blob, { name: m.name })
      : addAnimation({ ...rest, id: undefined });
    ids.set(id, added ? added.id : null);
  }
  for (const m of media) {
    if (m.kind !== 'mix') continue;
    const id = runtime.nextId++;
    const added = {
      ...m,
      id,
      parts: m.parts.map((part) => ({ ...part, mediaId: newId(part.mediaId) })),
    };
    ids.set(m.id, id);
    state.media.push(added);
    mediaRegistry.set(id, added);
  }
  return newId;
}

/** Adds one saved copy to the project as a group. */
export async function addDrawing(file) {
  let copy;
  try {
    copy = await readCopy(file);
    if (!copy.media) throw new Error('Copy from before the library existed');
  } catch (e) {
    return toast(tr('Ese archivo no es una copia de Lumbre.'));
  }
  const image = await loadImage(URL.createObjectURL(copy.photo)),
    s = photoScale(image),
    width = Math.round(image.naturalWidth * s),
    height = Math.round(image.naturalHeight * s);
  const newId = await importLibrary(copy.media);
  recordUndo();

  // Fit the frame of the copy in the free space.
  const [left, right] = freeBox(),
    k = Math.min((right - left) / width, state.photoHeight / height) * (state.freeform ? 1 : 0.7),
    dx = (left + right - width * k) / 2,
    dy = (state.photoHeight - height * k) / 2,
    place = (p) => [p[0] * k + dx, p[1] * k + dy],
    unplace = (p) => [(p[0] - dx) / k, (p[1] - dy) / k];

  const group = {
    id: runtime.nextId++,
    name: copy.groups?.length === 1 ? copy.groups[0].name : file.name.replace(/\.[^.]+$/, ''),
    on: true,
    open: false,
    opacity: 1,
  };
  state.groups.push(group);
  const oldGroups = new Map((copy.groups || []).map((g) => [g.id, g]));

  for (const item of copy.items) {
    const { kind, ...saved } = item;
    delete saved.id;
    const old = oldGroups.get(saved.groupId);
    const layer = {
      ...saved,
      groupId: group.id,
      on: saved.on && old?.on !== false,
      opacity: saved.opacity * (old?.opacity ?? 1),
    };
    if (kind === 'trazo') {
      // Lines are stored in photo pixels and then moved by their quad, so both change.
      const own = homography(rectQuad(0, 0, width, height), saved.quad);
      layer.quad = rectQuad(0, 0, state.photoWidth, state.photoHeight).map((p) =>
        place(own(...unplace(p))),
      );
      layer.path = saved.path?.map(place);
      layer.lines = saved.lines?.map((l) => ({
        ...l,
        n: l.n.map(place),
        s: l.s?.map((segment) => segment.map(place)),
      }));
      layer.lineWidth =
        ((saved.lineWidth || 0.003) * k * Math.max(width, height)) /
        Math.max(state.photoWidth, state.photoHeight);
    } else layer.quad = saved.quad.map(place);
    addLayer(kind === 'trazo' ? { id: null, kind } : mediaById(newId(saved.mediaId)), {
      ...layer,
      mediaId: undefined,
    });
  }

  // Its points come too, so that it can be lined up with its own real object.
  const points = (copy.pts || []).map((p) => {
    const [x, y] = place([p.x, p.y]);
    return { x, y, o: p.o || null, groupId: group.id };
  });
  if (points.length) {
    if (state.freeform) state.points.push(...points);
    else group.points = points;
  }
  groupMembers(group.id).forEach(restartDrawing);
  if (state.step !== 3 && state.step !== 5) goToStep(3);
  selectGroup(group.id);
  render();
  scheduleSave();
}

/** Adds several copies, one after another. */
export async function addDrawings(files) {
  for (const file of files) await addDrawing(file);
}
