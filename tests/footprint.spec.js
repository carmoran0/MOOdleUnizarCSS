import { test, expect } from '@playwright/test';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript, requestBody } from './helpers/moodle.js';

// «Sin huella»: con la configuración por defecto, lo único que la extensión pide a Moodle son llamadas AJAX que
// no registran nada ni cambian el último acceso. Nada de mod/*/view.php (visita y completado), course/view.php
// (visita a la asignatura) ni pluginfile.php (último acceso a la asignatura).
const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';
const DASHBOARD = 'https://moodle.unizar.es/add/my/';
const USERSCRIPT = 'MOOdle-Unizar-Personalizado.user.js';
const ALLOWED = ['core_courseformat_get_state', 'core_course_get_enrolled_courses_by_timeline_classification', 'core_course_get_updates_since'];
const FORBIDDEN = /\/mod\/[a-z]+\/view\.php|\/course\/view\.php|\/pluginfile\.php/;

const targets = [
  { name: 'extensión', file: 'dist/extension/content.js', stub: (page, config) => stubExtension(page, { config }) },
  { name: 'userscript', file: USERSCRIPT, stub: (page, config) => stubUserscript(page, { values: config ? { moodleConfig: JSON.stringify(config) } : {} }) },
];

// Peticiones que hace el script (fetch/XHR) a Moodle; las navegaciones del test y lo que carga la propia página no cuentan
function recordScriptRequests(page) {
  const seen = [];
  page.on('request', (r) => {
    if (!['fetch', 'xhr'].includes(r.resourceType())) return;
    const url = new URL(r.url());
    if (url.host !== 'moodle.unizar.es') return;
    seen.push({ method: r.method(), path: url.pathname, info: url.searchParams.get('info'), body: requestBody(r) });
  });
  return seen;
}

for (const target of targets) {
  test(`${target.name}: sin configuración guardada, solo AJAX que no deja rastro`, async ({ page }) => {
    await routeMoodle(page);
    await target.stub(page);
    const seen = recordScriptRequests(page);

    // Asignatura: pestaña Novedades comprobada
    await page.goto(COURSE);
    await loadContentScript(page, target.file);
    await expect(page.locator('li[data-mup="changes-tab"]')).toHaveCount(1);
    await expect.poll(() => seen.some((s) => s.info === 'core_courseformat_get_state')).toBe(true);

    // Área personal: tarjeta de novedades terminada
    await page.goto(DASHBOARD);
    await loadContentScript(page, target.file);
    const card = page.locator('section[data-mup="changes-summary"]');
    await expect(card).toHaveCount(1);
    await expect(card).not.toContainText('Comprobando…');

    // Caja de búsqueda: asignaturas y actividades
    const input = page.locator('[data-mup="search"] input');
    await input.click();
    await input.fill('Asignatura');
    await expect(page.locator('[data-mup="search"] [data-mup-results] a').first()).toBeVisible();

    expect(seen.filter((s) => FORBIDDEN.test(s.path))).toEqual([]);
    for (const s of seen) {
      expect(s.method).toBe('POST');
      expect(s.path).toBe('/add/lib/ajax/service.php');
      expect(ALLOWED).toContain(s.info);
    }
  });

  // Sin el respaldo HTML: course/view.php es una visita a la asignatura
  test(`${target.name}: con get_state fallando (500), la pestaña no pide course/view.php`, async ({ page }) => {
    await routeMoodle(page, { files: { 'lib/ajax/service.php': { status: 500, headers: { 'content-type': 'text/html' }, body: '<html>Error</html>' } } });
    await target.stub(page);
    const seen = recordScriptRequests(page);
    await page.goto(COURSE);
    await loadContentScript(page, target.file);
    await expect.poll(() => seen.some((s) => s.info === 'core_courseformat_get_state')).toBe(true);
    await page.locator('li[data-mup="changes-tab"] a').click();
    const panel = page.locator('dialog[data-mup="changes-panel"]');
    await expect(panel).toContainText('No se pudo comprobar las novedades');
    expect(seen.filter((s) => s.path.endsWith('/course/view.php'))).toEqual([]);
  });
}

test('con el buscador de apuntes y asignaturas pasadas, «Indexar mis asignaturas» pide las pasadas', async ({ page }) => {
  await routeMoodle(page);
  await stubExtension(page, { config: { features: { enableSearch: true, enableSearchPast: true } } });
  const seen = recordScriptRequests(page);
  await page.goto('https://moodle.unizar.es/add/my/courses.php');
  await loadContentScript(page, 'dist/extension/content.js');
  await page.locator('[data-mup="search"] input').click();
  await page.getByRole('button', { name: 'Indexar mis asignaturas' }).click();
  const classifications = () => seen
    .filter((s) => s.info === 'core_course_get_enrolled_courses_by_timeline_classification')
    .map((s) => JSON.parse(s.body)[0].args.classification);
  await expect.poll(classifications, { timeout: 15000 }).toContain('past'); // las pasadas van después de cargar pdf.js, más lento en Firefox
  expect(classifications()).toContain('inprogress');
});
