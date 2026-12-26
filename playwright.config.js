import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 40_000,
  use: {
    locale: 'en-US',
    viewport: { width: 1440, height: 950 },
    launchOptions: {
      executablePath: process.env.CHROME_PATH,
      args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
    },
  },
});
