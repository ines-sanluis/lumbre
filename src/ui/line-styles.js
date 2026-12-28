/**
 * Pictures to choose how a line or a border is animated. Each menu of styles in the HTML
 * keeps working underneath: the pictures only change its value.
 */
import { $$ } from '../core/dom.js';

const PATH = '<path d="M7 27C20 3 33 3 43 17S66 31 77 8" pathLength="100"/>';
const pickers = [];

/** Puts the pictures in place of a menu. */
function replaceMenu(select) {
  const grid = document.createElement('div');
  grid.className = 'lst';
  grid.setAttribute('role', 'group');
  const buttons = [...select.options]
    .filter((option) => option.value)
    .map((option) => {
      const button = document.createElement('button'),
        name = document.createElement('span');
      button.type = 'button';
      button.dataset.style = option.value;
      button.innerHTML = `<svg viewBox="0 0 84 34" aria-hidden="true">${PATH}${option.value === 'corre' ? PATH : ''}</svg>`;
      button.append(name);
      button.onclick = () => {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      };
      grid.append(button);
      return { button, name, option };
    });
  select.hidden = true;
  // Inside its label, a click on a picture would also count as one on the menu.
  select.closest('label').after(grid);
  pickers.push({ select, buttons });
}

/** Marks the current style. The names come from the menu, which is translated. */
export function renderLineStyles() {
  for (const { select, buttons } of pickers)
    for (const { button, name, option } of buttons) {
      const on = select.value === option.value;
      name.textContent = option.textContent;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', on);
    }
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $$('select.lines').forEach(replaceMenu);
}
