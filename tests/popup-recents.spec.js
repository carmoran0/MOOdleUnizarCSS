import { test, expect } from '@playwright/test';
import { routeExtension, stubExtension } from './helpers/moodle.js';

// Temas recientes: se leen de storage.local (recentThemes) y solo cambian al guardar.
const OPTIONS = 'https://ext.invalid/options.html';
const SAVED = {
  selectedTheme: 'dark',
  enableAutoTheme: false,
  images: { background: '', navbarBg: '', calendarBg: '', tarjeta: '', iconoPDF: '', logo: '', userProfile: '', screamer1: '' },
  fontFamily: 'Comic Sans MS',
  navbarColor: '#112233',
  textsToHide: [],
  urlsToHide: [],
  features: {},
  onekoSpeed: 10,
  configVersion: 2,
};

const recent = (page) => page.evaluate(() => window.__extStorage.recentThemes);
const cards = (page) => page.locator('#recentGallery .th');

async function open(page, storage = {}, config = SAVED) {
  await routeExtension(page, 'dist/extension');
  await stubExtension(page, { config, storage });
  await page.goto(OPTIONS);
  await expect(page.locator('#themeGallery input:checked')).toHaveCount(1);
}

// Elige un tema de «Todos los temas» y guarda
async function pickAndSave(page, key) {
  await page.locator(`#themeGallery input[value="${key}"]`).check({ force: true });
  await page.click('#saveConfig');
  await expect(page.locator('#status')).toHaveClass(/visible/);
}

test.describe('Temas recientes', () => {
  test('sin datos muestra el tema guardado', async ({ page }) => {
    await open(page);
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).first()).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('#recentCurrent')).toHaveText(await page.locator('#recentGallery .nm').first().textContent());
  });

  test('guardar dos temas distintos los ordena del más reciente al más antiguo', async ({ page }) => {
    await open(page, { recentThemes: ['dark', 'default'] });
    await pickAndSave(page, 'default');
    expect(await recent(page)).toEqual(['default', 'dark']);
    const other = await page.locator('#themeGallery input:not([value="default"]):not([value="dark"]):not([value="custom"])').first().getAttribute('value');
    await pickAndSave(page, other);
    expect(await recent(page)).toEqual([other, 'default', 'dark']);
    await expect(cards(page)).toHaveCount(3);
    await expect(cards(page).first()).toHaveAttribute('data-theme', other);
  });

  test('pulsar una tarjeta marca el tema pero no cambia el orden guardado', async ({ page }) => {
    await open(page, { recentThemes: ['dark', 'default'] });
    await cards(page).nth(1).click();
    await expect(page.locator('#themeGallery input[value="default"]')).toBeChecked();
    await expect(cards(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#saveConfig')).toBeEnabled();
    expect(await recent(page)).toEqual(['dark', 'default']);
    await expect(cards(page).first()).toHaveAttribute('data-theme', 'dark');
  });

  test('descarta claves desconocidas y oculta el bloque sin tarjetas', async ({ page }) => {
    await open(page, { recentThemes: ['nope', 'default'] });
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).first()).toHaveAttribute('data-theme', 'default');
  });

  test('con todas desconocidas el bloque no se muestra', async ({ page }) => {
    await open(page, { recentThemes: ['nope'] });
    await expect(page.locator('#recentThemes')).toBeHidden();
  });

  test('con tema aleatorio no se actualiza y se atenúa', async ({ page }) => {
    await open(page, { recentThemes: ['dark'] }, { ...SAVED, enableAutoTheme: true });
    await expect(page.locator('#recentCurrent')).toHaveText('Al azar');
    await expect(page.locator('#recentGallery')).toHaveAttribute('data-off', 'true');
    await page.locator('#enableAutoTheme').uncheck();
    await page.locator('#enableAutoTheme').check();
    await page.click('#saveConfig');
    await expect(page.locator('#status')).toHaveClass(/visible/);
    expect(await recent(page)).toEqual(['dark']);
  });

  test('solo la tarjeta del tema elegido tiene el anillo y el radio de la galería coincide', async ({ page }) => {
    await open(page, { recentThemes: ['dark', 'default', 'custom'] });
    const RING = /rgb\(0, 97, 224\) 0px 0px 0px 4px/;
    const expectOnly = async (key) => {
      for (const c of await cards(page).all()) {
        const on = (await c.getAttribute('data-theme')) === key;
        await expect(c).toHaveAttribute('aria-pressed', String(on));
        if (on) await expect(c.locator('.im')).toHaveCSS('box-shadow', RING);
        else await expect(c.locator('.im')).not.toHaveCSS('box-shadow', RING);
      }
      await expect(page.locator(`#themeGallery input[value="${key}"]`)).toBeChecked();
    };
    await expectOnly('dark');
    await cards(page).nth(1).click();
    await page.mouse.move(0, 0);
    await expectOnly('default');
  });

  test('si storage.local falla al leer, muestra el tema guardado y el popup arranca', async ({ page }) => {
    await routeExtension(page, 'dist/extension');
    await stubExtension(page, { config: SAVED });
    await page.addInitScript(() => {
      const get = chrome.storage.local.get;
      chrome.storage.local.get = (keys, cb) => (keys === 'recentThemes' ? Promise.reject(new Error('boom')) : get(keys, cb));
    });
    await page.goto(OPTIONS);
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).first()).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('#themeGallery input:checked')).toHaveCount(1);
  });

  test('claves repetidas se unifican', async ({ page }) => {
    await open(page, { recentThemes: ['dark', 'dark', 'default'] });
    await expect(cards(page)).toHaveCount(2);
  });

  test('elegir Personalizado actualiza Recientes y el nombre actual', async ({ page }) => {
    await open(page, { recentThemes: ['dark', 'default'] });
    await page.locator('#themeGallery input[value="custom"]').check({ force: true });
    await expect(page.locator('#recentGallery [aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('#recentCurrent')).toHaveText('Personalizado');
  });

  test('pulsar la tarjeta ya elegida no reaplica el tema sobre las ediciones', async ({ page }) => {
    await open(page, { recentThemes: ['dark', 'default'] });
    await page.evaluate(() => { document.getElementById('background').value = 'https://x.invalid/a.png'; });
    await cards(page).first().click();
    expect(await page.locator('#background').inputValue()).toBe('https://x.invalid/a.png');
  });
});
