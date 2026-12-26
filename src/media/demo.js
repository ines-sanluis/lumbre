/**
 * Drawn example scene, for trying the app without a photo.
 */
import { $ } from '../core/dom.js';
import { setPhoto } from './files.js';

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#demo').onclick = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#cfc8ba';
    ctx.fillRect(0, 0, 1600, 1000);
    ctx.fillStyle = '#8a5a3c';
    ctx.fillRect(0, 850, 1600, 150);
    ctx.fillStyle = '#1c2023';
    ctx.fillRect(180, 300, 620, 370);
    ctx.fillStyle = '#2b3136';
    ctx.fillRect(200, 320, 580, 330);
    ctx.fillStyle = '#7a3f2c';
    ctx.fillRect(140, 690, 700, 190);
    ctx.fillStyle = '#6b4327';
    ctx.fillRect(1165, 820, 50, 90);
    ctx.fillStyle = '#2f6b45';
    [
      [190, 420, 130],
      [360, 600, 210],
      [540, 840, 290],
    ].forEach(([a, b, w]) => {
      ctx.beginPath();
      ctx.moveTo(1190, a);
      ctx.lineTo(1190 + w, b);
      ctx.lineTo(1190 - w, b);
      ctx.fill();
    });
    [
      [1190, 185, '#e2b33c'],
      [1130, 370, '#c8323f'],
      [1260, 400, '#e2b33c'],
      [1060, 570, '#c8323f'],
      [1310, 560, '#c8323f'],
      [1000, 790, '#e2b33c'],
      [1190, 740, '#c8323f'],
      [1390, 800, '#c8323f'],
    ].forEach(([a, b, q]) => {
      ctx.fillStyle = q;
      ctx.beginPath();
      ctx.arc(a, b, 20, 0, 7);
      ctx.fill();
    });
    canvas.toBlob((b) => setPhoto(b));
  };
}
