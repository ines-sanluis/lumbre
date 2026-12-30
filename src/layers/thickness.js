/**
 * Thickness of lines and borders in pixels of the canvas, as it is seen on the wall. Layers
 * keep it as a fraction, so that it survives a change of projector.
 */
import { clamp, quadArea } from '../math/geometry.js';
import { placedLineWidth } from './transform.js';

const MAX_PX = 300;

/** Rounded to tenths, to be shown in a field. */
const round = (px) => Math.round(px * 10) / 10;

/** Pixels typed in a field, or null while it is empty or makes no sense. */
export const typedPixels = (input) => (+input.value > 0 ? clamp(+input.value, 0.1, MAX_PX) : null);

export const lineThickness = (layer) => round(placedLineWidth(layer));

export function setLineThickness(layer, px) {
  layer.lineWidth = ((layer.lineWidth || 0.003) * px) / placedLineWidth(layer);
}

/** Side of a square as large as the zone, which is what borders are measured with. */
const zoneSide = (layer) => Math.sqrt(quadArea(layer.quad) / 2) || 1;

export const borderThickness = (layer) => round(layer.border.w * zoneSide(layer));

/** Value of `border.w` that gives that many pixels. */
export const borderWidthFor = (layer, px) => px / zoneSide(layer);
