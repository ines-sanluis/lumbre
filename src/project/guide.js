/**
 * Exports the marked points as a PNG guide, for use in other mapping software.
 */
import { $ } from '../core/dom.js';
import { state } from '../core/state.js';
import { language } from '../i18n/index.js';

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#guide').onclick = () => {
    const canvas = document.createElement('canvas');
    canvas.width = state.photoWidth;
    canvas.height = state.photoHeight;
    const ctx = canvas.getContext('2d'),
      u = Math.max(state.photoWidth, state.photoHeight) / 100;
    ctx.fillRect(0, 0, state.photoWidth, state.photoHeight);
    ctx.strokeStyle = '#ff6b86';
    ctx.lineWidth = u * 0.4;
    ctx.strokeRect(u * 0.2, u * 0.2, state.photoWidth - u * 0.4, state.photoHeight - u * 0.4);
    state.points.forEach((point, i) => {
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.arc(point.x, point.y, u * 1.3, 0, 7);
      ctx.moveTo(point.x - u * 2, point.y);
      ctx.lineTo(point.x + u * 2, point.y);
      ctx.moveTo(point.x, point.y - u * 2);
      ctx.lineTo(point.x, point.y + u * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffc845';
      ctx.font = `700 ${u * 2.4}px system-ui`;
      ctx.fillText(i + 1, point.x + u * 1.7, point.y - u * 1.5);
    });
    canvas.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = language === 'en' ? 'lumbre-guide.png' : 'guia-lumbre.png';
      a.click();
    });
  };
}
