import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

export const APP_URL = 'file://' + fileURLToPath(new URL('../dist/lumbre.html', import.meta.url));

/** Clicks a spot of the canvas, given as fractions of its size. */
export async function canvasPosition(page, x, y) {
  const box = await page.locator('#gl').boundingBox();
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}

export async function clickCanvas(page, x, y, options) {
  const p = await canvasPosition(page, x, y);
  await page.mouse.click(p.x, p.y, options);
}

export async function dragCanvas(page, from, to) {
  const a = await canvasPosition(page, ...from);
  const b = await canvasPosition(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
}

const STEPS = ['projector', 'add', 'fit', 'animate', 'show'];

/** Opens one of the five steps. */
export const openStep = (page, step) =>
  page.locator('#nav button').nth(STEPS.indexOf(step)).click();

/** Opens a tab of the right panel: 'layers' or 'library'. */
export const openTab = (page, tab) => page.click(tab === 'layers' ? '#tablay' : '#tablib');

/** Saves a copy from the project menu and returns its path. */
export async function saveCopy(page) {
  await page.click('#menu summary');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exp')]);
  return download.path();
}

/** Opens the app in the Add step. Returns the list where page errors are collected. */
export async function openApp(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // The guide opens by itself only on the first visit.
  await page.addInitScript(() => localStorage.setItem('lumbre-guide', '1'));
  await page.goto(APP_URL);
  await openStep(page, 'add');
  await expect(page.locator('#empty')).toBeVisible();
  return errors;
}

/** Opens the projector window at a given size, as if it were full screen. */
export async function openProjector(page, context, width, height) {
  await openStep(page, 'projector');
  const [projector] = await Promise.all([context.waitForEvent('page'), page.click('#open')]);
  await projector.setViewportSize({ width, height });
  // Emulating a size also emulates a screen of that size, so there is nothing to click.
  await expect(projector.locator('#i')).toBeHidden();
  await expect(page.locator('#pchip')).toHaveText(`Projector ${width}×${height}`);
  await expect
    .poll(() => page.evaluate(() => lumbre.state.canvasWidth))
    .toBe(Math.round((1080 * width) / height));
  await openStep(page, 'add');
  return projector;
}

/** Center of a handle of the Fit step: '#ov' is the stage and '#s' the wall. */
export const handle = (page, svg, index) =>
  page.evaluate(
    ([svg, index]) => {
      const [, dot] = document.querySelectorAll(`${svg} g[data-w="${index}"] circle`);
      const box = dot.getBoundingClientRect();
      return [box.x + box.width / 2, box.y + box.height / 2];
    },
    [svg, index],
  );

export async function dragHandle(page, svg, index, to) {
  // A handle in a corner of the screen is centered just outside the window.
  const { width, height } = page.viewportSize(),
    [x, y] = await handle(page, svg, index),
    from = [Math.min(x, width - 1), Math.min(y, height - 1)];
  await page.mouse.move(...from);
  await page.mouse.down();
  // The handle keeps its distance to the pointer.
  await page.mouse.move(to[0] + from[0] - x, to[1] + from[1] - y, { steps: 4 });
  await page.mouse.up();
}

/** Color of some pixels of the page, as [r, g, b]. */
export async function pixels(page, points) {
  const shot = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ([data, points]) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3));
    },
    [shot, points],
  );
}

/** PNG file of a single color. */
export async function colorPicture(page, color, width = 1600, height = 900) {
  const data = await page.evaluate(
    ([color, width, height]) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      return canvas.toDataURL('image/png').split(',')[1];
    },
    [color, width, height],
  );
  return { name: 'color.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

export async function drawShape(page, shape, from, to) {
  await page.click('#tshape');
  await page.click(`[data-sh="${shape}"]`);
  await dragCanvas(page, from, to);
}

/** Reads a plain summary of the layers. */
export const layers = (page) =>
  page.evaluate(() =>
    lumbre.state.layers.map((layer) => ({
      kind: layer.kind,
      color: layer.color,
      tint: layer.tint,
      border: layer.border?.c,
      groupId: layer.groupId,
      quad: layer.quad,
      mesh: layer.mesh,
      lines: layer.lines,
    })),
  );
