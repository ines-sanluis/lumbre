/**
 * Turns a stroke made by hand into a few nodes, so that it can be edited later.
 */

/** Distance from a point to the segment between two others. */
function distanceToSegment([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax,
    dy = by - ay,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Removes the points that are closer than `tolerance` to the line without them. */
export function simplifyStroke(points, tolerance) {
  if (points.length < 3) return points;
  const first = points[0],
    last = points.at(-1);
  let far = 0,
    at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToSegment(points[i], first, last);
    if (d > far) [far, at] = [d, i];
  }
  if (far <= tolerance) return [first, last];
  return [
    ...simplifyStroke(points.slice(0, at + 1), tolerance).slice(0, -1),
    ...simplifyStroke(points.slice(at), tolerance),
  ];
}
