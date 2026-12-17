import { test, expect } from '@playwright/test';
import { routeMoodle, routeExtension, stubExtension, connectTab, loadContentScript } from './helpers/moodle.js';

// dist/chrome es para Chromium: en el proyecto firefox no se ejecuta
test.skip(({ browserName }) => browserName !== 'chromium', 'dist/chrome es para Chromium');

// dist/chrome tal como lo ve Chrome, en el headless shell: solo `chrome.*` (sin `browser`), options.html
// servido en el origen de runtime.getURL y el content script en el fixture de Moodle. El Chromium completo
// con la extensión real solo arranca en CI (tests/chrome-extension.spec.js).
const OPTIONS = 'https://ext.invalid/options.html';
const MY = 'https://moodle.unizar.es/add/my/';
const MOODLE_TAB = { id: 7, url: MY };

async function openOptions(page, opts = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await routeExtension(page, 'dist/chrome');
  await stubExtension(page, opts);
  await page.goto(OPTIONS);
  await expect(page.locator('input[name=selectedTheme][value="dark"]')).toHaveCount(1); // opciones cargadas
  return errors;
}

async function openMoodleTab(context, opts = {}) {
  const moodle = await context.newPage();
  await routeMoodle(moodle);
  await stubExtension(moodle, opts);
  await moodle.goto(MY);
  await loadContentScript(moodle, 'dist/chrome/content.js');
  await expect(moodle.locator('style#moodle-custom-styles')).toHaveCount(1);
  return moodle;
}

const navbarBackground = (page) => page.evaluate(() => {
  const cs = getComputedStyle(document.querySelector('nav.navbar'));
  return { color: cs.backgroundColor, image: cs.backgroundImage };
});

test.describe('popup de Chrome: ancho', () => {
  test('el ancho preferido de options.html es de al menos 380px (Chrome ajusta el popup al contenido)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openOptions(page);
    // Chrome da al popup el ancho max-content del documento (máx. 800px)
    const width = await page.evaluate(() => {
      document.documentElement.style.width = 'max-content';
      return document.body.getBoundingClientRect().width;
    });
    expect(width).toBeGreaterThanOrEqual(380);
    expect(width).toBeLessThanOrEqual(800);
  });

  for (const [label, size] of [['popup con barra vertical (392px útiles)', { width: 392, height: 600 }], ['pestaña de opciones (open_in_tab)', { width: 1280, height: 800 }]]) {
    test(`${label}: sin desbordamiento horizontal y la galería de temas es usable`, async ({ page }) => {
      await page.setViewportSize(size);
      await openOptions(page);
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        gallery: document.getElementById('themeGallery').getBoundingClientRect().width,
      }));
      expect(layout.overflow).toBeLessThanOrEqual(0);
      expect(layout.gallery).toBeGreaterThan(250);
    });
  }
});

test.describe('selector de temas en Chrome', () => {
  test('sin `browser`: elegir un tema y guardar lo aplica en la pestaña de Moodle abierta', async ({ page, context }) => {
    const moodle = await openMoodleTab(context);
    expect(await moodle.evaluate(() => typeof window.browser)).toBe('undefined');
    expect((await navbarBackground(moodle)).image).toContain('default/giggity.png');

    await connectTab(page, moodle, MOODLE_TAB.id);
    const errors = await openOptions(page, { tabs: [MOODLE_TAB, { id: 9, url: 'https://example.org/' }] });
    await page.locator('input[name=selectedTheme][value="dark"]').check();
    await page.locator('#saveConfig').click();

    await expect.poll(async () => (await navbarBackground(moodle)).image).toContain('dark/clevnavb.jpeg');
    const sent = await page.evaluate(() => window.__extTabMessages);
    expect(sent.map((m) => m.tabId)).toEqual([MOODLE_TAB.id]); // solo las pestañas de Moodle
    expect(sent[0].message).toMatchObject({ action: 'updateConfig', config: { selectedTheme: 'dark' } });
    await expect(page.locator('#status')).toContainText('guardada');
    expect(errors).toEqual([]);
  });

  test('pestaña de Moodle sin content script (abierta antes de instalar o recargar la extensión): el popup pide recargarla', async ({ page }) => {
    // Chrome no inyecta content scripts en pestañas ya abiertas: tabs.sendMessage falla («Receiving end does not exist»)
    const errors = await openOptions(page, { tabs: [MOODLE_TAB] });
    await page.locator('input[name=selectedTheme][value="dark"]').check();
    await page.locator('#saveConfig').click();

    await expect.poll(() => page.evaluate(() => window.__extSyncStorage.moodleConfig?.selectedTheme)).toBe('dark');
    await expect(page.locator('#status')).toContainText(/recarga/i);
    expect(errors).toEqual([]);
  });

  test('auto-tema: el background (service worker) responde a getRandomTheme con un tema', async ({ page }) => {
    await routeExtension(page, 'dist/chrome');
    await stubExtension(page);
    await page.goto('https://ext.invalid/icon-16.png'); // cualquier documento del origen de la extensión
    await page.addScriptTag({ path: 'dist/chrome/background.js' });
    const reply = await page.evaluate(() => new Promise((resolve) => {
      for (const listener of window.__extMessageListeners) listener({ action: 'getRandomTheme' }, {}, resolve);
    }));
    expect(reply.key).toEqual(expect.any(String));
    expect(reply.key).not.toBe('moodle');
    // El tema es aleatorio y no todos tienen fondo (whatsapp solo trae logo): sus imágenes propias,
    // sean cuales sean, se resuelven a la extensión.
    const assets = Object.values(reply.theme.images).filter((url) => url && !/^https?:\/\/(?!ext\.invalid)/.test(url));
    expect(assets.length).toBeGreaterThan(0);
    for (const url of assets) expect(url).toMatch(/^https:\/\/ext\.invalid\/assets\//);
  });
});

test.describe('color de la navbar', () => {
  test('cambiar el color a mano en las opciones se ve en Moodle aunque el tema tenga imagen en la barra', async ({ page, context }) => {
    const moodle = await openMoodleTab(context);
    await connectTab(page, moodle, MOODLE_TAB.id);
    const errors = await openOptions(page, { tabs: [MOODLE_TAB] });
    await expect(page.locator('#navbarBg')).toHaveValue(/default\/giggity\.png$/); // el tema por defecto lleva imagen

    await page.locator('#tab-personalizar').click();
    await page.locator('#navbarColor').fill('#ff0000');
    await page.locator('#saveConfig').click();

    await expect.poll(() => page.evaluate(() => window.__extSyncStorage.moodleConfig?.navbarColor)).toBe('#ff0000');
    await expect.poll(() => navbarBackground(moodle)).toEqual({ color: 'rgb(255, 0, 0)', image: 'none' });
    expect(errors).toEqual([]);
  });

  test('elegir un tema después vuelve a poner su imagen y su color', async ({ page }) => {
    await openOptions(page);
    await page.locator('#tab-personalizar').click();
    await page.locator('#navbarColor').fill('#ff0000');
    await page.locator('#tab-temas').click();
    await page.locator('input[name=selectedTheme][value="dark"]').check();
    await expect(page.locator('#navbarBg')).toHaveValue(/dark\/clevnavb\.jpeg$/);
    await expect(page.locator('#navbarColor')).toHaveValue('#2c3e50');
  });
});
