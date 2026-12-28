/**
 * Animations of a layer: how it comes in, what it does while it is there and how it
 * leaves.
 *
 * Everything is worked out from the second of the show, with no memory of earlier frames,
 * so the timeline can jump to any moment.
 */
import { state } from '../core/state.js';
import { groupMembers } from '../layers/groups.js';
import { coversCanvas } from '../layers/kinds.js';
import { layerOutline } from '../layers/mesh.js';
import { linePoints } from '../layers/transform.js';
import { clamp } from '../math/geometry.js';

/** Kinds of each part, in the order they are offered. 'draw' is only for lines. */
export const ANIMATIONS = {
  in: ['none', 'fade', 'draw', 'wipe', 'grow', 'slide'],
  loop: ['none', 'pulse', 'float'],
  out: ['stay', 'fade', 'none'],
};

const DEFAULT_SECONDS = 0.6;

export const startOf = (layer) => layer.a || 0;
export const endOf = (layer) => layer.b || Infinity;

/**
 * Animation of one part of a layer. A layer that appears or leaves in the middle of the
 * show fades, unless something else has been chosen.
 */
export function partOf(layer, part) {
  const chosen = layer.anim?.[part];
  if (part === 'loop') return chosen ?? { k: 'none' };
  if (part === 'out' && !layer.b) return { k: 'stay', d: 0 };
  return chosen ?? { k: (part === 'in' ? layer.a : layer.b) ? 'fade' : 'none', d: DEFAULT_SECONDS };
}

/** Seconds that the entrance and the exit take. Both are shortened if they do not fit. */
export function rampsOf(layer) {
  const seconds = (part) => {
      const { k, d } = partOf(layer, part);
      return k === 'none' ? 0 : d;
    },
    [a, b] = [seconds('in'), seconds('out')],
    fit = Math.min(1, (endOf(layer) - startOf(layer)) / (a + b || 1));
  return [a * fit, b * fit];
}

/** Boxes already worked out, with what they came from. */
const boxes = new WeakMap();

/** Box around what a layer shows, on the canvas. */
function boxOf(layer) {
  const from = [layer.quad, layer.mesh, layer.lines, layer.path, layer.kind, state.canvasWidth],
    known = boxes.get(layer);
  if (known && known.from.every((v, i) => v === from[i])) return known.box;
  const points =
    layer.kind === 'trazo'
      ? linePoints(layer)
      : coversCanvas(layer)
        ? [
            [0, 0],
            [state.canvasWidth, state.canvasHeight],
          ]
        : layerOutline(layer);
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    if (x < box[0]) box[0] = x;
    if (y < box[1]) box[1] = y;
    if (x > box[2]) box[2] = x;
    if (y > box[3]) box[3] = y;
  }
  boxes.set(layer, { from, box });
  return box;
}

/** Box that a layer moves around: its own, or that of its group if they move as one. */
function pivotBox(layer) {
  if (!layer.anim?.g || !layer.groupId) return boxOf(layer);
  return groupMembers(layer.groupId)
    .map(boxOf)
    .reduce((a, b) => [
      Math.min(a[0], b[0]),
      Math.min(a[1], b[1]),
      Math.max(a[2], b[2]),
      Math.max(a[3], b[3]),
    ]);
}

/** Applies an entrance at p (0..1) to a pose. An exit is the same one backwards. */
function applyRamp(pose, kind, p) {
  const eased = 1 - (1 - p) ** 3;
  if (kind === 'fade') pose.opacity *= p;
  else if (kind === 'draw') pose.reveal = p;
  else if (kind === 'wipe') pose.wipe = p;
  else if (kind === 'grow') pose.scale *= eased;
  else if (kind === 'slide') pose.dx -= (1 - eased) * Math.max(0, pose.box[2]);
}

/** Applies the movement of a layer while it is there, `t` seconds after it appears. */
function applyLoop(pose, kind, t) {
  if (kind === 'pulse') pose.opacity *= 0.7 + 0.3 * Math.cos(t * Math.PI);
  else if (kind === 'float') pose.dy -= state.canvasHeight * 0.03 * Math.sin(t * Math.PI * 0.6);
}

/**
 * How a layer looks at a second of the show, or null if it is not there. While setting up,
 * everything is still and complete.
 *
 * @returns {?{opacity: number, scale: number, dx: number, dy: number,
 *   reveal: number, wipe: number, box: number[]}}
 */
export function poseAt(layer, t) {
  const a = startOf(layer),
    b = endOf(layer);
  if (t < a || t >= b) return null;
  const box = pivotBox(layer),
    pose = { opacity: 1, scale: 1, dx: 0, dy: 0, reveal: 1, wipe: 1, box },
    [enter, leave] = rampsOf(layer);
  if (enter) applyRamp(pose, partOf(layer, 'in').k, clamp((t - a) / enter, 0, 1));
  if (leave) applyRamp(pose, partOf(layer, 'out').k, clamp((b - t) / leave, 0, 1));
  applyLoop(pose, partOf(layer, 'loop').k, t - a);
  return pose;
}

/** Moves a point of the canvas as the pose says. */
export function applyPose({ box, scale, dx, dy }, x, y) {
  const cx = (box[0] + box[2]) / 2,
    cy = (box[1] + box[3]) / 2;
  return [cx + (x - cx) * scale + dx, cy + (y - cy) * scale + dy];
}

/** Layers saved with the old "drawn once" style get the entrance that replaced it. */
export function modernizeLayer(item) {
  if (item.kind !== 'trazo' || item.style !== 'unavez') return item;
  const seconds = 5 / (item.speed > 0 ? item.speed : 1);
  return {
    ...item,
    style: 'fija',
    anim: { ...item.anim, in: { k: 'draw', d: +Math.min(60, seconds).toFixed(1) } },
  };
}
