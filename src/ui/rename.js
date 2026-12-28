/**
 * Renaming layers and groups where their name is shown, in the list and on the timeline.
 */
import { recordUndo } from '../core/history.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { layerName } from '../layers/kinds.js';
import { scheduleSave } from '../project/storage.js';
import { render } from './render.js';

const DOUBLE_CLICK_MS = 450;

/** What is being renamed, a layer or a group, and where. */
let renaming = null;
let lastClick = { target: null, at: 0 };

/**
 * True for the second of two quick clicks on the same thing. The browser cannot tell,
 * because the first click draws the row again.
 */
export function isDoubleClick(target) {
  const at = performance.now(),
    double = lastClick.target === target && at - lastClick.at < DOUBLE_CLICK_MS;
  lastClick = { target: double ? null : target, at };
  return double;
}

/** True while a name is being typed, when lists must not be drawn again. */
export const isTypingName = () => !!document.activeElement?.closest('.rn');

/** Shows a field instead of the name of a layer or a group. */
export function startRename(target, place) {
  renaming = { target, place };
  render();
  const field = document.querySelector('.rn');
  field?.focus();
  field?.select();
}

/** The field to type a new name, if this is what is being renamed here, or null. */
export function renameField(target, place) {
  if (renaming?.target !== target || renaming.place !== place) return null;
  const field = document.createElement('input'),
    isGroup = state.groups.includes(target),
    old = isGroup ? target.name : layerName(target);
  let done = false;
  const finish = (keep) => {
    if (done) return;
    done = true;
    renaming = null;
    const name = field.value.trim();
    if (keep && name !== old && (name || !isGroup)) {
      recordUndo();
      // A layer with no name shows the one of its content.
      target.name = name;
      scheduleSave();
    }
    field.blur();
    render();
  };
  field.className = 'rn';
  field.type = 'text';
  field.maxLength = 60;
  field.value = old;
  field.setAttribute('aria-label', tr('Nombre'));
  field.onclick = field.onpointerdown = (event) => event.stopPropagation();
  field.onkeydown = (event) => {
    event.stopPropagation();
    if (event.key === 'Enter' || event.key === 'Escape') finish(event.key === 'Enter');
  };
  field.onblur = () => finish(true);
  return field;
}
