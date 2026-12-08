import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript } from './helpers/moodle.js';

const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';
const PARTICIPANTS = 'https://moodle.unizar.es/add/user/index.php?id=900006';
const QUIZ = 'https://moodle.unizar.es/add/mod/quiz/view.php?id=1';
const KEY = 'mup:changes:900006';
const state = JSON.parse(JSON.parse(readFileSync('tests/fixtures/moodle/ajax/get_state.json', 'utf8'))[0].data);
const resources = state.cm.filter((c) => c.module === 'resource');
const MISSING = resources[0]; // falta en la línea base -> nuevo
const STALE = resources[1]; // otra revisión en la línea base -> actualizado
// La función viene desactivada por defecto: los tests la activan explícitamente.
const ON = { features: { enableChangeDetector: true } };

// Línea base: todo lo del fixture con revisión 1 (la que devuelve el HEAD simulado), salvo
// un ítem ausente y un PDF con otra revisión.
function baseline() {
  const items = {};
  for (const c of state.cm) {
    if (c.id === MISSING.id) continue;
    items[c.id] = { name: c.name, modname: c.module, url: c.url, section: 'S', ...(c.module === 'resource' ? { revision: c.id === STALE.id ? 7 : 1 } : {}) };
  }
  const snap = { takenAt: 1, items };
  return { baseline: snap, current: snap, lastCheckedAt: 0, lastResult: { added: [], removed: [], renamed: [], updated: [] } };
}

const targets = [
  { name: 'extension', file: 'dist/extension/content.js',
    stub: (page, config) => stubExtension(page, { config, storage: { [KEY]: baseline() } }) },
  { name: 'userscript', file: 'MOOdle-Unizar-Personalizado.user.js',
    stub: (page, config) => stubUserscript(page, { values: { [KEY]: JSON.stringify(baseline()), ...(config ? { moodleConfig: JSON.stringify(config) } : {}) } }) },
];

// Playwright no enruta el destino de redirecciones: el HEAD de recursos se simula con un wrapper de fetch.
async function fakeHead(page) {
  await page.addInitScript(() => {
    const realFetch = window.fetch;
    window.__service = 0;
    window.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('/lib/ajax/service.php')) window.__service++;
      const m = init?.method === 'HEAD' && url.match(/mod\/resource\/view\.php\?id=(\d+)&redirect=1/);
      if (!m) return realFetch(input, init);
      const res = new Response(null, { status: 200 });
      Object.defineProperty(res, 'url', { value: `https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/1/f${m[1]}.pdf` });
      return res;
    };
  });
}

async function open(page, { stub, file }, { url = COURSE, pages, ajax, config = ON } = {}) {
  await routeMoodle(page, { pages, ajax });
  await stub(page, config);
  await fakeHead(page);
  await page.goto(url);
  await loadContentScript(page, file);
}

for (const target of targets) {
  test.describe(`pestaña Novedades: ${target.name}`, () => {
    test('una pestaña con contador 2 antes de «Más»', async ({ page }) => {
      await open(page, target, { url: PARTICIPANTS });
      const tab = page.locator('li[data-mup="changes-tab"]');
      await expect(tab).toHaveCount(1);
      await expect(tab.locator('.badge')).toHaveText('2');
      await expect(tab).toContainText('Novedades');
      expect(await tab.evaluate((li) => li.nextElementSibling?.matches('li[data-region="morebutton"]'))).toBe(true);
      expect(await tab.evaluate((li) => li.matches('li.nav-item[role=none]') && !!li.querySelector('a.nav-link[role=menuitem]'))).toBe(true);
    });

    test('el panel muestra nuevo y actualizado; «Marcar como visto» quita el contador', async ({ page }) => {
      await open(page, target);
      await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveText('2');
      await page.locator('li[data-mup="changes-tab"] a').click();
      const panel = page.locator('dialog[data-mup="changes-panel"]');
      await expect(panel).toBeVisible();
      await expect(panel.locator('h3')).toHaveText(['Nuevos', 'Actualizados']);
      await expect(panel.locator(`a[href="${MISSING.url}"]`)).toHaveText(MISSING.name);
      await expect(panel.locator(`a[href="${STALE.url}"]`)).toHaveText(STALE.name);
      await panel.getByRole('button', { name: 'Marcar como visto' }).click();
      await expect(panel).not.toBeVisible();
      await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveCount(0);
      await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(1);
    });

    test('un nombre con HTML se muestra como texto', async ({ page }) => {
      const evil = '<img src=x onerror=window.__xss=1>';
      const cm = state.cm.map((c) => (c.id === STALE.id ? { ...c, name: evil } : c));
      await open(page, target, { ajax: { core_courseformat_get_state: [{ error: false, data: JSON.stringify({ ...state, cm }) }] } });
      await page.locator('li[data-mup="changes-tab"] a').click();
      const panel = page.locator('dialog[data-mup="changes-panel"]');
      await expect(panel).toContainText(evil);
      await expect(panel.locator('img')).toHaveCount(0);
      expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });

    test('las mutaciones del DOM no duplican la pestaña', async ({ page }) => {
      await open(page, target);
      await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveText('2');
      await page.waitForTimeout(700); // el observer se arma a los 500 ms
      for (let i = 0; i < 5; i++) {
        await page.evaluate(() => {
          const a = document.createElement('a');
          a.className = 'nav-link';
          document.body.append(a);
        });
        await page.waitForTimeout(60);
      }
      await page.waitForTimeout(300);
      await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(1);
      expect(await page.evaluate(() => window.__service)).toBe(1);
    });

    test('con 500 px de ancho la pestaña sigue en el DOM', async ({ page }) => {
      await page.setViewportSize({ width: 500, height: 800 });
      await open(page, target);
      await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(1);
    });

    test('en un cuestionario no hay pestaña ni peticiones a service.php', async ({ page }) => {
      await open(page, target, { url: QUIZ });
      await page.waitForTimeout(800);
      await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(0);
      expect(await page.evaluate(() => window.__service)).toBe(0);
    });

    test('enableChangeDetector:false -> sin pestaña', async ({ page }) => {
      await open(page, target, { config: { features: { enableChangeDetector: false } } });
      await page.waitForTimeout(800);
      await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(0);
    });

    test('fallo de red (HTTP 500): mensaje de error, sin «Comprobando…» ni contador', async ({ page }) => {
      await routeMoodle(page, { files: { 'lib/ajax/service.php': { status: 500, headers: { 'content-type': 'text/html' }, body: '<html>Error</html>' } } });
      await target.stub(page, ON);
      await fakeHead(page);
      // Caída total: también falla el respaldo (fetch de course/view.php)
      await page.addInitScript(() => {
        const prev = window.fetch;
        window.fetch = (input, init) => (String(input).includes('/course/view.php') ? Promise.reject(new TypeError('network')) : prev(input, init));
      });
      await page.goto(COURSE);
      await loadContentScript(page, target.file);
      await page.locator('li[data-mup="changes-tab"] a').click();
      const panel = page.locator('dialog[data-mup="changes-panel"]');
      await expect(panel).toContainText('No se pudo comprobar las novedades');
      await expect(panel).not.toContainText('Comprobando');
      await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveCount(0);
    });

    test('teclado: la pestaña es enfocable y Enter abre el panel', async ({ page }) => {
      await open(page, target);
      const link = page.locator('li[data-mup="changes-tab"] a');
      await expect(link).toHaveAttribute('tabindex', '0');
      await expect(link).toHaveAttribute('role', 'menuitem');
      await link.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('dialog[data-mup="changes-panel"]')).toBeVisible();
    });

    test('sesión caducada: mensaje en el panel', async ({ page }) => {
      await open(page, target, { ajax: { core_courseformat_get_state: JSON.parse(readFileSync('tests/fixtures/moodle/ajax/ajax-login-error.json', 'utf8')) } });
      await page.locator('li[data-mup="changes-tab"] a').click();
      await expect(page.locator('dialog[data-mup="changes-panel"]')).toContainText('Sesión caducada, recarga Moodle');
    });

    // Sesión caducada de verdad: get_state aún responde, pero view.php redirige al login (y de ahí al SSO).
    for (const [label, mode] of [['el HEAD acaba en el login', 'login'], ['la redirección al SSO falla (TypeError)', 'cors']]) {
      test(`sesión caducada real (${label}): mensaje en el panel y la instantánea no cambia`, async ({ page }) => {
        await routeMoodle(page);
        await target.stub(page, ON);
        await fakeHead(page);
        await page.addInitScript((mode) => {
          const prev = window.fetch;
          window.fetch = async (input, init) => {
            if (init?.method !== 'HEAD') return prev(input, init);
            if (mode === 'cors') throw new TypeError('Failed to fetch');
            const res = new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } });
            Object.defineProperty(res, 'url', { value: 'https://moodle.unizar.es/add/login/index.php' });
            return res;
          };
        }, mode);
        await page.goto(COURSE);
        const before = await page.evaluate((key) => (window.__extStorage ? JSON.stringify(window.__extStorage[key]) : window.__gmStore[key]), KEY);
        await loadContentScript(page, target.file);
        await page.locator('li[data-mup="changes-tab"] a').click();
        await expect(page.locator('dialog[data-mup="changes-panel"]')).toContainText('Sesión caducada, recarga Moodle');
        await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveCount(0);
        const after = await page.evaluate((key) => (window.__extStorage ? JSON.stringify(window.__extStorage[key]) : window.__gmStore[key]), KEY);
        expect(after).toBe(before);
      });
    }
  });
}

test('reaplicar la configuración (cambio de tema) no duplica la pestaña ni repite la consulta', async ({ page }) => {
  await open(page, targets[0]);
  await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveText('2');
  for (const theme of ['dark', 'default']) {
    await page.evaluate((theme) => {
      for (const fn of window.__extMessageListeners) fn({ action: 'updateConfig', config: { selectedTheme: theme, features: { enableChangeDetector: true } } }, {}, () => {});
    }, theme);
    await page.waitForTimeout(300);
  }
  await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(1);
  await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveText('2');
  expect(await page.evaluate(() => window.__service)).toBe(1);
});
