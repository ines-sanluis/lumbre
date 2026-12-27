import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { APP_URL, clickPhoto, dragPhoto, drawShape, layers, openCreateStep } from './helpers.js';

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

test('projects without a photo: a picture with a drawing on top', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(APP_URL);
  await page.click('#free0');
  await expect(page.locator('#tools')).toBeVisible();
  await expect(page.locator('#nav button:visible')).toHaveCount(3);

  // A picture with the shape of the canvas fills it.
  const picture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 900;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0000ff';
    ctx.fillRect(0, 0, 1600, 900);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.setInputFiles('#f3', {
    name: 'blue.png',
    mimeType: 'image/png',
    buffer: Buffer.from(picture, 'base64'),
  });
  await expect.poll(async () => (await layers(page)).length).toBe(1);
  expect((await layers(page))[0].quad.flat().map(Math.round)).toEqual([
    0, 0, 1920, 0, 1920, 1080, 0, 1080,
  ]);

  // Drawn on top of it.
  await drawShape(page, 'rect', [0.4, 0.4], [0.6, 0.6]);
  expect(await layers(page)).toHaveLength(2);

  // Straight to the show, which can open the projector by itself.
  await page.click('#next');
  await expect(page.locator('#open2')).toBeVisible();
  const [projector] = await Promise.all([context.waitForEvent('page'), page.click('#open2')]);
  await projector.setViewportSize({ width: 960, height: 540 });
  await projector.click('#i');
  await expect(page.locator('#open2')).toBeHidden();
  await projector.waitForTimeout(500);
  const shot = (await projector.screenshot()).toString('base64');
  const corner = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return [...ctx.getImageData(8, 8, 1, 1).data];
  }, shot);
  expect(corner[2]).toBeGreaterThan(200);
  expect(corner[0]).toBeLessThan(40);

  // A saved copy keeps being a scene without a photo.
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exp')]);
  const path = await download.path();
  await page.reload();
  await page.setInputFiles('#fp', path);
  await expect.poll(async () => (await layers(page)).length).toBe(2);
  expect(await page.evaluate(() => lumbre.state.freeform)).toBe(true);
  await expect(page.locator('#nav button:visible')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('selects every layer with the keyboard and changes their content together', async ({
  page,
}) => {
  await openCreateStep(page);
  await drawShape(page, 'rect', [0.2, 0.2], [0.35, 0.4]);
  await drawShape(page, 'rect', [0.6, 0.2], [0.8, 0.4]);
  await page.keyboard.press('ControlOrMeta+a');
  await expect(page.locator('#bulk')).toBeVisible();
  await page.selectOption('#kcon', { label: 'Fire' });
  expect(await layers(page)).toMatchObject([{ kind: 'fuego' }, { kind: 'fuego' }]);
});

test('keeps the glow of the lines when saving a copy', async ({ page }) => {
  await openCreateStep(page);
  await page.click('#nodes');
  await clickPhoto(page, 0.3, 0.3);
  await clickPhoto(page, 0.6, 0.6);
  await page.click('#ndok');
  await page.locator('#tg').fill('0');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exp')]);
  const path = await download.path();
  await page.reload();
  await page.setInputFiles('#fp', path);
  await expect.poll(async () => (await layers(page)).length).toBe(1);
  expect(await page.evaluate(() => lumbre.state.layers[0].glow)).toBe(0);
});

test('draws lines once, keeps them, and draws them again on request', async ({ page }) => {
  await openCreateStep(page);
  await page.click('#nodes');
  await clickPhoto(page, 0.2, 0.5);
  await clickPhoto(page, 0.8, 0.5);
  await page.click('#ndok');
  await page.selectOption('#tst', 'unavez');
  // Brightness near the end of the line, which is the last part to be drawn.
  const endIsLit = () =>
    page.evaluate(() => {
      const { el } = lumbre.state.layers[0];
      const ctx = el.getContext('2d');
      return ctx.getImageData(el.width * 0.78, el.height * 0.5, 1, 1).data[1] > 100;
    });
  expect(await endIsLit()).toBe(false);
  await expect.poll(endIsLit, { timeout: 9000 }).toBe(true);
  // The looping style would have faded out and started again by now.
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(1000);
    expect(await endIsLit()).toBe(true);
  }
  await page.click('#tagain');
  await expect.poll(endIsLit, { timeout: 1000 }).toBe(false);
});

test('adds saved drawings as layers, each lined up with its own object', async ({
  page,
  context,
}) => {
  // A drawing: one line across the example photo, with its four points.
  const errors = await openCreateStep(page);
  await page.click('#nodes');
  await clickPhoto(page, 0.1, 0.5);
  await clickPhoto(page, 0.9, 0.5);
  await page.click('#ndok');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exp')]);
  const drawing = JSON.parse(await readFile(await download.path(), 'utf8'));
  const file = (name) => ({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(drawing)),
  });

  // Two of them in a project that already has something in it.
  await page.evaluate(() => indexedDB.deleteDatabase('lumbre'));
  await page.goto(APP_URL);
  await page.click('#free0');
  await drawShape(page, 'rect', [0.45, 0.02], [0.55, 0.1]);
  await page.setInputFiles('#fj', [file('one.json'), file('two.json')]);
  await expect.poll(async () => (await layers(page)).length).toBe(3);
  const groups = await page.evaluate(() => lumbre.state.groups.map((g) => g.name));
  expect(groups).toEqual(['one', 'two']);
  await expect.poll(() => page.evaluate(() => lumbre.state.points.length)).toBe(8);

  // Moving a drawing takes its points along.
  const firstPoint = () => page.evaluate(() => lumbre.state.points[4].x);
  const before = await firstPoint();
  await page.keyboard.press('ArrowRight');
  expect(await firstPoint()).toBeGreaterThan(before);

  // The first goes to the top half of the wall and the second to the bottom half.
  await page.click('#next');
  const [projector] = await Promise.all([context.waitForEvent('page'), page.click('#open')]);
  await projector.setViewportSize({ width: 960, height: 540 });
  await projector.click('#i');
  for (const top of [0, 270])
    for (const [x, y] of [
      [100, 50],
      [860, 50],
      [860, 220],
      [100, 220],
    ])
      await projector.mouse.click(x, top + y);
  await page.click('#ago');
  await projector.waitForTimeout(500);
  const shot = (await projector.screenshot()).toString('base64');
  const lit = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return [135, 405, 270].map((y) => ctx.getImageData(480, y, 1, 1).data[1] > 100);
  }, shot);
  expect(lit).toEqual([true, true, false]);

  // Without its own points, a drawing goes where it was placed.
  await page.click('#nav [data-n="3"]');
  await row(page, 'two').click({ position });
  await page.uncheck('#gown');
  expect(await page.evaluate(() => lumbre.state.points.length)).toBe(4);
  await page.check('#gown');
  expect(await page.evaluate(() => lumbre.state.points.length)).toBe(8);

  // Deleting a drawing takes its points away, and undo brings them back.
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => lumbre.state.points.length)).toBe(4);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => lumbre.state.points.length)).toBe(8);
  expect(errors).toEqual([]);
});
