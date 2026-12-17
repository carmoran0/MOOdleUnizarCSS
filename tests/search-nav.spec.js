import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript, requestBody } from './helpers/moodle.js';

// Buscador de asignaturas y actividades (activado por defecto): solo la API AJAX de Moodle, que en la 4.5 no
// registra nada ni actualiza el último acceso. Los tests que cuentan peticiones abren courses.html en
// /add/my/courses.php: ahí no corren ni Novedades ni la tarjeta del resumen, que también llaman a service.php.
const COURSES = 'https://moodle.unizar.es/add/my/courses.php';
const QUIZ = 'https://moodle.unizar.es/add/mod/quiz/view.php?id=1';
const SERVICE = 'https://moodle.unizar.es/add/lib/ajax/service.php';
const BOX = '[data-mup="search"]';
const RESULTS = `${BOX} [data-mup-results] a`;
const KEY = 'mup:nav:index';
const HOUR = 3600 * 1000;
const COURSE_ID = 900006; // la asignatura de get_state.json
const STATE = JSON.parse(JSON.parse(readFileSync('tests/fixtures/moodle/ajax/get_state.json', 'utf8'))[0].data);
const LOGIN_ERROR = JSON.parse(readFileSync('tests/fixtures/moodle/ajax/ajax-login-error.json', 'utf8'));
const RSC = STATE.cm.find((c) => c.name === 'Caso Práctico RSC');
const EVIL = '<img src=x onerror=window.__xss=1>';

const { text: navBundle } = (await esbuild.build({
  stdin: { contents: "export { searchNav } from './src/search/navindex.js';", resolveDir: process.cwd() },
  bundle: true, format: 'esm', write: false, outdir: 'out', logLevel: 'silent',
  alias: { '#platform': './tests/helpers/platform-stub.js' },
})).outputFiles[0];
const { searchNav } = await import('data:text/javascript;base64,' + Buffer.from(navBundle).toString('base64'));

// `index`: índice de navegación ya guardado; `saved`: el que hay guardado ahora en la página
const targets = [
  { name: 'extension', file: 'dist/extension/content.js',
    stub: (page, { config, index }) => stubExtension(page, { config, storage: index ? { [KEY]: index } : {} }),
    saved: (page) => page.evaluate((key) => window.__extStorage[key], KEY) },
  { name: 'userscript', file: 'MOOdle-Unizar-Personalizado.user.js',
    stub: (page, { config, index }) => stubUserscript(page, { values: {
      ...(config ? { moodleConfig: JSON.stringify(config) } : {}),
      ...(index ? { [KEY]: JSON.stringify(index) } : {}),
    } }),
    saved: (page) => page.evaluate((key) => (key in window.__gmStore ? JSON.parse(window.__gmStore[key]) : undefined), KEY) },
];

// get_state: la asignatura 900006 trae las actividades del fixture (o `cm`); las demás, ninguna.
const getState = (cm = STATE.cm) => (args) => [{ error: false, data: JSON.stringify({ ...STATE, cm: args.courseid === COURSE_ID ? cm : [] }) }];

// HTTP 500 en get_state de `courseId` (un fallo del servidor, no de la sesión); lo demás sigue a routeMoodle.
const serverErrorFor = (courseId) => (page) => page.route((url) => url.pathname.endsWith('/lib/ajax/service.php'), (route) => {
  const args = JSON.parse(requestBody(route.request()) || '[]')[0]?.args;
  if (args?.courseid !== courseId) return route.fallback();
  return route.fulfill({ status: 500, contentType: 'text/html', body: '<html>Error</html>' });
});

// `setup(page)`: rutas propias, por encima de routeMoodle
async function open(page, target, { url = COURSES, config, index, ajax, setup } = {}) {
  await page.setViewportSize({ width: 1400, height: 900 });
  // page.route no vale para las pestañas nuevas: si alguna se abriera, sin red (nunca el Moodle real)
  await page.context().route('**/*', (route) => route.abort());
  page.requests = [];
  page.on('request', (r) => {
    if (!r.isNavigationRequest()) page.requests.push({ method: r.method(), type: r.resourceType(), url: r.url() });
  });
  await routeMoodle(page, { ajax: { core_courseformat_get_state: getState(), ...ajax } });
  await setup?.(page);
  await target.stub(page, { config, index });
  await page.goto(url);
  await loadContentScript(page, target.file);
}

// Peticiones hechas por script (fetch/XHR), que son las de las funciones: la página y sus recursos no cuentan.
const scripted = (page) => page.requests.filter((r) => r.type === 'fetch' || r.type === 'xhr');

test.describe('searchNav', () => {
  const entry = (kind, name) => ({
    kind, name, courseName: kind === 'course' ? name : 'Cálculo II', modname: kind === 'course' ? null : 'resource',
    url: `https://moodle.unizar.es/add/mod/resource/view.php?id=${encodeURIComponent(name)}`,
  });
  const names = (entries) => entries.map((e) => e.name);

  test('«calculo» encuentra «Cálculo II» (asignatura) antes que «Apuntes de cálculo» (actividad)', () => {
    const index = { builtAt: 0, entries: [
      entry('item', 'Precálculo'),
      entry('item', 'Apuntes de cálculo'),
      entry('item', 'Cálculo II: ejercicios resueltos'),
      entry('item', 'Cálculo'),
      entry('course', 'Cálculo II'),
      entry('item', 'Álgebra lineal'),
    ] };
    // Empieza por la consulta (asignaturas primero; después, el nombre más corto) > una palabra empieza por ella > la contiene
    expect(names(searchNav(index, 'calculo'))).toEqual(['Cálculo II', 'Cálculo', 'Cálculo II: ejercicios resueltos', 'Apuntes de cálculo', 'Precálculo']);
  });

  test('«tema 3 laplace» exige las tres palabras', () => {
    const index = { builtAt: 0, entries: [
      entry('item', 'Tema 3: Fourier'),
      entry('item', 'Transformada de Laplace (tema 3)'),
      entry('item', 'Laplace'),
      entry('course', 'Tema 3'),
      entry('item', 'Tema 3: Laplace'),
      entry('item', 'Tema 4: Laplace'),
    ] };
    expect(names(searchNav(index, 'tema 3 laplace'))).toEqual(['Tema 3: Laplace', 'Transformada de Laplace (tema 3)']);
  });

  test('como mucho 8', () => {
    const index = { builtAt: 0, entries: Array.from({ length: 12 }, (_, i) => entry('item', `Tema ${i + 1}`)) };
    expect(searchNav(index, 'tema')).toHaveLength(8);
    expect(searchNav(index, 'tema', 20)).toHaveLength(12);
  });
});

for (const target of targets) {
  test.describe(`buscador de asignaturas y actividades: ${target.name}`, () => {
    test('sin configuración guardada: caja con placeholder «Buscar asignaturas…», sin pie y 0 peticiones hasta enfocar', async ({ page }) => {
      await open(page, target);
      const input = page.locator(`${BOX} input`);
      await expect(input).toHaveAttribute('placeholder', 'Buscar asignaturas…');
      await expect(input).toHaveAttribute('aria-label', 'Buscar asignaturas y actividades');
      await expect(input).toHaveAttribute('aria-keyshortcuts', '/');
      await page.waitForTimeout(800); // el observer de mutaciones arranca a los 500 ms
      expect(scripted(page)).toEqual([]);
      await input.fill('asignatura');
      await expect(page.locator(RESULTS)).toHaveCount(8);
      expect(scripted(page).length).toBeGreaterThan(0);
      await expect(page.locator(`${BOX} [data-mup-footer]`)).toHaveCount(0);
      // Sin el buscador de PDF, pdf.js no se carga ni al buscar
      expect(await page.evaluate(() => typeof globalThis.pdfjsLib)).toBe('undefined');
    });

    test('escribir el nombre de una asignatura del fixture → enlace a course/view.php?id=…; el de un recurso → su url', async ({ page }) => {
      await open(page, target);
      const input = page.locator(`${BOX} input`);
      const links = page.locator(RESULTS);
      await input.fill('caso practico rsc');
      await expect(links).toHaveCount(1);
      await expect(links.first()).toHaveAttribute('href', RSC.url);
      await expect(links.first().locator('.mup-file')).toHaveText('Caso Práctico RSC');
      await expect(links.first().locator('.mup-meta')).toHaveText('Asignatura 6');
      await input.fill('asignatura 6');
      await expect(links.first()).toHaveAttribute('href', 'https://moodle.unizar.es/add/course/view.php?id=900006');
      await expect(links).toHaveCount(1);
      await expect(links.first().locator('.mup-file')).toHaveText('Asignatura 6');
      await expect(links.first().locator('.mup-meta')).toHaveText('Asignatura');
      await expect(page.locator(`${BOX} [data-mup-results] .mup-group[role=presentation]`)).toHaveText(['Asignaturas y actividades']);
      // Se abre en la misma pestaña
      expect(await links.first().getAttribute('target')).toBeNull();
      await input.press('Enter');
      await page.waitForURL('https://moodle.unizar.es/add/course/view.php?id=900006');
    });

    test('solo peticiones POST a service.php (get_state y enrolled_courses); 0 a view.php, course/view.php y pluginfile.php', async ({ page }) => {
      await open(page, target);
      await page.locator(`${BOX} input`).fill('tema');
      await expect(page.locator(RESULTS)).toHaveCount(8);
      const calls = scripted(page);
      expect(calls.map((r) => `${r.method} ${r.url.split('?')[0]}`)).toEqual(Array(11).fill(`POST ${SERVICE}`));
      expect(calls.map((r) => new URL(r.url).searchParams.get('info')).sort()).toEqual([
        'core_course_get_enrolled_courses_by_timeline_classification',
        ...Array(10).fill('core_courseformat_get_state'),
      ]);
      // De ningún tipo: ni páginas de actividad o de asignatura ni archivos
      expect(page.requests.map((r) => r.url).filter((u) => /\/view\.php(\?|$)/.test(u))).toEqual([]);
      expect(calls.map((r) => r.url).filter((u) => u.includes('/pluginfile.php/'))).toEqual([]);
    });

    test('segunda vez en menos de 6 h → 0 peticiones nuevas', async ({ page, context }) => {
      await open(page, target);
      await page.locator(`${BOX} input`).focus();
      await expect.poll(() => target.saved(page)).toBeTruthy();
      expect(scripted(page)).toHaveLength(11);
      const index = await target.saved(page);
      // Otra carga de página, con el índice guardado hace 5 h 59 min
      const again = await context.newPage();
      await open(again, target, { index: { ...index, builtAt: Date.now() - 6 * HOUR + 60 * 1000 } });
      await again.locator(`${BOX} input`).fill('caso practico rsc');
      await expect(again.locator(RESULTS)).toHaveCount(1);
      await expect(again.locator(RESULTS).first()).toHaveAttribute('href', RSC.url);
      expect(scripted(again)).toEqual([]);
    });

    test('con el índice guardado hace más de 6 h, al enfocar se reconstruye', async ({ page }) => {
      await open(page, target, { index: { builtAt: Date.now() - 6 * HOUR - 60 * 1000, entries: [] } });
      await page.locator(`${BOX} input`).fill('caso practico rsc');
      await expect(page.locator(RESULTS)).toHaveCount(1);
      expect(scripted(page)).toHaveLength(11);
      expect((await target.saved(page)).builtAt).toBeGreaterThan(Date.now() - HOUR);
    });

    test('asignatura cuyas actividades fallan: sale la asignatura sin sus actividades', async ({ page }) => {
      // Las asignaturas 5 y 6 tienen las actividades del fixture; get_state de la 6 da HTTP 500
      const twoCourses = (args) => [{ error: false, data: JSON.stringify({ ...STATE, cm: [900005, COURSE_ID].includes(args.courseid) ? STATE.cm : [] }) }];
      await open(page, target, { ajax: { core_courseformat_get_state: twoCourses }, setup: serverErrorFor(COURSE_ID) });
      const input = page.locator(`${BOX} input`);
      const links = page.locator(RESULTS);
      await input.fill('asignatura 6');
      await expect(links.first()).toHaveAttribute('href', 'https://moodle.unizar.es/add/course/view.php?id=900006');
      await expect(links).toHaveCount(1);
      // Las actividades de la 5 siguen; las de la 6, no
      await input.fill('caso practico rsc');
      await expect(links.first().locator('.mup-meta')).toHaveText('Asignatura 5');
      await expect(links).toHaveCount(1);
      // No es un error: no hay aviso, y el índice queda parcial
      await expect(page.locator(`${BOX} [data-mup-status]`)).toBeHidden();
      const saved = await target.saved(page);
      expect(saved.partial).toBe(true);
      expect(saved.entries.filter((e) => e.kind === 'course')).toHaveLength(10);
      expect(saved.entries.filter((e) => e.kind === 'item' && e.courseName === 'Asignatura 6')).toEqual([]);
    });

    test('índice parcial: se reconstruye a los 10 min y el completo dura 6 h', async ({ context }) => {
      const MIN = 60 * 1000;
      const OLD = { kind: 'course', name: 'Asignatura guardada', courseName: 'Asignatura guardada', modname: null, url: 'https://moodle.unizar.es/add/course/view.php?id=900001' };
      const stored = (age, partial) => ({ builtAt: Date.now() - age, entries: [OLD], ...(partial ? { partial: true } : {}) });
      // Una carga de página con ese índice guardado: qué sale al buscar «asignatura» y cuántas peticiones hace
      const visit = async (index) => {
        const p = await context.newPage();
        await open(p, target, { index });
        await p.locator(`${BOX} input`).fill('asignatura');
        await expect(p.locator(RESULTS).first()).toBeVisible();
        const result = { names: await p.locator(`${RESULTS} .mup-file`).allTextContents(), requests: scripted(p).length, saved: await target.saved(p) };
        await p.close();
        return result;
      };
      const reused = { names: ['Asignatura guardada'], requests: 0 };
      expect(await visit(stored(9 * MIN, true))).toMatchObject(reused);
      const rebuilt = await visit(stored(11 * MIN, true));
      expect(rebuilt.requests).toBe(11);
      expect(rebuilt.names).toContain('Asignatura 6');
      expect(rebuilt.saved.partial).toBeUndefined(); // reconstruido entero
      expect(await visit(stored(11 * MIN, false))).toMatchObject(reused);
    });

    test('sesión caducada al construir → «Sesión caducada, recarga Moodle» y nada guardado', async ({ page }) => {
      await open(page, target, { ajax: { core_courseformat_get_state: (args) => (args.courseid === 900003 ? LOGIN_ERROR : getState()(args)) } });
      await page.locator(`${BOX} input`).fill('asignatura');
      const panel = page.locator(`${BOX} [data-mup-panel]`);
      await expect(panel).toContainText('Sesión caducada, recarga Moodle');
      await expect(panel).toBeVisible();
      await expect(page.locator(RESULTS)).toHaveCount(0);
      expect(await target.saved(page)).toBeUndefined();
    });

    test('sin la lista de asignaturas (error de Moodle que no es de sesión): «No se pudo iniciar el buscador» y nada guardado', async ({ page }) => {
      const failure = [{ error: true, exception: { errorcode: 'servicenotavailable', message: 'Servicio no disponible' } }];
      await open(page, target, { ajax: { core_course_get_enrolled_courses_by_timeline_classification: failure } });
      await page.locator(`${BOX} input`).focus();
      await expect(page.locator(`${BOX} [data-mup-panel]`)).toContainText('No se pudo iniciar el buscador');
      expect(await target.saved(page)).toBeUndefined();
    });

    test('el panel no se abre vacío: sale con resultados y se cierra sin ellos o con Esc', async ({ page }) => {
      await open(page, target);
      const input = page.locator(`${BOX} input`);
      const panel = page.locator(`${BOX} [data-mup-panel]`);
      await input.focus();
      await expect.poll(() => target.saved(page)).toBeTruthy();
      await expect(panel).toBeHidden();
      await expect(input).toHaveAttribute('aria-expanded', 'false');
      await input.fill('tema');
      await expect(panel).toBeVisible();
      await expect(input).toHaveAttribute('aria-expanded', 'true');
      await input.fill('t');
      await expect(panel).toBeHidden();
      await input.fill('tema');
      await expect(panel).toBeVisible();
      await input.press('Escape');
      await expect(panel).toBeHidden();
      await expect(input).toHaveAttribute('aria-expanded', 'false');
    });

    test('nombre de actividad con <img src=x onerror=window.__xss=1> → texto y window.__xss undefined', async ({ page }) => {
      const cm = STATE.cm.map((c, i) => (i === 0 ? { ...c, name: EVIL } : c));
      await open(page, target, { ajax: { core_courseformat_get_state: getState(cm) } });
      await page.locator(`${BOX} input`).fill('onerror');
      const link = page.locator(RESULTS);
      await expect(link).toHaveCount(1);
      await expect(link.locator('.mup-file')).toHaveText(EVIL);
      expect(await page.locator(`${BOX} img`).count()).toBe(0);
      expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });

    test('/ fuera de un campo enfoca la caja; / en un textarea de la página se escribe y el foco no se mueve', async ({ page }) => {
      await open(page, target);
      const input = page.locator(`${BOX} input`);
      await expect(input).toHaveCount(1);
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press('/');
      await expect(input).toBeFocused();
      await expect(input).toHaveValue('');
      await page.evaluate(() => document.body.append(Object.assign(document.createElement('textarea'), { id: 'mup-test-notes' })));
      const notes = page.locator('#mup-test-notes');
      await notes.focus();
      await page.keyboard.press('/');
      await expect(notes).toHaveValue('/');
      await expect(notes).toBeFocused();
    });

    test('con la caja oculta (menos de 768 px), / no se intercepta', async ({ page }) => {
      await open(page, target);
      await page.setViewportSize({ width: 700, height: 900 });
      const input = page.locator(`${BOX} input`);
      await expect(input).toBeHidden();
      await page.evaluate(() => window.addEventListener('keydown', (e) => { window.__slashPrevented = e.defaultPrevented; }));
      await page.keyboard.press('/');
      expect(await page.evaluate(() => window.__slashPrevented)).toBe(false);
      await expect(input).not.toBeFocused();
    });

    test('en un cuestionario no hay caja; con enableNavSearch y enableSearch a false, tampoco', async ({ page, context }) => {
      await open(page, target, { url: QUIZ });
      await page.waitForTimeout(800);
      await expect(page.locator(BOX)).toHaveCount(0);
      await page.keyboard.press('/');
      expect(scripted(page)).toEqual([]);

      const off = await context.newPage();
      await open(off, target, { config: { features: { enableNavSearch: false, enableSearch: false } } });
      await off.waitForTimeout(800);
      await expect(off.locator(BOX)).toHaveCount(0);
      await expect(off.locator('#mup-search-styles')).toHaveCount(0);
    });

    test('el buscador de PDF depende del de asignaturas: sin enableNavSearch no hay caja aunque enableSearch esté activo', async ({ page }) => {
      await open(page, target, { config: { features: { enableNavSearch: false, enableSearch: true } } });
      await page.waitForTimeout(800);
      await expect(page.locator(BOX)).toHaveCount(0);
      await expect(page.locator('#mup-search-styles')).toHaveCount(0);
    });
  });
}
