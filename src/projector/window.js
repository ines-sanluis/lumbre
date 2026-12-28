/**
 * The second window, shown by the projector. It shows exactly the canvas, and while
 * setting up, everything can also be dragged directly on the wall.
 */
import { $, $$, overlaySvg } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { isShown } from '../layers/groups.js';
import { placedLines } from '../layers/transform.js';
import { scheduleSave } from '../project/storage.js';
import { Renderer } from '../render/renderer.js';
import { drawPointerOnWall, hidePointer, movePointer } from '../show/pointer.js';
import { onKeyDown } from '../stage/keyboard.js';
import { connectSurface } from '../stage/pointer.js';
import { view } from '../stage/view.js';
import { render } from '../ui/render.js';
import { fitCanvasTo } from './canvas.js';

export const isProjectorOpen = () => !!runtime.projectorWindow && !runtime.projectorWindow.closed;

/** True when the projector window fills its screen. */
export const isProjectorFullscreen = () => {
  const w = runtime.projectorWindow;
  return (
    isProjectorOpen() &&
    (!!w.document.fullscreenElement ||
      (w.innerWidth >= w.screen.width - 2 && w.innerHeight >= w.screen.height - 2))
  );
};

/** What the wall shows right now: 'show', 'grid' or 'white'. */
export const wallMode = () =>
  state.live ? 'show' : state.step === 'projector' ? 'grid' : state.wall;

/** State of the projector: the button at the top and the checklist of the first step. */
export function renderProjectorInfo() {
  const chip = $('#pchip'),
    open = isProjectorOpen(),
    full = open && isProjectorFullscreen(),
    // Unknown in some browsers.
    { isExtended } = window.screen;
  chip.classList.toggle('warn', !full);
  chip.classList.toggle('on', full);
  chip.textContent = !open ? tr('Proyector cerrado') : tr('Falta la pantalla completa');
  if (full) {
    const w = runtime.projectorWindow,
      scale = w.devicePixelRatio || 1;
    chip.textContent = tr('Proyector {size}', {
      size: Math.round(w.innerWidth * scale) + '×' + Math.round(w.innerHeight * scale),
    });
  }
  for (const [id, done] of [
    ['#pk1', isExtended || full],
    ['#pk2', open],
    ['#pk3', full],
  ])
    $(id).classList.toggle('ok', !!done);
  $('#pk1').classList.toggle('bad', isExtended === false && !full);
  $('#pone').hidden = isExtended !== false || full;
  $('#open').hidden = open;
  $('#pclose').hidden = !open;
  $('#pok').hidden = !full;
  $('#gph').textContent = state.guide ? tr('Cambiar la foto') : tr('Usar una foto de la pared');
  $('#wall').hidden = !open || !['add', 'fit'].includes(state.step);
  $$('#wall button').forEach((b) => {
    b.classList.toggle('on', b.dataset.wall === state.wall);
    b.setAttribute('aria-pressed', b.dataset.wall === state.wall);
  });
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

/** Test grid: its border is the limit of what the projector covers. */
export function drawGrid(ctx, w, h) {
  const u = h / 1080,
    line = (...p) => {
      ctx.beginPath();
      for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.stroke();
    };
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#8fa3a2';
  ctx.lineWidth = 2 * u;
  for (let i = 1; i < 16; i++) line((w * i) / 16, 0, (w * i) / 16, h);
  for (let i = 1; i < 9; i++) line(0, (h * i) / 9, w, (h * i) / 9);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4 * u;
  line(w / 2, 0, w / 2, h);
  line(0, h / 2, w, h / 2);
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * 0.36, 0, 7);
  ctx.stroke();
  ctx.lineWidth = 16 * u;
  ctx.strokeRect(8 * u, 8 * u, w - 16 * u, h - 16 * u);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ['#ff6b86', '#ffc845', '#74e0b4', '#49b8ff'].forEach((color, i) => {
    const s = 130 * u,
      x = i === 0 || i === 3 ? 0 : w - s,
      y = i < 2 ? 0 : h - s;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = '#000';
    ctx.font = `800 ${90 * u}px system-ui`;
    ctx.fillText(i + 1, x + s / 2, y + s / 2);
  });
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

/** White light to see the wall well, with the lines already drawn in black. */
function drawWhite(ctx, w, h) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.scale(w / state.canvasWidth, h / state.canvasHeight);
  ctx.strokeStyle = '#000';
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const layer of state.layers) {
    if (layer.kind !== 'trazo' || !isShown(layer)) continue;
    ctx.lineWidth = (layer.lineWidth || 0.003) * Math.max(state.canvasWidth, state.canvasHeight);
    for (const line of placedLines(layer)) {
      ctx.beginPath();
      line.p.forEach((q) => ctx.lineTo(q[0], q[1]));
      if (line.c) ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Cross at the mouse, because the system cursor is tiny on a wall. */
function drawCross(ctx, [x, y]) {
  for (const [color, width] of [
    ['#000', 5],
    ['#ffc845', 2],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x - 24, y);
    ctx.lineTo(x + 24, y);
    ctx.moveTo(x, y - 24);
    ctx.lineTo(x, y + 24);
    ctx.stroke();
  }
}

/** Handles last copied to the wall, to skip the copy when nothing changed. */
let copiedHandles = '';

/** Shows on the wall the same handles as on the stage. */
function copyHandles() {
  const svg = runtime.projectorSvg,
    visible = !state.live && wallMode() !== 'grid',
    // The stage may be zoomed, but the wall always shows the whole canvas.
    box = `${view.x} ${view.y} ${view.w} ${view.h}`,
    html = visible ? overlaySvg.innerHTML : '',
    key = box + html;
  if (key === copiedHandles) return;
  copiedHandles = key;
  svg.setAttribute('viewBox', box);
  svg.innerHTML = html;
}

/** Draws one frame in the projector window. */
export function drawProjector() {
  const { projectorWindow: win, projectorRenderer: renderer, projectorOverlay: overlay } = runtime,
    w = win.innerWidth,
    h = win.innerHeight,
    d = win.devicePixelRatio || 1;
  for (const c of [renderer.canvas, overlay])
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
    }
  const wall = wallMode();
  renderer.draw(
    (x, y) => [x / state.canvasWidth, y / state.canvasHeight],
    (state.live && state.blackout) || wall !== 'show' ? 0 : state.brightness,
  );
  const ctx = overlay.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (wall === 'grid') drawGrid(ctx, w, h);
  if (wall === 'white') drawWhite(ctx, w, h);
  drawPointerOnWall(ctx, w, h);
  if (!state.live && wall !== 'grid' && !state.pointer.on && runtime.projectorMouse)
    drawCross(ctx, runtime.projectorMouse);
  copyHandles();
}

/** Instructions shown in the projector window until it is clicked. */
export const introHtml = () =>
  `<div>${tr('1. Arrastra esta ventana al proyector')}<br>${tr('2. Haz clic aquí para la pantalla completa')}<br><small>${tr('Si ya la ves en la pared, solo falta el clic.')}</small></div>`;

/** When the projector fills its screen, the canvas takes its shape. */
function onProjectorResize() {
  if (isProjectorFullscreen()) {
    const { innerWidth, innerHeight } = runtime.projectorWindow;
    if (fitCanvasTo(innerWidth / innerHeight)) scheduleSave();
  }
  render();
}

/**
 * Opens the projector window. Must run inside a click, or the browser blocks it.
 */
export async function openProjector() {
  if (isProjectorOpen()) return runtime.projectorWindow.focus();
  const me = (runtime.projectorWindow = window.open(
    '',
    'lumbre_proyector',
    'popup,width=960,height=540',
  ));
  if (!me) {
    toast(
      tr(
        'El navegador ha bloqueado la ventana. Permite las ventanas emergentes en la barra de direcciones y vuelve a pulsar.',
      ),
      10000,
    );
    return;
  }
  const d = me.document;
  d.open();
  d.write(
    '<!doctype html><title>' +
      tr('Proyector') +
      '</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas,svg{position:absolute;inset:0;width:100%;height:100%}#o{pointer-events:none}svg{cursor:none;touch-action:none}svg *{cursor:none!important}#i{position:absolute;inset:0;display:grid;place-content:center;text-align:center;color:#fff;background:#0f1719;font:600 4vmin/1.4 system-ui;padding:6vmin;cursor:pointer}#i small{font-weight:400;font-size:2.8vmin;color:#a3b5b4}</style><canvas id=g></canvas><canvas id=o></canvas><svg id=s preserveAspectRatio=none></svg><div id=i>' +
      introHtml() +
      '</div>',
  );
  d.close();
  runtime.projectorRenderer = new Renderer(d.getElementById('g'));
  runtime.projectorOverlay = d.getElementById('o');
  const svg = (runtime.projectorSvg = d.getElementById('s'));
  copiedHandles = '';
  const intro = d.getElementById('i');
  intro.onclick = () => {
    intro.remove();
    if (!isProjectorFullscreen()) toggleFullscreen();
    render();
  };
  connectSurface(svg);
  svg.addEventListener('pointermove', (event) => {
    runtime.projectorMouse = [event.clientX, event.clientY];
    movePointer('proy', event.clientX / me.innerWidth, event.clientY / me.innerHeight);
  });
  svg.addEventListener('pointerleave', () => {
    runtime.projectorMouse = null;
    hidePointer('proy');
  });
  me.addEventListener('keydown', onKeyDown);
  d.addEventListener('fullscreenchange', onProjectorResize);
  me.addEventListener('resize', onProjectorResize);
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
  const watch = setInterval(() => {
    if (!me.closed) return;
    clearInterval(watch);
    if (runtime.projectorWindow !== me) return;
    runtime.projectorWindow = runtime.projectorRenderer = null;
    runtime.projectorOverlay = runtime.projectorSvg = runtime.projectorMouse = null;
    state.wall = 'show';
    render();
  }, 500);
  render();
  if ('getScreenDetails' in window)
    try {
      const s = await getScreenDetails(),
        other = s.screens.find((q) => q !== s.currentScreen);
      if (other) {
        me.moveTo(other.availLeft, other.availTop);
        me.resizeTo(other.availWidth, other.availHeight);
      }
    } catch (e) {
      // Without permission, the user drags the window.
    }
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  for (const id of ['#open', '#gopn']) $(id).addEventListener('click', openProjector);
  $('#pclose').onclick = () => runtime.projectorWindow?.close();
  // A projector has been connected or disconnected.
  window.screen.addEventListener?.('change', () => render());
  $$('#wall button').forEach(
    (b) =>
      (b.onclick = () => {
        state.wall = b.dataset.wall;
        render();
      }),
  );
  addEventListener('beforeunload', () => isProjectorOpen() && runtime.projectorWindow.close());
}
