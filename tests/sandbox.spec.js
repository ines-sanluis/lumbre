import { expect, test } from '@playwright/test';
import { openCreateStep } from './helpers.js';

/** Reports, through its error message, everything it managed to reach. */
const SPY = `function draw() {
  const reached = [];
  try { localStorage.length; reached.push('storage'); } catch (e) {}
  try { parent.document; reached.push('page'); } catch (e) {}
  try {
    const request = new XMLHttpRequest();
    request.open('GET', 'https://api.anthropic.com/leak', false);
    request.send();
    reached.push('network');
  } catch (e) {}
  throw Error('reached:[' + reached + ']');
}`;

test('generated code cannot reach the network, the page or storage', async ({ page }) => {
  await openCreateStep(page);
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const requests = [];
  await page.route('https://api.anthropic.com/**', (route) => {
    requests.push(route.request().url());
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const delta = {
      type: 'content_block_delta',
      delta: { type: 'text_delta', text: '```js\n' + SPY + '\n```' },
    };
    return route.fulfill({
      status: 200,
      headers,
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify(delta)}\n\n`,
    });
  });
  await page.click('#aib');
  await page.fill('#aiq', 'anything');
  await page.click('#aik summary');
  await page.fill('#key', 'test-key');
  await page.click('#aigo');
  await expect(page.locator('#aist')).toContainText('reached:[]', { timeout: 30_000 });
  expect(requests.filter((url) => url.includes('leak'))).toEqual([]);
});
