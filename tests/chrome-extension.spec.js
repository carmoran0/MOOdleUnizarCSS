import { test, expect, chromium } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { routeMoodle } from './helpers/moodle.js';

// dist/chrome es para Chromium: en el proyecto firefox no se ejecuta
test.skip(({ browserName }) => browserName !== 'chromium', 'dist/chrome es para Chromium');

// Carga dist/chrome como extensión real (tests/global-setup.js ejecuta el build antes).
// Devuelve el contexto y el id de la extensión, o salta el test si no hay un Chromium completo (solo en local).
async function launchExtension() {
  const ext = path.resolve('dist/chrome');
  const userDataDir = mkdtempSync(path.join(tmpdir(), 'moodle-unizar-chrome-'));
  let context;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      // nuevo headless: único que admite extensiones. CHROMIUM_PATH: otro Chromium (el de Playwright puede estar bloqueado en Windows)
      ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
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
  const close = async () => {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  };
  let worker;
  try {
    worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15000 });
  } catch (e) {
    await close();
    throw e;
  }
  return { context, worker, id: new URL(worker.url()).host, close };
}

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

test('dist/chrome carga en Chromium: el service worker arranca y options.html no da errores', async () => {
  const { context, worker, id, close } = await launchExtension();
  try {
    expect(worker.url()).toMatch(/^chrome-extension:\/\/[a-p]{32}\/background\.js$/);

    const page = await context.newPage();
    const errors = collectErrors(page);
    await page.goto(`chrome-extension://${id}/options.html`);
    await expect(page.locator('input[name=selectedTheme][value="hatsune-miku"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test('Chrome real: elegir un tema y guardar no da errores y lo aplica en la pestaña de Moodle abierta', async () => {
  const { context, id, close } = await launchExtension();
  try {
    // Pestaña de Moodle (fixture) abierta después de cargar la extensión: lleva el content script real
    const moodle = await context.newPage();
    await routeMoodle(moodle);
    await moodle.goto('https://moodle.unizar.es/add/my/');
    await expect(moodle.locator('style#moodle-custom-styles')).toHaveCount(1, { timeout: 15000 });
    const navbarImage = () => moodle.evaluate(() => getComputedStyle(document.querySelector('nav.navbar')).backgroundImage);

    const page = await context.newPage();
    const errors = collectErrors(page);
    await page.goto(`chrome-extension://${id}/options.html`);
    await expect(page.locator('input[name=selectedTheme][value="dark"]')).toHaveCount(1);
    await page.locator('input[name=selectedTheme][value="dark"]').check();
    await page.locator('#saveConfig').click();
    await expect(page.locator('#status')).toContainText('guardada');

    await expect.poll(navbarImage, { timeout: 10000 }).toContain('dark/clevnavb.jpeg');
    await expect(page.locator('#status')).not.toContainText(/recarga/i); // el mensaje llegó a la pestaña
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});
