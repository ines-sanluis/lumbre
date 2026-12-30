/**
 * Where the projector window is, and how to make it fill the projector.
 *
 * Full screen opens on the screen where the window is. So a click while it is still on the
 * computer must not count, unless Chrome lets us choose the screen. Browsers only allow it
 * after a click inside the window itself, but Chrome lets Lumbre lend it one of its own.
 */
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';

/** Details of every screen, if the user has allowed it. */
let details = null;

/** The user chose to work without filling a screen. */
let windowed = false;

export const setWindowed = (value) => (windowed = value);

export const isProjectorOpen = () => !!runtime.projectorWindow && !runtime.projectorWindow.closed;

/** True while the projector window is on the same screen as Lumbre, having another one. */
function isOnThisScreen() {
  const a = window.screen,
    b = runtime.projectorWindow.screen;
  return (
    a.isExtended === true &&
    a.availLeft === b.availLeft &&
    a.availTop === b.availTop &&
    a.width === b.width &&
    a.height === b.height
  );
}

const isFullscreen = () => !!runtime.projectorWindow.document.fullscreenElement;

/** True when the window takes the whole screen, even if it has a bar at the top. */
function fillsScreen() {
  const w = runtime.projectorWindow;
  return (
    isFullscreen() ||
    (w.outerWidth >= w.screen.width - 2 &&
      w.innerHeight / w.innerWidth >= (w.screen.height / w.screen.width) * 0.9 &&
      w.outerHeight >= w.screen.height * 0.9)
  );
}

/**
 * True when something of the browser or the system still takes part of the screen, as the
 * green button of macOS does.
 */
export const hasBar = () =>
  runtime.projectorWindow.innerHeight < runtime.projectorWindow.screen.height - 4;

/**
 * What is missing: 'closed', 'drag' (it is on the computer), 'wrong' (it fills the
 * computer's screen), 'click' (only full screen is missing), 'bar' (it fills the projector
 * but for a bar at the top), 'window' (left as a window on purpose) or 'ready'.
 */
export function placement() {
  if (!isProjectorOpen()) return 'closed';
  const here = isOnThisScreen();
  if (windowed) return fillsScreen() ? 'ready' : 'window';
  if (!here && fillsScreen()) return isFullscreen() || !hasBar() ? 'ready' : 'bar';
  if (here && isFullscreen()) return 'wrong';
  return here && !otherScreen() ? 'drag' : 'click';
}

export const isProjectorReady = () => placement() === 'ready';

/** The screen that is not this one, if known. */
const otherScreen = () => details?.screens.find((screen) => screen !== details.currentScreen);

/** Position for a new window: on the projector if known, or out of the way. */
export function windowFeatures() {
  const other = otherScreen();
  return other
    ? `popup,left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight}`
    : `popup,left=${window.screenX + 260},top=${window.screenY + 240},width=960,height=540`;
}

/** The user or the browser does not let Lumbre know about the screens. */
let refused = false;

/** True if Lumbre could still place the window by itself, after asking. */
export const canAskForScreens = () =>
  !details && !refused && 'getScreenDetails' in window && window.screen.isExtended;

/**
 * Asks to know about the screens. The browser only shows the question right after a click,
 * and opening a window uses that click up, so this has to come first.
 */
export async function askForScreens() {
  if (!canAskForScreens()) return;
  try {
    details = await getScreenDetails();
  } catch (e) {
    refused = true; // The user drags the window.
  }
}

/** Takes the window to the projector, if it is known where it is. */
export function moveToProjector() {
  const other = otherScreen();
  if (!other || !isProjectorOpen() || fillsScreen() || !isOnThisScreen()) return;
  runtime.projectorWindow.moveTo(other.availLeft, other.availTop);
  runtime.projectorWindow.resizeTo(other.availWidth, other.availHeight);
}

/** Learns about the screens beforehand if it was allowed in an earlier visit. */
export async function rememberScreens() {
  try {
    const { state: answer } = await navigator.permissions.query({ name: 'window-management' });
    if (answer === 'granted') details = await getScreenDetails();
  } catch (e) {
    // Not available in this browser.
  }
}

/** True when the window can go full screen on the projector, from wherever it is. */
export const canFill = () => isProjectorOpen() && (!isOnThisScreen() || !!otherScreen());

/** Fills the projector. Its window needs a click or a key press, or to be lent one. */
export async function enterFullscreen() {
  const page = runtime.projectorWindow.document.documentElement,
    other = isOnThisScreen() ? otherScreen() : null;
  if (other)
    try {
      return await page.requestFullscreen({ screen: other });
    } catch (e) {
      // It could not be sent there: at least fill the screen where it is.
    }
  await page.requestFullscreen();
}

/** Part of the window taken by the canvas, which is never stretched. */
export function canvasRect(win = runtime.projectorWindow) {
  const { innerWidth: W, innerHeight: H } = win,
    aspect = state.canvasWidth / state.canvasHeight,
    // Tiny differences come from rounding and would only leave a thin black edge.
    exact = Math.abs(W / H / aspect - 1) < 0.006,
    w = exact ? W : Math.min(W, H * aspect),
    h = exact ? H : Math.min(H, W / aspect);
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

/**
 * Where an event of the projector window is on the canvas, from 0 to 1. With the view of
 * the computer turned, the hand has to go where the eyes see it go: moving up always moves
 * up in that view.
 */
export function wallPosition(event) {
  const { x, y, w, h } = canvasRect(event.view);
  let at = [(event.clientX - x) / w, (event.clientY - y) / h];
  for (let i = 0; i < state.viewTurn; i++) at = [at[1], 1 - at[0]];
  return at;
}

/** Element under the cross, which is not under the system cursor if the view is turned. */
export function pressedElement(event) {
  if (!event.view || event.view === window || !state.viewTurn) return event.target;
  const { x, y, w, h } = canvasRect(event.view),
    [u, v] = wallPosition(event);
  return event.view.document.elementFromPoint(x + u * w, y + v * h) ?? event.target;
}
