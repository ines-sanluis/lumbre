/**
 * Built-in effects. Each one is a pure function of time that draws on a 2D canvas, on
 * black.
 */
import { LIGHT_COLORS } from '../core/constants.js';
import { state } from '../core/state.js';
import { layerName } from '../layers/kinds.js';
import { drawLightLines } from '../lines/draw.js';
import { layerPolylines } from '../lines/geometry.js';
import { modulo } from '../math/geometry.js';
import { zoneEdgePoints } from '../render/masks.js';

/** Effects whose color can be changed, with their default color. */
export const DEFAULT_EFFECT_COLOR = {
  neon: '#ff4fd8',
  lluvia: '#8fd0ff',
  corazones: '#ff4f7b',
  burbujas: '#8fe3ff',
  brillo: '#ffd76a',
  luciernagas: '#d8ff6a',
  olas: '#2f9bff',
  humo: '#c9d4e6',
  espiral: '#b06bff',
  tunel: '#38e0d0',
  liso: '#ffb347',
  ojos: '#ffe45c',
};

/** Repeatable pseudo-random number in 0..1 from one or two seeds. */
export const pseudoRandom = (a, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + 3.3) * 43758.5453;
  return v - Math.floor(v);
};

export const glowSprites = new Map();

/** Soft round glow, drawn from a cached sprite because gradients are slow. */
export function drawGlow(ctx, x, y, r, col, a = 1) {
  let s = glowSprites.get(col);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 64;
    const q = s.getContext('2d'),
      g = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, col);
    g.addColorStop(0.35, col + '88');
    g.addColorStop(1, col + '00');
    q.fillStyle = g;
    q.fillRect(0, 0, 64, 64);
    if (glowSprites.size > 300) glowSprites.clear();
    glowSprites.set(col, s);
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  ctx.drawImage(s, x - r, y - r, 2 * r, 2 * r);
}

/** Filled circle. */
export const drawDot = (ctx, x, y, r) => {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, 7);
  ctx.fill();
};

/** Some effects use larger particles so that they read well on a wall. */
export const EFFECT_SCALE = {
  lluvia: 1.7,
  tormenta: 1.7,
  estrellas: 1.9,
  brillo: 2.1,
  confeti: 1.6,
  hojas: 1.5,
  corazones: 1.4,
  burbujas: 1.35,
  luciernagas: 1.5,
  disco: 1.5,
};

export const EFFECTS = {
  nieve(ctx, width, height, time, unit) {
    for (let i = 0; i < 120; i++) {
      const r = unit * (3 + 8 * pseudoRandom(i, 1)),
        x = modulo(pseudoRandom(i, 2) * width + Math.sin(time * 0.8 + i) * unit * 22, width),
        y =
          modulo(pseudoRandom(i, 3) + time * (0.05 + 0.09 * pseudoRandom(i, 1)), 1.06) * height -
          height * 0.03;
      ctx.fillStyle = i % 3 ? '#ffffff' : '#cfe4ff';
      drawDot(ctx, x, y, r);
    }
  },
  neon(ctx, width, height, time, unit, color, layer) {
    const E = zoneEdgePoints(layer),
      r = unit * 13;
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, a] of E) {
      const X = Math.min(width - r * 0.6, Math.max(r * 0.6, x * width)),
        Y = Math.min(height - r * 0.6, Math.max(r * 0.6, y * height)),
        b = 0.5 + 0.5 * Math.sin(a * 3 - time * 3);
      drawGlow(ctx, X, Y, r * (1 + b), color, 0.18 + 0.3 * b);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    for (const [x, y, a] of E) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(a * 3 - time * 3));
      drawDot(
        ctx,
        Math.min(width - r * 0.5, Math.max(r * 0.5, x * width)),
        Math.min(height - r * 0.5, Math.max(r * 0.5, y * height)),
        unit * 2.6,
      );
    }
  },
  fuego(ctx, width, height, time, unit) {
    ctx.globalCompositeOperation = 'lighter';
    const n = Math.min(230, Math.round((60 * width) / height) + 70);
    for (let i = 0; i < n; i++) {
      const T = 0.8 + pseudoRandom(i, 1) * 0.9,
        q = time / T + pseudoRandom(i),
        k = Math.floor(q),
        f = q - k,
        x = pseudoRandom(i, k + 2) * width,
        H =
          height *
          (0.45 + 0.65 * pseudoRandom(i, k + 5)) *
          (0.7 + 0.3 * Math.sin((x / width) * 9 + time)),
        y = height - f * H,
        r = height * 0.15 * (1 - f * 0.8),
        X = x + Math.sin(f * 6 + i) * unit * 16;
      drawGlow(
        ctx,
        X,
        y,
        r,
        f < 0.25 ? '#ffd45a' : f < 0.55 ? '#ff8a1f' : '#e8301a',
        (1 - f) * 0.75,
      );
    }
    for (let i = 0; i < 24; i++) {
      const f = modulo(time * 0.45 + pseudoRandom(i, 9), 1);
      ctx.fillStyle = '#ffd98a';
      ctx.globalAlpha = 1 - f;
      drawDot(
        ctx,
        pseudoRandom(i, 8) * width + Math.sin(time * 3 + i) * unit * 12,
        height - f * height,
        unit * 2.4,
      );
    }
  },
  lluvia(ctx, width, height, time, unit, color) {
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (let i = 0; i < 110; i++) {
      const v = 0.9 + pseudoRandom(i, 1) * 0.9,
        y = modulo(pseudoRandom(i, 2) + time * v, 1.15) * height,
        x = pseudoRandom(i, 3) * width,
        l = height * 0.07 * v;
      ctx.globalAlpha = 0.4 + 0.6 * pseudoRandom(i, 4);
      ctx.lineWidth = unit * (1.6 + 2 * pseudoRandom(i, 5));
      ctx.beginPath();
      ctx.moveTo(x, y - l);
      ctx.lineTo(x - l * 0.08, y);
      ctx.stroke();
      if (y > height * 0.97) {
        ctx.beginPath();
        ctx.ellipse(x, height - unit * 4, unit * 13, unit * 4, 0, 0, 7);
        ctx.stroke();
      }
    }
  },
  tormenta(ctx, width, height, time, unit) {
    EFFECTS.lluvia(ctx, width, height, time, unit, '#7fa8e8');
    const T = 4.2,
      k = Math.floor(time / T),
      f = time - k * T;
    if (f < 0.9) {
      const a = Math.pow(1 - f / 0.9, 1.6),
        x0 = width * (0.2 + 0.6 * pseudoRandom(k, 1));
      ctx.lineJoin = 'round';
      let P = [[x0, 0]];
      for (let i = 1; i <= 9; i++)
        P.push([P[i - 1][0] + (pseudoRandom(k, i + 4) - 0.5) * width * 0.16, (height * i) / 9.5]);
      for (const [l, o, q] of [
        [26, 0.16, '#8fb4ff'],
        [11, 0.4, '#c4d8ff'],
        [4, 1, '#ffffff'],
      ]) {
        ctx.lineWidth = l * unit;
        ctx.globalAlpha = a * o;
        ctx.strokeStyle = q;
        ctx.beginPath();
        P.forEach((p) => ctx.lineTo(p[0], p[1]));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(P[4][0], P[4][1]);
        ctx.lineTo(P[4][0] + width * 0.09, P[4][1] + height * 0.11);
        ctx.lineTo(P[4][0] + width * 0.12, P[4][1] + height * 0.24);
        ctx.stroke();
      }
    }
  },
  estrellas(ctx, width, height, time, unit) {
    for (let i = 0; i < 150; i++) {
      const b =
        0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * (0.6 + pseudoRandom(i, 1) * 2) + i), 2);
      ctx.globalAlpha = b;
      ctx.fillStyle = ['#fff', '#cfe0ff', '#ffe9b8'][i % 3];
      drawDot(
        ctx,
        pseudoRandom(i, 2) * width,
        pseudoRandom(i, 3) * height,
        unit * (1 + 3 * pseudoRandom(i, 4) ** 3),
      );
    }
    const T = 3.5,
      k = Math.floor(time / T),
      f = (time - k * T) / 1.1;
    if (f < 1) {
      const x = width * (0.15 + 0.5 * pseudoRandom(k, 7)) + f * width * 0.4,
        y = height * (0.08 + 0.3 * pseudoRandom(k, 8)) + f * height * 0.25;
      for (let i = 0; i < 24; i++)
        drawGlow(
          ctx,
          x - i * width * 0.007,
          y - i * height * 0.0044,
          unit * (9 - i * 0.33),
          '#ffffff',
          (1 - f) * (1 - i / 24),
        );
    }
  },
  confeti(ctx, width, height, time, unit) {
    for (let i = 0; i < 110; i++) {
      const y =
          modulo(pseudoRandom(i, 2) + time * (0.12 + 0.14 * pseudoRandom(i, 1)), 1.1) * height -
          height * 0.05,
        x = modulo(pseudoRandom(i, 3) * width + Math.sin(time * 1.5 + i) * unit * 30, width),
        a = time * (2 + 3 * pseudoRandom(i, 5)) + i;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.scale(1, Math.cos(a * 1.3));
      ctx.fillStyle = LIGHT_COLORS[i % 6];
      ctx.fillRect(-unit * 8, -unit * 5, unit * 16, unit * 10);
      ctx.restore();
    }
  },
  corazones(ctx, width, height, time, unit, color) {
    for (let i = 0; i < 26; i++) {
      const f = modulo(pseudoRandom(i, 2) + time * (0.07 + 0.07 * pseudoRandom(i, 1)), 1),
        z = unit * (14 + 30 * pseudoRandom(i, 4)) * (1 + 0.1 * Math.sin(time * 5 + i)),
        x = pseudoRandom(i, 3) * width + Math.sin(time + i * 2) * unit * 26,
        y = height * 1.1 - f * height * 1.25;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.25 * Math.sin(time + i));
      ctx.scale(z / 20, z / 20);
      ctx.globalAlpha = Math.min(1, (1 - f) * 3);
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.bezierCurveTo(-26, -2, -16, -22, 0, -9);
      ctx.bezierCurveTo(16, -22, 26, -2, 0, 16);
      ctx.fillStyle = i % 3 ? color : '#ffd0dc';
      ctx.fill();
      ctx.restore();
    }
  },
  burbujas(ctx, width, height, time, unit, color) {
    for (let i = 0; i < 38; i++) {
      const f = modulo(pseudoRandom(i, 2) + time * (0.05 + 0.09 * pseudoRandom(i, 1)), 1),
        r = unit * (8 + 34 * pseudoRandom(i, 4) ** 2),
        x = pseudoRandom(i, 3) * width + Math.sin(time * 1.3 + i) * unit * 18,
        y = height + r - f * (height + 2 * r);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = color;
      ctx.lineWidth = unit * 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      drawDot(ctx, x - r * 0.38, y - r * 0.4, r * 0.17);
    }
  },
  brillo(ctx, width, height, time, unit, color) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 190; i++) {
      const b = Math.pow(Math.max(0, Math.sin(time * (1 + 2 * pseudoRandom(i, 1)) + i * 2.4)), 8);
      if (b < 0.03) continue;
      const x = pseudoRandom(i, 2) * width,
        y = pseudoRandom(i, 3) * height,
        r = unit * (5 + 13 * pseudoRandom(i, 4)) * b;
      ctx.globalAlpha = b;
      ctx.fillStyle = i % 4 ? color : '#ffffff';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const z = k % 2 ? r * 0.2 : r,
          a = (k * Math.PI) / 4;
        ctx.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z);
      }
      ctx.fill();
    }
  },
  luciernagas(ctx, width, height, time, unit, color) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34; i++) {
      const x = width * (0.5 + 0.48 * Math.sin(time * (0.11 + 0.12 * pseudoRandom(i, 1)) + i * 7)),
        y = height * (0.5 + 0.47 * Math.sin(time * (0.13 + 0.1 * pseudoRandom(i, 2)) + i * 3.1)),
        b = 0.5 + 0.5 * Math.sin(time * (1 + pseudoRandom(i, 3)) + i);
      drawGlow(ctx, x, y, unit * 26 * (0.6 + 0.4 * b), color, 0.15 + 0.85 * b * b);
      ctx.globalAlpha = 0.3 + 0.7 * b;
      ctx.fillStyle = '#fff';
      drawDot(ctx, x, y, unit * 3);
    }
  },
  ojos(ctx, width, height, time, unit, color) {
    const g = [];
    for (let i = 0; i < 60 && g.length < 11; i++) {
      const r = unit * (24 + 26 * pseudoRandom(i, 1)),
        x = r * 2.4 + pseudoRandom(i, 2) * (width - r * 4.8),
        y = r * 1.4 + pseudoRandom(i, 3) * (height - r * 2.8);
      if (
        width < r * 4.8 ||
        g.some(
          (event) =>
            Math.abs(event[0] - x) < (event[2] + r) * 2.3 &&
            Math.abs(event[1] - y) < (event[2] + r) * 1.2,
        )
      )
        continue;
      g.push([x, y, r, i]);
    }
    const gx = Math.sin(time * 0.7) * 0.4,
      gy = Math.cos(time * 0.5) * 0.25;
    for (const [x, y, r, i] of g) {
      const f = modulo(time + pseudoRandom(i, 5) * 5, 3.2 + pseudoRandom(i, 6) * 2.5),
        o = f < 0.22 ? Math.abs(f / 0.11 - 1) : 1;
      for (const k of [-1, 1]) {
        ctx.fillStyle = i % 2 ? color : '#ffffff';
        ctx.beginPath();
        ctx.ellipse(x + k * r * 1.05, y, r * 0.92, Math.max(r * 0.05, r * o), 0, 0, 7);
        ctx.fill();
        if (o > 0.3) {
          ctx.fillStyle = '#101018';
          ctx.beginPath();
          ctx.ellipse(x + k * r * 1.05 + gx * r, y + gy * r, r * 0.4, r * 0.45 * o, 0, 0, 7);
          ctx.fill();
          ctx.fillStyle = '#fff';
          drawDot(ctx, x + k * r * 1.05 + gx * r - r * 0.13, y + gy * r - r * 0.16, r * 0.12);
        }
      }
    }
  },
  hojas(ctx, width, height, time, unit) {
    for (let i = 0; i < 34; i++) {
      const f = modulo(pseudoRandom(i, 2) + time * (0.05 + 0.06 * pseudoRandom(i, 1)), 1),
        x = pseudoRandom(i, 3) * width + Math.sin(time * 1.1 + i) * unit * 70,
        y = f * height * 1.2 - height * 0.1,
        z = unit * (17 + 17 * pseudoRandom(i, 4));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(time * 1.1 + i) * 1.1 + i);
      ctx.fillStyle = ['#ff8a2b', '#ffc23d', '#e8492f', '#c9742a'][i % 4];
      ctx.beginPath();
      ctx.moveTo(0, -z);
      ctx.quadraticCurveTo(z * 0.95, -z * 0.2, 0, z);
      ctx.quadraticCurveTo(-z * 0.95, -z * 0.2, 0, -z);
      ctx.fill();
      ctx.strokeStyle = '#5c2a12';
      ctx.lineWidth = unit * 2;
      ctx.beginPath();
      ctx.moveTo(0, -z * 0.7);
      ctx.lineTo(0, z * 1.3);
      ctx.stroke();
      ctx.restore();
    }
  },
  aurora(ctx, width, height, time) {
    ctx.globalCompositeOperation = 'lighter';
    const n = 70;
    for (let l = 0; l < 3; l++)
      for (let i = 0; i < n; i++) {
        const x = (i / n) * width,
          y =
            height * (0.38 + 0.1 * l) +
            height * 0.13 * Math.sin(i * 0.09 + time * 0.5 + l * 2) +
            height * 0.05 * Math.sin(i * 0.23 - time * 0.8),
          H = height * (0.34 + 0.14 * Math.sin(i * 0.31 + time + l)),
          g = ctx.createLinearGradient(0, y - H, 0, y + height * 0.08),
          q = ['#36f5a2', '#3fc8ff', '#b25cff'][l];
        g.addColorStop(0, q + '00');
        g.addColorStop(0.75, q);
        g.addColorStop(1, q + '00');
        ctx.globalAlpha = 0.34 + 0.2 * Math.sin(i * 0.5 + time * 1.5 + l);
        ctx.fillStyle = g;
        ctx.fillRect(x, y - H, width / n + 1, H + height * 0.08);
      }
  },
  arcoiris(ctx, width, height, time) {
    const n = 28,
      d = width + height;
    for (let i = 0; i < n + 2; i++) {
      ctx.fillStyle = `hsl(${modulo((i * 360) / 14 - time * 50, 360)} 95% 58%)`;
      const x = (i * d) / n - height;
      ctx.beginPath();
      ctx.moveTo(x, height);
      ctx.lineTo(x + d / n + 1, height);
      ctx.lineTo(x + d / n + 1 + height, 0);
      ctx.lineTo(x + height, 0);
      ctx.fill();
    }
  },
  olas(ctx, width, height, time, unit, color) {
    for (let l = 0; l < 5; l++) {
      const y = height * (0.16 + l * 0.18);
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let i = 0; i <= 40; i++) {
        const x = (i / 40) * width;
        ctx.lineTo(
          x,
          y +
            height * 0.045 * Math.sin(i * 0.34 + time * (1.1 + l * 0.25) * (l % 2 ? 1 : -1) + l) +
            height * 0.02 * Math.sin(i * 0.8 + time * 2),
        );
      }
      ctx.lineTo(width, height);
      ctx.fill();
      ctx.fillStyle = l % 2 ? 'rgba(255,255,255,.18)' : 'rgba(0,10,60,.3)';
      ctx.fill();
      ctx.strokeStyle = '#e8f8ff';
      ctx.lineWidth = unit * 4;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const x = (i / 40) * width;
        ctx.lineTo(
          x,
          y +
            height * 0.045 * Math.sin(i * 0.34 + time * (1.1 + l * 0.25) * (l % 2 ? 1 : -1) + l) +
            height * 0.02 * Math.sin(i * 0.8 + time * 2),
        );
      }
      ctx.stroke();
    }
  },
  lava(ctx, width, height, time) {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, '#7a1fb0');
    g.addColorStop(1, '#d8246a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    const m = Math.min(width, height);
    for (const [z, q] of [
      [1.16, '#ff7a2b'],
      [1, '#ffc24a'],
    ])
      for (let i = 0; i < 13; i++) {
        const x = width * (0.08 + 0.84 * pseudoRandom(i, 1)) + Math.sin(time * 0.5 + i) * m * 0.07,
          y = height * (0.5 + 0.55 * Math.sin(time * (0.16 + 0.16 * pseudoRandom(i, 2)) + i * 2.3)),
          r = m * (0.07 + 0.11 * pseudoRandom(i, 3)) * z,
          k = 1 + 0.16 * Math.sin(time * 1.2 + i);
        ctx.fillStyle = q;
        ctx.beginPath();
        ctx.ellipse(x, y, r / k, r * k, 0, 0, 7);
        ctx.fill();
      }
  },
  humo(ctx, width, height, time, unit, color) {
    for (let i = 0; i < 44; i++) {
      const f = modulo(pseudoRandom(i, 2) + time * (0.05 + 0.05 * pseudoRandom(i, 1)), 1),
        x = pseudoRandom(i, 3) * width + Math.sin(f * 5 + i) * width * 0.07,
        y = height * (1.1 - f * 1.2),
        r = Math.min(width, height) * (0.12 + 0.3 * f);
      drawGlow(ctx, x, y, r, color, 0.55 * Math.sin(f * Math.PI));
    }
  },
  disco(ctx, width, height, time, unit) {
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 9; k++)
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * 6.283 + time * 0.35 * (k % 2 ? 1 : -1) + k * 0.4,
          r = (0.1 + k * 0.115) * Math.hypot(width, height) * 0.62,
          x = width / 2 + Math.cos(a) * r,
          y = height / 2 + Math.sin(a) * r * 0.8;
        if (x < -40 || y < -40 || x > width + 40 || y > height + 40) continue;
        drawGlow(
          ctx,
          x,
          y,
          unit * (17 + k * 3.4),
          LIGHT_COLORS[(i + k) % 6],
          0.65 + 0.3 * Math.sin(time * 1.6 + i * 2 + k),
        );
      }
  },
  ecu(ctx, width, height, time) {
    const n = Math.max(6, Math.min(28, Math.round((14 * width) / height))),
      b = width / n,
      m = 14;
    for (let i = 0; i < n; i++) {
      const v = Math.min(
          1,
          0.18 +
            0.8 *
              Math.abs(
                Math.sin(time * 2.3 + i * 0.7) * Math.sin(time * 1.3 + i * 1.9) +
                  0.25 * Math.sin(time * 5 + i),
              ),
        ),
        k = Math.ceil(v * m);
      for (let j = 0; j < k; j++) {
        ctx.fillStyle = `hsl(${150 - j * 11} 95% 58%)`;
        ctx.fillRect(
          i * b + b * 0.12,
          height - ((j + 1) * height) / m + (height / m) * 0.14,
          b * 0.76,
          (height / m) * 0.72,
        );
      }
    }
  },
  espiral(ctx, width, height, time, unit, color) {
    const R = Math.hypot(width, height) / 2,
      n = 6;
    ctx.translate(width / 2, height / 2);
    ctx.rotate(time * 0.8);
    for (let k = 0; k < n; k++) {
      ctx.rotate(6.2832 / n);
      ctx.fillStyle = k % 2 ? color : '#ffffff';
      ctx.beginPath();
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * 2.6;
        ctx.lineTo((Math.cos(a) * R * i) / 26, (Math.sin(a) * R * i) / 26);
      }
      for (let i = 26; i >= 0; i--) {
        const a = (i / 26) * 2.6 + 0.5;
        ctx.lineTo((Math.cos(a) * R * i) / 26, (Math.sin(a) * R * i) / 26);
      }
      ctx.fill();
    }
  },
  tunel(ctx, width, height, time, unit, color) {
    ctx.translate(width / 2, height / 2);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const f = modulo(i / n + time * 0.16, 1),
        z = f * f * 1.25;
      ctx.save();
      ctx.rotate(f * 1.1);
      ctx.globalAlpha = Math.min(1, f * 3);
      ctx.strokeStyle = (Math.floor(time * 0.16 * n) - i) % 2 ? color : '#ffffff';
      ctx.lineWidth = unit * (2 + 20 * f);
      ctx.strokeRect(-width * z * 0.62, -height * z * 0.62, width * z * 1.24, height * z * 1.24);
      ctx.restore();
    }
  },
  liso(ctx, width, height, time, unit, color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
  },
};

/**
 * Draws one frame of a generated layer (effect, text, lines or empty-zone pattern) on
 * its canvas.
 */
export function drawEffect(layer, t) {
  const ctx = layer.el.getContext('2d'),
    w = layer.el.width,
    h = layer.el.height;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  if (EFFECTS[layer.kind]) {
    ctx.save();
    EFFECTS[layer.kind](
      ctx,
      w,
      h,
      t,
      (Math.sqrt(w * h) / 800) * (EFFECT_SCALE[layer.kind] || 1),
      layer.color || DEFAULT_EFFECT_COLOR[layer.kind] || '#ffffff',
      layer,
    );
    ctx.restore();
    return;
  }
  if (layer.kind === 'vacia') {
    const n = state.layers.indexOf(layer),
      q = LIGHT_COLORS[(n < 0 ? 0 : n) % 6],
      z = 80;
    ctx.fillStyle = '#1c2b33';
    for (let y = 0; y < h; y += z)
      for (let x = 0; x < w; x += z) if (((x + y) / z) % 2) ctx.fillRect(x, y, z, z);
    ctx.strokeStyle = q;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.fillStyle = q;
    ctx.font = '800 74px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(layerName(layer), w / 2, h / 2, w * 0.86);
  } else if (layer.kind === 'nieve') {
    ctx.fillStyle = '#e8f1ff';
    for (let i = 0; i < 130; i++) {
      const a = Math.sin(i * 127.1) * 43758.5,
        b = Math.sin(i * 311.7) * 24634.6,
        r = 1.2 + (3 * (i % 7)) / 7,
        x = ((a - Math.floor(a)) * w + 18 * Math.sin(t * 0.8 + i) + w) % w,
        y = ((b - Math.floor(b)) * h + t * (26 + r * 20)) % h;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
  } else if (layer.kind === 'fuegos') {
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 5; j++) {
      const T = 2.6,
        q = t / T + j * 0.2,
        n = Math.floor(q),
        d = (q - n) * T,
        R = (a) => {
          const v = Math.sin((n * 7 + j * 31 + a) * 127.1) * 43758.5;
          return v - Math.floor(v);
        },
        x = w * (0.12 + 0.76 * R(1)),
        y = h * (0.12 + 0.4 * R(2)),
        col = LIGHT_COLORS[Math.floor(R(3) * 6)];
      if (d < 0.7) {
        ctx.fillStyle = '#ffe9b0';
        ctx.beginPath();
        ctx.arc(x, h - (h - y) * Math.sin((d / 0.7) * 1.57), 3, 0, 7);
        ctx.fill();
      } else {
        const u = (d - 0.7) / 1.9;
        ctx.fillStyle = col;
        ctx.globalAlpha = 1 - u;
        for (let i = 0; i < 54; i++) {
          const a = i * 2.399,
            v = h * 0.24 * (0.35 + 0.65 * R(i + 9)) * (1 - Math.exp(-3 * u));
          ctx.beginPath();
          ctx.arc(
            x + Math.cos(a) * v,
            y + Math.sin(a) * v + h * 0.12 * u * u,
            3.4 * (1 - u * 0.6),
            0,
            7,
          );
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
  } else if (layer.kind === 'texto') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let z = h * 0.57;
    ctx.font = `800 ${z}px ui-rounded,system-ui`;
    z = Math.min(z, (z * w * 0.92) / Math.max(1, ctx.measureText(layer.text).width));
    ctx.font = `800 ${z}px ui-rounded,system-ui`;
    ctx.shadowColor = layer.color;
    ctx.shadowBlur = 24 + 14 * Math.sin(t * 2.5);
    ctx.fillStyle = layer.color;
    ctx.fillText(layer.text, w / 2, h / 2);
    ctx.shadowBlur = 0;
  } else if (layer.kind === 'trazo') {
    const k = w / state.photoWidth,
      L = layerPolylines(layer).map((l) => ({
        c: l.c,
        p: l.p.map((p) => [p[0] * k, p[1] * k]),
      }));
    drawLightLines(
      ctx,
      L,
      layer.color || '#ffc845',
      (layer.lineWidth || 0.003) * Math.max(w, h),
      layer.style || 'corre',
      t,
      layer.glow ?? 1,
      layer.sharp,
    );
  } else if (layer.fit || state.freeform) {
    ctx.globalCompositeOperation = 'lighter';
    const r = Math.sqrt(w * h) * 0.055;
    for (let i = 0; i < 46; i++) {
      const x = pseudoRandom(i, 1) * w,
        y = pseudoRandom(i, 2) * h,
        b = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7));
      drawGlow(ctx, x, y, r, LIGHT_COLORS[i % 6], b);
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = b;
      drawDot(ctx, x, y, r * 0.16);
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.globalCompositeOperation = 'lighter';
    const k = w / state.photoWidth;
    state.points.forEach((point, i) => {
      const x = point.x * k,
        y = point.y * k,
        r = w * 0.035,
        b = 0.6 + 0.4 * Math.sin(t * 2.2 + i * 1.7),
        g = ctx.createRadialGradient(x, y, 0, x, y, r),
        q = LIGHT_COLORS[i % 6];
      g.addColorStop(0, '#fff');
      g.addColorStop(0.22, q);
      g.addColorStop(1, '#0000');
      ctx.globalAlpha = b;
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    });
    ctx.globalAlpha = 1;
  }
}
