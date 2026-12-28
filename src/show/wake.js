/**
 * Keeps the computer from sleeping while something is being projected.
 */
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { isProjectorOpen } from '../projector/placement.js';

/** Lock of each window, or true while it is being asked for. */
const locks = new Map();

async function hold(win) {
  if (locks.has(win) || win.document.visibilityState !== 'visible') return;
  locks.set(win, true);
  try {
    const lock = await win.navigator.wakeLock.request('screen');
    locks.set(win, lock);
    // The browser takes it back when the window is hidden.
    lock.addEventListener('release', () => locks.delete(win));
    keepAwake();
  } catch (e) {
    // Some browsers do not have it, or refuse it with little battery.
    locks.delete(win);
  }
}

/** Asks for the locks that are missing, or lets them go. Called after every change. */
export function keepAwake() {
  for (const win of locks.keys()) if (win.closed) locks.delete(win);
  if (state.step === 'show' || isProjectorOpen()) {
    // Either of the two windows may be covered.
    hold(window);
    if (isProjectorOpen()) hold(runtime.projectorWindow);
  } else for (const lock of locks.values()) if (lock !== true) lock.release();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  document.addEventListener('visibilitychange', keepAwake);
}
