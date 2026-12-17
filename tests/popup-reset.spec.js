import { test, expect } from '@playwright/test';
import { routeExtension, stubExtension } from './helpers/moodle.js';

// Mantener pulsado para restablecer (con page.clock: sin esperas reales) y deshacer.
const OPTIONS = 'https://ext.invalid/options.html';
const SAVED = {
  selectedTheme: 'dark',
  enableAutoTheme: false,
  images: { background: '', navbarBg: '', calendarBg: '', tarjeta: '', iconoPDF: '', logo: '', userProfile: '', screamer1: '' },
  fontFamily: 'Comic Sans MS',
  navbarColor: '#112233',
  textsToHide: ['ADD'],
  urlsToHide: [],
  features: { enableOneko: true },
  onekoSpeed: 10,
  configVersion: 2,
};

const saved = (page) => page.evaluate(() => window.__extSyncStorage.moodleConfig);

async function openOptions(page) {
  await page.clock.install();
  await routeExtension(page, 'dist/extension');
  await stubExtension(page, { config: SAVED });
  await page.goto(OPTIONS);
  await expect(page.locator('input[name=selectedTheme][value="dark"]')).toBeChecked();
  await page.click('#tab-avanzado');
  await expect(page.locator('#resetConfig')).toBeVisible();
}

test.describe('Restablecer con mantener pulsado', () => {
  test('soltar a los 500 ms no cambia nada', async ({ page }) => {
    await openOptions(page);
    const btn = page.locator('#resetConfig');
    await btn.dispatchEvent('pointerdown', { button: 0 });
    await expect(btn).toHaveAttribute('data-h', 'true');
    await page.clock.runFor(500);
    await btn.dispatchEvent('pointerup');
    await expect(btn).not.toHaveAttribute('data-h', 'true');
    await page.clock.runFor(2000);
    expect(await saved(page)).toEqual(SAVED);
    await expect(page.locator('#status')).not.toHaveClass(/visible/);
  });

  test('mantener 1600 ms restablece y Deshacer recupera lo anterior', async ({ page }) => {
    await openOptions(page);
    const btn = page.locator('#resetConfig');
    await btn.dispatchEvent('pointerdown', { button: 0 });
    await page.clock.runFor(1600);
    await expect.poll(async () => (await saved(page)).selectedTheme).toBe('default');
    expect((await saved(page)).navbarColor).toBe('#213C70');
    await expect(page.locator('#status')).toContainText('Configuración restablecida');
    await expect(btn).toHaveAttribute('data-done', 'true');
    await expect(page.locator('#saveConfig')).toBeDisabled();
    await expect(page.locator('input[name=selectedTheme][value="default"]')).toBeChecked();

    await page.locator('#status .tb').click();
    await expect(page.locator('#status')).toContainText('Configuración recuperada');
    await expect.poll(async () => (await saved(page)).selectedTheme).toBe('dark');
    const after = await saved(page);
    expect(after.navbarColor).toBe('#112233');
    expect(after.textsToHide).toEqual(['ADD']);
    await expect(page.locator('input[name=selectedTheme][value="dark"]')).toBeChecked();
    await expect(page.locator('#saveConfig')).toBeDisabled();

    await page.clock.runFor(2000);
    await expect(btn).not.toHaveAttribute('data-done', 'true');
  });

  test('con el teclado (Espacio mantenido) también restablece', async ({ page }) => {
    await openOptions(page);
    const btn = page.locator('#resetConfig');
    await btn.focus();
    await page.keyboard.down('Space');
    await page.keyboard.down('Space'); // repetición: no reinicia
    await page.clock.runFor(1600);
    await page.keyboard.up('Space');
    await expect.poll(async () => (await saved(page)).selectedTheme).toBe('default');
  });

  test('soltar la tecla a los 500 ms cancela', async ({ page }) => {
    await openOptions(page);
    await page.locator('#resetConfig').focus();
    await page.keyboard.down('Enter');
    await page.clock.runFor(500);
    await page.keyboard.up('Enter');
    await page.clock.runFor(2000);
    expect(await saved(page)).toEqual(SAVED);
  });

  test('un segundo restablecimiento con el aviso abierto conserva la copia original', async ({ page }) => {
    await openOptions(page);
    const btn = page.locator('#resetConfig');
    await btn.dispatchEvent('pointerdown', { button: 0 });
    await page.clock.runFor(1600);
    await expect.poll(async () => (await saved(page)).selectedTheme).toBe('default');
    await btn.dispatchEvent('pointerup');
    await page.clock.runFor(1700); // termina «Restablecido»; el deshacer sigue abierto (5 s)
    await expect(btn).not.toHaveAttribute('data-done', 'true');
    await btn.dispatchEvent('pointerdown', { button: 0 });
    await page.clock.runFor(1600);
    await btn.dispatchEvent('pointerup');
    await page.locator('#status .tb').click();
    await expect.poll(async () => (await saved(page)).selectedTheme).toBe('dark');
    expect((await saved(page)).navbarColor).toBe('#112233');
  });

  test('si el guardado falla no queda el estado «Restablecido» y se avisa del error', async ({ page }) => {
    await openOptions(page);
    await page.evaluate(() => { chrome.storage.sync.set = () => Promise.reject(new Error('boom')); });
    const btn = page.locator('#resetConfig');
    await btn.dispatchEvent('pointerdown', { button: 0 });
    await page.clock.runFor(1600);
    await expect(page.locator('#status')).toHaveAttribute('data-type', 'error');
    await expect(btn).not.toHaveAttribute('data-done', 'true');
    await expect(page.locator('#saveConfig')).toBeEnabled();
  });
});
