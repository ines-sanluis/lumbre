import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

export const APP_URL = 'file://' + fileURLToPath(new URL('../dist/lumbre.html', import.meta.url));

/** Clicks a spot of the photo, given as fractions of its size. */
export async function photoPosition(page, x, y) {
  const box = await page.locator('#gl').boundingBox();
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}

export async function clickPhoto(page, x, y, options) {
  const p = await photoPosition(page, x, y);
  await page.mouse.click(p.x, p.y, options);
}

export async function dragPhoto(page, from, to) {
  const a = await photoPosition(page, ...from);
  const b = await photoPosition(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
}

/** Opens the app with the example scene and goes to the Create step. */
export async function openCreateStep(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(APP_URL);
  await page.click('#demo');
  await expect(page.locator('#stage')).toBeVisible();
  for (const [x, y] of [
    [0.1, 0.15],
    [0.9, 0.15],
    [0.9, 0.85],
    [0.1, 0.85],
  ])
    await clickPhoto(page, x, y);
  await page.click('[data-go="3"]');
  await expect(page.locator('#tools')).toBeVisible();
  return errors;
}

export async function drawShape(page, shape, from, to) {
  await page.click('#tshape');
  await page.click(`[data-sh="${shape}"]`);
  await dragPhoto(page, from, to);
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
      lines: layer.lines,
    })),
  );
