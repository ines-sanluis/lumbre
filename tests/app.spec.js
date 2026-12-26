import { expect, test } from '@playwright/test';
import { clickPhoto, dragPhoto, drawShape, layers, openCreateStep } from './helpers.js';

const row = (page, name) => page.locator('#items .it', { hasText: name }).first();
const position = { x: 60, y: 14 };
const width = (quad) => Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]);

test('fills a drawn zone with an effect, and undoes step by step', async ({ page }) => {
  const errors = await openCreateStep(page);
  await drawShape(page, 'rect', [0.12, 0.32], [0.48, 0.65]);
  await page.click('[data-fx="fuego"]');
  await page.check('#bon');
  expect(await layers(page)).toMatchObject([{ kind: 'fuego', border: '#ff4fd8' }]);

  await page.keyboard.press('Control+z');
  expect((await layers(page))[0].border).toBeUndefined();
  await page.keyboard.press('Control+z');
  expect((await layers(page))[0].kind).toBe('vacia');
  await page.keyboard.press('Control+z');
  expect(await layers(page)).toHaveLength(0);
  await page.keyboard.press('Control+Shift+z');
  expect(await layers(page)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('moves, resizes and rotates a layer', async ({ page }) => {
  await openCreateStep(page);
  await drawShape(page, 'star', [0.2, 0.2], [0.35, 0.45]);
  const [before] = await layers(page);

  await dragPhoto(page, [0.275, 0.325], [0.375, 0.325]);
  const [moved] = await layers(page);
  expect(moved.quad[0][0] - before.quad[0][0]).toBeCloseTo(160, -1);

  await page.fill('#xw', '30');
  await page.press('#xw', 'Enter');
  const [resized] = await layers(page);
  expect(width(resized.quad)).toBeCloseTo(480, 0);

  await page.fill('#xr', '90');
  await page.press('#xr', 'Enter');
  const [rotated] = await layers(page);
  expect(rotated.quad[1][0]).toBeCloseTo(rotated.quad[0][0], 3);
});

test('recolors several layers at once', async ({ page }) => {
  await openCreateStep(page);
  for (const [i, effect] of ['liso', 'fuego'].entries()) {
    await drawShape(page, 'rect', [0.1 + i * 0.3, 0.2], [0.3 + i * 0.3, 0.4]);
    await page.click(`[data-fx="${effect}"]`);
  }
  await row(page, 'Zone 1').click({ position });
  await row(page, 'Zone 2').click({ position, modifiers: ['Shift'] });
  await page.click('#ksw [data-k="#49b8ff"]');
  // Solid color has a color of its own; fire is tinted.
  expect(await layers(page)).toMatchObject([{ color: '#49b8ff' }, { tint: '#49b8ff' }]);
});

test('groups layers and moves them together', async ({ page }) => {
  await openCreateStep(page);
  await drawShape(page, 'rect', [0.1, 0.2], [0.2, 0.3]);
  await drawShape(page, 'round', [0.3, 0.2], [0.4, 0.3]);
  await row(page, 'Zone 1').click({ position });
  await row(page, 'Zone 2').click({ position, modifiers: ['Shift'] });
  await page.keyboard.press('Control+g');
  const before = await layers(page);
  expect(before[0].groupId).toBe(before[1].groupId);

  await dragPhoto(page, [0.25, 0.25], [0.25, 0.45]);
  const after = await layers(page);
  const shift = after.map((layer, i) => layer.quad[0][1] - before[i].quad[0][1]);
  expect(shift[0]).toBeGreaterThan(150);
  expect(shift[1]).toBeCloseTo(shift[0], 5);
});

test('joins points into a line that survives undo', async ({ page }) => {
  await openCreateStep(page);
  await page.click('#nodes');
  await clickPhoto(page, 0.2, 0.3);
  await clickPhoto(page, 0.4, 0.5);
  await clickPhoto(page, 0.6, 0.3);
  await page.click('#ndok');
  expect((await layers(page))[0].lines[0].n).toHaveLength(3);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Control+z');
  expect((await layers(page))[0].kind).toBe('trazo');
});

test('aligns with the projector by clicking on the wall', async ({ page, context }) => {
  await openCreateStep(page);
  await page.click('[data-fx="nieve"]');
  await page.click('#next');
  const [projector] = await Promise.all([context.waitForEvent('page'), page.click('#open')]);
  await projector.setViewportSize({ width: 1280, height: 720 });
  await projector.click('#i');
  for (const [x, y] of [
    [200, 120],
    [1080, 140],
    [1060, 620],
    [210, 600],
  ]) {
    await projector.mouse.move(x, y);
    await projector.mouse.click(x, y);
  }
  await expect(page.locator('#atit')).toHaveText('All lined up');
  const aligned = await page.evaluate(() => lumbre.state.points.map((point) => point.o));
  expect(aligned[0][0]).toBeCloseTo(200 / 1280, 2);
  await page.click('#ago');
  await expect(page.locator('#start')).toBeVisible();
});

test('saves a copy and opens it again', async ({ page }) => {
  await openCreateStep(page);
  await drawShape(page, 'heart', [0.2, 0.2], [0.4, 0.5]);
  await page.click('[data-fx="olas"]');
  const before = await layers(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exp')]);
  const path = await download.path();
  await page.keyboard.press('Delete');
  expect(await layers(page)).toHaveLength(0);
  await page.setInputFiles('#fp', path);
  await expect.poll(async () => (await layers(page)).length).toBe(1);
  expect(await layers(page)).toEqual(before);
});
