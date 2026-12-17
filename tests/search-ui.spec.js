import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript } from './helpers/moodle.js';
import { contrastRatio, parseColor } from '../src/core/contrast.js';

const MY = 'https://moodle.unizar.es/add/my/';
const QUIZ = 'https://moodle.unizar.es/add/mod/quiz/view.php?id=1';
const PDF_PATH = 'pluginfile.php/1/mod_resource/content/1/laplace.pdf';
const PDF = readFileSync('tests/fixtures/pdf/laplace.pdf');
const state = JSON.parse(JSON.parse(readFileSync('tests/fixtures/moodle/ajax/get_state.json', 'utf8'))[0].data);
const [R1, R2] = state.cm.filter((c) => c.module === 'resource').map((c) => Number(c.id));
const BOX = '[data-mup="search"]';
const EVIL = '<img src=x onerror=window.__xss=1>.pdf';
// La función viene desactivada por defecto: los tests la activan explícitamente.
const ON = { features: { enableSearch: true } };

const { text: themeBundle } = (await esbuild.build({
  stdin: {
    contents: "export { PREDEFINED_THEMES, withTheme } from './src/themes.js'; export { DEFAULT_CONFIG } from './src/defaults.js';",
    resolveDir: process.cwd(),
  },
  bundle: true, format: 'esm', write: false, outdir: 'out', logLevel: 'silent',
  alias: { '#platform': './tests/helpers/platform-stub.js' },
})).outputFiles[0];
const { PREDEFINED_THEMES, withTheme, DEFAULT_CONFIG } = await import('data:text/javascript;base64,' + Buffer.from(themeBundle).toString('base64'));

// El store tal cual (con pdf.js), para meter un archivo directamente sin pasar por el indexador.
const { text: storeBundle } = (await esbuild.build({
  stdin: { contents: "export { openStore } from './src/search/store.js';", resolveDir: process.cwd() },
  bundle: true, format: 'iife', globalName: 'Store', target: ['firefox115', 'chrome120'], write: false, outdir: 'out', logLevel: 'silent',
})).outputFiles[0];

const targets = [
  { name: 'extension', file: 'dist/extension/content.js', stub: (page, config) => stubExtension(page, { config }) },
  { name: 'userscript', file: 'MOOdle-Unizar-Personalizado.user.js',
    stub: (page, config) => stubUserscript(page, { values: config ? { moodleConfig: JSON.stringify(config) } : {} }) },
];

// Playwright no enruta el destino de redirecciones: el HEAD se simula con un wrapper de fetch
// y el GET del pluginfile se sirve con el PDF de prueba. window.__fileName fija el nombre del archivo;
// window.__headMode = 'cors' simula la sesión caducada (redirección al SSO cortada: TypeError);
// window.__corruptGets = N: las N primeras descargas no son un PDF.
async function fakeFiles(page) {
  await page.addInitScript((path) => {
    window.__fileName = 'laplace.pdf';
    window.__heads = 0;
    window.__corruptGets = 0;
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
      const url = String(input);
      const m = init?.method === 'HEAD' && url.match(/mod\/resource\/view\.php\?id=(\d+)&redirect=1/);
      if (m) {
        window.__heads++;
        if (window.__headMode === 'cors') throw new TypeError('Failed to fetch');
        const res = new Response(null, { status: 200, headers: { 'content-type': 'application/pdf' } });
        Object.defineProperty(res, 'url', { value: `https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/1/${encodeURIComponent(window.__fileName)}` });
        return res;
      }
      if (url.includes('/pluginfile.php/9/')) {
        if (window.__corruptGets > 0) {
          window.__corruptGets--;
          return new Response('esto no es un pdf', { headers: { 'content-type': 'application/pdf' } });
        }
        return realFetch('/add/' + path);
      }
      return realFetch(input, init);
    };
  }, PDF_PATH);
}

// Los PDF se abren en otra pestaña y page.route no vale para las pestañas nuevas: estas reciben una página local,
// sin red (nunca el Moodle real). Las peticiones de la propia página siguen yendo a routeMoodle, que tiene prioridad.
const OFFLINE_TITLE = 'Pestaña de prueba sin red';
const offlinePopups = (context) => context.route('**/*', (route) =>
  route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: `<!doctype html><title>${OFFLINE_TITLE}</title>` }));

// `ids`: recursos de la primera asignatura; `names`: cmid -> otro nombre; `csp`: cabecera CSP para my.html.
async function open(page, { stub, file }, { url = MY, config = ON, ids = [R1], names = {}, csp } = {}) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await offlinePopups(page.context());
  let firstCourse;
  const files = { [PDF_PATH]: { headers: { 'content-type': 'application/pdf' }, body: PDF } };
  if (csp) files['my/'] = { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp }, body: readFileSync('tests/fixtures/moodle/my.html') };
  await routeMoodle(page, {
    files,
    ajax: {
      core_courseformat_get_state: (args) => {
        firstCourse ??= args.courseid;
        const cm = args.courseid === firstCourse
          ? state.cm.filter((c) => ids.includes(Number(c.id))).map((c) => ({ ...c, name: names[c.id] ?? c.name }))
          : [];
        return [{ error: false, data: JSON.stringify({ ...state, cm }) }];
      },
    },
  });
  await stub(page, config);
  await fakeFiles(page);
  await page.goto(url);
  await loadContentScript(page, file);
}

async function index(page) {
  await page.locator(`${BOX} input`).focus();
  // Al enfocar, el pie se vuelve a pintar: en Firefox con carga el clic puede caer en el botón viejo y perderse
  await expect(async () => {
    await page.getByRole('button', { name: 'Indexar mis asignaturas' }).click({ timeout: 1000 }).catch(() => {});
    await expect(page.locator(`${BOX} [data-mup-footer]`)).not.toContainText('Indexar mis asignaturas', { timeout: 2000 });
  }).toPass({ timeout: 15000 });
  await expect(page.locator(`${BOX} [data-mup-footer]`)).toContainText('1 PDFs indexados', { timeout: 15000 });
}

for (const target of targets) {
  test.describe(`buscador en apuntes: ${target.name}`, () => {
    test('una caja justo después del menú principal (fuera de él), con placeholder y aria-label', async ({ page }) => {
      await open(page, target);
      const box = page.locator(BOX);
      await expect(box).toHaveCount(1);
      expect(await box.evaluate((b) => b.previousElementSibling.matches('.primary-navigation'))).toBe(true);
      // El «Más» de Moodle (core/moremenu) mueve hijos del menubar y espera un .nav-link en cada uno:
      // sin él lanza un TypeError, deja de recolocar y los elementos se salen de la barra.
      expect(await box.evaluate((b) => b.closest('ul[role=menubar]'))).toBeNull();
      expect(await page.evaluate(() => [...document.querySelector('.primary-navigation ul[role=menubar]').children]
        .filter((li) => !li.classList.contains('dropdownmoremenu') && !li.querySelector('.nav-link')).length)).toBe(0);
      const input = box.locator('input[type=search]');
      await expect(input).toHaveAttribute('placeholder', 'Buscar en apuntes…');
      await expect(input).toHaveAttribute('aria-label', 'Buscar en apuntes…');
      await expect(input).toBeVisible();
    });

    test('sin índice se ofrece indexar; tras indexar hay 1 PDF y la búsqueda devuelve un enlace a la página', async ({ page }) => {
      await open(page, target);
      await index(page);
      await page.locator(`${BOX} input`).fill('laplace');
      const links = page.locator(`${BOX} [data-mup-results] a`);
      await expect(links).toHaveCount(1);
      // pdf.js resalta la palabra tal como sale en el PDF
      await expect(links.first()).toHaveAttribute('href', /laplace\.pdf#page=1&search=Laplace&phrase=true$/);
      await expect(links.first()).toHaveAttribute('target', '_blank');
      await expect(links.first()).toHaveAttribute('rel', 'noopener');
      await expect(links.first()).toContainText('pág. 1');
      await expect(links.first().locator('mark').first()).toBeVisible();
    });

    test('Esc cierra; flechas y Enter abren el resultado activo', async ({ page }) => {
      await open(page, target);
      await index(page);
      const input = page.locator(`${BOX} input`);
      await input.fill('laplace');
      const panel = page.locator(`${BOX} [data-mup-panel]`);
      await expect(page.locator(`${BOX} [data-mup-results] a`)).toHaveCount(1);
      await expect(input).toHaveAttribute('role', 'combobox');
      await expect(input).toHaveAttribute('aria-autocomplete', 'list');
      await expect(input).toHaveAttribute('aria-expanded', 'true');
      await input.press('Escape');
      await expect(panel).toBeHidden();
      await expect(input).toHaveAttribute('aria-expanded', 'false');
      await input.press('ArrowDown');
      await expect(panel).toBeVisible();
      await expect(input).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator(`${BOX} [data-mup-results] a[aria-selected=true]`)).toHaveCount(1);
      const listId = await page.locator(`${BOX} [data-mup-results]`).getAttribute('id');
      await expect(page.locator(`#${listId}`)).toHaveAttribute('role', 'listbox');
      await expect(input).toHaveAttribute('aria-controls', listId);
      const activeId = await page.locator(`${BOX} [data-mup-results] a[aria-selected=true]`).getAttribute('id');
      expect(activeId).toBe('mup-search-opt-0');
      await expect(input).toHaveAttribute('aria-activedescendant', activeId);
      const popup = page.waitForEvent('popup');
      await input.press('Enter');
      await (await popup).waitForURL(/laplace\.pdf#page=1&search=Laplace&phrase=true$/); // Firefox abre la ventana en about:blank
      await expect(await popup).toHaveTitle(OFFLINE_TITLE); // servida en local, no desde el Moodle real
      await page.bringToFront();
      await input.press('Escape');
      await expect(panel).toBeHidden();
    });

    test('un nombre de archivo con HTML se muestra como texto', async ({ page }) => {
      await open(page, target);
      await page.evaluate((n) => { window.__fileName = n; }, EVIL);
      await index(page);
      await page.locator(`${BOX} input`).fill('laplace');
      const link = page.locator(`${BOX} [data-mup-results] a`);
      await expect(link).toHaveCount(1);
      await expect(link).toContainText(EVIL);
      expect(await page.locator(`${BOX} img`).count()).toBe(0);
      expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });

    test('mutaciones del DOM mantienen una sola caja, recreada tras el menú principal, sin relanzar el indexado', async ({ page }) => {
      await open(page, target);
      await expect(page.locator(BOX)).toHaveCount(1);
      await page.waitForTimeout(700); // el observer de mutaciones arranca 500 ms después del inicio
      const rightAfterNav = () => page.locator(BOX).evaluate((b) => b.previousElementSibling.matches('.primary-navigation'));
      // (a) se quita la caja y se añade un .nav-link (relevante para el observer): se recrea una sola
      await page.evaluate(() => {
        document.querySelector('[data-mup="search"]').remove();
        document.querySelector('.primary-navigation ul[role=menubar]').append(Object.assign(document.createElement('a'), { className: 'nav-link' }));
      });
      await expect(page.locator(BOX)).toHaveCount(1);
      expect(await rightAfterNav()).toBe(true);
      // (b) varias aplicaciones seguidas siguen dejando una sola
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => document.querySelector('.primary-navigation ul[role=menubar]').append(Object.assign(document.createElement('a'), { className: 'nav-link' })));
        await page.waitForTimeout(150);
      }
      await expect(page.locator(BOX)).toHaveCount(1);
      expect(await rightAfterNav()).toBe(true);
      expect(await page.evaluate(() => window.__heads)).toBe(0);
    });

    test('el menubar no se come las teclas de la caja', async ({ page }) => {
      await open(page, target);
      // simula el manejo de teclado de ul[role=menubar] de Moodle/Boost
      await page.evaluate(() => document.querySelector('.primary-navigation ul[role=menubar]').addEventListener('keydown', (e) => e.preventDefault()));
      const input = page.locator(`${BOX} input`);
      await input.click();
      await page.keyboard.type('ab cd');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Home');
      await page.keyboard.type('x');
      await expect(input).toHaveValue('xab cd');
    });

    test('pdf.js no se evalúa hasta enfocar la caja', async ({ page }) => {
      await open(page, target);
      await expect(page.locator(BOX)).toHaveCount(1);
      await page.waitForTimeout(500);
      // pdf.js asigna globalThis.pdfjsLib al evaluarse su módulo
      expect(await page.evaluate(() => typeof globalThis.pdfjsLib)).toBe('undefined');
      await index(page);
      expect(await page.evaluate(() => typeof globalThis.pdfjsLib)).toBe('object');
    });

    test('sesión caducada al indexar: «Sesión caducada, recarga Moodle» en el pie', async ({ page }) => {
      await open(page, target);
      await page.evaluate(() => { window.__headMode = 'cors'; });
      await page.locator(`${BOX} input`).focus();
      await expect(async () => {
        await page.getByRole('button', { name: 'Indexar mis asignaturas' }).click({ timeout: 1000 }).catch(() => {});
        await expect(page.locator(`${BOX} [data-mup-footer]`)).toContainText('Sesión caducada, recarga Moodle', { timeout: 3000 });
      }).toPass({ timeout: 15000 });
    });

    test('PDFs ilegibles: «N PDFs no se pudieron leer» junto al recuento', async ({ page }) => {
      await open(page, target, { ids: [R1, R2] });
      await page.evaluate(() => { window.__corruptGets = 1; });
      await index(page);
      await expect(page.locator(`${BOX} [data-mup-footer] .mup-error`)).toHaveText('1 PDFs no se pudieron leer');
    });

    test('pdf.js no arranca (CSP sin Workers ni blob:): «No se pudo leer ningún PDF en este navegador»', async ({ page }) => {
      // Sin worker-src, script-src rige también los Workers; 'unsafe-inline' deja entrar el script inyectado.
      // Sin oneko: el Firefox de Playwright convierte el bloqueo CSP de oneko.js en error de addScriptTag
      await open(page, target, { csp: "script-src 'unsafe-inline'", config: { features: { enableSearch: true, enableOneko: false } } });
      await page.locator(`${BOX} input`).focus();
      await page.getByRole('button', { name: 'Indexar mis asignaturas' }).click();
      const footer = page.locator(`${BOX} [data-mup-footer]`);
      await expect(footer.locator('.mup-error')).toHaveText('No se pudo leer ningún PDF en este navegador', { timeout: 20000 });
      await expect(footer.getByRole('button', { name: 'Indexar mis asignaturas' })).toBeVisible(); // se puede reintentar
    });

    test('sin IndexedDB: al enfocar, «No se pudo iniciar el buscador»', async ({ page }) => {
      await open(page, target);
      await page.evaluate(() => { indexedDB.open = () => { throw new DOMException('blocked', 'InvalidStateError'); }; });
      await page.locator(`${BOX} input`).focus();
      await expect(page.locator(`${BOX} [data-mup-footer] .mup-error`)).toHaveText('No se pudo iniciar el buscador');
    });

    test('en un cuestionario no hay caja', async ({ page }) => {
      await open(page, target, { url: QUIZ });
      await page.waitForTimeout(800);
      await expect(page.locator(BOX)).toHaveCount(0);
    });

    test('enableSearch:false -> la caja solo busca asignaturas: «Buscar asignaturas…», sin pie y sin pdf.js', async ({ page }) => {
      await open(page, target, { config: { features: { enableSearch: false } } });
      const input = page.locator(`${BOX} input`);
      await expect(input).toHaveAttribute('placeholder', 'Buscar asignaturas…');
      await input.focus();
      await page.waitForTimeout(500);
      await expect(page.locator(`${BOX} [data-mup-footer]`)).toHaveCount(0);
      expect(await page.evaluate(() => typeof globalThis.pdfjsLib)).toBe('undefined');
    });

    test('con los dos buscadores: dos grupos, navegación primero, y las flechas pasan de uno a otro', async ({ page }) => {
      await open(page, target, { names: { [R1]: 'Apuntes de Laplace' } });
      await index(page);
      const input = page.locator(`${BOX} input`);
      await input.fill('laplace');
      const links = page.locator(`${BOX} [data-mup-results] a`);
      await expect(links).toHaveCount(2);
      await expect(page.locator(`${BOX} [data-mup-results] .mup-group[role=presentation]`)).toHaveText(['Asignaturas y actividades', 'En los PDF']);
      const order = await page.locator(`${BOX} [data-mup-results] > *`).evaluateAll((els) => els.map((e) => (e.matches('.mup-group') ? e.textContent : e.querySelector('.mup-file').textContent)));
      expect(order).toEqual(['Asignaturas y actividades', 'Apuntes de Laplace', 'En los PDF', 'laplace.pdf']);
      // La actividad se abre en la misma pestaña; el PDF, en otra
      await expect(links.nth(0)).toHaveAttribute('href', `https://moodle.unizar.es/add/mod/resource/view.php?id=${R1}`);
      expect(await links.nth(0).getAttribute('target')).toBeNull();
      await expect(links.nth(1)).toHaveAttribute('target', '_blank');
      for (const [key, active] of [['ArrowDown', 0], ['ArrowDown', 1], ['ArrowDown', 0], ['ArrowUp', 1]]) {
        await input.press(key);
        await expect(input).toHaveAttribute('aria-activedescendant', `mup-search-opt-${active}`);
        await expect(links.nth(active)).toHaveAttribute('aria-selected', 'true');
        await expect(links.nth(1 - active)).toHaveAttribute('aria-selected', 'false');
      }
    });

    test('«transformacion» → el href acaba en #page=1&search=transformaci%C3%B3n&phrase=true', async ({ page }) => {
      await open(page, target);
      await index(page);
      await page.locator(`${BOX} input`).fill('transformacion');
      const links = page.locator(`${BOX} [data-mup-results] a`);
      await expect(links).toHaveCount(1);
      expect(await links.first().getAttribute('href')).toMatch(/#page=1&search=transformaci%C3%B3n&phrase=true$/);
    });

    test('un PDF de descarga forzada (?forcedownload=1): el enlace va sin forcedownload y con #page y search', async ({ page }) => {
      await open(page, target);
      await index(page);
      await page.addScriptTag({ content: storeBundle });
      await page.evaluate(async () => {
        const store = await Store.openStore();
        await store.putFile({
          cmid: 424242, courseId: 900001, courseName: 'Asignatura 1', fileName: 'apuntes.pdf',
          url: 'https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/1/apuntes.pdf?forcedownload=1', revision: 1, status: 'ok', indexedAt: Date.now(),
        }, ['Series de Fourier']);
      });
      await page.locator(`${BOX} input`).fill('fourier');
      const links = page.locator(`${BOX} [data-mup-results] a`).filter({ hasText: 'apuntes.pdf' });
      await expect(links).toHaveCount(1);
      expect(await links.first().getAttribute('href')).toBe('https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/1/apuntes.pdf#page=1&search=Fourier&phrase=true');
    });

    test('con un archivo de cmid "77/Tema 1.pdf" en el store, los ids de opción son únicos y sin espacios', async ({ page }) => {
      await open(page, target);
      await index(page);
      await page.addScriptTag({ content: storeBundle });
      await page.evaluate(async () => {
        const store = await Store.openStore();
        await store.putFile({
          cmid: '77/Tema 1.pdf', courseId: 900001, courseName: 'Asignatura 1', fileName: 'Tema 1.pdf',
          url: 'https://moodle.unizar.es/add/pluginfile.php/9/mod_folder/content/1/Tema%201.pdf', revision: 1, status: 'ok', indexedAt: Date.now(),
        }, ['Laplace, otra vez']);
      });
      const input = page.locator(`${BOX} input`);
      await input.fill('laplace');
      const links = page.locator(`${BOX} [data-mup-results] a`);
      await expect(links).toHaveCount(2);
      const ids = await links.evaluateAll((as) => as.map((a) => a.id));
      expect(ids).toEqual(['mup-search-opt-0', 'mup-search-opt-1']);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^\S+$/);
      // aria-activedescendant apunta a una opción que existe
      for (const n of [0, 1]) {
        await input.press('ArrowDown');
        const active = await input.getAttribute('aria-activedescendant');
        expect(await page.evaluate((id) => document.getElementById(id)?.getAttribute('aria-selected'), active)).toBe('true');
        expect(active).toBe(ids[n]);
      }
    });
  });
}

test('cambio de tema (solo extensión: usa el listener de mensajes) mantiene una sola caja', async ({ page }) => {
  await open(page, targets[0]);
  await page.locator(`${BOX} input`).focus();
  const listeners = await page.evaluate(() => window.__extMessageListeners.length);
  expect(listeners).toBeGreaterThan(0);
  for (const theme of ['dark', 'default']) {
    await page.evaluate((theme) => {
      for (const fn of window.__extMessageListeners) fn({ action: 'updateConfig', config: { selectedTheme: theme, features: { enableSearch: true } } }, {}, () => {});
    }, theme);
    await page.waitForTimeout(300);
  }
  await expect(page.locator(BOX)).toHaveCount(1);
  expect(await page.evaluate(() => window.__heads)).toBe(0);
});

test('activar y desactivar el buscador de PDF desde las opciones (solo extensión) cambia la caja: etiqueta y pie', async ({ page }) => {
  await open(page, targets[0], { config: { features: { enableSearch: false } } });
  const input = page.locator(`${BOX} input`);
  await expect(input).toHaveAttribute('aria-label', 'Buscar asignaturas y actividades');
  const update = (features) => page.evaluate((features) => {
    for (const fn of window.__extMessageListeners) fn({ action: 'updateConfig', config: { features } }, {}, () => {});
  }, features);
  await update({ enableSearch: true });
  await expect(input).toHaveAttribute('aria-label', 'Buscar en apuntes…');
  await input.focus();
  await expect(page.locator(`${BOX} [data-mup-footer]`)).toContainText('Indexar mis asignaturas');
  await update({ enableSearch: false });
  await expect(input).toHaveAttribute('aria-label', 'Buscar asignaturas y actividades');
  await expect(page.locator(`${BOX} [data-mup-footer]`)).toHaveCount(0);
  await expect(page.locator(BOX)).toHaveCount(1);
});

test('indexado con el último pasado hace más de 24 h: al enfocar se actualiza solo', async ({ page }) => {
  await open(page, targets[0], { config: undefined });
  await page.evaluate(() => { window.chrome.storage.local.set({ 'mup:search:lastRun': Date.now() - 25 * 3600 * 1000 }); });
  await page.locator(`${BOX} input`).focus();
  await expect(page.locator(`${BOX} [data-mup-footer]`)).toContainText('1 PDFs indexados', { timeout: 15000 });
});

test('tras un fallo total no se reindexa solo al enfocar durante 6 h; el botón manual sí', async ({ page }) => {
  await open(page, targets[0], { config: undefined });
  const set = (v) => page.evaluate((v) => window.chrome.storage.local.set(v), v);
  const now = Date.now();
  await set({ 'mup:search:lastRun': now - 25 * 3600 * 1000, 'mup:search:failedAt': now - 1 * 3600 * 1000 });
  await page.locator(`${BOX} input`).focus();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__heads)).toBe(0);
  await page.getByRole('button', { name: 'Indexar mis asignaturas' }).click();
  await expect(page.locator(`${BOX} [data-mup-footer]`)).toContainText('1 PDFs indexados', { timeout: 15000 });
  expect(await page.evaluate(() => window.__heads)).toBeGreaterThan(0);
});

test('pasadas 6 h del fallo total, al enfocar se reindexa solo', async ({ page }) => {
  await open(page, targets[0], { config: undefined });
  const now = Date.now();
  await page.evaluate((now) => window.chrome.storage.local.set({ 'mup:search:lastRun': now - 25 * 3600 * 1000, 'mup:search:failedAt': now - 7 * 3600 * 1000 }), now);
  await page.locator(`${BOX} input`).focus();
  await expect(page.locator(`${BOX} [data-mup-footer]`)).toContainText('1 PDFs indexados', { timeout: 15000 });
});

test('contraste del texto y del placeholder de la caja en hatsune-miku >= 4,5', async ({ page }) => {
  const miku = withTheme(DEFAULT_CONFIG, 'hatsune-miku', PREDEFINED_THEMES['hatsune-miku']);
  await open(page, targets[0], { config: { ...miku, features: { ...miku.features, enableSearch: true } } });
  await expect(page.locator(BOX)).toHaveCount(1);
  await page.waitForTimeout(400);
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
  const m = await page.evaluate(() => {
    const parse = (s) => {
      const r = s.match(/rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?\)/);
      return r ? { r: +r[1], g: +r[2], b: +r[3], a: r[4] === undefined ? 1 : +r[4] } : null;
    };
    const input = document.querySelector('[data-mup="search"] input');
    const layers = [];
    for (let e = input; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) layers.push(c);
      if (c && c.a === 1) break;
    }
    let base = layers.some((l) => l.a === 1) ? layers.pop() : { r: 255, g: 255, b: 255, a: 1 };
    while (layers.length) {
      const t = layers.pop();
      base = { r: t.r * t.a + base.r * (1 - t.a), g: t.g * t.a + base.g * (1 - t.a), b: t.b * t.a + base.b * (1 - t.a), a: 1 };
    }
    return { bg: base, text: getComputedStyle(input).color, placeholder: getComputedStyle(input, '::placeholder').color, opacity: getComputedStyle(input, '::placeholder').opacity };
  });
  expect(m.opacity).toBe('1');
  expect(contrastRatio(parseColor(m.text), m.bg)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(parseColor(m.placeholder), m.bg)).toBeGreaterThanOrEqual(4.5);
});
