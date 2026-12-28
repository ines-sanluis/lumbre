/**
 * Photo of the wall, straightened to match exactly what the projector covers.
 *
 * The projector shows a test grid, the user takes a photo that contains it, however
 * large, and marks its four corners. From then on, a spot of the photo on the stage is
 * the same spot on the wall. It is only a guide: it is never projected.
 */
import { $ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { resetGrooves } from '../lines/groove.js';
import { distance, rectQuad } from '../math/geometry.js';
import { homography } from '../math/linear.js';
import { loadImage } from '../media/files.js';
import { scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

const MAX_PHOTO = 2600;
const HANDLE_COLORS = ['#ff6b86', '#ffc845', '#74e0b4', '#49b8ff'];

/** What the dialog is working on: the photo, its corners and the one being dragged. */
let draft = null;

/** Loads a photo into a canvas, reduced if it is huge. */
async function photoToCanvas(blob) {
  const image = await loadImage(URL.createObjectURL(blob)),
    k = Math.min(1, MAX_PHOTO / Math.max(image.naturalWidth, image.naturalHeight)),
    canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * k);
  canvas.height = Math.round(image.naturalHeight * k);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The part of the photo between the four marks, as the projector would see it. */
function straighten(photo, marks) {
  const w = 1600,
    h = Math.round((w * state.canvasHeight) / state.canvasWidth),
    out = document.createElement('canvas'),
    at = homography(rectQuad(0, 0, w, h), marks);
  out.width = w;
  out.height = h;
  if (!at) return out;
  const ctx = out.getContext('2d'),
    target = ctx.createImageData(w, h),
    { width: W, height: H } = photo,
    from = photo.getContext('2d').getImageData(0, 0, W, H).data;
  for (let y = 0, o = 0; y < h; y++)
    for (let x = 0; x < w; x++, o += 4) {
      const [px, py] = at(x + 0.5, y + 0.5),
        X = Math.floor(px - 0.5),
        Y = Math.floor(py - 0.5);
      target.data[o + 3] = 255;
      if (X < 0 || Y < 0 || X >= W - 1 || Y >= H - 1) continue;
      const a = px - 0.5 - X,
        b = py - 0.5 - Y,
        i = (Y * W + X) * 4;
      for (let k = 0; k < 3; k++)
        target.data[o + k] =
          (from[i + k] * (1 - a) + from[i + 4 + k] * a) * (1 - b) +
          (from[i + W * 4 + k] * (1 - a) + from[i + W * 4 + 4 + k] * a) * b;
    }
  ctx.putImageData(target, 0, 0);
  return out;
}

/** Straightens the photo again, after the canvas has changed shape. */
export function rebuildGuide() {
  if (state.guide) state.guide.canvas = straighten(state.guide.photo, state.guide.marks);
  resetGrooves();
}

/**
 * Uses a photo as the guide. The marks are in pixels of the reduced photo, clockwise from
 * the top left.
 */
export async function setGuide(blob, marks) {
  const photo = await photoToCanvas(blob);
  state.guide = { blob, photo, marks };
  rebuildGuide();
}

/* ---------- Dialog ---------- */

/** Where the photo is drawn inside the dialog canvas. */
function placement() {
  const c = $('#gcv'),
    k = Math.min(c.width / draft.photo.width, c.height / draft.photo.height);
  return {
    k,
    x: (c.width - draft.photo.width * k) / 2,
    y: (c.height - draft.photo.height * k) / 2,
  };
}

function drawDialog() {
  if (!draft?.photo) return;
  const c = $('#gcv'),
    ratio = Math.min(2, devicePixelRatio || 1);
  c.width = Math.round(c.clientWidth * ratio);
  c.height = Math.round(c.clientHeight * ratio);
  const ctx = c.getContext('2d'),
    { k, x, y } = placement(),
    on = (p) => [p[0] * k + x, p[1] * k + y];
  ctx.drawImage(draft.photo, x, y, draft.photo.width * k, draft.photo.height * k);
  ctx.beginPath();
  draft.marks.forEach((p) => ctx.lineTo(...on(p)));
  ctx.closePath();
  for (const [color, width] of [
    ['#000', 5],
    ['#fff', 2],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * ratio;
    ctx.stroke();
  }
  draft.marks.forEach((p, i) => {
    const [a, b] = on(p);
    ctx.fillStyle = HANDLE_COLORS[i];
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2 * ratio;
    // The badge sits outside, so that the corner itself stays visible.
    const dx = (i === 0 || i === 3 ? -1 : 1) * 17 * ratio,
      dy = (i < 2 ? -1 : 1) * 17 * ratio;
    ctx.beginPath();
    ctx.arc(a, b, 4 * ratio, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(a + dx, b + dy, 13 * ratio, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#101b1e';
    ctx.font = `700 ${15 * ratio}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(i + 1, a + dx, b + dy);
  });
  if (draft.drag != null) {
    // Magnifier, away from the corner being placed.
    const p = draft.marks[draft.drag],
      R = 95 * ratio,
      z = (4 * ratio) / Math.max(1, draft.photo.width / 1600),
      left = on(p)[0] > c.width / 2,
      cx = left ? R + 12 : c.width - R - 12,
      cy = R + 12;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, 7);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      draft.photo,
      cx - p[0] * z,
      cy - p[1] * z,
      draft.photo.width * z,
      draft.photo.height * z,
    );
    ctx.restore();
    ctx.strokeStyle = HANDLE_COLORS[draft.drag];
    ctx.lineWidth = 3 * ratio;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, 7);
    ctx.moveTo(cx - 22 * ratio, cy);
    ctx.lineTo(cx + 22 * ratio, cy);
    ctx.moveTo(cx, cy - 22 * ratio);
    ctx.lineTo(cx, cy + 22 * ratio);
    ctx.stroke();
  }
}

function renderDialog() {
  const photo = !!draft.photo;
  $('#gcv').hidden = $('#gok').hidden = $('#gt2').hidden = !photo;
  $('#gt1').hidden = photo;
  $('#gopn').hidden = photo || !!(runtime.projectorWindow && !runtime.projectorWindow.closed);
  $('#grm').hidden = !state.guide;
  drawDialog();
}

function closeDialog() {
  if (!draft) return;
  state.wall = draft.wall;
  draft = null;
  $('#gdlg').close();
  render();
}

/** Opens the dialog and projects the test grid. */
export function openGuideDialog() {
  draft = {
    wall: state.wall,
    blob: state.guide?.blob,
    photo: state.guide?.photo,
    marks: state.guide?.marks.map((p) => [...p]),
    drag: null,
  };
  state.wall = 'grid';
  $('#gdlg').showModal();
  render();
  renderDialog();
}

/** Loads the chosen photo into the dialog. */
async function choosePhoto(file) {
  try {
    const photo = await photoToCanvas(file),
      { width: w, height: h } = photo;
    Object.assign(draft, {
      blob: file,
      photo,
      marks: rectQuad(w * 0.2, h * 0.2, w * 0.6, h * 0.6),
    });
  } catch (e) {
    toast(
      tr(
        'No puedo abrir esa foto. Si es HEIC del iPhone, ábrela en Vista Previa y expórtala como JPEG.',
      ),
      9000,
    );
  }
  renderDialog();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  const canvas = $('#gcv');
  const toPhoto = (event) => {
    const box = canvas.getBoundingClientRect(),
      s = canvas.width / box.width,
      { k, x, y } = placement();
    return [((event.clientX - box.left) * s - x) / k, ((event.clientY - box.top) * s - y) / k];
  };
  $('#gph').onclick = openGuideDialog;
  $('#gcan').onclick = closeDialog;
  $('#gdlg').addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDialog();
  });
  $('#gfl').onchange = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) choosePhoto(file);
  };
  $('#grm').onclick = () => {
    state.guide = null;
    resetGrooves();
    closeDialog();
    scheduleSave();
  };
  $('#gok').onclick = async () => {
    const { blob, marks } = draft;
    await setGuide(blob, marks);
    closeDialog();
    scheduleSave();
    toast(tr('Listo: lo que ves es justo lo que cubre el proyector. Dibuja encima.'), 6000);
  };
  canvas.onpointerdown = (event) => {
    const p = toPhoto(event);
    let best = 0;
    draft.marks.forEach((m, i) => {
      if (distance(m, p) < distance(draft.marks[best], p)) best = i;
    });
    canvas.setPointerCapture(event.pointerId);
    draft.drag = best;
    draft.offset = [0, 1].map((k) => draft.marks[best][k] - p[k]);
    // Far from the corner, it jumps to the pointer.
    if (Math.hypot(...draft.offset) * placement().k > 60) draft.offset = [0, 0];
    canvas.onpointermove(event);
  };
  canvas.onpointermove = (event) => {
    if (draft?.drag == null) return;
    const p = toPhoto(event);
    draft.marks[draft.drag] = [
      Math.max(0, Math.min(draft.photo.width, p[0] + draft.offset[0])),
      Math.max(0, Math.min(draft.photo.height, p[1] + draft.offset[1])),
    ];
    drawDialog();
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    if (!draft) return;
    draft.drag = null;
    drawDialog();
  };
  addEventListener('resize', drawDialog);
}
