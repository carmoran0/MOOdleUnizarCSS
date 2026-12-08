import { test, expect, chromium } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Carga dist/chrome como extensión real (tests/global-setup.js ejecuta el build antes).
test('dist/chrome carga en Chromium: el service worker arranca y options.html no da errores', async () => {
  const ext = path.resolve('dist/chrome');
  const userDataDir = mkdtempSync(path.join(tmpdir(), 'moodle-unizar-chrome-'));
  let context;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium', // nuevo headless: único que admite extensiones
      headless: true,
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
  } catch (e) {
    rmSync(userDataDir, { recursive: true, force: true });
    // En CI un fallo de arranque es un fallo real; en local puede faltar un Chromium completo
    // ejecutable (p. ej. el chrome.exe de Playwright bloqueado o roto en Windows).
    if (process.env.CI) throw e;
    test.skip(true, `no se puede arrancar Chromium completo con extensiones: ${String(e.message).split('\n')[0]}`);
  }
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15000 });
    const id = new URL(worker.url()).host;
    expect(worker.url()).toMatch(/^chrome-extension:\/\/[a-p]{32}\/background\.js$/);

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`chrome-extension://${id}/options.html`);
    await expect(page.locator('#selectedTheme option[value="hatsune-miku"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
