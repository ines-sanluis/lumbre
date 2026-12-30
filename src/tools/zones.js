/**
 * Free corners, freehand lines and blocked areas.
 */
import { seenAt, uprightPoint, uprightQuad } from '../layers/upright.js';
import { setFreehand } from './freehand.js';
import { $ } from '../core/dom.js';
import { recordUndo } from '../core/history.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { addLayer } from '../layers/content.js';
import { mediaById } from '../media/library.js';
import { scheduleSave } from '../project/storage.js';
import { render } from '../ui/render.js';

/** Closes the area being drawn, as a zone or as a blocked area. */
export function closeArea() {
  if (state.drawingZone) {
    const q = state.areaPoints;
    state.areaPoints = null;
    state.drawingZone = false;
    if (q && q.length > 2) addZoneFromPoints(q);
    render();
    return scheduleSave();
  }
  if (state.areaPoints && state.areaPoints.length > 2) {
    recordUndo();
    state.blockedAreas.push(state.areaPoints);
    state.maskVersion++;
  }
  state.areaPoints = null;
  render();
  scheduleSave();
}

/** Next free name for a zone. */
export const nextZoneName = () => {
  let n = 1;
  while (
    state.layers.some(
      (layer) =>
        layer.name ===
        tr('Zona {n}', {
          n,
        }),
    )
  )
    n++;
  return tr('Zona {n}', {
    n,
  });
};

/**
 * Creates a zone from clicked corners: a perspective quad for four, a polygon
 * otherwise.
 */
export function addZoneFromPoints(p) {
  recordUndo();
  const o = {
    fit: 'cover',
    name: nextZoneName(),
  };
  let q = null;
  if (p.length === 4) {
    const c = [0, 1].map((a) => p.reduce((t, v) => t + v[a], 0) / 4);
    q = [...p].sort(
      (a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]),
    );
    let k = 0;
    q.forEach((v, i) => {
      // Starting at the corner seen at the top left.
      const [a, b] = [seenAt(v), seenAt(q[k])];
      if (a[0] + a[1] < b[0] + b[1]) k = i;
    });
    q = [...q.slice(k), ...q.slice(0, k)];
    if (
      !q.every((a, i) => {
        const b = q[(i + 1) % 4],
          d = q[(i + 2) % 4];
        return (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]) > 0;
      })
    )
      q = null;
  }
  if (q) o.quad = q;
  else {
    const X = p.map((v) => v[0]),
      Y = p.map((v) => v[1]),
      x = Math.min(...X),
      y = Math.min(...Y),
      w = Math.max(...X) - x || 1,
      h = Math.max(...Y) - y || 1;
    o.quad = uprightQuad(x, y, w, h);
    o.poly = p.map((v) => uprightPoint([(v[0] - x) / w, (v[1] - y) / h]));
  }
  addLayer(mediaById(null), o);
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#pen').onclick = () => {
    setFreehand(!state.freehandPath);
    state.areaPoints = null;
    render();
  };
  $('#zone').onclick = () => {
    state.freehandPath = null;
    const w = state.areaPoints && state.drawingZone;
    state.areaPoints = w ? null : [];
    state.drawingZone = !w;
    render();
  };
  $('#mask').onclick = () => {
    state.freehandPath = null;
    const w = state.areaPoints && !state.drawingZone;
    state.drawingZone = false;
    state.areaPoints = w ? null : [];
    render();
  };
  $('#unmask').onclick = () => {
    recordUndo();
    state.blockedAreas = [];
    state.maskVersion++;
    render();
    scheduleSave();
  };
}
