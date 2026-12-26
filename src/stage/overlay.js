/**
 * SVG drawn on top of the photo: handles, points and tool previews.
 */
import { loupeCanvas, overlaySvg, stageEl } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { coversPhoto } from '../layers/kinds.js';
import { selectionBox, singleLayer } from '../layers/transform.js';
import { joinSegments, lineSegments } from '../lines/geometry.js';
import { homography } from '../math/linear.js';
import { projectedPosition } from '../projector/warp.js';
import { isAligning, photoToStage, view } from './view.js';
import { brushRadius } from '../tools/brush.js';
import { currentLine } from '../tools/lines.js';
import { shapeBox, shapeOutline } from '../tools/shapes.js';

/** Redraws the SVG on top of the photo: points, handles, outlines and tool previews. */
export function renderOverlay() {
  if (!state.photo) return;
  let h = '';
  const mk = (x, y, i, sel, ok) =>
    `<g data-p="${i}" style="cursor:grab"><circle cx="${x}" cy="${y}" r="20" fill="transparent"/><path d="M${x - 15} ${y}h30M${x} ${y - 15}v30" stroke="#000" stroke-width="4"/><path d="M${x - 15} ${y}h30M${x} ${y - 15}v30" stroke="${sel ? '#fff' : '#ff6b86'}" stroke-width="2"/><circle cx="${x + 17}" cy="${y - 17}" r="12" fill="${ok ? '#74e0b4' : sel ? '#fff' : '#ff6b86'}"/><text class="pn" x="${x + 17}" y="${y - 17}">${i + 1}</text></g>`;
  if (state.step === 2)
    state.points.forEach(
      (point, i) => (h += mk(...photoToStage(point.x, point.y), i, i === state.selectedPoint)),
    );
  if (isAligning()) {
    h += `<rect x="${view.x}" y="${view.y}" width="${view.w}" height="${view.h}" fill="none" stroke="#31464b" stroke-width="2"/>`;
    state.points.forEach((point, i) => {
      const o = projectedPosition(point);
      h += mk(
        view.x + o[0] * view.w,
        view.y + o[1] * view.h,
        i,
        i === state.selectedPoint,
        !!point.o,
      );
    });
  }
  const out = (layer, c) => {
    let P = layer.quad;
    if (layer.poly || layer.round) {
      const project = homography(
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        layer.quad,
      );
      if (project)
        P = (
          layer.poly ||
          Array.from(
            {
              length: 40,
            },
            (_, i) => [
              0.5 + 0.5 * Math.cos((i / 40) * 6.2832),
              0.5 + 0.5 * Math.sin((i / 40) * 6.2832),
            ],
          )
        ).map((q) => project(q[0], q[1]));
    }
    return `<polygon points="${P.map((p) => photoToStage(p[0], p[1])).join(' ')}" fill="none" stroke="${c}" stroke-width="2" pointer-events="none"/>`;
  };
  if (state.step === 3 || state.step === 5)
    state.layers.forEach((layer, k) => {
      if (layer.on && !coversPhoto(layer) && (state.step === 5 || layer.poly || layer.round))
        h += out(layer, k === state.selectedLayer ? '#74e0b4' : '#a3b5b480');
    });
  if (runtime.dropTarget)
    h += out(runtime.dropTarget, '#ffc845').replace('stroke-width="2"', 'stroke-width="6"');
  if (state.step === 3) {
    state.blockedAreas.forEach(
      (m) =>
        (h += `<polygon points="${m.map((p) => photoToStage(...p)).join(' ')}" fill="#0008" stroke="#a3b5b4" stroke-dasharray="6 5"/>`),
    );
    if (state.shapeTool && runtime.drag && runtime.drag.kind === 'shape') {
      const q = shapeBox(state.shapeTool, runtime.drag.from, runtime.drag.to, runtime.drag.even);
      if (q.w && q.h)
        h += `<polygon points="${shapeOutline(state.shapeTool, q.w / q.h)
          .map((p) => photoToStage(q.x + p[0] * q.w, q.y + p[1] * q.h))
          .join(' ')}" fill="#74e0b433" stroke="#74e0b4" stroke-width="2.5"/>`;
    }
    if (state.lineTool) {
      const tool = state.lineTool,
        lz = runtime.drag && runtime.drag.kind === 'node',
        pl = (q) => q.map((p) => photoToStage(p[0], p[1]).map((v) => v.toFixed(1))).join(' ');
      tool.L.forEach((l) => {
        if (l.n.length > 1)
          for (const [c, w] of [
            ['#000', 6],
            ['#38e0d0', 3],
          ])
            h += `<polyline points="${pl(joinSegments(lineSegments(l, tool.join, lz)))}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
      });
      const C = currentLine().n;
      if (C.length && tool.at && !lz)
        h += `<polyline points="${pl([C[C.length - 1], tool.at])}" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="5 5"/>`;
      tool.L.forEach((l, i) =>
        l.n.forEach((p, j) => {
          const a = photoToStage(p[0], p[1]),
            on = tool.a && tool.a[0] === i && tool.a[1] === j,
            f = i === tool.L.length - 1 && !j && l.n.length > 2;
          h += `<circle cx="${a[0]}" cy="${a[1]}" r="${f ? 8 : on ? 7 : 5}" fill="${on ? '#fff' : f ? '#74e0b4' : '#0f1719'}" stroke="${on ? '#ff6b86' : '#fff'}" stroke-width="2"/>`;
        }),
      );
    }
    if (state.brush) {
      const tool = state.brush,
        g = (q) => {
          const c = q.e ? '#000' : '#fff',
            w = q.r * 2 * view.s;
          return q.p.length < 2
            ? `<circle cx="${photoToStage(...q.p[0])[0]}" cy="${photoToStage(...q.p[0])[1]}" r="${w / 2}" fill="${c}"/>`
            : `<polyline points="${q.p.map((p) => photoToStage(p[0], p[1]).map((v) => v.toFixed(1))).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
        };
      h += `<mask id="bm" maskUnits="userSpaceOnUse" x="0" y="0" width="9999" height="9999">${tool.s.map(g).join('')}</mask><rect width="9999" height="9999" fill="#74e0b4" fill-opacity=".6" mask="url(#bm)"/>`;
      if (tool.at) {
        const a = photoToStage(...tool.at);
        h += `<circle cx="${a[0]}" cy="${a[1]}" r="${brushRadius() * view.s}" fill="none" stroke="${tool.e ? '#ff6b86' : '#fff'}" stroke-width="2"/>`;
      }
    }
    if (state.freehandPath && state.freehandPath.length)
      h += `<polyline points="${state.freehandPath.map((p) => photoToStage(...p)).join(' ')}" fill="none" stroke="#ffc845" stroke-width="4"/>`;
    const layer = state.step === 3 ? selectionBox() : null;
    if (runtime.multiSelection.size > 1 && !state.selectedGroup)
      state.layers.forEach((i) => {
        if (runtime.multiSelection.has(i.id) && !coversPhoto(i)) h += out(i, '#74e0b4');
      });
    if (
      layer &&
      !state.areaPoints &&
      !state.freehandPath &&
      !state.brush &&
      !state.lineTool &&
      !state.shapeTool
    ) {
      const q = layer.quad.map((p) => photoToStage(...p));
      h += `<polygon data-m="1" points="${q.join(' ')}" fill="transparent" stroke="#74e0b4" stroke-width="2" style="cursor:move"/>`;
      const mx = (q[0][0] + q[1][0]) / 2,
        my = (q[0][1] + q[1][1]) / 2,
        ex = q[1][0] - q[0][0],
        ey = q[1][1] - q[0][1],
        el = Math.hypot(ex, ey) || 1,
        sd = my - (36 * Math.abs(ex)) / el < 4 && ex > 0 ? -1 : 1,
        rx = mx + (ey / el) * 36 * sd,
        ry = my - (ex / el) * 36 * sd;
      if (!layer.lock)
        h += `<path d="M${mx} ${my}L${rx} ${ry}" stroke="#74e0b4" stroke-width="2"/><circle data-r="1" cx="${rx}" cy="${ry}" r="12" fill="#74e0b4" stroke="#0f1719" stroke-width="2" style="cursor:grab"/><path d="M${rx - 4.5} ${ry + 2.5}a5 5 0 1 1 6.5 2.500M${rx - 6.5} ${ry - 1.5}l2 4 4-1.500" fill="none" stroke="#0f1719" stroke-width="1.8" stroke-linecap="round" pointer-events="none"/>`;
      if (!layer.lock && !(state.bendCorners && singleLayer()))
        q.forEach((a, i) => {
          const b = q[(i + 1) % 4],
            L = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (L > 64)
            h += `<rect data-e="${i}" x="${(a[0] + b[0]) / 2 - 7}" y="${(a[1] + b[1]) / 2 - 7}" width="14" height="14" rx="4" fill="#0f1719" stroke="#74e0b4" stroke-width="2.5" style="cursor:move"/>`;
        });
      if (!layer.lock)
        q.forEach(
          (p, i) =>
            (h += `<circle data-c="${i}" cx="${p[0]}" cy="${p[1]}" r="10" fill="#0f1719" stroke="#74e0b4" stroke-width="3" style="cursor:nwse-resize"/>`),
        );
    }
    if (state.areaPoints) {
      const q = state.areaPoints.map((p) => photoToStage(...p));
      h += `<polyline points="${q.join(' ')}" fill="#0008" stroke="#fff" stroke-width="2"/>`;
      q.forEach(
        (p, i) =>
          (h += `<circle cx="${p[0]}" cy="${p[1]}" r="${i ? 5 : 9}" fill="${i ? '#fff' : '#74e0b4'}"/>`),
      );
    }
  }
  overlaySvg.innerHTML = h;
  overlaySvg.style.cursor =
    state.lineTool || state.shapeTool
      ? 'crosshair'
      : state.brush
        ? 'none'
        : state.step === 2 || state.areaPoints || state.freehandPath
          ? 'crosshair'
          : 'default';
}

/** Magnifier shown while placing points. */
export function showLoupe(x, y) {
  if (state.step !== 2 && !state.lineTool) {
    loupeCanvas.hidden = true;
    return;
  }
  loupeCanvas.hidden = false;
  const ctx = loupeCanvas.getContext('2d'),
    r =
      (Math.max(state.photoWidth, state.photoHeight) * 0.035) /
      (state.lineTool ? Math.max(1, state.zoom * 0.8) : 1);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 340, 340);
  ctx.drawImage(state.photo, x - r, y - r, 2 * r, 2 * r, 0, 0, 340, 340);
  ctx.strokeStyle = '#ff6b86';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(170, 120);
  ctx.lineTo(170, 220);
  ctx.moveTo(120, 170);
  ctx.lineTo(220, 170);
  ctx.stroke();
  const [a, b] = photoToStage(x, y);
  loupeCanvas.style.left = (a + 200 > stageEl.clientWidth ? a - 200 : a + 30) + 'px';
  loupeCanvas.style.top = Math.max(0, Math.min(stageEl.clientHeight - 170, b - 190)) + 'px';
}
