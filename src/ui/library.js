/**
 * Library strip at the bottom.
 */
import { $, $$ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { DEFAULT_EFFECT_COLOR, drawEffect } from '../effects/effects.js';
import { language, tr } from '../i18n/index.js';
import { editSelected, isBulkSelection } from '../layers/bulk.js';
import { placeContent, replaceContent, useContent } from '../layers/content.js';
import { selectedLayers } from '../layers/groups.js';
import { EFFECT_KINDS, layerName } from '../layers/kinds.js';
import { mediaById, mediaName } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { renderOverlay } from '../stage/overlay.js';
import { render } from './render.js';

/** Renders the library cards. */
export function renderLibrary() {
  const layer = state.layers[state.selectedLayer],
    can = layer && layer.kind !== 'trazo' && !layer.lock,
    sw = can && (layer.kind === 'vacia' || state.clickReplaces[state.live ? 'live' : 'edit']);
  $('#trh').textContent =
    state.libraryTab === 1 && !state.media.length
      ? tr('Aún no hay vídeos ni imágenes tuyos. Añádelos o arrástralos aquí.')
      : sw
        ? tr(layer.kind === 'vacia' ? 'Clic: rellenar «{n}»' : 'Clic: cambiar «{n}»', {
            n: layerName(layer),
          })
        : tr('Clic: añadir. O arrástralo a una zona.');
  $$('[data-tab]').forEach((b) => b.classList.toggle('on', +b.dataset.tab === state.libraryTab));
  const all = [
      ...(state.libraryTab < 2 ? state.media : []),
      ...(state.libraryTab !== 1 ? EFFECT_KINDS.map((k) => mediaById('fx:' + k)) : []),
    ],
    key = state.libraryTab + all.map((m) => m.id + (m.th ? 't' : '')).join() + language,
    box = $('#cards');
  if (key !== runtime.libraryKey) {
    runtime.libraryKey = key;
    const sl = box.scrollLeft;
    box.textContent = '';
    for (const m of all) {
      const row = document.createElement('div'),
        button = document.createElement('button'),
        n = document.createElement('b');
      row.className = 'cd';
      row.dataset.id = m.id;
      if (String(m.id).startsWith('fx:')) button.dataset.fx = m.kind;
      button.draggable = true;
      n.textContent = button.title = mediaName(m);
      const isOwn = !String(m.id).startsWith('fx:');
      let v;
      if (m.kind === 'video') {
        v = m.el;
        row.onmouseenter = () => v.play().catch(() => {});
        row.onmouseleave = () => v.pause();
      } else if (m.kind === 'image') {
        v = new Image();
        v.src = m.url;
        v.alt = '';
      } else {
        v = document.createElement('canvas');
        v.width = 252;
        v.height = 132;
        const ctx = v.getContext('2d');
        ctx.fillRect(0, 0, 252, 132);
        let src = m.th;
        if (!src && m.kind !== 'gen' && m.kind !== 'mix') {
          const q = {
            kind: m.kind,
            text: 'Abc',
            color: DEFAULT_EFFECT_COLOR[m.kind] || '#ffc845',
            fit: 'cover',
            el: Object.assign(document.createElement('canvas'), {
              width: 420,
              height: 220,
            }),
          };
          const pt = (T) => {
            drawEffect(q, T);
            ctx.drawImage(q.el, 0, 0, 252, 132);
          };
          pt(4.3);
          let hv = 0;
          row.onmouseenter = () => {
            const now = performance.now(),
              me = ++hv;
            const go = () => {
              if (me !== hv || !row.isConnected) return;
              pt(4.3 + (performance.now() - now) / 1000);
              requestAnimationFrame(go);
            };
            go();
          };
          row.onmouseleave = () => hv++;
        }
        if (src) {
          const k = Math.min(252 / src.width, 132 / src.height);
          ctx.drawImage(
            src,
            126 - (src.width * k) / 2,
            66 - (src.height * k) / 2,
            src.width * k,
            src.height * k,
          );
        }
      }
      button.append(v);
      if (!isOwn) button.append(n);
      button.onclick = () => useContent(m);
      button.ondragstart = (event) => {
        runtime.draggedMedia = m;
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData('text/plain', mediaName(m));
      };
      button.ondragend = () => {
        runtime.draggedMedia = runtime.dropTarget = null;
        renderOverlay();
      };
      row.append(button);
      if (isOwn) {
        const name = document.createElement('input');
        name.className = 'cn';
        name.maxLength = 60;
        name.value = mediaName(m);
        name.title = tr('Haz clic para cambiar el nombre');
        name.setAttribute('aria-label', tr('Nombre') + ': ' + mediaName(m));
        name.onkeydown = (event) => {
          if (event.key === 'Escape') name.value = mediaName(m);
          if (event.key === 'Enter' || event.key === 'Escape') name.blur();
          event.stopPropagation();
        };
        name.onfocus = () => name.select();
        name.onchange = () => {
          m.name = name.value.trim() || m.name;
          // Layers without a name of their own show this one.
          runtime.libraryKey = null;
          render();
          scheduleSave();
        };
        row.append(name);
      }
      {
        const w = document.createElement('button');
        w.className = 'sw';
        w.dataset.sw = 1;
        w.onclick = () =>
          isBulkSelection()
            ? editSelected((i) => placeContent(i, m))
            : replaceContent(state.layers[state.selectedLayer], m);
        row.append(w);
      }
      if (m.blob || m.code || m.parts) {
        const x = document.createElement('button');
        x.className = 'rm';
        x.textContent = '×';
        x.title = tr('Quitar de la biblioteca');
        x.setAttribute('aria-label', tr('Quitar de la biblioteca') + ': ' + mediaName(m));
        x.onclick = () => {
          const u = state.layers.find((i) => i.mediaId === m.id),
            z = state.media.find(
              (media) => media.parts && media.parts.some((p) => p.mediaId === m.id),
            );
          if (u || z)
            return toast(
              tr('Lo está usando «{n}». Cámbialo o bórralo antes.', {
                n: u ? layerName(u) : mediaName(z),
              }),
            );
          state.media = state.media.filter((media) => media !== m);
          render();
          scheduleSave();
        };
        row.append(x);
      }
      box.append(row);
    }
    box.scrollLeft = sl;
  }
  $$('#cards .sw').forEach((w) => {
    const bk = isBulkSelection() && !state.live;
    w.hidden = !bk && (!can || sw);
    if (bk)
      w.textContent = tr('Poner en {n} capas', {
        n: selectedLayers().length,
      });
    else if (can)
      w.textContent = tr('Poner en «{n}»', {
        n: layerName(layer),
      });
    w.title = w.textContent;
  });
  $$('#cards .cd').forEach((d) =>
    d.classList.toggle('now', !!layer && String(layer.mediaId) === d.dataset.id),
  );
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $$('[data-tab]').forEach(
    (b) =>
      (b.onclick = () => {
        state.libraryTab = +b.dataset.tab;
        render();
      }),
  );
}
