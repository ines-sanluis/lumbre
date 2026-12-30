/**
 * The grid while adding and fitting things, and its colors.
 */
import { $, $$ } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { isShown } from '../layers/groups.js';
import { placedLines } from '../layers/transform.js';
import { layoutStage, canvasToStage, view } from '../stage/view.js';
import { render } from '../ui/render.js';

const SAVED_KEY = 'lumbre-grid';

/** True when the grid is drawn over the content, on the stage and on the wall. */
const isGridOver = () => state.grid.over && !runtime.peek && ['add', 'fit'].includes(state.step);

/** True when the content has to be seen on white, because the grid is black. */
const isOnWhite = () => isGridOver() && state.grid.inverted;

/** Light behind the content, from 0 to 1: chosen for the show, or for a black grid. */
export const backLight = () =>
  state.step === 'show' ? (state.backLight.on ? state.backLight.level : 0) : isOnWhite() ? 1 : 0;

/**
 * The grid over the content, as SVG for the overlay, which is also copied to the wall.
 * Each line has an edge of the other color, so it can be seen on anything.
 */
export function gridOverlay() {
  if (!isGridOver()) return '';
  const { inverted } = state.grid,
    [color, edge] = inverted ? ['#000', '#fff'] : ['#fff', '#000'],
    { x, y, w, h } = view;
  let thin = '';
  for (let i = 1; i < 16; i++) if (i !== 8) thin += `M${x + (w * i) / 16} ${y}v${h}`;
  for (let i = 1; i < 9; i++) thin += `M${x} ${y + (h * i) / 9}h${w}`;
  const strong = `M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}M${x + 1} ${y + 1}h${w - 2}v${h - 2}h${2 - w}z`,
    path = (d, stroke, width) =>
      `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
  // White lines of light cannot be seen on white: they are shown in black.
  let drawn = '';
  if (inverted)
    for (const layer of state.layers) {
      if (layer.kind !== 'trazo' || !isShown(layer)) continue;
      const width =
        (layer.lineWidth || 0.003) * Math.max(state.canvasWidth, state.canvasHeight) * view.s;
      for (const line of placedLines(layer))
        drawn += `<path d="M${line.p.map((p) => canvasToStage(...p).join(' ')).join('L')}${line.c ? 'z' : ''}" fill="none" stroke="#000" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  return `<g class="grid" pointer-events="none">${drawn}<g opacity=".55">${path(thin, edge, 2)}${path(thin, color, 1)}</g>${path(strong, edge, 3.5)}${path(strong, color, 1.5)}</g>`;
}

/** Shows or hides the grid over the content. */
export function toggleGrid() {
  if (!['add', 'fit'].includes(state.step)) return;
  state.grid.over = !state.grid.over;
  render();
}

function setInverted(inverted) {
  state.grid.inverted = inverted;
  try {
    localStorage.setItem(SAVED_KEY, inverted ? 'white' : 'black');
  } catch (e) {}
  render();
  layoutStage();
}

/** Renders the buttons of the grid. */
export function renderGridButtons() {
  const { over, inverted } = state.grid,
    mark = (button, on) => {
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', on);
    };
  $('#wmenu').hidden = !['add', 'fit'].includes(state.step);
  $('#wmenu summary').classList.toggle('on', over || state.wall === 'white');
  $('#gdt').checked = over;
  $('#gdil').hidden = !over;
  $('#gdi').checked = inverted;
  $$('#gdc button').forEach((button) =>
    mark(button, (button.dataset.grid === 'white') === inverted),
  );
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  try {
    state.grid.inverted = localStorage.getItem(SAVED_KEY) === 'white';
  } catch (e) {}
  // Without the focus on them, the keyboard shortcuts keep working.
  $('#gdt').onchange = (event) => {
    event.target.blur();
    toggleGrid();
  };
  $('#gdi').onchange = (event) => {
    event.target.blur();
    setInverted(event.target.checked);
  };
  $$('#gdc button').forEach(
    (button) => (button.onclick = () => setInverted(button.dataset.grid === 'white')),
  );
}
