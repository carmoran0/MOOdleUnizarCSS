import { test, expect } from '@playwright/test';
import { routeExtension, stubExtension } from './helpers/moodle.js';

// dist/chrome tal como lo ve Chrome, en el headless shell: solo `chrome.*` (sin `browser`), options.html
// servido en el origen de runtime.getURL y el content script en el fixture de Moodle. El Chromium completo
// con la extensión real solo arranca en CI (tests/chrome-extension.spec.js).
const OPTIONS = 'https://ext.invalid/options.html';

async function openOptions(page, opts = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await routeExtension(page, 'dist/chrome');
  await stubExtension(page, opts);
  await page.goto(OPTIONS);
  await expect(page.locator('#selectedTheme option[value="dark"]')).toHaveCount(1); // opciones cargadas
  return errors;
}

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
    test(`${label}: sin desbordamiento horizontal y el selector de temas es usable`, async ({ page }) => {
      await page.setViewportSize(size);
      await openOptions(page);
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        select: document.getElementById('selectedTheme').getBoundingClientRect().width,
      }));
      expect(layout.overflow).toBeLessThanOrEqual(0);
      expect(layout.select).toBeGreaterThan(250);
    });
  }
});
