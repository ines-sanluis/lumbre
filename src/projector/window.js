/**
 * The second window, shown by the projector: opening it, aligning in it and drawing
 * it.
 */
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { scheduleSave } from '../project/storage.js';
import { Renderer } from '../render/renderer.js';
import { onKeyDown } from '../stage/keyboard.js';
import { layoutStage } from '../stage/view.js';
import { render } from '../ui/render.js';
import { layerIsAligned, projectedPosition, sceneToProjector } from './warp.js';
import { drawPointerOnWall, hidePointer, movePointer } from '../show/pointer.js';

/** Instructions shown in the projector window until it is clicked. */
export const introHtml = () =>
  `<div>${tr('1. Arrastra esta ventana al proyector')}<br>${tr('2. Haz clic aquí para la pantalla completa')}<br><small>${tr('Si ya la ves en la pared, solo falta el clic.')}</small></div>`;

/** True when the projector window fills its screen. */
export const isProjectorFullscreen = () =>
  runtime.projectorWindow &&
  (runtime.projectorWindow.document.fullscreenElement ||
    (runtime.projectorWindow.innerWidth >= runtime.projectorWindow.screen.width - 2 &&
      runtime.projectorWindow.innerHeight >= runtime.projectorWindow.screen.height - 2));

/** Shows the real size of the projected picture at the top, and whether it fills the screen. */
export function renderProjectorInfo() {
  const w = runtime.projectorWindow,
    open = !!w && !w.closed;
  $('#pinfo').hidden = !open;
  if (!open) return;
  const full = isProjectorFullscreen(),
    scale = w.devicePixelRatio || 1,
    size = Math.round(w.innerWidth * scale) + '×' + Math.round(w.innerHeight * scale);
  $('#pinfo').classList.toggle('warn', !full);
  $('#pinfo').textContent = full
    ? tr('Proyector {size}', { size })
    : tr('Proyector {size}: no llena la pantalla', { size });
}

/** Enters or leaves full screen in the projector window. */
export const toggleFullscreen = () => {
  const d = runtime.projectorWindow.document;
  d.fullscreenElement
    ? d.exitFullscreen()
    : d.documentElement
        .requestFullscreen()
        .catch(() =>
          toast(tr('Pon la ventana del proyector a pantalla completa con el botón verde.')),
        );
};

/** Draws one frame in the projector window. */
export function drawProjector() {
  const w = runtime.projectorWindow.innerWidth,
    h = runtime.projectorWindow.innerHeight,
    d = runtime.projectorWindow.devicePixelRatio || 1;
  for (const c of [runtime.projectorRenderer.canvas, runtime.projectorOverlay])
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
    }
  const al = state.step === 4,
    done = state.points.length && state.points.every((point) => point.o);
  runtime.projectorRenderer.draw(
    sceneToProjector(),
    state.blackout && !al ? 0 : state.brightness,
    // While aligning, only what is already in place.
    al && !done ? state.layers.filter(layerIsAligned) : state.layers,
  );
  const ctx = runtime.projectorOverlay.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  runtime.projectorOverlay.style.cursor = al
    ? state.selectedPoint >= 0
      ? 'none'
      : 'default'
    : 'none';
  drawPointerOnWall(ctx, w, h);
  if (al || state.showPoints)
    state.points.forEach((point, i) => {
      const o = projectedPosition(point),
        x = o[0] * w,
        y = o[1] * h,
        cur = al && i === state.selectedPoint;
      if (al && !point.o && !cur) return;
      if (cur && runtime.projectorMouse && !point.o) return;
      drawCrosshair(ctx, x, y, cur ? 26 : 15, point.o ? '#74e0b4' : '#ff6b86', i + 1, h);
    });
  if (al && state.selectedPoint >= 0 && runtime.projectorMouse) {
    const [x, y] = runtime.projectorMouse;
    ctx.strokeStyle = '#ffffff70';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    drawCrosshair(ctx, x, y, 30, '#ffc845', state.selectedPoint + 1, h);
  }
}

/**
 * Opens the projector window. Must run inside a click, or the browser blocks it.
 */
export async function openProjector() {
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
  d.addEventListener('fullscreenchange', renderProjectorInfo);
  runtime.projectorWindow.addEventListener('resize', () => {
    layoutStage();
    renderProjectorInfo();
  });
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
}

/** Numbered crosshair. */
export function drawCrosshair(ctx, x, y, r, q, n, h) {
  ctx.strokeStyle = q;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.7, 0, 7);
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.stroke();
  ctx.fillStyle = q;
  ctx.font = `700 ${Math.max(18, h * 0.035)}px system-ui`;
  ctx.fillText(n, x + r * 0.9, y - r * 0.8);
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#pinfo').onclick = () =>
    toast(
      isProjectorFullscreen()
        ? tr('La ventana del proyector ocupa toda su pantalla.')
        : tr(
            'Lleva la ventana del proyector a su pantalla y pulsa F dentro de ella para llenarla.',
          ),
      8000,
    );
  $('#open').onclick = $('#open2').onclick = openProjector;
  addEventListener(
    'beforeunload',
    () =>
      runtime.projectorWindow && !runtime.projectorWindow.closed && runtime.projectorWindow.close(),
  );
}
