/**
 * Short messages at the top of the window.
 */
import { $ } from './dom.js';

export let toastTimer;

/** Shows a short message at the top. */
export function toast(m, ms = 5200) {
  const t = $('#toast');
  t.textContent = m;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}
