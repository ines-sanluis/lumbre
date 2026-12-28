/**
 * Timeline of the show: when each layer appears and leaves. It is only there when some
 * layer has a time of its own.
 */
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { layerName } from '../layers/kinds.js';
import { clamp } from '../math/geometry.js';
import { scheduleSave } from '../project/storage.js';
import { hasTiming, seek, showLength, showTime } from '../show/playback.js';
import { render } from './render.js';

const MIN_SECONDS = 0.5;

/** What is being dragged, or null. */
let drag = null;

const isVisible = () => state.step === 'show' && (hasTiming() || !!drag);

/** Seconds that it covers, with some room to make things last longer. */
const visibleLength = () => drag?.length ?? Math.max(10, Math.ceil(showLength() * 1.1));

function drawRuler(length) {
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => length / s <= 12) ?? 600;
  let html = '';
  for (let t = 0; t <= length; t += step) html += `<i style="left:${(t / length) * 100}%">${t}</i>`;
  $('#tlruler').innerHTML = html;
}

/** Renders the timeline. */
export function renderTimeline() {
  const visible = isVisible();
  $('#tl').hidden = !visible;
  document.body.classList.toggle('timed', visible);
  if (!visible) return;
  const length = visibleLength(),
    rows = $('#tlrows');
  rows.textContent = '';
  for (const layer of [...state.layers].reverse()) {
    if (!layer.on) continue;
    const row = document.createElement('div'),
      name = document.createElement('span'),
      track = document.createElement('div'),
      bar = document.createElement('div'),
      a = layer.a || 0,
      b = Math.min(layer.b || length, length);
    row.className = 'tlrow';
    track.className = 'trk';
    bar.className = 'bar' + (layer.b ? '' : ' open');
    name.textContent = name.title = layerName(layer);
    bar.style.left = (a / length) * 100 + '%';
    bar.style.width = (Math.max(0, b - a) / length) * 100 + '%';
    bar.dataset.id = layer.id;
    bar.dataset.h = 'move';
    bar.textContent = layer.b
      ? tr('{a} a {b} s', { a, b: layer.b })
      : a
        ? tr('desde {a} s', { a })
        : tr('siempre');
    for (const [handle, title] of [
      ['a', tr('Cuándo aparece')],
      ['b', tr('Cuándo se va')],
    ]) {
      const edge = document.createElement('b');
      edge.className = 'edge ' + handle;
      edge.dataset.id = layer.id;
      edge.dataset.h = handle;
      edge.title = title;
      bar.append(edge);
    }
    track.append(bar);
    row.append(name, track);
    rows.append(row);
  }
  drawRuler(length);
  movePlayhead();
}

/** Places the line of the current second. Called on every frame. */
export function movePlayhead() {
  if (!$('#tl').hidden)
    $('#tlhead').style.setProperty('--t', Math.min(1, showTime() / visibleLength()));
}

/** Seconds under the mouse. */
function timeAt(event) {
  const box = $('#tlruler').getBoundingClientRect();
  return clamp((event.clientX - box.left) / box.width, 0, 1) * visibleLength();
}

const toHalves = (t) => Math.round(t * 2) / 2;

function startDrag(event) {
  if (event.button) return;
  const { id, h } = event.target.dataset,
    layer = state.layers.find((one) => String(one.id) === id),
    length = visibleLength();
  if (layer) drag = { layer, handle: h, from: timeAt(event), a: layer.a || 0, b: layer.b, length };
  else if (event.target.closest('#tlruler,.trk')) {
    drag = { length };
    seek(timeAt(event));
  } else return;
  $('#tl').setPointerCapture(event.pointerId);
  event.preventDefault();
}

function moveDrag(event) {
  if (!drag) return;
  const { layer, handle, from, a, b, length } = drag;
  if (!layer) return seek(timeAt(event));
  const by = toHalves(timeAt(event) - from);
  if (!drag.recorded) {
    if (!by) return;
    recordUndo();
    drag.recorded = true;
  }
  let start = a,
    end = b || length;
  if (handle === 'move') {
    start = clamp(a + by, 0, length - MIN_SECONDS);
    if (b) end = b + start - a;
  } else if (handle === 'a') start = clamp(a + by, 0, end - MIN_SECONDS);
  else end = Math.max(a + MIN_SECONDS, end + by);
  layer.a = start || undefined;
  // Taken to the end, it stays.
  layer.b = (b || handle === 'b') && end < length ? end : undefined;
  render();
}

function endDrag() {
  if (!drag) return;
  if (drag.recorded) scheduleSave();
  drag = null;
  runtime.multiSelection = new Set();
  render();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  const timeline = $('#tl');
  timeline.addEventListener('pointerdown', startDrag);
  timeline.addEventListener('pointermove', moveDrag);
  timeline.addEventListener('pointerup', endDrag);
  timeline.addEventListener('pointercancel', endDrag);
}
