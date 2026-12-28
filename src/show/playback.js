/**
 * Time: play, pause, looping and when each layer appears.
 */
import { $ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { render } from '../ui/render.js';
import { poseAt, rampsOf, startOf } from './animation.js';

/** Seconds left after the last thing that happens, when nobody has set a length. */
const REST_SECONDS = 2;

/** Length of the show in seconds: the one chosen, or enough for everything. */
export const showLength = () =>
  state.show.len ||
  Math.max(
    10,
    ...state.layers
      .filter((layer) => layer.on)
      .map((layer) =>
        Math.ceil(
          Math.max(
            layer.b || 0,
            startOf(layer) + rampsOf(layer)[0] + REST_SECONDS,
            startOf(layer) + (layer.kind === 'video' ? layer.el?.duration || 0 : layer.dur || 0),
          ),
        ),
      )
      .filter(isFinite),
  );

/** Second of the show, going back to 0 at the end if it repeats. */
export const showTime = () =>
  state.show.loop ? runtime.playhead % showLength() : runtime.playhead;

/** Whole and still, as everything looks while setting up. */
const STILL = {
  opacity: 1,
  scale: 1,
  dx: 0,
  dy: 0,
  reveal: 1,
  wipe: 1,
  box: [0, 0, 0, 0],
};

/** How a layer looks right now, or null if it is not there. */
export const currentPose = (layer) => (state.live ? poseAt(layer, showTime()) : STILL);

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
  layer.effectTime = 0;
  layer.lastEffectTick = null;
  layer.borderStart = runtime.playhead;
}

/** Goes to a second of the show. */
export function seek(t) {
  runtime.playhead = t;
  lastShowTime = t;
  for (const layer of layersAndParts()) {
    if (layer.kind === 'video') {
      const into = Math.max(0, t - startOf(layer)),
        length = layer.el.duration;
      layer.el.currentTime = length ? into % length : 0;
    }
    restartDrawing(layer);
  }
}

/** Whether each layer was there in the previous frame, and when that was. */
const wasThere = new Map();
let lastShowTime = 0;

/** Starts videos and borders when their layer appears. Called on every frame. */
export function followShow() {
  if (!state.live) return wasThere.clear();
  const t = showTime();
  // The show has started again.
  if (t < lastShowTime - 0.05) seek(t);
  lastShowTime = t;
  for (const layer of state.layers) {
    const there = !!currentPose(layer);
    if (there && wasThere.get(layer.id) === false) {
      if (layer.kind === 'video') layer.el.currentTime = 0;
      restartDrawing(layer);
    }
    wasThere.set(layer.id, there);
  }
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#gop').oninput = (event) => (state.brightness = +event.target.value);
  $('#play').onclick = () => setPlaying(!state.playing);
  $('#start').onclick = () => {
    seek(0);
    state.blackout = false;
    setPlaying(true);
  };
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
