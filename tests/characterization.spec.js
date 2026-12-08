import { test, expect } from '@playwright/test';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript } from './helpers/moodle.js';

const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';

// Caracteriza el comportamiento con el tema `default` (config por defecto),
// sobre los bundles que genera build.mjs (tests/global-setup.js lo ejecuta antes).
const targets = [
  { name: 'extension', file: 'dist/extension/content.js', stub: (page) => stubExtension(page) },
  { name: 'userscript', file: 'MOOdle-Unizar-Personalizado.user.js', stub: (page) => stubUserscript(page) },
];

// Hosts externos que el código actual carga legítimamente (temas, oneko, avatar).
// Un host nuevo e inesperado hará fallar el test.
const ALLOWED_EXTERNAL_HOSTS = [
  'raw.githubusercontent.com',
  'cdn.jsdelivr.net',
  'www.thispersondoesnotexist.com',
  'images.unsplash.com',
];

for (const { name, file, stub } of targets) {
  test.describe(`caracterización: ${name}`, () => {
    test.beforeEach(async ({ page }) => {
      await routeMoodle(page);
      await stub(page);
      await page.goto(COURSE);
      // El fixture solo trae #themeboostunioninfobanner4; el párrafo se engancha a ...banner1.
      await page.evaluate(() => {
        const banner = document.createElement('div');
        banner.id = 'themeboostunioninfobanner1';
        document.body.prepend(banner);
      });
      await loadContentScript(page, file);
    });

    test('aplica estilos del tema', async ({ page }) => {
      const style = page.locator('style#moodle-custom-styles');
      await expect(style).toHaveCount(1);
      expect(await style.textContent()).toContain('Comic Sans MS');
    });

    test('reemplaza el logo', async ({ page }) => {
      const logos = page.locator('img.logo');
      await expect(logos.first()).toHaveAttribute('src', /assets\/mooodle\.png$/);
      for (const img of await logos.all()) {
        await expect(img).toHaveAttribute('src', /assets\/mooodle\.png$/);
      }
    });

    test('solo carga hosts externos conocidos', async ({ page }) => {
      await expect(page.locator('style#moodle-custom-styles')).toHaveCount(1);
      await page.waitForTimeout(500);
      const hosts = new Set(page.externalRequests.map((u) => new URL(u).host));
      expect(hosts.size, 'la detección debe registrar algo').toBeGreaterThan(0);
      for (const host of hosts) expect(ALLOWED_EXTERNAL_HOSTS, `host inesperado ${host}`).toContain(host);
    });

    test('oculta enlaces configurados', async ({ page }) => {
      const links = page.locator('.navbar a', { hasText: 'Política de privacidad' });
      // Evita un pase vacío: el enlace existe y queda con display:none.
      expect(await links.count()).toBeGreaterThan(0);
      for (const a of await links.all()) {
        await expect(a).toHaveCSS('display', 'none');
        await expect(a).toBeHidden();
      }
    });

    test('no duplica al mutar el DOM', async ({ page }) => {
      await expect(page.locator('.custom-info-paragraph')).toHaveCount(1);
      // El observer se arma a los 500 ms de init.
      await page.waitForTimeout(700);
      await page.evaluate(() => {
        const div = document.createElement('div');
        div.innerHTML = '<a class="nav-link" href="#">extra</a><img class="logo" alt="">';
        document.body.appendChild(div);
      });
      await page.waitForTimeout(300);
      await expect(page.locator('style#moodle-custom-styles')).toHaveCount(1);
      await expect(page.locator('.custom-info-paragraph')).toHaveCount(1);
    });
  });
}
