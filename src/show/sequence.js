/**
 * Groups whose lines are drawn one layer after another.
 */
import { state } from '../core/state.js';
import { groupMembers, groupOf } from '../layers/groups.js';
import { placedLines } from '../layers/transform.js';
import { DRAWING_SECONDS } from '../lines/draw.js';
import { distance } from '../math/geometry.js';

/** The smallest drawing of a group takes this part of the time of the biggest one. */
const SHORTEST = 0.15;

/** Lengths already measured, with what they came from. */
const lengths = new WeakMap();

function lineLength(layer) {
  const { lines, path } = layer,
    quad = layer.quad.join(),
    known = lengths.get(layer);
  if (known && known.lines === lines && known.path === path && known.quad === quad)
    return known.length;
  let length = 0;
  for (const { p } of placedLines(layer))
    for (let i = 1; i < p.length; i++) length += distance(p[i], p[i - 1]);
  lengths.set(layer, { lines, path, quad, length });
  return length;
}

/** Layers of a group that take turns. One with a time of its own keeps it. */
export const turnsOf = (id) =>
  groupMembers(id).filter(
    (layer) => layer.kind === 'trazo' && layer.style === 'unavez' && layer.on && !layer.a,
  );

/** Layers that are drawn in turns with this one, back to front, or just itself. */
export function drawnTogether(layer) {
  const turns = groupOf(layer)?.inOrder ? turnsOf(layer.groupId) : [];
  return turns.includes(layer) ? turns : [layer];
}

/** Second of its own drawing at which a layer of lines is, waiting for its turn. */
export function drawingTime(layer) {
  if (layer.style !== 'unavez' || !state.layers.includes(layer)) return layer.effectTime;
  const turns = drawnTogether(layer);
  if (turns.length < 2) return layer.effectTime;
  const speed = (one) => Math.max(0.05, one.speed ?? 1),
    longest = Math.max(...turns.map(lineLength)) || 1,
    share = (one) => Math.max(SHORTEST, lineLength(one) / longest);
  let wait = 0;
  for (const one of turns) {
    if (one === layer) break;
    wait += (DRAWING_SECONDS * share(one)) / speed(one);
  }
  return Math.max(0, layer.effectTime - wait * speed(layer)) / share(layer);
}
