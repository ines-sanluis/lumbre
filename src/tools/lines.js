/**
 * Lines tool: nodes that are joined automatically.
 */
import { $, loupeCanvas } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { resetGrooves } from '../lines/groove.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { addLayer } from '../layers/content.js';
import { lineSegments } from '../lines/geometry.js';
import { distance, rectQuad } from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { scheduleSave } from '../project/storage.js';
import { renderOverlay } from '../stage/overlay.js';
import { eventToCanvas, screenToStage, view } from '../stage/view.js';
import { finishBrush } from './brush.js';
import { render } from '../ui/render.js';

/** Starts the Lines tool, or edits an existing line layer. */
export function startLines(edit) {
  if (state.brush) finishBrush(state.brush.s.length > 0);
  state.areaPoints = state.freehandPath = null;
  state.drawingZone = false;
  if (!state.guide) resetGrooves();
  const f = edit && homography(rectQuad(0, 0, state.canvasWidth, state.canvasHeight), edit.quad);
  state.lineTool = {
    L: edit
      ? edit.lines.map((l) => ({
          n: l.n.map((p) => f(p[0], p[1]).slice(0, 2)),
          c: l.c,
        }))
      : [
          {
            n: [],
            c: false,
          },
        ],
    join: edit ? edit.join || 'curva' : $('#ndj').value,
    edit,
    a: null,
    h: [],
  };
  if (edit) {
    edit.wasVisible = edit.on;
    edit.on = false;
    state.lineTool.L.push({
      n: [],
      c: false,
    });
  }
  $('#ndj').value = state.lineTool.join;
  render();
}

/** Undo step inside the Lines tool. */
export const recordLineUndo = () => {
  state.lineTool.h.push(JSON.stringify(state.lineTool.L));
  if (state.lineTool.h.length > 200) state.lineTool.h.shift();
};

/** Line being drawn. */
export const currentLine = () => state.lineTool.L[state.lineTool.L.length - 1];

/** Leaves the current line open and starts another one. */
export const startNewLine = () => {
  if (currentLine().n.length) {
    if (currentLine().n.length < 2) return;
    recordLineUndo();
    state.lineTool.L.push({
      n: [],
      c: false,
    });
    state.lineTool.a = null;
  }
  renderOverlay();
};

/**
 * Finishes the tool: true keeps the lines, false discards them, 'quiet' keeps them if
 * there are any.
 */
export function finishLines(ok) {
  const tool = state.lineTool;
  if (!tool) return;
  const Q = tool.L.filter((l) => l.n.length > 1);
  if (ok && !Q.length) {
    if (ok !== 'quiet') return toast(tr('Marca al menos dos puntos.'));
    ok = false;
  }
  if (ok) {
    const ln = Q.map((l) => ({
      n: l.n.map((p) => p.map((v) => +v.toFixed(1))),
      c: l.c,
    }));
    if (tool.join === 'surco')
      ln.forEach((l) => {
        l.s = lineSegments(
          {
            n: l.n,
            c: l.c,
          },
          'surco',
        ).map((q) => q.map((p) => p.map((v) => +v.toFixed(1))));
      });
    state.lineTool = null;
    loupeCanvas.hidden = true;
    if (tool.edit) {
      const e = tool.edit;
      e.on = e.wasVisible;
      recordUndo();
      e.lines = ln;
      e.join = tool.join;
      e.quad = rectQuad(0, 0, state.canvasWidth, state.canvasHeight);
    } else {
      recordUndo();
      const n = state.layers.filter((layer) => layer.lines).length;
      addLayer(
        {
          id: null,
          kind: 'trazo',
        },
        {
          lines: ln,
          join: tool.join,
          style: 'fija',
          lineWidth: 0.0035,
          color: '#38e0d0',
          name: tr('Líneas') + (n ? ' ' + (n + 1) : ''),
        },
      );
      toast(tr('Líneas listas. Cambia el color, el grosor o la animación a la derecha.'));
    }
    scheduleSave();
  } else {
    if (tool.edit) tool.edit.on = tool.edit.wasVisible;
    state.lineTool = null;
    loupeCanvas.hidden = true;
  }
  render();
}

/** Node under a photo point, as [line, node]. */
export function nodeAt(p) {
  let b = null,
    d = 11 / view.s;
  state.lineTool.L.forEach((l, i) =>
    l.n.forEach((q, j) => {
      const z = distance(p, q);
      if (z < d) {
        d = z;
        b = [i, j];
      }
    }),
  );
  return b;
}

/** Adds, moves, inserts or closes, depending on what was clicked. */
export function onLinesPointerDown(event) {
  const point = eventToCanvas(event),
    tool = state.lineTool;
  if (point[0] < 0 || point[1] < 0 || point[0] > state.canvasWidth || point[1] > state.canvasHeight)
    return;
  const k = nodeAt(point),
    C = currentLine();
  if (k) {
    if (k[0] === tool.L.length - 1 && k[1] === 0 && C.n.length > 2) {
      recordLineUndo();
      C.c = true;
      tool.L.push({
        n: [],
        c: false,
      });
      tool.a = null;
      return renderOverlay();
    }
    recordLineUndo();
    tool.a = k;
    runtime.drag = {
      kind: 'node',
    };
    return renderOverlay();
  }
  if (event.shiftKey) {
    let best = null,
      d = 14 / view.s;
    tool.L.forEach((l, i) =>
      lineSegments(l, tool.join, true).forEach((s, j) =>
        s.forEach((q) => {
          const z = distance(point, q);
          if (z < d) {
            d = z;
            best = [i, j + 1];
          }
        }),
      ),
    );
    tool.L.forEach((l, i) => {
      const m = l.n.length;
      for (let j = 0; j < m - 1 + (l.c ? 1 : 0); j++) {
        const a = l.n[j],
          b = l.n[(j + 1) % m],
          D = distance(a, b) || 1,
          t = Math.max(
            0,
            Math.min(
              1,
              ((point[0] - a[0]) * (b[0] - a[0]) + (point[1] - a[1]) * (b[1] - a[1])) / D / D,
            ),
          ),
          z = distance(point, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
        if (z < d) {
          d = z;
          best = [i, j + 1];
        }
      }
    });
    if (best) {
      recordLineUndo();
      tool.L[best[0]].n.splice(best[1], 0, point);
      tool.a = best;
      runtime.drag = {
        kind: 'node',
      };
    }
    return renderOverlay();
  }
  recordLineUndo();
  C.n.push(point);
  tool.a = [tool.L.length - 1, C.n.length - 1];
  runtime.drag = {
    kind: 'node',
  };
  renderOverlay();
}

/** Keyboard shortcuts of the Lines tool. */
export function onLinesKeyDown(event, k) {
  const tool = state.lineTool;
  if ((event.metaKey || event.ctrlKey) && k === 'z') {
    event.preventDefault();
    const h = tool.h.pop();
    if (h) {
      tool.L = JSON.parse(h);
      tool.a = null;
    }
    return renderOverlay();
  }
  if (event.metaKey || event.ctrlKey) return;
  if (k === 'enter') {
    event.preventDefault();
    return event.shiftKey ? startNewLine() : finishLines(true);
  }
  if (k === 'escape') return finishLines(false);
  if ((k === 'delete' || k === 'backspace') && tool.a) {
    event.preventDefault();
    recordLineUndo();
    const l = tool.L[tool.a[0]];
    l.n.splice(tool.a[1], 1);
    if (l.n.length < 3) l.c = false;
    tool.a = null;
    if (!tool.L[tool.L.length - 1] || tool.L[tool.L.length - 1].c)
      tool.L.push({
        n: [],
        c: false,
      });
    return renderOverlay();
  }
  const ar = {
    arrowleft: [-1, 0],
    arrowright: [1, 0],
    arrowup: [0, -1],
    arrowdown: [0, 1],
  }[k];
  if (ar && tool.a) {
    event.preventDefault();
    recordLineUndo();
    const q = tool.L[tool.a[0]].n[tool.a[1]],
      m = (event.shiftKey ? 8 : 1) / view.s;
    const [dx, dy] = event.view === window ? screenToStage(...ar) : ar;
    q[0] += dx * m;
    q[1] += dy * m;
    renderOverlay();
  }
  if (k === '+' || k === '-') $(k === '+' ? '#z2' : '#z0').click();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#nodes').onclick = () => (state.lineTool ? finishLines('quiet') : startLines());
  $('#nedit').onclick = () => {
    const layer = state.layers[state.selectedLayer];
    if (layer && layer.lines) startLines(layer);
  };
  $('#ndok').onclick = () => finishLines(true);
  $('#ndno').onclick = () => finishLines(false);
  $('#ndn').onclick = startNewLine;
  $('#ndc').onclick = () => {
    const c = currentLine();
    if (c.n.length > 2) {
      recordLineUndo();
      c.c = true;
      state.lineTool.L.push({
        n: [],
        c: false,
      });
      state.lineTool.a = null;
      renderOverlay();
    }
  };
  $('#ndj').onchange = (event) => {
    if (state.lineTool) {
      state.lineTool.join = event.target.value;
      event.target.blur();
      renderOverlay();
    }
  };
}
