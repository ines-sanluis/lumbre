/**
 * Interface language. The HTML and the code are written in Spanish, and English comes
 * from en.js.
 */
import { $$ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { EN } from './en.js';
import { introHtml } from '../projector/window.js';
import { render } from '../ui/render.js';

export let language = 'es';

/** Strings requested in English that have no translation. Handy in tests. */
export const missingTranslations = new Set();

/**
 * Translates a UI string. The Spanish text is the key; {placeholders} are filled from
 * `values`.
 */
export function tr(k, o) {
  let v = k;
  if (language === 'en') {
    v = EN[k];
    if (v == null) {
      missingTranslations.add(k);
      v = k;
    }
  }
  return o ? v.replace(/\{(\w+)\}/g, (m, n) => o[n]) : v;
}

/** Static nodes and attributes found in the HTML at start-up, with their original text. */
export const translatable = [];

/** Switches the interface language and re-renders everything. */
export function setLanguage(l) {
  language = l;
  runtime.libraryKey = '';
  try {
    localStorage.setItem('lumbre-lang', l);
  } catch (e) {}
  document.documentElement.lang = l;
  for (const [n, k, p] of translatable)
    n.nodeType === 3 ? (n.data = p.replace('\u0001', () => tr(k))) : n.setAttribute(p, tr(k));
  $$('#lang button').forEach((b) => {
    b.classList.toggle('on', b.dataset.l === l);
    b.setAttribute('aria-pressed', b.dataset.l === l);
  });
  $$('button.ic[aria-label],#zm button').forEach((b) => (b.title = b.getAttribute('aria-label')));
  const i =
    runtime.projectorWindow &&
    !runtime.projectorWindow.closed &&
    runtime.projectorWindow.document.getElementById('i');
  if (i) i.innerHTML = introHtml();
  render();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  try {
    language =
      localStorage.getItem('lumbre-lang') ||
      ((navigator.language || 'es').startsWith('es') ? 'es' : 'en');
  } catch (e) {}
  {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const k = n.data.replace(/\s+/g, ' ').trim();
      if (/\p{L}{2}/u.test(k) && !n.parentElement.closest('script,style,#lang,h1'))
        translatable.push([n, k, n.data.replace(/\s+/g, ' ').replace(k, '\u0001')]);
    }
    $$('[placeholder],[aria-label],[title]').forEach((event) =>
      ['placeholder', 'aria-label', 'title'].forEach((a) => {
        const k = event.getAttribute(a);
        if (k && /\p{L}{2}/u.test(k) && event.id !== 'lang') translatable.push([event, k, a]);
      }),
    );
  }
  $$('#lang button').forEach((b) => (b.onclick = () => setLanguage(b.dataset.l)));
}
