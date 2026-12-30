/**
 * Ring around the mouse when it comes back from the wall. On macOS the cursor can be hard to
 * find, or not be there at all, until the first click on this window.
 */
import { $ } from '../core/dom.js';
import { isProjectorOpen } from '../projector/placement.js';

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  const ring = $('#ring');
  addEventListener('pointermove', ({ clientX, clientY }) => {
    ring.hidden = document.hasFocus() || !isProjectorOpen();
    ring.style.transform = `translate(${clientX}px, ${clientY}px)`;
  });
  const hide = () => (ring.hidden = true);
  addEventListener('focus', hide);
  document.documentElement.addEventListener('pointerleave', hide);
}
