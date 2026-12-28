/**
 * Timeline: one bar per layer or group, from the second it appears to the second it
 * leaves.
 */
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { groupMembers, isShown, selectGroup } from '../layers/groups.js';
import { layerName } from '../layers/kinds.js';
import { clamp } from '../math/geometry.js';
import { scheduleSave } from '../project/storage.js';
import { endOf, partOf, rampsOf, startOf } from '../show/animation.js';
import { seek, setPlaying, showLength, showTime } from '../show/playback.js';
import { animationName } from './animate-panel.js';
import { isDoubleClick, isTypingName, renameField, startRename } from './rename.js';
import { render } from './render.js';

const SNAP_PX = 7;
const MIN_SECONDS = 0.2;

/** Groups whose layers are shown one by one. */
const openGroups = new Set();

/** Things that are animated on their own, front to back: single layers, and groups. */
function timelineUnits() {
  const units = [],
    seen = new Set();
  for (const layer of [...state.layers].reverse()) {
    if (!layer.groupId) units.push({ layers: [layer], name: layerName(layer) });
    else if (!seen.has(layer.groupId)) {
      seen.add(layer.groupId);
      units.push({
        groupId: layer.groupId,
        layers: groupMembers(layer.groupId),
        name: state.groups.find((g) => g.id === layer.groupId).name,
      });
    }
  }
  return units;
}

/** Rows of the timeline: every unit, and the layers of the groups that are open. */
const timelineRows = () =>
  timelineUnits().flatMap((unit) =>
    openGroups.has(unit.groupId)
      ? [
          unit,
          ...[...unit.layers]
            .reverse()
            .map((layer) => ({ layers: [layer], name: layerName(layer), inGroup: true })),
        ]
      : [unit],
  );

/** True when every layer of a row does the same, so its bar can tell what. */
const isUniform = ({ layers }) =>
  layers.every(
    (layer) =>
      startOf(layer) === startOf(layers[0]) &&
      endOf(layer) === endOf(layers[0]) &&
      ['in', 'loop', 'out'].every((part) => {
        const [a, b] = [partOf(layer, part), partOf(layers[0], part)];
        return a.k === b.k && a.d === b.d;
      }),
  );

const unitStart = ({ layers }) => Math.min(...layers.map(startOf));
const unitEnd = ({ layers }) => Math.max(...layers.map(endOf));

const isSelected = ({ groupId, layers }) =>
  groupId
    ? state.selectedGroup === groupId ||
      (!openGroups.has(groupId) && layers.includes(state.layers[state.selectedLayer]))
    : layers[0] === state.layers[state.selectedLayer];

export const seconds = (t) => `${+t.toFixed(1)} s`;
const clock = (t) =>
  `${Math.floor(t / 60)}:${Math.floor(t % 60)
    .toString()
    .padStart(2, '0')}.${Math.floor((t * 10) % 10)}`;

/** What is being dragged, or null. */
let drag = null;

/** Seconds that the timeline covers. It does not change in the middle of a drag. */
const visibleLength = () => drag?.length ?? showLength();

/** What changes its name with a row: the group, or its only layer. */
const renameTarget = ({ groupId, layers }) =>
  groupId ? state.groups.find((g) => g.id === groupId) : layers[0];

/** Space between the marks of the ruler, so that they are never too close. */
function rulerStep(length, width) {
  const least = (length * 46) / Math.max(200, width);
  return [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s >= least) ?? 600;
}

function drawRuler(length) {
  const ruler = $('#tlruler'),
    step = rulerStep(length, ruler.clientWidth);
  let html = '';
  for (let t = 0; t <= length + 1e-6; t += step)
    html += `<i style="left:${(t / length) * 100}%">${t >= 60 ? clock(t).slice(0, -2) : +t.toFixed(1)}</i>`;
  ruler.innerHTML = html;
}

/** One row: the name, and the bar with its entrance and its exit. */
function buildRow(unit, index, length) {
  const row = document.createElement('div'),
    label = document.createElement('button'),
    track = document.createElement('div'),
    bar = document.createElement('div'),
    text = document.createElement('span'),
    a = unitStart(unit),
    b = Math.min(unitEnd(unit), length),
    span = Math.max(b - a, 0.001),
    [first] = unit.layers,
    uniform = isUniform(unit),
    [enter, leave] = uniform ? rampsOf(first) : [0, 0],
    open = unitEnd(unit) === Infinity;
  row.className = 'tlrow' + (isSelected(unit) ? ' sel' : '');
  if (!unit.layers.some(isShown)) row.classList.add('off');
  if (unit.inGroup) row.classList.add('inner');
  if (unit.groupId) {
    const open = openGroups.has(unit.groupId),
      toggle = document.createElement('button');
    toggle.className = 'tgl';
    toggle.textContent = open ? '▾' : '▸';
    toggle.dataset.g = unit.groupId;
    toggle.title = tr('Ver las capas del grupo');
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-expanded', open);
    row.append(toggle);
  }
  label.textContent = unit.name;
  label.title = unit.name;
  label.dataset.u = index;
  track.className = 'trk';
  bar.className = 'bar' + (open ? ' open' : '') + (first.kind === 'trazo' ? ' line' : '');
  bar.style.left = (a / length) * 100 + '%';
  bar.style.width = (span / length) * 100 + '%';
  bar.dataset.u = index;
  bar.dataset.h = 'move';
  text.textContent =
    drag?.unit === index && drag.handle !== 'scrub'
      ? `${seconds(a)} – ${open ? tr('fin') : seconds(unitEnd(unit))}`
      : !uniform
        ? tr('Cada capa a su tiempo')
        : ['in', 'loop', 'out']
            .filter((part) => part !== 'out' || !open)
            .map((part) => [part, partOf(first, part).k])
            .filter(([, kind]) => kind !== 'none')
            .map(([part, kind]) => animationName(part, kind))
            .join(' · ');
  const add = (className, handle, style, title) => {
    const el = document.createElement('b');
    el.className = className;
    el.dataset.u = index;
    el.dataset.h = handle;
    el.title = title;
    Object.assign(el.style, style);
    bar.append(el);
  };
  if (enter)
    add('ramp in', 'enter', { width: (enter / span) * 100 + '%' }, tr('Lo que tarda en entrar'));
  if (leave)
    add('ramp out', 'leave', { width: (leave / span) * 100 + '%' }, tr('Lo que tarda en salir'));
  bar.append(text);
  add('edge l', 'start', {}, tr('Cuándo aparece'));
  add('edge r', 'end', {}, tr('Cuándo se va'));
  track.append(bar);
  row.append(renameField(renameTarget(unit), 'timeline') || label, track);
  return row;
}

/** Renders the timeline. */
export function renderTimeline() {
  $('#tl').hidden = state.step !== 'animate';
  if (state.step !== 'animate') return;
  if (isTypingName()) return;
  const length = visibleLength();
  showPlayButton();
  $('#tlloop').checked = state.show.loop;
  if (document.activeElement !== $('#tllen')) $('#tllen').value = +length.toFixed(1);
  const rows = $('#tlrows');
  rows.textContent = '';
  timelineRows().forEach((unit, i) => rows.append(buildRow(unit, i, length)));
  $('#tlempty').hidden = !!state.layers.length;
  drawRuler(length);
  movePlayhead();
}

/** The button plays unless something is playing and has not reached the end. */
function showPlayButton() {
  const pause = state.playing && (state.show.loop || runtime.playhead < showLength()),
    button = $('#tlplay');
  if (button.classList.toggle('playing', pause) !== (button.dataset.pause === 'true')) {
    button.dataset.pause = pause;
    button.setAttribute('aria-label', pause ? tr('Pausar') : tr('Reproducir'));
  }
}

/** Places the line of the current second. Called on every frame. */
export function movePlayhead() {
  if (state.step !== 'animate') return;
  const t = Math.min(showTime(), visibleLength());
  showPlayButton();
  $('#tltime').textContent = clock(t);
  $('#tlhead').style.setProperty('--t', t / visibleLength());
}

/** Seconds under the pointer. */
function timeAt(event) {
  const box = $('#tlruler').getBoundingClientRect();
  return ((event.clientX - box.left) / box.width) * visibleLength();
}

/** Closest mark worth stopping at, or the time rounded to tenths. */
function snap(t, others) {
  const near = (SNAP_PX / $('#tlruler').clientWidth) * visibleLength();
  let best = null;
  for (const mark of others)
    if (Math.abs(mark - t) < near && (best == null || Math.abs(mark - t) < Math.abs(best - t)))
      best = mark;
  return best ?? Math.round(t * 10) / 10;
}

function startDrag(event) {
  const { u, h, g } = event.target.dataset;
  if (event.button) return;
  if (g) {
    openGroups.has(+g) ? openGroups.delete(+g) : openGroups.add(+g);
    return render();
  }
  if (u == null) {
    if (!event.target.closest('#tlruler,.trk')) return;
    // On the ruler or on an empty track, it looks for a moment of the show.
    drag = { handle: 'scrub', length: showLength(), wasPlaying: state.playing };
    setPlaying(false);
    seek(clamp(timeAt(event), 0, drag.length));
  } else {
    const units = timelineRows(),
      unit = units[u];
    if (unit.groupId) selectGroup(unit.groupId);
    else {
      state.selectedGroup = null;
      state.selectedLayer = state.layers.indexOf(unit.layers[0]);
    }
    runtime.multiSelection = new Set();
    if (!h) {
      // The field is opened on release, so that the click does not take the focus from it.
      if (isDoubleClick(renameTarget(unit)))
        addEventListener('pointerup', () => startRename(renameTarget(unit), 'timeline'), {
          once: true,
        });
      return render();
    }
    drag = {
      handle: h,
      unit: +u,
      from: timeAt(event),
      length: showLength(),
      a: unitStart(unit),
      b: unitEnd(unit),
      ramps: rampsOf(unit.layers[0]),
      before: unit.layers.map((layer) => ({ layer, a: startOf(layer), b: endOf(layer) })),
      marks: [
        0,
        showLength(),
        Math.min(showTime(), showLength()),
        ...units
          .filter((other) => other !== unit)
          .flatMap((other) => [unitStart(other), unitEnd(other)])
          .filter(isFinite),
      ],
    };
  }
  $('#tlbody').setPointerCapture(event.pointerId);
  event.preventDefault();
  render();
}

const setStart = (layer, a) => (layer.a = a > 0.001 ? +a.toFixed(2) : undefined);
const setEnd = (layer, b) => (layer.b = isFinite(b) ? +b.toFixed(2) : undefined);

function moveDrag(event) {
  if (!drag) return;
  const now = timeAt(event);
  if (drag.handle === 'scrub') return seek(clamp(now, 0, drag.length));
  const { a, b, before, marks, length, handle } = drag,
    delta = now - drag.from;
  if (!drag.recorded) {
    // A click that does not move anything is not a step to undo.
    if (Math.abs(delta) * ($('#tlruler').clientWidth / length) < 3) return;
    recordUndo();
    drag.recorded = true;
  }
  if (handle === 'move') {
    let shift = snap(a + delta, marks) - a;
    // The end can also be the one that meets a mark.
    if (isFinite(b)) {
      const byEnd = snap(b + delta, marks) - b;
      if (marks.includes(b + byEnd) && !marks.includes(a + shift)) shift = byEnd;
    }
    shift = clamp(shift, -a, length - MIN_SECONDS - a);
    for (const old of before) {
      setStart(old.layer, old.a + shift);
      setEnd(old.layer, old.b + shift);
    }
  } else if (handle === 'start') {
    const to = clamp(snap(a + delta, marks), 0, Math.min(b, length) - MIN_SECONDS);
    for (const old of before) if (old.a === a || old.a < to) setStart(old.layer, to);
  } else if (handle === 'end') {
    const to = Math.max(a + MIN_SECONDS, snap(Math.min(b, length) + delta, marks));
    // Taken to the end, it stays until the end.
    for (const old of before)
      if (old.b === b || old.b > to) setEnd(old.layer, to >= length - 0.001 ? Infinity : to);
  } else {
    const part = handle === 'enter' ? 'in' : 'out',
      old = drag.ramps[part === 'in' ? 0 : 1],
      room = Math.min(b, length) - a,
      d = clamp(Math.round((old + (part === 'in' ? delta : -delta)) * 10) / 10, 0.1, room);
    for (const { layer } of before)
      layer.anim = { ...layer.anim, [part]: { ...partOf(layer, part), d } };
  }
  render();
}

function endDrag() {
  if (!drag) return;
  const { handle, wasPlaying, recorded } = drag;
  drag = null;
  if (handle === 'scrub') return setPlaying(wasPlaying);
  if (recorded) scheduleSave();
  render();
}

/**
 * Starts each thing when the one before has finished coming in, or all of them at once. With
 * a group selected, it arranges the layers inside it, and leaves the rest alone.
 */
export function arrange(oneByOne) {
  if (!state.layers.length) return;
  recordUndo();
  const inside = state.selectedGroup && groupMembers(state.selectedGroup);
  let at = inside ? unitStart({ layers: inside }) : 0;
  const from = at;
  if (inside && oneByOne) openGroups.add(state.selectedGroup);
  // Back to front, which is the order in which they were added.
  for (const unit of inside
    ? inside.map((layer) => ({ layers: [layer] }))
    : timelineUnits().reverse()) {
    const shift = at - unitStart(unit);
    for (const layer of unit.layers) {
      const [a, b] = [startOf(layer) + shift, endOf(layer) + shift];
      setStart(layer, a);
      setEnd(layer, b);
    }
    if (oneByOne) at += Math.max(1, ...unit.layers.map((layer) => rampsOf(layer)[0]));
  }
  state.show.len = null;
  seek(from);
  setPlaying(true);
  scheduleSave();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  const body = $('#tlbody');
  body.addEventListener('pointerdown', startDrag);
  body.addEventListener('pointermove', moveDrag);
  body.addEventListener('pointerup', endDrag);
  body.addEventListener('pointercancel', endDrag);
  $('#tlplay').onclick = () => {
    // At the end, there is nothing left to pause: it plays again.
    const ended = !state.show.loop && runtime.playhead >= showLength();
    if (ended) seek(0);
    setPlaying(ended || !state.playing);
  };
  $('#tlstart').onclick = () => {
    seek(0);
    setPlaying(true);
  };
  $('#tlloop').onchange = (event) => {
    event.target.blur();
    recordUndo();
    // Stay at the same moment, instead of jumping.
    runtime.playhead = Math.min(showTime(), showLength());
    state.show.loop = event.target.checked;
    render();
    scheduleSave();
  };
  $('#tllen').onchange = (event) => {
    recordUndo();
    const value = +event.target.value;
    state.show.len = value >= 1 ? Math.min(3600, value) : null;
    event.target.blur();
    render();
    scheduleSave();
  };
  new ResizeObserver(() => state.step === 'animate' && drawRuler(visibleLength())).observe(
    $('#tlruler'),
  );
}
