import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  APP_URL,
  canvasPosition,
  clickCanvas,
  colorPicture,
  dragCanvas,
  dragHandle,
  drawShape,
  handle,
  layers,
  openApp,
  openProjector,
  openStep,
  openTab,
  pixels,
  saveCopy,
} from './helpers.js';

const row = (page, name) => page.locator('#items .it', { hasText: name }).first();
const position = { x: 60, y: 14 };
const width = (quad) => Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]);

test('fills a drawn zone with an effect, and undoes step by step', async ({ page }) => {
  const errors = await openApp(page);
  await drawShape(page, 'rect', [0.12, 0.32], [0.48, 0.65]);
  await page.click('[data-fx="fuego"]');
  await openTab(page, 'layers');
  await page.click('#bdbox summary');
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
  await openApp(page);
  await drawShape(page, 'star', [0.2, 0.2], [0.35, 0.45]);
  const [before] = await layers(page);

  await dragCanvas(page, [0.275, 0.325], [0.375, 0.325]);
  const [moved] = await layers(page);
  expect(moved.quad[0][0] - before.quad[0][0]).toBeCloseTo(192, -1);

  await openTab(page, 'layers');
  await page.click('#xf summary');
  await page.fill('#xw', '30');
  await page.press('#xw', 'Enter');
  const [resized] = await layers(page);
  expect(width(resized.quad)).toBeCloseTo(576, 0);

  await page.fill('#xr', '90');
  await page.press('#xr', 'Enter');
  const [rotated] = await layers(page);
  expect(rotated.quad[1][0]).toBeCloseTo(rotated.quad[0][0], 3);
});

test('recolors several layers at once', async ({ page }) => {
  await openApp(page);
  for (const [i, effect] of ['liso', 'fuego'].entries()) {
    await drawShape(page, 'rect', [0.1 + i * 0.3, 0.2], [0.3 + i * 0.3, 0.4]);
    await page.click(`[data-fx="${effect}"]`);
  }
  await openTab(page, 'layers');
  await row(page, 'Zone 1').click({ position });
  await row(page, 'Zone 2').click({ position, modifiers: ['Shift'] });
  await page.click('#ksw [data-k="#49b8ff"]');
  // Solid color has a color of its own; fire is tinted.
  expect(await layers(page)).toMatchObject([{ color: '#49b8ff' }, { tint: '#49b8ff' }]);
});

test('groups layers and moves them together', async ({ page }) => {
  await openApp(page);
  await drawShape(page, 'rect', [0.1, 0.2], [0.2, 0.3]);
  await drawShape(page, 'round', [0.3, 0.2], [0.4, 0.3]);
  await openTab(page, 'layers');
  await row(page, 'Zone 1').click({ position });
  await row(page, 'Zone 2').click({ position, modifiers: ['Shift'] });
  await page.keyboard.press('Control+g');
  const before = await layers(page);
  expect(before[0].groupId).toBe(before[1].groupId);

  await dragCanvas(page, [0.25, 0.25], [0.25, 0.45]);
  const after = await layers(page);
  const shift = after.map((layer, i) => layer.quad[0][1] - before[i].quad[0][1]);
  expect(shift[0]).toBeGreaterThan(150);
  expect(shift[1]).toBeCloseTo(shift[0], 5);
});

test('joins points into a line that survives undo', async ({ page }) => {
  await openApp(page);
  await page.click('#nodes');
  await clickCanvas(page, 0.2, 0.3);
  await clickCanvas(page, 0.4, 0.5);
  await clickCanvas(page, 0.6, 0.3);
  await page.click('#ndok');
  expect((await layers(page))[0].lines[0].n).toHaveLength(3);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Control+z');
  expect((await layers(page))[0].kind).toBe('trazo');
});

test('the wall shows the canvas, and layers can be dragged on it', async ({ page, context }) => {
  const errors = await openApp(page);
  await page.setInputFiles('#e3', await colorPicture(page, '#0000ff'));
  await expect.poll(async () => (await layers(page)).length).toBe(1);
  const projector = await openProjector(page, context, 1280, 720);
  await openStep(page, 'show');
  await projector.waitForTimeout(300);
  // The picture reaches every corner.
  for (const [r, , b] of await pixels(projector, [
    [2, 2],
    [1277, 2],
    [1277, 717],
    [2, 717],
  ])) {
    expect(b).toBeGreaterThan(200);
    expect(r).toBeLessThan(40);
  }
  await openStep(page, 'add');

  // Corner by corner, on the wall itself.
  await openStep(page, 'fit');
  const corners = [
    [200, 100],
    [1000, 60],
    [1100, 600],
    [260, 640],
  ];
  for (const [i, to] of corners.entries()) await dragHandle(projector, '#s', i, to);
  const [{ quad }] = await layers(page);
  quad.forEach(([x, y], i) => {
    expect(x).toBeCloseTo(corners[i][0] * 1.5, 0);
    expect(y).toBeCloseTo(corners[i][1] * 1.5, 0);
  });
  await openStep(page, 'show');
  await projector.waitForTimeout(300);
  const [inside, outside] = await pixels(projector, [
    [230, 130],
    [180, 90],
  ]);
  expect(inside[2]).toBeGreaterThan(200);
  expect(outside[2]).toBeLessThan(40);
  expect(errors).toEqual([]);
});

test('the canvas takes the shape of the projector', async ({ page, context }) => {
  await openApp(page);
  await drawShape(page, 'round', [0.4, 0.4], [0.5, 0.58]);
  const ratio = ({ quad }) => (quad[1][0] - quad[0][0]) / (quad[3][1] - quad[0][1]);
  const [before] = await layers(page);
  await openProjector(page, context, 1280, 800);
  const [after] = await layers(page);
  expect(await page.evaluate(() => lumbre.state.canvasWidth)).toBe(1728);
  // Circles stay circles.
  expect(ratio(after)).toBeCloseTo(ratio(before), 5);
});

test('bends a picture with a mesh, and the corners carry it along', async ({ page }) => {
  await openApp(page);
  await page.setInputFiles('#e3', await colorPicture(page, '#00ff00', 800, 800));
  await expect.poll(async () => (await layers(page)).length).toBe(1);
  await openStep(page, 'fit');
  await page.click('[data-mesh="1"]');
  const [x, y] = await handle(page, '#ov', 5);
  await dragHandle(page, '#ov', 5, [x + 30, y + 20]);
  const moved = await handle(page, '#ov', 5);
  expect(moved[0]).toBeCloseTo(x + 30, 0);
  expect(moved[1]).toBeCloseTo(y + 20, 0);

  // More points do not change the bend.
  await page.click('#msh1');
  await expect(page.locator('#msh')).toHaveText('4 × 4');
  expect((await layers(page))[0].mesh.p).toHaveLength(25);

  await page.click('[data-mesh="0"]');
  const corner = await handle(page, '#ov', 2);
  await dragHandle(page, '#ov', 2, [corner[0] - 60, corner[1] - 40]);
  expect((await layers(page))[0].mesh.p).toHaveLength(25);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect((await layers(page))[0].mesh).toBeUndefined();
});

test('fits lines without losing their thickness or their nodes', async ({ page }) => {
  await openApp(page);
  await page.click('#nodes');
  for (const [x, y] of [
    [0.3, 0.3],
    [0.6, 0.3],
    [0.6, 0.7],
    [0.3, 0.7],
  ])
    await clickCanvas(page, x, y);
  await page.click('#ndok');
  await openStep(page, 'fit');
  const [x, y] = await handle(page, '#ov', 0);
  await dragHandle(page, '#ov', 0, [x - 40, y - 40]);
  const [layer] = await layers(page);
  expect(layer.lines[0].n).toHaveLength(4);
  expect(layer.lines[0].n[0][0]).toBeLessThan(0.3 * 1920 - 50);
  expect(Math.abs(layer.lines[0].n[2][0] - 0.6 * 1920)).toBeLessThan(12);
  // The cage goes back to where everything was.
  await page.click('#mshr');
  expect((await layers(page))[0].lines[0].n[0][0]).toBeCloseTo(0.3 * 1920, -1);
});

test('crops a larger photo of the wall to what the projector covers', async ({ page, context }) => {
  const errors = await openApp(page);
  await openProjector(page, context, 1280, 720);
  await openStep(page, 'projector');
  await page.click('#gph');
  // A photo with a red wall and the blue area of the projector somewhere in it.
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f00';
    ctx.fillRect(0, 0, 1000, 800);
    ctx.fillStyle = '#00f';
    ctx.fillRect(300, 250, 480, 270);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.setInputFiles('#gfl', {
    name: 'wall.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  });
  await expect(page.locator('#gok')).toBeVisible();
  const box = await page.locator('#gcv').boundingBox(),
    k = Math.min(box.width / 1000, box.height / 800),
    at = (x, y) => [
      box.x + (box.width - 1000 * k) / 2 + x * k,
      box.y + (box.height - 800 * k) / 2 + y * k,
    ];
  for (const [from, to] of [
    [at(200, 160), at(300, 250)],
    [at(800, 160), at(780, 250)],
    [at(800, 640), at(780, 520)],
    [at(200, 640), at(300, 520)],
  ]) {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 4 });
    await page.mouse.up();
  }
  await page.click('#gok');
  await expect(page.locator('#gdlg')).toBeHidden();
  const colors = await page.evaluate(() => {
    const { canvas } = lumbre.state.guide,
      ctx = canvas.getContext('2d');
    return [
      [20, 20],
      [canvas.width - 20, 20],
      [canvas.width / 2, canvas.height - 20],
    ].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]);
  });
  for (const [r, , b] of colors) {
    expect(b).toBeGreaterThan(240);
    expect(r).toBeLessThan(15);
  }
  // It comes back after closing the page.
  await page.waitForTimeout(900);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!lumbre.state.guide)).toBe(true);
  expect(errors).toEqual([]);
});

test('saves a copy and opens it again', async ({ page }) => {
  await openApp(page);
  await drawShape(page, 'heart', [0.2, 0.2], [0.4, 0.5]);
  await page.click('[data-fx="olas"]');
  const before = await layers(page);
  const path = await saveCopy(page);
  await page.keyboard.press('Delete');
  expect(await layers(page)).toHaveLength(0);
  await page.setInputFiles('#fp', path);
  await expect.poll(async () => (await layers(page)).length).toBe(1);
  expect(await layers(page)).toEqual(before);
});

test('selects every layer with the keyboard and changes their content together', async ({
  page,
}) => {
  await openApp(page);
  await drawShape(page, 'rect', [0.2, 0.2], [0.35, 0.4]);
  await drawShape(page, 'rect', [0.6, 0.2], [0.8, 0.4]);
  await page.keyboard.press('ControlOrMeta+a');
  await openTab(page, 'layers');
  await expect(page.locator('#bulk')).toBeVisible();
  await page.selectOption('#kcon', { label: 'Fire' });
  expect(await layers(page)).toMatchObject([{ kind: 'fuego' }, { kind: 'fuego' }]);
});

test('keeps the glow of the lines when saving a copy', async ({ page }) => {
  await openApp(page);
  await page.click('#nodes');
  await clickCanvas(page, 0.3, 0.3);
  await clickCanvas(page, 0.6, 0.6);
  await page.click('#ndok');
  await page.locator('#tg').fill('0');
  const path = await saveCopy(page);
  await page.keyboard.press('Delete');
  await page.setInputFiles('#fp', path);
  await expect.poll(async () => (await layers(page)).length).toBe(1);
  expect(await page.evaluate(() => lumbre.state.layers[0].glow)).toBe(0);
});

test('draws lines once, keeps them, and draws them again on request', async ({ page }) => {
  await openApp(page);
  await page.click('#nodes');
  await clickCanvas(page, 0.2, 0.5);
  await clickCanvas(page, 0.8, 0.5);
  await page.click('#ndok');
  await page.click('#lnbox [data-style="unavez"]');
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

test('adds saved drawings as layers of the open project', async ({ page }) => {
  const errors = await openApp(page);
  await page.click('#nodes');
  await clickCanvas(page, 0.1, 0.5);
  await clickCanvas(page, 0.9, 0.5);
  await page.click('#ndok');
  const buffer = await readFile(await saveCopy(page));
  const file = (name) => ({ name, mimeType: 'application/json', buffer });
  await page.setInputFiles('#fj', [file('one.json'), file('two.json')]);
  await expect.poll(async () => (await layers(page)).length).toBe(3);
  expect(await page.evaluate(() => lumbre.state.groups.map((g) => g.name))).toEqual(['one', 'two']);
  await page.keyboard.press('Delete');
  expect(await layers(page)).toHaveLength(2);
  await page.keyboard.press('Control+z');
  expect(await layers(page)).toHaveLength(3);
  expect(errors).toEqual([]);
});

test('opens projects from when layers were laid out on a photo', async ({ page }) => {
  await openApp(page);
  const { buffer } = await colorPicture(page, '#444444', 1000, 1000);
  const quad = [
    [0, 0],
    [1000, 0],
    [1000, 1000],
    [0, 1000],
  ];
  const old = {
    lumbre: 1,
    v: 4,
    photo: 'data:image/png;base64,' + buffer.toString('base64'),
    // The photo had been lined up with the left half of the projector.
    pts: quad.map(([x, y]) => ({ x, y, o: [x / 2000, y / 1000] })),
    masks: [],
    groups: [],
    scenes: [],
    media: [],
    items: [
      {
        id: 1,
        kind: 'trazo',
        quad,
        on: true,
        opacity: 1,
        lineWidth: 0.01,
        join: 'recta',
        lines: [
          {
            n: [
              [0, 0],
              [1000, 1000],
            ],
            c: false,
          },
        ],
      },
      {
        id: 2,
        kind: 'fuego',
        mediaId: 'fx:fuego',
        quad: quad.map(([x, y]) => [x / 2, y / 2]),
        fit: 'cover',
        on: true,
        opacity: 1,
      },
    ],
  };
  await page.setInputFiles('#fp', {
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(old)),
  });
  await expect.poll(async () => (await layers(page)).length).toBe(2);
  const [line, fire] = await layers(page);
  expect(line.lines[0].n[1][0]).toBeCloseTo(960, 0);
  expect(line.lines[0].n[1][1]).toBeCloseTo(1080, 0);
  expect(fire.quad[2][0]).toBeCloseTo(480, 0);
  expect(fire.quad[2][1]).toBeCloseTo(540, 0);
  expect(await page.evaluate(() => !!lumbre.state.guide)).toBe(true);
});

test('explains itself on the first visit, and only then', async ({ page }) => {
  await page.goto(APP_URL);
  await expect(page.locator('#help')).toBeVisible();
  await expect(page.locator('#ha svg')).toBeVisible();
  await page.click('#hnext');
  await expect(page.locator('#ht')).toHaveText('1. Get the projector ready');
  await page.click('#hfix');
  await expect(page.locator('#hq details').first()).toBeVisible();
  await page.click('#hnext');
  await expect(page.locator('#help')).toBeHidden();
  await expect(page.locator('#pproj')).toBeVisible();
  // It is remembered just after closing.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lumbre-guide'))).toBe('1');
  await page.reload();
  await expect(page.locator('#pproj')).toBeVisible();
  await expect(page.locator('#help')).toBeHidden();
  // The guide opens on the page of the current step.
  await openStep(page, 'fit');
  await page.click('#pfit [data-guide]');
  await expect(page.locator('#ht')).toHaveText('3. Fit it to the wall');
});

test('renames uploaded content, also in the layers that use it', async ({ page }) => {
  await openApp(page);
  await page.setInputFiles('#e3', await colorPicture(page, '#ff0000'));
  await expect.poll(async () => (await layers(page)).length).toBe(1);
  await openTab(page, 'library');
  await page.fill('#cards .cn', 'Rueda');
  await page.keyboard.press('Enter');
  await openTab(page, 'layers');
  await expect(page.locator('#layp')).toContainText('Rueda');
  const copy = JSON.parse(await readFile(await saveCopy(page)));
  expect(copy.media[0].name).toBe('Rueda');
});

test('duplicates layers and groups, and each copy is independent', async ({ page }) => {
  const errors = await openApp(page);
  await drawShape(page, 'rect', [0.1, 0.3], [0.3, 0.6]);
  await openTab(page, 'layers');
  const names = () => page.evaluate(() => lumbre.state.layers.map((layer) => layer.name));
  await openStep(page, 'fit');
  await page.click('[data-mesh="1"]');
  const bend = async (distance) => {
    const [x, y] = await handle(page, '#ov', 5);
    await dragHandle(page, '#ov', 5, [x + distance, y + distance]);
  };
  await bend(20);
  await page.click('#dupb');
  let all = await layers(page);
  expect(await names()).toEqual(['Zone 1', 'Zone 1 copy']);
  expect(all[1].quad[0][0]).toBeGreaterThan(all[0].quad[0][0]);
  // The copy is the selected one, and bending it leaves the original as it was.
  await bend(30);
  const bent = await layers(page);
  expect(bent[0].mesh).toEqual(all[0].mesh);
  expect(bent[1].mesh).not.toEqual(all[1].mesh);
  await page.keyboard.press('Control+d');
  expect(await names()).toEqual(['Zone 1', 'Zone 1 copy', 'Zone 1 copy 2']);

  await page.keyboard.press('Control+a');
  await expect(page.locator('#lacts')).toBeHidden();
  await page.keyboard.press('Control+g');
  await page.click('#dupb');
  all = await layers(page);
  expect(all).toHaveLength(6);
  expect(new Set(all.map((layer) => layer.groupId)).size).toBe(2);
  await page.keyboard.press('Control+z');
  expect(await layers(page)).toHaveLength(3);
  expect(errors).toEqual([]);
});

test('renames layers and groups in the list', async ({ page }) => {
  const errors = await openApp(page);
  await drawShape(page, 'rect', [0.1, 0.3], [0.3, 0.6]);
  await drawShape(page, 'rect', [0.6, 0.3], [0.8, 0.6]);
  await openTab(page, 'layers');
  const names = () =>
    page.evaluate(() =>
      [lumbre.state.layers, lumbre.state.groups].map((q) => q.map((o) => o.name)),
    );
  const [before] = await names();
  await page.locator('#items .it span').first().dblclick();
  await page.keyboard.type('Rueda');
  await page.keyboard.press('Enter');
  expect((await names())[0]).toEqual([before[0], 'Rueda']);
  // Escape leaves it as it was.
  await page.locator('#items .it').nth(1).click();
  await page.click('#items [aria-label^="Rename"]');
  await page.keyboard.type('No');
  await page.keyboard.press('Escape');
  expect((await names())[0]).toEqual([before[0], 'Rueda']);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+g');
  await page.locator('#items .it.g span').dblclick();
  await page.keyboard.type('Petroglifo');
  await page.keyboard.press('Enter');
  expect((await names())[1]).toEqual(['Petroglifo']);
  await page.keyboard.press('Control+z');
  expect((await names())[1]).not.toEqual(['Petroglifo']);
  expect(errors).toEqual([]);
});

test('switches the light pointer off when changing step', async ({ page }) => {
  await openApp(page);
  await openStep(page, 'show');
  await page.keyboard.press('l');
  expect(await page.evaluate(() => lumbre.state.pointer.on)).toBe(true);
  await openStep(page, 'add');
  expect(await page.evaluate(() => lumbre.state.pointer.on)).toBe(false);
});

test('chooses the animation of all the lines of a group', async ({ page }) => {
  await openApp(page);
  for (const y of [0.3, 0.6]) {
    await page.click('#nodes');
    await clickCanvas(page, 0.2, y);
    await clickCanvas(page, 0.8, y);
    await page.click('#ndok');
  }
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+g');
  await page.click('#kln [data-style="unavez"]');
  expect(await page.evaluate(() => lumbre.state.layers.map((layer) => layer.style))).toEqual([
    'unavez',
    'unavez',
  ]);
  await expect(page.locator('#kln [data-style="unavez"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#klagain')).toBeVisible();
});

test('shows a timeline in the show when something has a time', async ({ page }) => {
  await openApp(page);
  await drawShape(page, 'rect', [0.3, 0.3], [0.6, 0.6]);
  await openStep(page, 'show');
  await expect(page.locator('#tl')).toBeHidden();
  await openStep(page, 'add');
  await openTab(page, 'layers');
  await page.locator('#s4 summary').click();
  await page.fill('#ta', '2');
  await page.fill('#tb', '6');
  await openStep(page, 'show');
  const width = (await page.locator('#tlruler').boundingBox()).width;
  const drag = async (selector, seconds) => {
    const box = await page.locator(selector).boundingBox(),
      x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (seconds * width) / 10, y, { steps: 4 });
    await page.mouse.up();
  };
  const times = () => page.evaluate(() => lumbre.state.layers.map(({ a, b }) => [a, b]));
  await drag('.bar', 1);
  expect(await times()).toEqual([[3, 7]]);
  await drag('.edge.b', 1);
  expect(await times()).toEqual([[3, 8]]);
  await drag('.edge.a', -1);
  expect(await times()).toEqual([[2, 8]]);
});

test('inverts the grid, and shows or hides it while adding things', async ({ page, context }) => {
  const errors = await openApp(page);
  const projector = await openProjector(page, context, 1600, 900);
  await openStep(page, 'projector');
  // Between two lines of the grid.
  const back = async () => (await pixels(projector, [[350, 150]]))[0];
  expect(await back()).toEqual([0, 0, 0]);
  await page.click('[data-grid="white"]');
  await expect.poll(back).toEqual([255, 255, 255]);
  await openStep(page, 'add');
  await expect.poll(back).toEqual([0, 0, 0]);
  await page.click('#wmenu summary');
  await page.click('#gdt');
  await expect(projector.locator('#s .grid')).toBeAttached();
  await expect.poll(back).toEqual([255, 255, 255]);
  await page.click('#gdi');
  await expect.poll(back).toEqual([0, 0, 0]);
  await page.keyboard.press('g');
  await expect(projector.locator('#s .grid')).toHaveCount(0);
  await page.keyboard.press('g');
  await openStep(page, 'show');
  await expect(projector.locator('#s .grid')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the show can have white light behind, with white lines in black', async ({
  page,
  context,
}) => {
  await openApp(page);
  const projector = await openProjector(page, context, 1600, 900);
  await openStep(page, 'add');
  await page.click('#nodes');
  await clickCanvas(page, 0.2, 0.5);
  await clickCanvas(page, 0.8, 0.5);
  await page.click('#ndok');
  await page.evaluate(() => {
    Object.assign(lumbre.state.layers[0], { color: '#ffffff', lineWidth: 0.02 });
  });
  await openStep(page, 'show');
  // Away from the line, and on it.
  const look = () =>
    pixels(projector, [
      [800, 200],
      [800, 450],
    ]).then((q) => q.map(([r]) => (r > 200 ? 'light' : r < 60 ? 'dark' : 'between')));
  await expect.poll(look).toEqual(['dark', 'light']);
  await page.click('#wbg');
  await expect.poll(look).toEqual(['light', 'dark']);
  const copy = JSON.parse(await readFile(await saveCopy(page)));
  expect(copy.backLight).toEqual({ on: true, level: 1 });
  // Lights off means everything.
  await page.click('#black');
  await expect.poll(look).toEqual(['dark', 'dark']);
});

test('thickness is typed in pixels, for one drawing or for a group', async ({ page, context }) => {
  await openApp(page);
  const projector = await openProjector(page, context, 1920, 1080);
  await openStep(page, 'add');
  for (const y of [0.3, 0.7]) {
    await page.click('#nodes');
    await clickCanvas(page, 0.2, y);
    await clickCanvas(page, 0.8, y);
    await page.click('#ndok');
  }
  await page.fill('#tw', '40');
  await page.keyboard.press('Enter');
  await page.evaluate(() => lumbre.state.layers.forEach((layer) => (layer.glow = 0)));
  await openStep(page, 'show');
  // Pixels lit across the second line.
  const lit = async (y) => {
    const column = Array.from({ length: 160 }, (_, i) => [960, y - 80 + i]);
    return (await pixels(projector, column)).filter(([, g]) => g > 110).length;
  };
  await expect.poll(async () => Math.abs((await lit(756)) - 40)).toBeLessThan(4);
  await openStep(page, 'add');
  await page.keyboard.press('Control+a');
  await expect(page.locator('#klw')).toHaveValue('');
  await page.fill('#klw', '20');
  await page.keyboard.press('Enter');
  await expect(page.locator('#klw')).toHaveValue('20');
  await openStep(page, 'show');
  for (const y of [324, 756])
    await expect.poll(async () => Math.abs((await lit(y)) - 20)).toBeLessThan(4);
});

test('turns the view of the computer without changing the wall', async ({ page, context }) => {
  test.slow();
  const errors = await openApp(page);
  const projector = await openProjector(page, context, 1600, 900);
  await openStep(page, 'add');
  await page.click('#nodes');
  await clickCanvas(page, 0.1, 0.2);
  await clickCanvas(page, 0.4, 0.2);
  await page.click('#ndok');
  const before = await layers(page);
  const wall = async () => (await pixels(projector, [[270, 180]]))[0][1] > 100;
  // Middle of the stage, and a quarter of its long side from there, to the right as it was.
  const box = await page.locator('#stage').boundingBox(),
    center = [box.x + box.width / 2, box.y + box.height / 2];
  for (const [turns, dx, dy] of [
    [1, 0, 1],
    [2, -1, 0],
    [3, 0, -1],
  ]) {
    await page.click('#trnv');
    expect(await page.evaluate(() => lumbre.state.viewTurn)).toBe(turns);
    expect((await layers(page))[0].lines).toEqual(before[0].lines);
    await expect.poll(wall).toBe(true);
    // Drawing on the turned view lands where it is seen.
    await page.click('#pen');
    const side = await page.evaluate(() => {
      const { width, height } = document.querySelector('#gl').getBoundingClientRect();
      return Math.max(width, height);
    });
    const to = (k) => [center[0] + dx * side * k, center[1] + dy * side * k];
    await page.mouse.move(...center);
    await page.mouse.down();
    await page.mouse.move(...to(0.1), { steps: 3 });
    await page.mouse.move(...to(0.25), { steps: 3 });
    await page.mouse.up();
    await page.keyboard.press('Enter');
    const { n } = (await layers(page)).at(-1).lines[0];
    expect(n[0][0] / 1920).toBeCloseTo(0.5, 2);
    expect(n.at(-1)[0] / 1920).toBeCloseTo(0.75, 2);
    expect(n.at(-1)[1] / 1080).toBeCloseTo(0.5, 2);
  }
  await page.click('#trnv');
  expect(await page.evaluate(() => lumbre.state.viewTurn)).toBe(0);
  // The arrows go where they point.
  await page.click('#trnv');
  const x = async () => (await layers(page)).at(-1).quad[0];
  const [x0, y0] = await x();
  await page.keyboard.press('ArrowDown');
  const [x1, y1] = await x();
  expect(x1).toBeGreaterThan(x0);
  expect(y1).toBeCloseTo(y0, 5);
  expect(errors).toEqual([]);
});

test('with the view turned, the mouse on the wall goes where the view shows', async ({
  page,
  context,
}) => {
  const errors = await openApp(page);
  const projector = await openProjector(page, context, 1600, 900);
  await openStep(page, 'add');
  await page.click('#trnv');
  await page.click('#trnv');
  await page.click('#pen');
  // Up and to the left, from the middle.
  await projector.mouse.move(800, 450);
  await projector.mouse.down();
  await projector.mouse.move(600, 350, { steps: 4 });
  await projector.mouse.move(400, 225, { steps: 4 });
  await projector.mouse.up();
  await page.keyboard.press('Enter');
  const [{ lines }] = await layers(page),
    end = lines[0].n.at(-1);
  expect(end[0] / 1920).toBeCloseTo(0.75, 2);
  expect(end[1] / 1080).toBeCloseTo(0.75, 2);
  // In the turned view that is also up and to the left.
  const seen = await page.evaluate(([x, y]) => {
    const box = document.querySelector('#gl').getBoundingClientRect();
    return [box.right - (x / 1920) * box.width, box.bottom - (y / 1080) * box.height].map(
      (v, i) => v < (i ? box.top + box.height / 2 : box.left + box.width / 2),
    );
  }, end);
  expect(seen).toEqual([true, true]);
  // Handles are taken where the cross is.
  const before = (await layers(page))[0].quad;
  const corner = await projector.locator('#s [data-c="2"]').boundingBox(),
    at = [1600 - corner.x - corner.width / 2, 900 - corner.y - corner.height / 2];
  await projector.mouse.move(...at);
  await projector.mouse.down();
  await projector.mouse.move(at[0] - 80, at[1] - 45, { steps: 4 });
  await projector.mouse.up();
  const after = (await layers(page))[0].quad;
  expect(after[2][0]).toBeGreaterThan(before[2][0] + 20);
  expect(errors).toEqual([]);
});

test('new things come out upright in a turned view', async ({ page }) => {
  test.slow();
  const errors = await openApp(page);
  // A wide picture, red at the top and blue at the bottom.
  const data = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 200 }),
      ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f00';
    ctx.fillRect(0, 0, 400, 100);
    ctx.fillStyle = '#00f';
    ctx.fillRect(0, 100, 400, 100);
    return canvas.toDataURL().split(',')[1];
  });
  const file = { name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
  const upload = async () => {
    await page.setInputFiles('#f3', file);
    await expect.poll(async () => (await layers(page)).map(({ kind }) => kind)).toEqual(['image']);
    // Without its handles.
    await page.keyboard.press('Escape');
  };
  /** Colors at some points of the view, from 0 to 1. */
  const seen = async (points) => {
    const { x, y, width, height } = await page.locator('#gl').boundingBox(),
      colors = await pixels(
        page,
        points.map(([u, v]) => [x + width * u, y + height * v]),
      );
    return colors.map(([r, , b]) => (r > 150 ? 'red' : b > 150 ? 'blue' : 'none'));
  };
  for (let turn = 1; turn < 4; turn++) {
    await page.click('#trnv');
    await upload();
    await expect
      .poll(() =>
        seen([
          [0.2, 0.45],
          [0.8, 0.45],
          [0.2, 0.55],
          [0.8, 0.55],
        ]),
      )
      .toEqual(['red', 'red', 'blue', 'blue']);
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
  }
  // On its side, a zone drawn wide is wide, and what fills it is upright too.
  await page.click('#tshape');
  await page.click('[data-sh="arch"]');
  const box = await page.locator('#gl').boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.6, { steps: 4 });
  await page.mouse.up();
  await upload();
  // The upper corners of an arch are empty, and the lower ones are not.
  await expect
    .poll(() =>
      seen([
        [0.22, 0.405],
        [0.5, 0.45],
        [0.22, 0.59],
      ]),
    )
    .toEqual(['none', 'red', 'blue']);
  expect(errors).toEqual([]);
});

test('Shift chooses several points of a mesh, which move together', async ({ page }) => {
  const errors = await openApp(page);
  await drawShape(page, 'rect', [0.2, 0.2], [0.8, 0.8]);
  await openStep(page, 'fit');
  await page.click('[data-mesh="1"]');
  const points = () => page.evaluate(() => lumbre.state.layers[0].mesh?.p.map((p) => [...p])),
    chosen = () => page.evaluate(() => lumbre.state.warpPoints),
    at = (i) => handle(page, '#ov', i);
  // The first one, and with Shift another two.
  await page.mouse.click(...(await at(5)));
  await page.keyboard.down('Shift');
  await page.mouse.click(...(await at(6)));
  await page.mouse.click(...(await at(9)));
  expect(await chosen()).toEqual([5, 6, 9]);
  // Again, it is taken out.
  await page.mouse.click(...(await at(9)));
  expect(await chosen()).toEqual([5, 6]);
  await page.keyboard.up('Shift');
  const [x, y] = await at(5);
  await dragHandle(page, '#ov', 5, [x + 30, y + 20]);
  const flat = (i) => [(i % 4) / 3, Math.floor(i / 4) / 3],
    moved = (await points()).map((p, i) => p.map((v, k) => v - flat(i)[k]));
  expect(moved[5][0]).toBeGreaterThan(0.02);
  expect(moved[6][0]).toBeCloseTo(moved[5][0], 4);
  expect(moved[6][1]).toBeCloseTo(moved[5][1], 4);
  expect(moved[9]).toEqual([0, 0].map(() => expect.closeTo(0, 6)));
  // With Shift, around them.
  await page.mouse.click(...(await at(0)));
  const [a, b] = [await at(8), await at(15)];
  await page.keyboard.down('Shift');
  await page.mouse.move(a[0] - 25, a[1] - 25);
  await page.mouse.down();
  await page.mouse.move(b[0] + 25, b[1] + 25, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  expect(await chosen()).toEqual([0, 8, 9, 10, 11, 12, 13, 14, 15]);
  const before = await points();
  await page.keyboard.press('ArrowRight');
  const after = await points();
  expect(after[15][0]).toBeGreaterThan(before[15][0]);
  expect(after[5][0]).toBeCloseTo(before[5][0], 6);
  // A click on one leaves only that one.
  await page.mouse.click(...(await at(9)));
  expect(await chosen()).toEqual([9]);
  expect(errors).toEqual([]);
});

test('Enter finishes every tool', async ({ page }) => {
  await openApp(page);
  const isDone = () => expect(page.locator('#tsel')).toHaveClass(/on/);
  await page.click('#nodes');
  await clickCanvas(page, 0.1, 0.1);
  await clickCanvas(page, 0.3, 0.1);
  await page.keyboard.press('Shift+Enter');
  await clickCanvas(page, 0.1, 0.3);
  await clickCanvas(page, 0.3, 0.3);
  await page.keyboard.press('Enter');
  await isDone();
  expect((await layers(page))[0].lines).toHaveLength(2);
  await page.click('#zone');
  for (const [x, y] of [
    [0.5, 0.1],
    [0.7, 0.1],
    [0.6, 0.3],
  ])
    await clickCanvas(page, x, y);
  await page.keyboard.press('Enter');
  await isDone();
  await page.click('#zpaint');
  await clickCanvas(page, 0.5, 0.7);
  await page.keyboard.press('Enter');
  await isDone();
  expect(await layers(page)).toHaveLength(3);
});

test('the halo of a line is light, also over something bright', async ({ page, context }) => {
  await openApp(page);
  const projector = await openProjector(page, context, 1920, 1080);
  await openStep(page, 'add');
  await page.click('#nodes');
  await clickCanvas(page, 0.2, 0.5);
  await clickCanvas(page, 0.8, 0.5);
  await page.keyboard.press('Enter');
  await page.evaluate(() =>
    Object.assign(lumbre.state.layers[0], { color: '#ff4fd8', lineWidth: 0.02 }),
  );
  await openStep(page, 'show');
  await page.click('#wbg');
  // On the line, on its halo and away from both.
  await expect
    .poll(async () => {
      const [line, halo, back] = await pixels(projector, [
        [960, 540],
        [960, 540 + 32],
        [960, 200],
      ]);
      return line[1] < 100 && halo[1] > line[1] + 60 && halo[1] < back[1] && halo[0] > 240;
    })
    .toBe(true);
});

test('opens projects of version 1.6 with the projector upside down', async ({ page }) => {
  await openApp(page);
  await page.click('#nodes');
  await clickCanvas(page, 0.1, 0.2);
  await clickCanvas(page, 0.4, 0.2);
  await page.click('#ndok');
  const project = JSON.parse(await readFile(await saveCopy(page)));
  project.turned = true;
  await page.setInputFiles('#fp', {
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  // The wall is the same: what was turned with the window is now turned itself.
  await expect
    .poll(async () => (await layers(page))[0]?.lines[0].n[0].map(Math.round))
    .toEqual([1728, 864]);
  expect(await page.evaluate(() => lumbre.state.viewTurn)).toBe(2);
});

test('hides the handles on the wall while H is held', async ({ page, context }) => {
  await openApp(page);
  const projector = await openProjector(page, context, 1600, 900);
  await openStep(page, 'add');
  await drawShape(page, 'rect', [0.3, 0.3], [0.6, 0.6]);
  await openStep(page, 'fit');
  const handles = projector.locator('#s [data-w]');
  await expect(handles.first()).toBeAttached();
  await page.keyboard.down('h');
  await expect(handles).toHaveCount(0);
  await page.keyboard.up('h');
  await expect(handles.first()).toBeAttached();
  const box = await page.locator('#peek').boundingBox();
  await page.mouse.move(box.x + 20, box.y + 10);
  await page.mouse.down();
  await expect(handles).toHaveCount(0);
  await page.mouse.up();
  await expect(handles.first()).toBeAttached();
});

test('keeps the screen awake only while projecting', async ({ page }) => {
  await page.addInitScript(() => {
    window.held = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        async request() {
          const lock = new EventTarget();
          window.held++;
          lock.release = () => {
            window.held--;
            lock.dispatchEvent(new Event('release'));
          };
          return lock;
        },
      },
    });
  });
  await openApp(page);
  const held = () => page.evaluate(() => window.held);
  expect(await held()).toBe(0);
  await openStep(page, 'show');
  await expect.poll(held).toBe(1);
  await openStep(page, 'add');
  await expect.poll(held).toBe(0);
});

test('draws a group in order, and from the start when the show opens', async ({ page }) => {
  await openApp(page);
  for (const y of [0.3, 0.6]) {
    await page.click('#nodes');
    await clickCanvas(page, 0.2, y);
    await clickCanvas(page, 0.8, y);
    await page.click('#ndok');
  }
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+g');
  await page.click('#kln [data-style="unavez"]');
  await page.click('#gord');
  const at = async (y) =>
    (await pixels(page, [Object.values(await canvasPosition(page, 0.22, y))]))[0][1] > 100;
  const goTo = (second) =>
    page.evaluate((t) => {
      lumbre.state.playing = false;
      lumbre.state.layers.forEach((layer) => (layer.effectTime = t));
    }, second);
  // The show starts them again.
  await goTo(100);
  await openStep(page, 'show');
  expect(await page.evaluate(() => lumbre.state.layers[0].effectTime)).toBeLessThan(50);
  // Each one takes 5 seconds, and the second waits for the first.
  await goTo(3);
  await expect.poll(async () => [await at(0.3), await at(0.6)]).toEqual([true, false]);
  await goTo(8);
  await expect.poll(async () => [await at(0.3), await at(0.6)]).toEqual([true, true]);
});

test('walks through the four steps', async ({ page, context }) => {
  const errors = await openApp(page);
  await openStep(page, 'projector');
  const [projector] = await Promise.all([context.waitForEvent('page'), page.click('#open')]);
  await expect(page.locator('#pk2')).toHaveClass(/ok/);
  await projector.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('#pk3')).toHaveClass(/ok/);
  // The wall shows the numbered grid: its first corner is pink.
  const [[r, , b]] = await pixels(projector, [[20, 20]]);
  expect(r).toBeGreaterThan(200);
  expect(b).toBeLessThan(160);
  await page.click('#next');
  await page.click('[data-fx="nieve"]');
  await page.click('#next');
  await expect(page.locator('#pfit')).toBeVisible();
  // The only layer is already chosen, and its handles are also on the wall.
  await expect(projector.locator('#s [data-w]').first()).toBeAttached();
  await page.click('#next');
  await expect(page.locator('#start')).toBeVisible();
  await expect(projector.locator('#s [data-w]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the library opens for empty zones, and the layers for the rest', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#cards')).toBeVisible();
  await openTab(page, 'layers');
  await drawShape(page, 'rect', [0.2, 0.2], [0.5, 0.5]);
  await expect(page.locator('#cards')).toBeVisible();
  // Several things can be tried in a row.
  await page.click('[data-fx="nieve"]');
  await expect(page.locator('#cards')).toBeVisible();
  await openTab(page, 'layers');
  await expect(page.locator('#tablay')).toHaveText('Layers (1)');
  await openStep(page, 'fit');
  await expect(page.locator('#tablib')).toBeHidden();
  await expect(page.locator('#items')).toBeVisible();
});
