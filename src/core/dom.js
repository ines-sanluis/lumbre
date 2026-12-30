/**
 * Access to the page: query helpers and the canvases of the stage.
 */

/** Shorthand for document.querySelector. */
export const $ = (q) => document.querySelector(q);

/** Shorthand for document.querySelectorAll, as a real array. */
export const $$ = (q) => [...document.querySelectorAll(q)];

/** Space for the stage. */
export const stageBox = $('#stage');
/** The stage itself, which can be turned inside its space. */
export const stageEl = $('#spin');

export const guideCanvas = $('#ph');

export const previewCanvas = $('#gl');

export const overlaySvg = $('#ov');

export const loupeCanvas = $('#lup');

/** Downloads a blob as a file. */
export const download = (b, n) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = n;
  a.click();
};

export const pointerCanvas = $('#plc');
