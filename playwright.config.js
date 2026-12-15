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
    // Con varios workers, Firefox por BiDi va mucho más lento que solo (un test de 3 s pasa de 30 s): más tiempo y un
    // reintento, que Playwright marca como flaky
    { name: 'firefox', retries: 1, timeout: 60000, use: { browserName: 'firefox', channel: process.env.FIREFOX_CHANNEL ?? (process.platform === 'win32' ? 'moz-firefox' : undefined) } },
  ],
});
