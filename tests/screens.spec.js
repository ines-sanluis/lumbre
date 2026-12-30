/**
 * The projector window with a real second screen, which Chrome can simulate: a laptop of
 * 1440×900 and, to its right, a projector of 1920×1080.
 */
import { chromium, expect, test } from '@playwright/test';
import { APP_URL, layers, openTab } from './helpers.js';

let browser, context, page, projector;

/** Moves and sizes a window, as dragging it would. */
async function setBounds(target, bounds) {
  const session = await context.newCDPSession(target),
    { windowId } = await session.send('Browser.getWindowForTarget');
  await session.send('Browser.setWindowBounds', { windowId, bounds });
}

test.beforeEach(async ({ launchOptions }) => {
  browser = await chromium.launch({
    ...launchOptions,
    args: [
      ...(launchOptions.args ?? []),
      '--screen-info={1440x900}{1440,0 1920x1080}',
      '--window-size=1300,800',
    ],
  });
  context = await browser.newContext({ viewport: null, locale: 'en-US' });
  page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('lumbre-guide', '1'));
  await page.goto(APP_URL);
});

test.afterEach(() => browser.close());

const openWindow = async () => {
  [projector] = await Promise.all([context.waitForEvent('page'), page.click('#open')]);
};

/** Clicks the instructions. Without a real screen, Chrome does not resize the window. */
const fillWithClick = async () => {
  await projector.click('#i b');
  await expect.poll(() => projector.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await projector.setViewportSize({ width: 1920, height: 1080 });
  await expect(page.locator('#pchip')).toHaveText('Projector 1920×1080');
};
const canvas = () => page.evaluate(() => [lumbre.state.canvasWidth, lumbre.state.canvasHeight]);

test('a click before reaching the projector does not fill the computer', async () => {
  await openWindow();
  await expect(projector.locator('#i b')).toHaveText('Drag this window to the projector');
  await projector.click('#i b');
  expect(await projector.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await expect(projector.locator('#i b')).toBeVisible();

  // Once there, the message changes by itself and the click works.
  await setBounds(projector, { left: 1700, top: 200, width: 900, height: 700 });
  await expect(projector.locator('#i b')).toHaveText('Click here');
  await expect(page.locator('#pchip')).toHaveText('Not full screen yet');
  await fillWithClick();
  await expect(projector.locator('#i')).toBeHidden();
  await expect.poll(canvas).toEqual([1920, 1080]);

  // Leaving full screen brings the instructions back.
  await projector.evaluate(() => document.exitFullscreen());
  await expect(projector.locator('#i b')).toHaveText('Click here');
  await fillWithClick();
});

test('the bar that the green button of macOS leaves at the top can be removed', async () => {
  await openWindow();
  await setBounds(projector, { left: 1440, top: 0, width: 1920, height: 1080 });
  await expect(page.locator('#pchip')).toHaveText('There is a bar at the top');
  await expect(projector.locator('#i b')).toHaveText('Click to remove the bar at the top');
  await page.click('#pfull');
  await expect.poll(() => projector.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await projector.setViewportSize({ width: 1920, height: 1080 });
  await expect(page.locator('#pchip')).toHaveText('Projector 1920×1080');
  await expect(projector.locator('#i')).toBeHidden();
  await expect(page.locator('#pfull')).toBeHidden();
});

test('goes full screen from the computer, with the button or the F key', async () => {
  await openWindow();
  await setBounds(projector, { left: 1700, top: 200, width: 900, height: 700 });
  const isFull = () => projector.evaluate(() => !!document.fullscreenElement);
  await expect(page.locator('#pfull')).toHaveText('Full screen');
  await page.click('#pfull');
  await expect.poll(isFull).toBe(true);
  await projector.evaluate(() => document.exitFullscreen());
  await expect.poll(isFull).toBe(false);
  await page.bringToFront();
  await page.keyboard.press('f');
  await expect.poll(isFull).toBe(true);
});

test('asks about the screens while the click still counts', async () => {
  // Chrome only asks after a click, and opening a window uses it up.
  await page.evaluate(() => {
    window.getScreenDetails = async () => {
      window.asked = navigator.userActivation.isActive && !lumbre.runtime?.projectorWindow;
      throw new DOMException('', 'NotAllowedError');
    };
  });
  await openWindow();
  expect(await page.evaluate(() => window.asked)).toBe(true);
  await expect(projector.locator('#i b')).toHaveText('Drag this window to the projector');
  // After a no, the user is not asked again.
  await expect(page.locator('#pfull')).toBeHidden();
});

test('can be used in a window, without stretching the picture', async () => {
  await openWindow();
  await projector.click('#i button');
  await expect(projector.locator('#i')).toBeHidden();
  await setBounds(projector, { width: 700, height: 700 });
  await expect
    .poll(() =>
      projector.evaluate(() => {
        const box = document.querySelector('#g').getBoundingClientRect();
        return Math.abs(box.width / box.height - 16 / 9) < 0.01 && box.width <= innerWidth;
      }),
    )
    .toBe(true);
  // The mouse still lands where it points.
  await page.click('#next');
  await openTab(page, 'library');
  await page.click('[data-fx="nieve"]');
  await page.click('#next');
  const box = await projector.locator('#s').boundingBox();
  await projector.mouse.move(box.x + 1, box.y + 1);
  await projector.mouse.down();
  await projector.mouse.move(box.x + box.width / 4, box.y + box.height / 4, { steps: 4 });
  await projector.mouse.up();
  const [{ quad }] = await layers(page);
  expect(Math.abs(quad[0][0] - 480)).toBeLessThan(8);
  expect(Math.abs(quad[0][1] - 270)).toBeLessThan(8);
});

test('with permission, it goes to the projector by itself', async () => {
  const session = await context.newCDPSession(page);
  const { targetInfo } = await session.send('Target.getTargetInfo');
  await session.send('Browser.grantPermissions', {
    permissions: ['windowManagement'],
    browserContextId: targetInfo.browserContextId,
  });
  await page.reload();
  await openWindow();
  await expect.poll(() => projector.evaluate(() => screenX)).toBeGreaterThanOrEqual(1440);
  await expect(projector.locator('#i b')).toHaveText('Click here');
  await page.click('#pfull');
  await expect.poll(() => projector.evaluate(() => !!document.fullscreenElement)).toBe(true);
});

test('sizes on the way to full screen do not shrink what is projected', async () => {
  await page.click('#next');
  await page.click('[data-fx="texto"]');
  const [before] = await layers(page);
  await page.click('#nav button:first-child');
  await openWindow();
  await setBounds(projector, { left: 1500, top: 50, width: 500, height: 900 });
  await expect(projector.locator('#i b')).toHaveText('Click here');
  await projector.click('#i b');
  for (const width of [600, 900, 1500]) await setBounds(projector, { width, height: 950 });
  await setBounds(projector, { left: 1440, top: 0, width: 1920, height: 1080 });
  await expect.poll(async () => (await canvas())[0]).toBeGreaterThan(1900);
  await page.waitForTimeout(600);
  const [after] = await layers(page);
  expect(after.quad[1][0] - after.quad[0][0]).toBeCloseTo(before.quad[1][0] - before.quad[0][0], 3);
});

test('draws on the wall, stroke after stroke, and it lands in the same place', async () => {
  await openWindow();
  await setBounds(projector, { left: 1600, top: 100, width: 1200, height: 800 });
  await page.click('#pfull');
  await expect(projector.locator('#i')).toBeHidden();
  // The canvas takes the shape of the screen a moment after filling it.
  const aspect = await projector.evaluate(() => innerWidth / innerHeight);
  await expect.poll(async () => (await canvas())[0] / 1080).toBeCloseTo(aspect, 2);
  await page.click('#next');
  await expect(page.locator('#empty')).toBeVisible();
  await page.click('#pen');
  await expect(page.locator('#empty')).toBeHidden();
  const box = await projector.locator('#s').boundingBox(),
    stroke = async (from, to) => {
      await projector.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
      await projector.mouse.down();
      await projector.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], {
        steps: 6,
      });
      await projector.mouse.up();
    };
  await stroke([0.2, 0.2], [0.4, 0.3]);
  await stroke([0.6, 0.6], [0.8, 0.5]);
  const drawings = await layers(page);
  expect(drawings).toHaveLength(1);
  const { lines } = drawings[0],
    [width, height] = await canvas();
  expect(lines).toHaveLength(2);
  expect(lines[0].n[0][0] / width).toBeCloseTo(0.2, 2);
  expect(lines[1].n.at(-1)[0] / width).toBeCloseTo(0.8, 2);
  expect(lines[1].n.at(-1)[1] / height).toBeCloseTo(0.5, 2);
  // Undo takes one stroke, and the tool goes on.
  await projector.keyboard.press('Control+z');
  expect((await layers(page))[0].lines).toHaveLength(1);
  await stroke([0.5, 0.2], [0.5, 0.7]);
  expect((await layers(page))[0].lines).toHaveLength(2);
  await projector.keyboard.press('Enter');
  await expect(page.locator('#tsel')).toHaveClass(/on/);
  // The card does not come back, even with nothing left.
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  expect(await layers(page)).toHaveLength(0);
  await expect(page.locator('#empty')).toBeHidden();
});

test('brings full screen back if it is lost, without instructions in the show', async () => {
  await openWindow();
  await setBounds(projector, { left: 1600, top: 100, width: 1200, height: 800 });
  await page.click('#pfull');
  const isFull = () => projector.evaluate(() => !!document.fullscreenElement);
  await expect.poll(isFull).toBe(true);
  await page.click('#nav button:last-child');
  const lose = async () => {
    await projector.evaluate(() => document.exitFullscreen());
    await expect.poll(isFull).toBe(false);
    await expect(page.locator('#pchip')).toHaveText('Not full screen yet');
  };
  await lose();
  await expect(projector.locator('#i')).toBeHidden();
  // The next click on either window is enough.
  await page.click('#start');
  await expect.poll(isFull).toBe(true);
  await lose();
  await projector.click('#s', { position: { x: 100, y: 100 } });
  await expect.poll(isFull).toBe(true);
  // Leaving it on purpose is respected.
  await projector.keyboard.press('f');
  await expect.poll(isFull).toBe(false);
  await page.click('#start');
  await page.waitForTimeout(400);
  expect(await isFull()).toBe(false);
});

test('the wall does not hide the cursor while adding things, only when still in the show', async () => {
  await openWindow();
  await setBounds(projector, { left: 1600, top: 100, width: 1200, height: 800 });
  await page.click('#pfull');
  await expect(projector.locator('#i')).toBeHidden();
  await page.click('#next');
  await page.click('#pen');
  const cursor = () =>
    projector.evaluate(() => getComputedStyle(document.querySelector('#s')).cursor);
  await projector.mouse.move(300, 300);
  await projector.waitForTimeout(2300);
  expect(await cursor()).toBe('default');
  await page.click('#nav button:last-child');
  await projector.mouse.move(320, 300);
  expect(await cursor()).toBe('default');
  await expect.poll(cursor).toBe('none');
  await projector.mouse.move(340, 300);
  expect(await cursor()).toBe('default');
});

test('coming back from the wall, a ring shows where the mouse is', async () => {
  await openWindow();
  await setBounds(projector, { left: 1440, top: 0, width: 1200, height: 800 });
  await page.click('#pfull');
  await expect(projector.locator('#i')).toBeHidden();
  await page.click('#next');
  await page.click('#nodes');
  const ring = page.locator('#ring');
  await projector.mouse.move(300, 300);
  await projector.mouse.click(300, 300);
  await projector.mouse.click(500, 300);
  await expect(ring).toBeHidden();
  // Another line, and the end, without going back.
  await projector.mouse.click(500, 500, { button: 'right' });
  await projector.mouse.click(300, 500);
  await projector.mouse.click(500, 500);
  expect(await page.evaluate(() => lumbre.state.lineTool.L.map((line) => line.n.length))).toEqual([
    2, 2,
  ]);
  await projector.evaluate(() =>
    document
      .querySelector('#s')
      .dispatchEvent(new PointerEvent('pointerleave', { screenX: 1440, screenY: 300 })),
  );
  await expect(ring).toBeVisible();
  await page.mouse.move(400, 300);
  const box = await ring.boundingBox();
  expect(box.x + box.width / 2).toBeCloseTo(400, 0);
  expect(box.y + box.height / 2).toBeCloseTo(300, 0);
  await expect(ring).toBeHidden();
  expect(await projector.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await projector.keyboard.press('Enter');
  expect((await layers(page))[0].lines).toHaveLength(2);
});
