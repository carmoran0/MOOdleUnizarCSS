import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.js',
  globalSetup: './tests/global-setup.js',
  timeout: 30000,
  reporter: 'list',
  use: { headless: true },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    // En Windows, el Firefox instalado (WebDriver BiDi): el Firefox de Playwright puede no arrancar ahí. FIREFOX_CHANNEL lo cambia.
    // retries: con muchos workers, Firefox por BiDi a veces tarda más de 30 s en arrancar una página; Playwright los marca como flaky
    { name: 'firefox', retries: 1, use: { browserName: 'firefox', channel: process.env.FIREFOX_CHANNEL ?? (process.platform === 'win32' ? 'moz-firefox' : undefined) } },
  ],
});
