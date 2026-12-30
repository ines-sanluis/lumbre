/**
 * Coming back from the wall. On macOS, the cursor belongs to the window that was clicked
 * last, so it can be hard to find on this one until it is clicked too.
 */
import { $ } from '../core/dom.js';
import { clamp } from '../math/geometry.js';
import { isProjectorOpen } from '../projector/placement.js';

/** Puts a ring around a point of this window. */
function showRing(x, y) {
  $('#ring').hidden = false;
  $('#ring').style.transform = `translate(${x}px, ${y}px)`;
}

const hideRing = () => ($('#ring').hidden = true);

/** The mouse leaves the projector window: it is expected here, with its cursor. */
export function comeBack({ screenX, screenY }) {
  showRing(
    clamp(screenX - window.screenX, 20, innerWidth - 20),
    clamp(screenY - window.screenY - (outerHeight - innerHeight), 20, innerHeight - 20),
  );
  window.focus();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  let settled;
  addEventListener('pointermove', ({ clientX, clientY }) => {
    if ($('#ring').hidden && (document.hasFocus() || !isProjectorOpen())) return;
    showRing(clientX, clientY);
    // Once it is here for a moment, it has been found.
    clearTimeout(settled);
    if (document.hasFocus()) settled = setTimeout(hideRing, 900);
  });
  addEventListener('pointerdown', hideRing);
  document.documentElement.addEventListener('pointerleave', hideRing);
}
