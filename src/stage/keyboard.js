/**
 * Keyboard shortcuts, shared by both windows.
 */
import { $ } from '../core/dom.js';
import { recordUndo, travel, undo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { deleteSelection, duplicateSelection } from '../layers/actions.js';
import { cycleContent } from '../layers/content.js';
import { groupSelection, selectedLayers, ungroupSelection } from '../layers/groups.js';
import { transformSelection } from '../layers/transform.js';
import { scheduleSave } from '../project/storage.js';
import { projectedPosition } from '../projector/warp.js';
import {
  drawProjector,
  introHtml,
  isProjectorFullscreen,
  toggleFullscreen,
} from '../projector/window.js';
import { Renderer } from '../render/renderer.js';
import { hidePointer, movePointer, togglePointer } from '../show/pointer.js';
import { applyScene } from '../show/scenes.js';
import { renderOverlay } from './overlay.js';
import { isAligning, layoutStage, view } from './view.js';
import { finishBrush } from '../tools/brush.js';
import { onLinesKeyDown } from '../tools/lines.js';
import { cancelTools } from '../tools/tools.js';
import { closeArea } from '../tools/zones.js';
import { render } from '../ui/render.js';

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
  const k = event.key.toLowerCase();
  if (k === 'l' && !event.metaKey && !event.ctrlKey && (state.step === 3 || state.step === 5))
    return togglePointer();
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
  if (k === 'escape' && state.freehandPath) {
    state.freehandPath = null;
    return render();
  }
  if ((event.metaKey || event.ctrlKey) && (k === 'z' || k === 'y')) {
    event.preventDefault();
    return event.shiftKey || k === 'y' ? travel(runtime.redoStack, runtime.undoStack) : undo();
  }
  if ((event.metaKey || event.ctrlKey) && k === 'd' && state.step === 3) {
    event.preventDefault();
    return duplicateSelection();
  }
  if ((event.metaKey || event.ctrlKey) && k === 'g' && state.step === 3) {
    event.preventDefault();
    return event.shiftKey ? ungroupSelection() : groupSelection();
  }
  if (event.metaKey || event.ctrlKey || !state.photo) return;
  const ar = {
    arrowleft: [-1, 0],
    arrowright: [1, 0],
    arrowup: [0, -1],
    arrowdown: [0, 1],
  }[k];
  if (
    state.step === 5 &&
    (k === 'arrowleft' || k === 'arrowright') &&
    event.target.type !== 'range'
  ) {
    event.preventDefault();
    return cycleContent(k === 'arrowleft' ? -1 : 1);
  }
  if (ar && event.target.type !== 'range') {
    const m = event.shiftKey ? 10 : 1;
    if (state.step === 3 && !state.freehandPath && !state.areaPoints) {
      if (selectedLayers().length) {
        event.preventDefault();
        transformSelection((v) => [v[0] + (ar[0] * m) / view.s, v[1] + (ar[1] * m) / view.s]);
      }
      return;
    }
    if (state.step === 2 && state.points[state.selectedPoint]) {
      event.preventDefault();
      const p = state.points[state.selectedPoint];
      recordUndo();
      p.x += ar[0] * m;
      p.y += ar[1] * m;
      render();
    } else if (isAligning() && state.points[state.selectedPoint]) {
      event.preventDefault();
      const p = state.points[state.selectedPoint],
        o = projectedPosition(p);
      recordUndo();
      p.o = [
        o[0] + (ar[0] * m) / runtime.projectorWindow.innerWidth,
        o[1] + (ar[1] * m) / runtime.projectorWindow.innerHeight,
      ];
      render();
    }
    return;
  }
  if (state.step === 5 && /^[1-9]$/.test(k)) return applyScene(+k - 1);
  if (k === 'enter' && state.areaPoints) return closeArea();
  if (k === 'escape' && state.areaPoints) {
    state.areaPoints = null;
    state.drawingZone = false;
    return render();
  }
  if ((k === 'delete' || k === 'backspace') && state.step === 2) return $('#pdel').click();
  if (
    (k === 'delete' || k === 'backspace') &&
    state.step === 3 &&
    !state.freehandPath &&
    !state.areaPoints
  )
    return deleteSelection();
  if (state.step === 3 && k === 'escape') {
    cancelTools();
    state.selectedLayer = -1;
    state.selectedGroup = null;
    runtime.multiSelection = new Set();
    return render();
  }
  if (state.step === 5) {
    if (k === ' ') {
      event.preventDefault();
      $('#play').click();
    }
    if (k === 'b') $('#black').click();
    if (k === 'p') $('#marks').click();
    if (k === 'r') $('#start').click();
  }
  if (
    k === 'f' &&
    runtime.projectorWindow &&
    !runtime.projectorWindow.closed &&
    event.view === runtime.projectorWindow
  )
    toggleFullscreen();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  addEventListener('keydown', onKeyDown);
  $('#open').onclick = async () => {
    runtime.projectorWindow = window.open('', 'lumbre_proyector', 'popup,width=960,height=540');
    if (!runtime.projectorWindow) {
      toast(
        tr(
          'El navegador ha bloqueado la ventana. Permite las ventanas emergentes en la barra de direcciones y vuelve a pulsar.',
        ),
        10000,
      );
      return;
    }
    const d = runtime.projectorWindow.document;
    d.open();
    d.write(
      '<!doctype html><title>' +
        tr('Proyector') +
        '</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{position:absolute;inset:0;width:100%;height:100%}#i{position:absolute;inset:0;display:grid;place-content:center;text-align:center;color:#fff;background:#0f1719;font:600 4vmin/1.4 system-ui;padding:6vmin;cursor:pointer}#i small{font-weight:400;font-size:2.8vmin;color:#a3b5b4}</style><canvas id=g></canvas><canvas id=o></canvas><div id=i>' +
        introHtml() +
        '</div>',
    );
    d.close();
    runtime.projectorRenderer = new Renderer(d.getElementById('g'));
    runtime.projectorOverlay = d.getElementById('o');
    const intro = d.getElementById('i');
    intro.onclick = () => {
      intro.remove();
      if (!isProjectorFullscreen()) toggleFullscreen();
      state.selectedPoint = Math.max(
        0,
        state.points.findIndex((point) => !point.o),
      );
      render();
    };
    runtime.projectorOverlay.onpointermove = (event) => {
      runtime.projectorMouse = [event.clientX, event.clientY];
      movePointer(
        'proy',
        event.clientX / runtime.projectorWindow.innerWidth,
        event.clientY / runtime.projectorWindow.innerHeight,
      );
    };
    runtime.projectorOverlay.onpointerleave = () => {
      runtime.projectorMouse = null;
      hidePointer('proy');
    };
    runtime.projectorOverlay.onpointerdown = (event) => {
      if (state.step !== 4 || !state.points[state.selectedPoint]) return;
      recordUndo();
      state.points[state.selectedPoint].o = [
        event.clientX / runtime.projectorWindow.innerWidth,
        event.clientY / runtime.projectorWindow.innerHeight,
      ];
      const n = state.points.findIndex((point) => !point.o);
      state.selectedPoint = n;
      render();
      scheduleSave();
    };
    runtime.projectorWindow.addEventListener('keydown', onKeyDown);
    runtime.projectorWindow.addEventListener('resize', () => layoutStage());
    const me = runtime.projectorWindow;
    const loop = () => {
      if (me.closed || runtime.projectorWindow !== me) return;
      try {
        drawProjector();
      } catch (e) {
        console.error(e);
      }
      me.requestAnimationFrame(loop);
    };
    me.requestAnimationFrame(loop);
    const iv = setInterval(() => {
      if (me.closed) {
        clearInterval(iv);
        if (runtime.projectorWindow === me) {
          runtime.projectorWindow = null;
          runtime.projectorRenderer = null;
          render();
        }
      }
    }, 500);
    render();
    if ('getScreenDetails' in window)
      try {
        const s = await getScreenDetails(),
          x = s.screens.find((q) => q !== s.currentScreen);
        if (x) {
          me.moveTo(x.availLeft, x.availTop);
          me.resizeTo(x.availWidth, x.availHeight);
        }
      } catch (e) {}
  };
}
