/**
 * Time: play, pause, looping and when each layer appears.
 */
import { $ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { drawnTogether } from './sequence.js';
import { scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

/** True when some visible layer has a start or end time. */
export const hasTiming = () => state.layers.some((layer) => layer.on && (layer.a || layer.b));

/** Length of the show loop in seconds. */
export function showLength() {
  return Math.max(
    1,
    ...state.layers
      .filter((layer) => layer.on)
      .map(
        (layer) =>
          layer.b ||
          (layer.a || 0) + (layer.kind === 'video' ? layer.el.duration || 10 : layer.dur || 10),
      ),
  );
}

/** False when something is drawn once and has to stay. */
export const showLoops = () =>
  !state.layers.some(
    (layer) => layer.on && (layer.style === 'unavez' || layer.border?.s === 'unavez'),
  );

/** Second of the show, going back to 0 at the end if it loops. */
export const showTime = () => (showLoops() ? runtime.playhead % showLength() : runtime.playhead);

/**
 * Fade factor (0..1) from the layer's start and end times. Only applies in the Show
 * step.
 */
export function timingOpacity(layer) {
  if (!state.live || !(layer.a || layer.b)) return 1;
  const t = showTime(),
    a = layer.a || 0,
    b = layer.b || 1e9;
  if (t < a || t >= b) return 0;
  return Math.min(1, a ? (t - a) / 0.4 : 1, (b - t) / 0.4);
}

/** Layers plus the parts of merged pieces. */
export const layersAndParts = () =>
  state.layers.flatMap((layer) => (layer.parts ? [layer, ...layer.parts] : [layer]));

/** Every video element in use. */
export const allVideos = () =>
  layersAndParts()
    .filter((layer) => layer.kind === 'video')
    .map((layer) => layer.el);

export let lastTick = performance.now();

/** Plays or pauses the show. */
export function setPlaying(p) {
  state.playing = p;
  allVideos().forEach((v) => (p ? v.play().catch(() => {}) : v.pause()));
  render();
}

/** Advances the playhead and returns it. */
export function advanceClock() {
  const now = performance.now();
  if (state.playing) runtime.playhead += (now - lastTick) / 1000;
  lastTick = now;
  return runtime.playhead;
}

/** Makes a self-drawing layer start again from its first line. */
export function restartDrawing(layer) {
  // Layers that take turns start again together.
  for (const one of drawnTogether(layer)) {
    one.effectTime = 0;
    one.lastEffectTick = null;
  }
  layer.borderStart = runtime.playhead;
}

/** Whether each timed layer was visible in the previous frame. */
export const wasVisible = new Map();

/** Goes to a second of the show. */
export function seek(t) {
  runtime.playhead = t;
  wasVisible.clear();
  for (const layer of layersAndParts()) {
    const since = Math.max(0, t - (layer.a || 0));
    if (layer.kind === 'video') layer.el.currentTime = since % (layer.el.duration || 1);
    if (layer.kind === 'trazo') layer.effectTime = since * (layer.speed ?? 1);
    layer.borderStart = layer.a || 0;
  }
}

/** Plays the show from its first second. */
export function startShow() {
  runtime.playhead = 0;
  wasVisible.clear();
  layersAndParts().forEach(restartDrawing);
  allVideos().forEach((v) => (v.currentTime = 0));
  state.blackout = false;
  setPlaying(true);
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#wbg').onchange = (event) => {
    event.target.blur();
    state.backLight.on = event.target.checked;
    render();
    scheduleSave();
  };
  $('#wbl').oninput = (event) => {
    state.backLight.level = +event.target.value;
    scheduleSave();
  };
  $('#gop').oninput = (event) => (state.brightness = +event.target.value);
  $('#play').onclick = () => setPlaying(!state.playing);
  $('#start').onclick = startShow;
  $('#black').onclick = () => {
    state.blackout = !state.blackout;
    render();
  };
  $('#snd').onclick = () => {
    state.sound = !state.sound;
    allVideos().forEach((v) => (v.muted = !state.sound));
    render();
  };
}
