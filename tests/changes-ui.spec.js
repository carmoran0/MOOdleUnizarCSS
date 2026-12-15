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
const STALE = resources[1]; // get_updates_since dice que su archivo ha cambiado -> actualizado
const FORUM = state.cm.find((c) => c.module === 'forum');
const ASSIGN = state.cm.find((c) => c.module === 'assign');
const ON = { configVersion: 2, features: { enableChangeDetector: true } };
// Respuesta por defecto de get_updates_since: el PDF de STALE resubido
const updatesFor = (byCmid) => [{ error: false, data: { instances: Object.entries(byCmid).map(([id, u]) => ({ contextlevel: 'module', id: Number(id), updates: Object.entries(u).map(([name, itemids]) => ({ name, itemids })) })), warnings: [] } }];
const STALE_UPDATED = updatesFor({ [STALE.id]: { contentfiles: [1] } });

// Línea base: todo lo del fixture salvo un ítem ausente.
function baseline() {
  const items = {};
  for (const c of state.cm) {
    if (c.id === MISSING.id) continue;
    items[c.id] = { name: c.name, modname: c.module, url: c.url, section: 'S' };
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

// __service: peticiones a service.php; __views: a mod/resource/view.php (abrir un recurso: Moodle lo registra como visita).
async function countRequests(page) {
  await page.addInitScript(() => {
    const realFetch = window.fetch;
    window.__service = 0;
    window.__views = 0;
    window.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('/lib/ajax/service.php')) window.__service++;
      if (url.includes('/mod/resource/view.php')) window.__views++;
      return realFetch(input, init);
    };
  });
}

async function open(page, { stub, file }, { url = COURSE, pages, ajax, config = ON } = {}) {
  await routeMoodle(page, { pages, ajax: { core_course_get_updates_since: STALE_UPDATED, ...ajax } });
  await stub(page, config);
  await countRequests(page);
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

    test('el panel muestra notas y foros con hilos nuevos; el contador los suma', async ({ page }) => {
      await open(page, target, { ajax: { core_course_get_updates_since: updatesFor({ [STALE.id]: { contentfiles: [1] }, [ASSIGN.id]: { grades: [2] }, [FORUM.id]: { discussions: [3, 4] } }) } });
      await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveText('4');
      await page.locator('li[data-mup="changes-tab"] a').click();
      const panel = page.locator('dialog[data-mup="changes-panel"]');
      await expect(panel.locator('h3')).toHaveText(['Nuevos', 'Actualizados', 'Nota o entrega nueva', 'Foros con mensajes nuevos']);
      await expect(panel.locator(`a[href="${ASSIGN.url}"]`)).toHaveText(ASSIGN.name);
      await expect(panel.locator(`a[href="${FORUM.url}"]`)).toHaveText(`${FORUM.name} (2 hilos con mensajes nuevos)`);
    });

    test('un foro con un hilo con mensajes nuevos dice «1 hilo con mensajes nuevos»', async ({ page }) => {
      await open(page, target, { ajax: { core_course_get_updates_since: updatesFor({ [FORUM.id]: { discussions: [3] } }) } });
      await page.locator('li[data-mup="changes-tab"] a').click();
      await expect(page.locator(`dialog[data-mup="changes-panel"] a[href="${FORUM.url}"]`)).toHaveText(`${FORUM.name} (1 hilo con mensajes nuevos)`);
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
      expect(await page.evaluate(() => window.__service)).toBe(2); // get_state y get_updates_since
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

    // Guardada por esta versión (configVersion 2): sin configVersion sería de la 2.0.0, y la migración la activa
    test('enableChangeDetector:false -> sin pestaña', async ({ page }) => {
      await open(page, target, { config: { configVersion: 2, features: { enableChangeDetector: false } } });
      await page.waitForTimeout(800);
      await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(0);
    });

    test('sin configuración guardada: pestaña y 0 peticiones a mod/resource/view.php', async ({ page }) => {
      const views = [];
      page.on('request', (r) => { if (r.url().includes('/mod/resource/view.php')) views.push(r.url()); });
      await open(page, target, { config: null });
      const tab = page.locator('li[data-mup="changes-tab"]');
      await expect(tab).toHaveCount(1);
      await expect(tab.locator('.badge')).toHaveText('2'); // comprobación terminada: MISSING y STALE
      expect(await page.evaluate(() => window.__views)).toBe(0);
      expect(views).toEqual([]);
    });

    test('configuración 2.0.0 con enableChangeDetector false → pestaña visible', async ({ page }) => {
      await open(page, target, { config: { features: { enableChangeDetector: false } } });
      const tab = page.locator('li[data-mup="changes-tab"]');
      await expect(tab).toBeVisible();
      await expect(tab.locator('.badge')).toHaveText('2');
      expect(await page.evaluate(() => window.__views)).toBe(0);
    });

    test('el panel no tiene el aviso de «Detectar PDF resubidos»', async ({ page }) => {
      await open(page, target, { config: null });
      await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveText('2');
      await page.locator('li[data-mup="changes-tab"] a').click();
      await expect(page.locator('dialog[data-mup="changes-panel"] h3')).toHaveText(['Nuevos', 'Actualizados']);
      await expect(page.locator('[data-mup="changes-hint"]')).toHaveCount(0);
      await expect(page.locator('dialog[data-mup="changes-panel"]')).not.toContainText('resubidos');
    });

    test('#mup-novedades abre el panel al cargar', async ({ page }) => {
      // get_state retenido hasta __release(): el panel se abre antes de que termine la comprobación
      await page.addInitScript(() => {
        const realFetch = window.fetch;
        const held = [];
        window.__release = () => { window.__released = true; held.splice(0).forEach((go) => go()); };
        window.fetch = (input, init) => (!window.__released && String(input).includes('/lib/ajax/service.php')
          ? new Promise((go) => held.push(go)).then(() => realFetch(input, init))
          : realFetch(input, init));
      });
      await open(page, target, { url: `${COURSE}#mup-novedades`, config: null });
      const panel = page.locator('dialog[data-mup="changes-panel"]');
      await expect(panel).toBeVisible();
      await expect(panel).toContainText('Comprobando…');
      await expect.poll(() => page.evaluate(() => window.__service)).toBe(1);
      await page.evaluate(() => window.__release());
      await expect(panel.locator('h3')).toHaveText(['Nuevos', 'Actualizados']);
      await expect(panel.locator(`a[href="${MISSING.url}"]`)).toHaveText(MISSING.name);
      await expect(panel).not.toContainText('Comprobando');

      // Una vez por carga: cerrado, no vuelve a abrirse cuando se reaplica (mutaciones del DOM). Se quita la
      // pestaña para ver que se ha reaplicado: applyChanges la vuelve a poner (y en esa misma llamada abriría el panel).
      await panel.getByRole('button', { name: 'Cerrar' }).click();
      await expect(panel).not.toBeVisible();
      await page.waitForTimeout(700); // el observer se arma a los 500 ms
      await page.evaluate(() => {
        document.querySelector('li[data-mup="changes-tab"]').remove();
        const a = document.createElement('a');
        a.className = 'nav-link';
        document.body.append(a);
      });
      await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(1);
      await expect(panel).not.toBeVisible();
    });

    test('fallo de red (HTTP 500): mensaje de error, sin «Comprobando…» ni contador, y 0 peticiones a course/view.php', async ({ page }) => {
      await routeMoodle(page, { files: { 'lib/ajax/service.php': { status: 500, headers: { 'content-type': 'text/html' }, body: '<html>Error</html>' } } });
      await target.stub(page, ON);
      await countRequests(page);
      // Sin respaldo HTML: course/view.php registraría una visita a la asignatura
      const courseViews = [];
      page.on('request', (r) => { if (['fetch', 'xhr'].includes(r.resourceType()) && r.url().includes('/course/view.php')) courseViews.push(r.url()); });
      await page.goto(COURSE);
      await loadContentScript(page, target.file);
      await page.locator('li[data-mup="changes-tab"] a').click();
      const panel = page.locator('dialog[data-mup="changes-panel"]');
      await expect(panel).toContainText('No se pudo comprobar las novedades');
      await expect(panel).not.toContainText('Comprobando');
      await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveCount(0);
      expect(courseViews).toEqual([]);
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

    test('sesión caducada en get_updates_since: mensaje en el panel y la instantánea no cambia', async ({ page }) => {
      await routeMoodle(page, { ajax: { core_course_get_updates_since: JSON.parse(readFileSync('tests/fixtures/moodle/ajax/ajax-login-error.json', 'utf8')) } });
      await target.stub(page, ON);
      await countRequests(page);
      await page.goto(COURSE);
      const before = await page.evaluate((key) => (window.__extStorage ? JSON.stringify(window.__extStorage[key]) : window.__gmStore[key]), KEY);
      await loadContentScript(page, target.file);
      await page.locator('li[data-mup="changes-tab"] a').click();
      await expect(page.locator('dialog[data-mup="changes-panel"]')).toContainText('Sesión caducada, recarga Moodle');
      await expect(page.locator('li[data-mup="changes-tab"] .badge')).toHaveCount(0);
      const after = await page.evaluate((key) => (window.__extStorage ? JSON.stringify(window.__extStorage[key]) : window.__gmStore[key]), KEY);
      expect(after).toBe(before);
    });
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
  expect(await page.evaluate(() => window.__service)).toBe(2); // get_state y get_updates_since, una vez
});
