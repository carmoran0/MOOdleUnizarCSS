import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.js',
  globalSetup: './tests/global-setup.js',
  timeout: 30000,
  reporter: 'list',
  use: { browserName: 'chromium', headless: true },
});
