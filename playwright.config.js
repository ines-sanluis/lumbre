import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 40_000,
  use: {
    locale: 'en-US',
    viewport: { width: 1440, height: 950 },
    launchOptions: {
      executablePath: process.env.CHROME_PATH,
      // The whole browser: the reduced one for tests does not handle windows and screens well.
      channel: process.env.CHROME_PATH ? undefined : 'chromium',
      args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
    },
  },
});
