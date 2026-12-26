import { readdir, readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { EN } from '../src/i18n/en.js';
import { openCreateStep } from './helpers.js';

test('every string used in the code has an English translation', async () => {
  const missing = [];
  for (const file of await readdir('src', { recursive: true })) {
    if (!file.endsWith('.js')) continue;
    const code = await readFile(`src/${file}`, 'utf8');
    for (const [, text] of code.matchAll(/\btr\(\s*'((?:[^'\\]|\\.)+)'/g))
      if (!(text in EN)) missing.push(`${file}: ${text}`);
  }
  expect(missing).toEqual([]);
});

test('switches between English and Spanish', async ({ page }) => {
  await openCreateStep(page);
  await expect(page.locator('#next')).toHaveText('Next: line up');
  await page.click('[data-l="es"]');
  await expect(page.locator('#next')).toHaveText('Siguiente: alinear');
});
