/**
 * Runs code written by Claude in isolation.
 *
 * Generated code is untrusted, so it runs in a worker, inside an iframe with an opaque
 * origin and a policy that blocks every connection. It cannot reach the network, the
 * page, the saved project or the API key. It only receives a time and returns a picture.
 *
 *   page --{code, W, H}--> iframe --> worker     the function is compiled
 *   page --{t}-----------> iframe --> worker     a frame is requested
 *   page <--{b: ImageBitmap}--------------       the frame comes back
 */
import { tr } from '../i18n/index.js';

/** Code that takes longer than this to draw a frame is stopped. */
const FRAME_TIMEOUT_MS = 6000;
/** An animation is accepted once it has drawn this many frames. */
const FRAMES_TO_ACCEPT = 3;

/** Body of the worker. It is sent as text, so it cannot use anything from this module. */
function workerMain() {
  let draw, canvas, ctx, width, height;
  // Kept apart, because the generated code could overwrite self.postMessage.
  const post = self.postMessage.bind(self);

  const rnd = (i) => {
    const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  const compile = ({ code, W, H }) => {
    width = W;
    height = H;
    canvas = new OffscreenCanvas(W, H);
    ctx = canvas.getContext('2d');
    draw = new Function('rnd', code + ';return draw')(rnd);
    post({ ok: 1 });
  };

  const drawFrame = (time) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    draw(ctx, time, width, height);
    ctx.restore();
    const b = canvas.transferToImageBitmap();
    post({ b }, [b]);
  };

  self.onmessage = ({ data }) => {
    try {
      if (data.code) compile(data);
      else drawFrame(data.t);
    } catch (error) {
      post({ err: String(error?.message || error) });
    }
  };
}

/** Script of the iframe: starts the worker and passes messages both ways. */
function frameMain(source) {
  const worker = new Worker(URL.createObjectURL(new Blob([source])));
  worker.onmessage = ({ data }) => parent.postMessage(data, '*', data.b ? [data.b] : []);
  worker.onerror = ({ message }) => parent.postMessage({ err: message || 'error' }, '*');
  onmessage = ({ data }) => (data.stop ? worker.terminate() : worker.postMessage(data));
  parent.postMessage({ hi: 1 }, '*');
}

const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' blob:",
  'worker-src blob:',
].join(';');

function frameHtml() {
  const source = JSON.stringify(`(${workerMain})()`).replaceAll('<', '\\u003c');
  return `<meta http-equiv="Content-Security-Policy" content="${CSP}"><script>(${frameMain})(${source})</scr${'ipt>'}`;
}

/** Which layer each sandbox iframe belongs to. */
const layerByWindow = new Map();

const send = (run, message) => run.frame.contentWindow?.postMessage(message, '*');

/** Stops the sandbox of a layer. */
export function stopAnimation(layer) {
  const { run } = layer;
  if (!run) return;
  send(run, { stop: 1 });
  layerByWindow.delete(run.frame.contentWindow);
  setTimeout(() => run.frame.remove(), 50);
  layer.run = null;
}

/**
 * Runs the generated code of a layer in a new sandbox. `layer.run.accepted` resolves
 * after a few good frames, and rejects if the code fails or hangs.
 */
export function startAnimation(layer) {
  stopAnimation(layer);
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  // Browsers pause hidden iframes, so it stays on the page, almost invisible.
  frame.style.cssText =
    'position:fixed;width:2px;height:2px;left:0;bottom:0;opacity:.01;border:0;pointer-events:none';
  frame.srcdoc = frameHtml();
  const run = { frame, waiting: true, frames: 0, askedAt: performance.now(), error: null };
  run.accepted = new Promise((resolve, reject) => {
    run.accept = resolve;
    run.reject = reject;
  });
  run.accepted.catch(() => {}); // Layers that are already in use have nobody waiting.
  layer.run = run;
  document.body.append(frame);
  layerByWindow.set(frame.contentWindow, layer);
}

/** Asks the sandbox for the next frame, and gives up on code that hangs. */
export function requestFrame(layer, time) {
  const { run } = layer;
  if (!run) return;
  const now = performance.now();
  if (run.waiting) {
    if (!run.error && now - run.askedAt > FRAME_TIMEOUT_MS) {
      run.error = tr('la animación tarda demasiado en dibujarse');
      run.reject(Error(run.error));
      send(run, { stop: 1 });
    }
    return;
  }
  run.waiting = true;
  run.askedAt = now;
  send(run, { t: layer.dur ? time % layer.dur : time });
}

function onSandboxMessage({ source, data }) {
  const layer = layerByWindow.get(source);
  const run = layer?.run;
  if (!run) return;
  if (data.hi) {
    send(run, { code: layer.code, W: layer.el.width, H: layer.el.height });
  } else if (data.err) {
    run.error = data.err;
    run.waiting = true;
    run.reject(Error(data.err));
  } else if (data.ok) {
    run.waiting = false;
  } else if (data.b) {
    layer.el.getContext('2d').drawImage(data.b, 0, 0);
    data.b.close();
    run.waiting = false;
    run.frames++;
    if (run.frames === FRAMES_TO_ACCEPT) run.accept();
  }
}

/** Listens to every sandbox. Called once at start-up. */
export function init() {
  addEventListener('message', onSandboxMessage);
}
