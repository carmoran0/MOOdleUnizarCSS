import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript } from './helpers/moodle.js';

const MY = 'https://moodle.unizar.es/add/my/';
const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';
const CARD = 'section[data-mup="changes-summary"]';
const ON = { configVersion: 2, features: { enableChangeDetector: true } };
const OFF = { configVersion: 2, features: { enableChangeDetector: false } };
const LOGIN_ERROR = JSON.parse(readFileSync('tests/fixtures/moodle/ajax/ajax-login-error.json', 'utf8'));
const enrolled = JSON.parse(readFileSync('tests/fixtures/moodle/ajax/enrolled_courses.json', 'utf8'));
const key = (id) => `mup:changes:${id}`;

const cm = (id) => ({ id: String(id), name: `Recurso ${id}`, module: 'resource', sectionid: '1', sectionnumber: 0, uservisible: true, url: `https://moodle.unizar.es/add/mod/resource/view.php?id=${id}` });
// Respuesta de get_state con los ítems 1..n
const stateOf = (n) => [{ error: false, data: JSON.stringify({ course: {}, section: [{ id: '1', title: 'General' }], cm: Array.from({ length: n }, (_, i) => cm(i + 1)) }) }];
// Línea base con 2 ítems, comprobada hace mucho (la siguiente comprobación no la frena el throttle)
function baseline() {
  const items = {};
  for (const i of [1, 2]) { const { id, ...rest } = cm(i); items[id] = { name: rest.name, modname: 'resource', url: rest.url, section: 'General', uservisible: true }; }
  const snap = { takenAt: 1, items };
  return { baseline: snap, current: snap, lastCheckedAt: 0, lastResult: { added: [], removed: [], renamed: [], updated: [] } };
}
// Ítems de cada asignatura en get_state: 900001 +1 (1 novedad), 900002 +2, 900003 +1, el resto sin cambios
const EXTRA = { 900001: 1, 900002: 2, 900003: 1 };
const stateFor = (args) => stateOf(2 + (EXTRA[args.courseid] ?? 0));
const seeded = () => Object.fromEntries([900001, 900002, 900003, 900004].map((id) => [key(id), baseline()]));

const targets = [
  { name: 'extension', file: 'dist/extension/content.js',
    stub: (page, config, seed) => stubExtension(page, { config, storage: seed }),
    storage: (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__extStorage))) },
  { name: 'userscript', file: 'MOOdle-Unizar-Personalizado.user.js',
    stub: (page, config, seed) => stubUserscript(page, { values: { ...Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, JSON.stringify(v)])), moodleConfig: JSON.stringify(config) } }),
    storage: (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__gmStore))) },
];

async function open(page, target, { url = MY, config = ON, seed = seeded(), ajax = {} } = {}) {
  const requests = [];
  // Solo fetch/XHR y navegaciones: el logo del tema de la página (pluginfile.php) lo pide el navegador, no la extensión
  page.on('request', (r) => { if (['fetch', 'xhr', 'document'].includes(r.resourceType())) requests.push(r.url()); });
  await routeMoodle(page, { ajax: { core_courseformat_get_state: stateFor, ...ajax } });
  await target.stub(page, config, seed);
  await page.goto(url);
  await loadContentScript(page, target.file);
  return requests;
}

for (const target of targets) {
  test.describe(`resumen en Área personal: ${target.name}`, () => {
    test('con novedades en una asignatura, la tarjeta la lista con el número y enlaza a #mup-novedades', async ({ page }) => {
      await open(page, target);
      const card = page.locator(CARD);
      await expect(card.locator('h2.h5')).toHaveText('Novedades en tus asignaturas');
      const items = card.locator('li');
      // Más novedades primero; a igualdad, el orden de Moodle
      await expect(items).toHaveCount(3);
      await expect(items.nth(0).locator('a')).toHaveText('Asignatura 2');
      await expect(items.nth(0).locator('span.badge')).toHaveText('2');
      await expect(items.nth(1).locator('a')).toHaveText('Asignatura 1');
      await expect(items.nth(1).locator('span.badge')).toHaveText('1');
      await expect(items.nth(2).locator('a')).toHaveText('Asignatura 3');
      await expect(items.nth(0).locator('a')).toHaveAttribute('href', 'https://moodle.unizar.es/add/course/view.php?id=900002#mup-novedades');
      expect(await page.evaluate(() => document.querySelector('#region-main').firstElementChild.matches('section[data-mup="changes-summary"]'))).toBe(true);
    });

    test('0 peticiones a mod/*/view.php, course/view.php y pluginfile.php', async ({ page }) => {
      const requests = await open(page, target);
      await expect(page.locator(`${CARD} li`)).toHaveCount(3);
      expect(requests.filter((u) => /\/mod\/[^/]+\/view\.php|course\/view\.php|pluginfile\.php/.test(u))).toEqual([]);
      expect(requests.filter((u) => u.includes('/lib/ajax/service.php') && u.includes('core_courseformat_get_state')).length).toBe(10);
    });

    test('sin novedades → «Sin novedades en tus asignaturas.»', async ({ page }) => {
      await open(page, target, { ajax: { core_courseformat_get_state: () => stateOf(2) } });
      await expect(page.locator(CARD)).toContainText('Sin novedades en tus asignaturas.');
      await expect(page.locator(`${CARD} li`)).toHaveCount(0);
    });

    test('a igualdad de novedades, el orden de Moodle aunque la primera asignatura termine la última', async ({ page }) => {
      // get_state de la primera asignatura (900001, 1 novedad) tarda: termina después que la de 900003 (también 1)
      await page.addInitScript(() => {
        const realFetch = window.fetch;
        window.fetch = async (input, init) => {
          if (String(input).includes('core_courseformat_get_state') && String(init?.body).includes('"courseid":900001')) {
            await new Promise((r) => setTimeout(r, 800));
          }
          return realFetch(input, init);
        };
      });
      await open(page, target);
      const items = page.locator(`${CARD} li a`);
      await expect(items).toHaveText(['Asignatura 2', 'Asignatura 1', 'Asignatura 3']);
    });

    test('sin la lista de asignaturas (error que no es de sesión) → «No se pudo comprobar las novedades»', async ({ page }) => {
      const boom = [{ error: true, exception: { errorcode: 'generalexceptionmessage', message: 'boom' } }];
      await open(page, target, { ajax: { core_course_get_enrolled_courses_by_timeline_classification: boom } });
      await expect(page.locator(CARD)).toContainText('No se pudo comprobar las novedades');
      await expect(page.locator(CARD)).not.toContainText('Sin novedades');
    });

    test('ninguna asignatura comprobada (get_state falla en todas) → «No se pudo comprobar las novedades»', async ({ page }) => {
      const boom = [{ error: true, exception: { errorcode: 'generalexceptionmessage', message: 'boom' } }];
      await open(page, target, { ajax: { core_courseformat_get_state: boom } });
      await expect(page.locator(CARD)).toContainText('No se pudo comprobar las novedades');
      await expect(page.locator(CARD)).not.toContainText('Sin novedades');
      await expect(page.locator(`${CARD} li`)).toHaveCount(0);
    });

    test('nombre de asignatura con <img src=x onerror=window.__xss=1> → texto y window.__xss undefined', async ({ page }) => {
      const evil = '<img src=x onerror=window.__xss=1>';
      const data = { ...enrolled[0].data, courses: enrolled[0].data.courses.map((c) => (c.id === 900001 ? { ...c, fullname: evil } : c)) };
      await open(page, target, { ajax: { core_course_get_enrolled_courses_by_timeline_classification: [{ error: false, data }] } });
      await expect(page.locator(`${CARD} li`)).toHaveCount(3);
      await expect(page.locator(`${CARD} a`).filter({ hasText: evil })).toHaveCount(1);
      await expect(page.locator(`${CARD} img`)).toHaveCount(0);
      expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });

    test('mutaciones del DOM → una sola tarjeta y ninguna consulta repetida', async ({ page }) => {
      const requests = await open(page, target);
      await expect(page.locator(`${CARD} li`)).toHaveCount(3);
      const calls = () => requests.filter((u) => u.includes('/lib/ajax/service.php')).length;
      await page.waitForTimeout(700); // el observador del DOM arranca 500 ms después de la carga
      const before = calls();
      // Moodle vuelve a pintar #region-main (la tarjeta desaparece) y añade contenido
      await page.evaluate(() => {
        document.querySelector('section[data-mup="changes-summary"]').remove();
        const link = document.createElement('a'); link.className = 'nav-link'; document.querySelector('#region-main').append(link);
      });
      await expect(page.locator(`${CARD} li`)).toHaveCount(3);
      await page.evaluate(() => document.body.classList.add('mup-cambio'));
      await page.waitForTimeout(600);
      await expect(page.locator(CARD)).toHaveCount(1);
      expect(calls()).toBe(before);
    });

    test('sesión caducada → «Sesión caducada, recarga Moodle» y storage igual', async ({ page }) => {
      await open(page, target, { ajax: { core_courseformat_get_state: LOGIN_ERROR } });
      const before = await target.storage(page);
      await expect(page.locator(CARD)).toContainText('Sesión caducada, recarga Moodle');
      await expect(page.locator(`${CARD} li`)).toHaveCount(0);
      expect(await target.storage(page)).toEqual(before);
    });

    test('en course/view.php no hay tarjeta; con enableChangeDetector false tampoco en /my/', async ({ page }) => {
      await open(page, target, { url: COURSE });
      await page.waitForTimeout(500);
      await expect(page.locator(CARD)).toHaveCount(0);
      const page2 = await page.context().newPage();
      await open(page2, target, { config: OFF });
      await page2.waitForTimeout(500);
      await expect(page2.locator(CARD)).toHaveCount(0);
    });
  });
}

test('tras la primera carga (línea base), un ítem nuevo en una asignatura → la tarjeta la lista con 1 y enlaza a #mup-novedades', async ({ page }) => {
  let n = 2;
  const target = targets[1];
  await open(page, target, { seed: {}, ajax: { core_courseformat_get_state: (args) => stateOf(args.courseid === 900005 ? n : 2) } });
  await expect(page.locator(CARD)).toContainText('Sin novedades en tus asignaturas.');
  // Pasaron más de 10 minutos desde la comprobación y aparece un ítem nuevo
  n = 3;
  await page.evaluate(() => {
    const store = window.__gmStore;
    for (const k of Object.keys(store)) if (k.startsWith('mup:changes:')) { const v = JSON.parse(store[k]); v.lastCheckedAt = 0; store[k] = JSON.stringify(v); }
    sessionStorage.setItem('__gmStore', JSON.stringify(store));
  });
  await page.reload();
  await loadContentScript(page, target.file);
  const link = page.locator(`${CARD} li a`);
  await expect(link).toHaveCount(1);
  await expect(link).toHaveText('Asignatura 5');
  await expect(page.locator(`${CARD} li span.badge`)).toHaveText('1');
  await expect(link).toHaveAttribute('href', 'https://moodle.unizar.es/add/course/view.php?id=900005#mup-novedades');
});

test('una asignatura solo con un foro con hilos nuevos sale con 1', async ({ page }) => {
  const updates = (args) => [{ error: false, data: { instances: args.courseid === 900004 ? [{ contextlevel: 'module', id: 1, updates: [{ name: 'discussions', itemids: [5, 6] }] }] : [], warnings: [] } }];
  await open(page, targets[0], { ajax: { core_course_get_updates_since: updates } });
  const row = page.locator(`${CARD} li`, { hasText: 'Asignatura 4' });
  await expect(row).toHaveCount(1);
  await expect(row.locator('span.badge')).toHaveText('1');
});

test('cambio de tema (solo extensión: usa el listener de mensajes) → una sola tarjeta y ninguna consulta repetida', async ({ page }) => {
  const requests = await open(page, targets[0]);
  await expect(page.locator(`${CARD} li`)).toHaveCount(3);
  const calls = () => requests.filter((u) => u.includes('/lib/ajax/service.php')).length;
  const before = calls();
  expect(await page.evaluate(() => window.__extMessageListeners.length)).toBeGreaterThan(0);
  for (const theme of ['dark', 'default']) {
    await page.evaluate((theme) => {
      for (const fn of window.__extMessageListeners) fn({ action: 'updateConfig', config: { selectedTheme: theme, features: { enableChangeDetector: true } } }, {}, () => {});
    }, theme);
    await page.waitForTimeout(300);
  }
  await expect(page.locator(CARD)).toHaveCount(1);
  await expect(page.locator(`${CARD} li`)).toHaveCount(3);
  expect(calls()).toBe(before);
});
