/**
 * Where the projector window is, and how to make it fill the projector.
 *
 * Browsers only allow full screen after a click inside the window itself, and it opens on
 * the screen where the window is. So a click while it is still on the computer must not
 * count, unless Chrome lets us choose the screen.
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

/**
 * True when the window takes the whole screen. With the green button of macOS a bar may
 * stay at the top, so the height does not have to be exact.
 */
function fillsScreen() {
  const w = runtime.projectorWindow;
  return (
    !!w.document.fullscreenElement ||
    (w.outerWidth >= w.screen.width - 2 &&
      w.innerHeight / w.innerWidth >= (w.screen.height / w.screen.width) * 0.9 &&
      w.outerHeight >= w.screen.height * 0.9)
  );
}

/**
 * What is missing: 'closed', 'drag' (it is on the computer), 'wrong' (it fills the
 * computer's screen), 'click' (it only needs a click), 'window' (left as a window on
 * purpose) or 'ready'.
 */
export function placement() {
  if (!isProjectorOpen()) return 'closed';
  const here = isOnThisScreen();
  if (fillsScreen() && !here) return 'ready';
  if (windowed) return fillsScreen() ? 'ready' : 'window';
  if (here && runtime.projectorWindow.document.fullscreenElement) return 'wrong';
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

/** Asks for the details of the screens and takes the window to the projector. */
export async function moveToProjector() {
  if (!('getScreenDetails' in window) || !window.screen.isExtended) return;
  try {
    details ??= await getScreenDetails();
  } catch (e) {
    return; // Without permission, the user drags the window.
  }
  const other = otherScreen();
  // The answer may come after the user has already moved it.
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

/** Fills the projector. Must run inside a click or a key press in its window. */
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
