/**
 * Editing several layers at once.
 */
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { language, tr } from '../i18n/index.js';
import { allContent } from './content.js';
import { selectedLayers } from './groups.js';
import { EFFECT_KINDS } from './kinds.js';
import { mediaById, mediaName } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

/** True when edits should apply to several layers. */
export const isBulkSelection = () => selectedLayers().length > 1 || !!state.selectedGroup;

/**
 * Applies a change to every selected layer. `continuous` groups a slider drag in one
 * undo step.
 */
export function editSelected(fn, cont) {
  const selected = selectedLayers().filter((layer) => !layer.lock);
  if (!selected.length) return;
  if (!cont || !runtime.bulkUndoRecorded) recordUndo();
  runtime.bulkUndoRecorded = !!cont;
  selected.forEach(fn);
  if (!cont) render();
  scheduleSave();
}

/** Fills a content drop-down with the library. */
export function fillContentSelect(sel, mixed) {
  const k =
    language +
    mixed +
    allContent()
      .map((media) => media.id + mediaName(media))
      .join();
  if (sel.dataset.k === k) return;
  sel.dataset.k = k;
  sel.textContent = '';
  const op = (p, v, t) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = t;
    p.append(o);
    return o;
  };
  if (mixed) op(sel, '?', tr('Varios')).hidden = true;
  op(sel, '', tr('Vacía'));
  for (const [t, l] of [
    [tr('Lo mío'), state.media],
    [tr('Efectos'), EFFECT_KINDS.map((q) => mediaById('fx:' + q))],
  ])
    if (l.length) {
      const g = document.createElement('optgroup');
      g.label = t;
      l.forEach((m) => op(g, m.id, mediaName(m)));
      sel.append(g);
    }
}

/** Library item for a drop-down value. */
export const contentFromValue = (v) =>
  v === '' ? mediaById(null) : allContent().find((media) => String(media.id) === v);
