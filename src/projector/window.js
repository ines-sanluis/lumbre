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
import { onKeyDown, onKeyUp, setPeek } from '../stage/keyboard.js';
import { connectSurface } from '../stage/pointer.js';
import { view } from '../stage/view.js';
import { render } from '../ui/render.js';
import { setStep } from '../ui/steps.js';
import { fitCanvasTo } from './canvas.js';
import { backLight } from './grid.js';
import { keepAwake } from '../show/wake.js';
import {
  askForScreens,
  canAskForScreens,
  canFill,
  canvasRect,
  enterFullscreen,
  hasBar,
  wallPosition,
  isProjectorOpen,
  isProjectorReady,
  moveToProjector,
  placement,
  rememberScreens,
  setWindowed,
  windowFeatures,
} from './placement.js';

/** What the wall shows right now: 'show', 'grid' or 'white'. */
export const wallMode = () =>
  state.live || (runtime.peek && state.step !== 'projector')
    ? 'show'
    : state.step === 'projector'
      ? 'grid'
      : state.wall;

/** State of the projector: the button at the top and the checklist of the first step. */
export function renderProjectorInfo() {
  const chip = $('#pchip'),
    now = placement(),
    ready = now === 'ready',
    open = now !== 'closed',
    hasBarLeft = ready && !!runtime.projectorWindow.document.fullscreenElement && hasBar(),
    // Unknown in some browsers.
    { isExtended } = window.screen;
  chip.classList.toggle('warn', !ready);
  chip.classList.toggle('on', ready);
  if (ready) {
    const w = runtime.projectorWindow,
      scale = w.devicePixelRatio || 1;
    chip.textContent = tr('Proyector {size}', {
      size: Math.round(w.innerWidth * scale) + '×' + Math.round(w.innerHeight * scale),
    });
  } else
    chip.textContent = {
      closed: tr('Proyector cerrado'),
      drag: tr('Lleva la ventana al proyector'),
      wrong: tr('Está en tu ordenador'),
      click: tr('Falta la pantalla completa'),
      bar: tr('Queda una barra arriba'),
      window: tr('Proyector en una ventana'),
    }[now];
  for (const [id, done] of [
    ['#pk1', isExtended || ready],
    ['#pk2', open],
    ['#pk3', ready],
  ])
    $(id).classList.toggle('ok', !!done);
  $('#pk1').classList.toggle('bad', isExtended === false && !ready);
  $('#pone').hidden = isExtended !== false || ready;
  $('#pk3').classList.toggle('bad', now === 'wrong');
  $('#pthree').textContent =
    {
      wrong: tr('Se ha abierto en la pantalla del ordenador. Pulsa Esc en ella y arrástrala.'),
      click: tr('Pulsa el botón, o haz clic dentro de la ventana.'),
      bar: tr('Llena el proyector, pero con una barra arriba. Pulsa el botón para quitarla.'),
      ready: hasBarLeft
        ? tr(
            'Está a pantalla completa, pero macOS sigue enseñando su barra. En Ajustes del Sistema, busca «barra de menús» y elige que se oculte a pantalla completa.',
          )
        : tr('Llena la pantalla del proyector.'),
    }[now] ?? tr('Arrástrala por un lado de tu pantalla hasta que salga en la pared.');
  const canPlace = canFill() || canAskForScreens();
  $('#pfull').hidden = !open || ready || !canPlace;
  $('#pfull').textContent =
    now === 'drag' || now === 'wrong' ? tr('Llevarla al proyector') : tr('Pantalla completa');
  $('#open').hidden = open;
  $('#pclose').hidden = !open;
  $('#pok').hidden = !ready;
  $('#gph').textContent = state.guide ? tr('Cambiar la foto') : tr('Usar una foto de la pared');
  $('#wall').hidden = !open;
  $$('#wall button').forEach((b) => {
    b.classList.toggle('on', b.dataset.wall === state.wall);
    b.setAttribute('aria-pressed', b.dataset.wall === state.wall);
  });
  renderIntro(now);
}

/** Enters or leaves full screen in the projector window. */
export async function toggleFullscreen() {
  const d = runtime.projectorWindow.document;
  if (d.fullscreenElement && placement() !== 'wrong') {
    runtime.wantsFullscreen = false;
    return d.exitFullscreen();
  }
  // Noted when it is asked for: the event comes later, maybe after the user has left it.
  runtime.wantsFullscreen = true;
  try {
    await enterFullscreen();
  } catch (e) {
    console.error(e);
    toast(
      tr('No se ha podido poner a pantalla completa. Haz clic dentro de la ventana del proyector.'),
      9000,
    );
  }
}

/** True when the window is on the projector and only full screen is missing. */
const isLost = (now) => now === 'click' || now === 'bar';

/**
 * Full screen can end by itself, for example when another window comes to the front. The
 * next click on Lumbre brings it back, except in the first step, where it is set up.
 */
function recoverFullscreen(event) {
  if (
    runtime.wantsFullscreen &&
    state.step !== 'projector' &&
    isLost(placement()) &&
    // These need the click for themselves.
    !event.target.closest('label,input,select,#pchip,#pclose,#hopen')
  )
    fillProjector();
}

/** Message that lends a click of Lumbre to the projector window. */
const FILL = 'lumbre-fill';

/** Fills the projector from Lumbre, without having to click on the wall. */
export async function fillProjector() {
  if (!isProjectorOpen()) return openProjector();
  setWindowed(false);
  if (!canFill()) await askForScreens();
  if (!canFill()) {
    render();
    return toast(tr('Arrastra la ventana hasta el proyector y vuelve a pulsar.'), 7000);
  }
  if (!navigator.userActivation?.isActive) {
    // Answering the question took too long for the click to still count.
    moveToProjector();
    render();
    return toast(tr('Ya casi está. Pulsa «Pantalla completa».'), 7000);
  }
  try {
    runtime.projectorWindow.postMessage(FILL, { targetOrigin: '/', delegate: 'fullscreen' });
  } catch (e) {
    toast(tr('Haz clic dentro de la ventana del proyector.'), 7000);
  }
}

/** Test grid: its border is the limit of what the projector covers. */
export function drawGrid(ctx, w, h) {
  const u = h / 1080,
    [back, light, soft] = state.grid.inverted
      ? ['#fff', '#000', '#6b7776']
      : ['#000', '#fff', '#8fa3a2'],
    line = (...p) => {
      ctx.beginPath();
      for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.stroke();
    };
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = soft;
  ctx.lineWidth = 2 * u;
  for (let i = 1; i < 16; i++) line((w * i) / 16, 0, (w * i) / 16, h);
  for (let i = 1; i < 9; i++) line(0, (h * i) / 9, w, (h * i) / 9);
  ctx.strokeStyle = light;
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
    rect = canvasRect(win),
    { w, h } = rect,
    d = win.devicePixelRatio || 1;
  const box = `left:${rect.x}px;top:${rect.y}px;width:${w}px;height:${h}px`;
  for (const el of [renderer.canvas, overlay, runtime.projectorSvg])
    if (el.dataset.box !== box) {
      el.dataset.box = box;
      el.style.cssText = box;
    }
  for (const c of [renderer.canvas, overlay])
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
    }
  const wall = wallMode();
  renderer.draw(
    (x, y) => [x / state.canvasWidth, y / state.canvasHeight],
    (state.live && state.blackout) || wall !== 'show' ? 0 : state.brightness,
    undefined,
    false,
    backLight(),
  );
  const ctx = overlay.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (wall === 'grid') drawGrid(ctx, w, h);
  if (wall === 'white') drawWhite(ctx, w, h);
  drawPointerOnWall(ctx, w, h);
  if (
    !state.live &&
    !runtime.peek &&
    wall !== 'grid' &&
    !state.pointer.on &&
    runtime.projectorMouse
  )
    drawCross(ctx, runtime.projectorMouse);
  // The cross goes another way, so the system cursor is made less visible.
  runtime.projectorSvg.classList.toggle('turned', state.viewTurn > 0);
  copyHandles();
}

/** Instructions over the projector window. They come back whenever it is not in place. */
function renderIntro(now) {
  const intro = runtime.projectorWindow?.document?.getElementById('i');
  if (!intro) return;
  // In the show, the audience should not see instructions: a click on the wall is enough.
  intro.hidden = now === 'ready' || now === 'window' || (state.live && isLost(now));
  if (intro.hidden) return;
  const [title, text] = {
      drag: [
        tr('Arrastra esta ventana al proyector'),
        tr(
          'Cógela por la barra de arriba y sácala por un lado de la pantalla. Haz clic aquí solo cuando la veas en la pared.',
        ),
      ],
      wrong: [
        tr('Esta es la pantalla de tu ordenador'),
        tr('Pulsa Esc y arrastra la ventana hasta el proyector.'),
      ],
      bar: [
        tr('Haz clic para quitar la barra de arriba'),
        tr('También puedes pulsar «Pantalla completa» en Lumbre.'),
      ],
    }[now] ?? [
      tr('Haz clic aquí'),
      tr('La ventana llenará el proyector. Si no pasa nada, haz clic otra vez.'),
    ],
    skip = tr('Seguir así, sin llenar el proyector'),
    key = title + text + skip;
  if (intro.dataset.key === key) return;
  intro.dataset.key = key;
  intro.className = now === 'bar' ? 'click' : now;
  intro.innerHTML = `<div><b>${title}</b><p>${text}</p><button>${skip}</button></div>`;
}

/** In the show, the cursor on the wall is hidden after this long without moving. */
const STILL_MS = 2000;

/** How long the window has to keep its size before the canvas takes its shape. */
const SETTLE_MS = 450;
let settleTimer;

/**
 * When the projector fills its screen, the canvas takes its shape. Going full screen is
 * animated, so sizes on the way there are ignored.
 */
function onProjectorResize() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    if (!isProjectorReady()) return;
    const { innerWidth, innerHeight } = runtime.projectorWindow;
    if (!fitCanvasTo(innerWidth / innerHeight)) return;
    render();
    scheduleSave();
  }, SETTLE_MS);
  render();
}

/**
 * Opens the projector window. Must run inside a click, or the browser blocks it.
 */
export async function openProjector() {
  if (isProjectorOpen()) return runtime.projectorWindow.focus();
  setWindowed(false);
  runtime.wantsFullscreen = false;
  const asked = canAskForScreens();
  await askForScreens();
  const me = (runtime.projectorWindow = window.open('', 'lumbre_proyector', windowFeatures()));
  if (!me) {
    toast(
      asked
        ? tr('Gracias. Pulsa otra vez «Abrir proyector».')
        : tr(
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
      '</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas,svg{position:absolute;inset:0;width:100%;height:100%}#o{pointer-events:none}svg{cursor:crosshair;touch-action:none}svg *{cursor:inherit!important}svg.turned{cursor:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27%3E%3Ccircle cx=%278%27 cy=%278%27 r=%275%27 fill=%27none%27 stroke=%27%23888%27 stroke-width=%271.5%27/%3E%3C/svg%3E") 8 8,crosshair}svg.still{cursor:none}#i{position:absolute;inset:0;display:grid;place-content:center;text-align:center;color:#fff;background:#0f1719;font:400 clamp(15px,2.8vmin,34px)/1.45 system-ui;padding:6vmin}#i[hidden]{display:none}#i>div{max-width:34em}#i b{font-size:2.3em;line-height:1.15;display:block}#i p{color:#a3b5b4;margin:.8em 0 1.4em}#i.click{cursor:pointer;background:#74e0b4;color:#101b1e}#i.click p{color:#1d3a30}#i.wrong{background:#ffc845;color:#101b1e}#i.wrong p{color:#4a3a10}#i button{font:inherit;font-size:.8em;color:inherit;opacity:.75;background:none;border:0;text-decoration:underline;cursor:pointer}</style><canvas id=g></canvas><canvas id=o></canvas><svg id=s preserveAspectRatio=none></svg><div id=i></div>',
  );
  d.close();
  runtime.projectorRenderer = new Renderer(d.getElementById('g'));
  runtime.projectorOverlay = d.getElementById('o');
  const svg = (runtime.projectorSvg = d.getElementById('s'));
  copiedHandles = '';
  d.getElementById('i').onclick = (event) => {
    if (event.target.tagName === 'BUTTON') {
      setWindowed(true);
      runtime.wantsFullscreen = false;
    }
    // On the computer's screen, a click must not fill the wrong one.
    else if (['click', 'bar'].includes(placement())) toggleFullscreen();
    onProjectorResize();
  };
  connectSurface(svg);
  svg.addEventListener('click', () => {
    if (runtime.wantsFullscreen && isLost(placement())) toggleFullscreen();
  });
  // On macOS a window that hides the cursor also hides it on its way to the other one, so
  // it is only hidden when the audience is watching and the mouse has stopped.
  let stillTimer;
  svg.addEventListener('pointermove', () => {
    svg.classList.remove('still');
    clearTimeout(stillTimer);
    if (state.live) stillTimer = setTimeout(() => svg.classList.add('still'), STILL_MS);
  });
  svg.addEventListener('pointermove', (event) => {
    if (!runtime.projectorMouse && !runtime.welcomed && state.step === 'add') {
      runtime.projectorMouse = [0, 0];
      render();
    }
    const { w, h } = canvasRect(me),
      [x, y] = wallPosition(event);
    runtime.projectorMouse = [x * w, y * h];
    runtime.projectorAt = [x * state.canvasWidth, y * state.canvasHeight];
    movePointer('proy', x, y);
  });
  svg.addEventListener('pointerleave', () => {
    runtime.projectorMouse = runtime.projectorAt = null;
    hidePointer('proy');
  });
  me.addEventListener('message', ({ source, data }) => {
    if (source !== window || data !== FILL) return;
    if (!d.fullscreenElement || placement() === 'wrong') toggleFullscreen();
  });
  me.addEventListener('keydown', onKeyDown);
  me.addEventListener('keyup', onKeyUp);
  me.addEventListener('blur', () => setPeek(false));
  d.addEventListener('visibilitychange', keepAwake);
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
  // Dragging a window to another screen sends no event, so it has to be checked.
  let last = '';
  const watch = setInterval(() => {
    if (!me.closed) {
      const now = placement();
      if (now !== last) onProjectorResize();
      last = now;
      return;
    }
    clearInterval(watch);
    if (runtime.projectorWindow !== me) return;
    runtime.projectorWindow = runtime.projectorRenderer = null;
    runtime.projectorOverlay = runtime.projectorSvg = null;
    runtime.projectorMouse = runtime.projectorAt = null;
    state.wall = 'show';
    render();
  }, 300);
  render();
  moveToProjector();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  rememberScreens();
  for (const id of ['#open', '#gopn']) $(id).addEventListener('click', openProjector);
  $('#pfull').onclick = fillProjector;
  $('#pchip').onclick = () =>
    isLost(placement()) && state.step !== 'projector' ? fillProjector() : setStep('projector');
  addEventListener('click', recoverFullscreen);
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
