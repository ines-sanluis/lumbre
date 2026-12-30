/**
 * Keyboard shortcuts, shared by both windows.
 */
import { $ } from '../core/dom.js';
import { travel, undo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { deleteSelection, duplicateSelection } from '../layers/actions.js';
import { cycleContent } from '../layers/content.js';
import { groupSelection, selectedLayers, ungroupSelection } from '../layers/groups.js';
import { transformSelection } from '../layers/transform.js';
import { fillProjector, toggleFullscreen } from '../projector/window.js';
import { toggleGrid } from '../projector/grid.js';
import { togglePointer } from '../show/pointer.js';
import { applyScene } from '../show/scenes.js';
import { renderOverlay } from './overlay.js';
import { screenToStage, view } from './view.js';
import { finishBrush } from '../tools/brush.js';
import { onLinesKeyDown } from '../tools/lines.js';
import { cancelTools } from '../tools/tools.js';
import { nudgeHandle } from '../tools/warp.js';
import { closeArea } from '../tools/zones.js';
import { openGuide } from '../ui/guide.js';
import { render } from '../ui/render.js';

/** Hides the handles and the grid, to see only the light, or shows them again. */
export function setPeek(on) {
  on &&= ['add', 'fit'].includes(state.step);
  if (runtime.peek === on) return;
  runtime.peek = on;
  renderOverlay();
}

/** Keys that only count while they are held. */
export function onKeyUp(event) {
  if (event.key.toLowerCase() === 'h') setPeek(false);
}

/** Every keyboard shortcut, in both windows. */
export function onKeyDown(event) {
  const zk = (event.metaKey || event.ctrlKey) && /^[zy]$/i.test(event.key),
    wr =
      (/^(text|password|number)$/.test(event.target.type) && event.target.tagName === 'INPUT') ||
      event.target.tagName === 'TEXTAREA';
  if (
    wr ||
    (!zk &&
      ((event.target.tagName === 'INPUT' && event.target.type !== 'range') ||
        event.target.tagName === 'SELECT'))
  )
    return;
  // Dialogs have their own keys.
  if ($('#gdlg').open || $('#help').open) return;
  const k = event.key.toLowerCase();
  if (k === 'l' && !event.metaKey && !event.ctrlKey) return togglePointer();
  if (k === 'h' && !event.metaKey && !event.ctrlKey) return setPeek(true);
  if (k === 'g' && !event.metaKey && !event.ctrlKey) return toggleGrid();
  if (k === 'escape' && state.shapeTool) {
    state.shapeTool = runtime.drag = null;
    return render();
  }
  if (state.lineTool) return onLinesKeyDown(event, k);
  if (state.brush) {
    if (k === 'enter') {
      event.preventDefault();
      return finishBrush(true);
    }
    if (k === 'escape') return finishBrush(false);
    if (k === 'x') {
      state.brush.e = !state.brush.e;
      return render();
    }
    if ((event.metaKey || event.ctrlKey) && k === 'z') {
      event.preventDefault();
      state.brush.s.pop();
      return renderOverlay();
    }
    if (k === '[' || k === ']') {
      $('#bs').value = +$('#bs').value * (k === ']' ? 1.2 : 0.83);
      return renderOverlay();
    }
    return;
  }
  if ((k === 'escape' || k === 'enter') && state.freehandPath) {
    // The button of the tool still has the focus, and Enter would press it again.
    event.preventDefault();
    state.freehandPath = null;
    return render();
  }
  if ((event.metaKey || event.ctrlKey) && (k === 'z' || k === 'y')) {
    event.preventDefault();
    return event.shiftKey || k === 'y' ? travel(runtime.redoStack, runtime.undoStack) : undo();
  }
  if ((event.metaKey || event.ctrlKey) && k === 'd' && !state.live) {
    event.preventDefault();
    return duplicateSelection();
  }
  if ((event.metaKey || event.ctrlKey) && k === 'a' && !state.live) {
    event.preventDefault();
    state.selectedGroup = null;
    state.selectedLayer = state.layers.length - 1;
    runtime.multiSelection = new Set(state.layers.map((layer) => layer.id));
    return render();
  }
  if ((event.metaKey || event.ctrlKey) && k === 'g' && !state.live) {
    event.preventDefault();
    return event.shiftKey ? ungroupSelection() : groupSelection();
  }
  if (event.metaKey || event.ctrlKey) return;
  if (event.key === '?') return openGuide();
  const ar = {
    arrowleft: [-1, 0],
    arrowright: [1, 0],
    arrowup: [0, -1],
    arrowdown: [0, 1],
  }[k];
  if (state.live && (k === 'arrowleft' || k === 'arrowright') && event.target.type !== 'range') {
    event.preventDefault();
    return cycleContent(k === 'arrowleft' ? -1 : 1);
  }
  if (ar && event.target.type !== 'range') {
    const m = event.shiftKey ? 10 : 1;
    if (!state.live && !state.freehandPath && !state.areaPoints) {
      if (selectedLayers().length) {
        event.preventDefault();
        const [dx, dy] = event.view === window ? screenToStage(...ar) : ar;
        if (state.warping && nudgeHandle((dx * m) / view.s, (dy * m) / view.s)) return;
        transformSelection((v) => [v[0] + (dx * m) / view.s, v[1] + (dy * m) / view.s]);
      }
      return;
    }
    return;
  }
  if (state.live && /^[1-9]$/.test(k)) return applyScene(+k - 1);
  if (k === 'enter' && state.areaPoints) {
    event.preventDefault();
    return closeArea();
  }
  if (k === 'escape' && state.areaPoints) {
    state.areaPoints = null;
    state.drawingZone = false;
    return render();
  }
  if (
    (k === 'delete' || k === 'backspace') &&
    !state.live &&
    !state.freehandPath &&
    !state.areaPoints
  )
    return deleteSelection();
  if (!state.live && k === 'escape') {
    cancelTools();
    state.selectedLayer = -1;
    state.selectedGroup = null;
    runtime.multiSelection = new Set();
    return render();
  }
  if (state.live) {
    if (k === ' ') {
      event.preventDefault();
      $('#play').click();
    }
    if (k === 'b') $('#black').click();
    if (k === 'w') $('#wbg').click();
    if (k === 'r') $('#start').click();
  }
  if (k === 'f' && runtime.projectorWindow && !runtime.projectorWindow.closed) {
    // From Lumbre, the key has to be lent to the other window.
    if (event.view === window && !runtime.projectorWindow.document.fullscreenElement)
      fillProjector();
    else toggleFullscreen();
  }
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', () => setPeek(false));
  $('#peek').onpointerdown = () => setPeek(true);
  addEventListener('pointerup', () => setPeek(false));
}
