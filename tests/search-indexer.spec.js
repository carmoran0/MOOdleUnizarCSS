import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { routeMoodle } from './helpers/moodle.js';

const MY = 'https://moodle.unizar.es/add/my/';
const PDF_PATH = 'pluginfile.php/1/mod_resource/content/1/laplace.pdf';
const PDF = readFileSync('tests/fixtures/pdf/laplace.pdf');
const state = JSON.parse(JSON.parse(readFileSync('tests/fixtures/moodle/ajax/get_state.json', 'utf8'))[0].data);
const [R1, R2] = state.cm.filter((c) => c.module === 'resource').map((c) => Number(c.id));
const MB = 1024 * 1024;

// PDF de una página sin texto (pdf.js lo abre bien: estado 'empty').
const EMPTY_PDF = (() => {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>'];
  let out = '%PDF-1.4\n';
  const offs = objs.map((b, i) => { const at = out.length; out += `${i + 1} 0 obj\n${b}\nendobj\n`; return at; });
  const x = out.length;
  out += `xref\n0 4\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return out;
})();


const { text: bundle } = (await esbuild.build({
  stdin: {
    contents: "export * from './src/search/indexer.js'; export * from './src/search/store.js'; export * from './src/moodle/api.js';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'Idx',
  target: ['firefox115', 'chrome120'],
  write: false,
  outdir: 'out',
  logLevel: 'silent',
  alias: { '#platform': './tests/helpers/platform-stub.js' },
})).outputFiles[0];

// `world.ids`: cmids de recurso que devuelve get_state para la primera asignatura (el resto, vacías).
// En la página: window.__revs (cmid -> revisión, por defecto 1), __sizes, __corrupt, __sessionDown
// (cmid -> 'login': el HEAD acaba en la página de login; 'cors': la redirección al SSO de otro host
// hace fallar fetch con TypeError), __getLogin (cmid -> 'login' | 'html': el GET del PDF acaba en el
// login o devuelve HTML) y contadores de HEAD/GET. Playwright no enruta el destino de redirecciones: el HEAD se simula con un
// wrapper de fetch y el GET del pluginfile se sirve con el PDF de prueba.
async function open(page, world) {
  let firstCourse;
  await routeMoodle(page, {
    files: { [PDF_PATH]: { headers: { 'content-type': 'application/pdf' }, body: PDF } },
    ajax: {
      core_courseformat_get_state: (args) => {
        firstCourse ??= args.courseid;
        const cm = args.courseid === firstCourse ? state.cm.filter((c) => world.ids.includes(Number(c.id))) : [];
        return [{ error: false, data: JSON.stringify({ ...state, cm }) }];
      },
    },
  });
  await page.goto(MY);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(([path, emptyPdf]) => {
    Object.assign(window, { __revs: {}, __sizes: {}, __corrupt: [], __empty: [], __sessionDown: {}, __getLogin: {}, __foreign: [], __calls: { head: 0, get: 0, getUrls: [] } });
    const LOGIN = 'https://moodle.unizar.es/add/login/index.php';
    const html = (url) => {
      const res = new Response('<html>login</html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (url) Object.defineProperty(res, 'url', { value: url });
      return res;
    };
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
      const url = String(input);
      const m = init?.method === 'HEAD' && url.match(/mod\/resource\/view\.php\?id=(\d+)&redirect=1/);
      if (m) {
        const id = Number(m[1]);
        window.__calls.head++;
        if (window.__sessionDown[id] === 'cors') throw new TypeError('Failed to fetch');
        if (window.__sessionDown[id] === 'login') return html(LOGIN);
        const headers = { 'content-type': 'application/pdf' };
        if (window.__sizes[id]) headers['content-length'] = String(window.__sizes[id]);
        const res = new Response(null, { status: 200, headers });
        const host = window.__foreign.includes(id) ? 'evil.example' : 'moodle.unizar.es';
        Object.defineProperty(res, 'url', { value: `https://${host}/add/pluginfile.php/9/mod_resource/content/${window.__revs[id] ?? 1}/f${id}.pdf` });
        return res;
      }
      if (url.includes('/pluginfile.php/9/')) {
        window.__calls.get++;
        window.__calls.getUrls.push(url);
        const id = Number(url.match(/\/f(\d+)\.pdf/)[1]);
        if (window.__getLogin[id] === 'login') return html(LOGIN);
        if (window.__getLogin[id] === 'html') return html();
        if (window.__empty.includes(id)) return new Response(emptyPdf, { headers: { 'content-type': 'application/pdf' } });
        return window.__corrupt.includes(id) ? new Response('esto no es un pdf') : realFetch('/add/' + path);
      }
      return realFetch(input, init);
    };
  }, [PDF_PATH, EMPTY_PDF]);
}

const run = (page) => page.evaluate(() => Idx.runIndex());
const calls = (page) => page.evaluate(() => ({ ...window.__calls }));
const search = (page, q) => page.evaluate((q) => Idx.openStore().then((s) => s.search(q)), q);
const files = (page) => page.evaluate(() => Idx.openStore().then((s) => s.listFiles()));
const REPORT = { indexed: 0, unchanged: 0, skipped: 0, empty: 0, errors: 0, removed: 0, sessionExpired: false };

test.describe('indexador incremental', () => {
  test('primera ejecución indexa; la segunda no descarga nada; otra revisión reindexa', async ({ page }) => {
    await open(page, { ids: [R1] });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    expect(await search(page, 'laplace')).toHaveLength(1);
    const [file] = await files(page);
    expect(file).toMatchObject({ cmid: R1, fileName: `f${R1}.pdf`, revision: 1, status: 'ok', pages: 2, courseName: expect.any(String) });
    expect((await calls(page)).get).toBe(1);

    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1 });
    expect((await calls(page)).get).toBe(1); // 0 GET de PDF en la segunda

    await page.evaluate((id) => { window.__revs[id] = 8; }, R1);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    expect((await calls(page)).get).toBe(2);
    expect((await files(page))[0].revision).toBe(8);
  });

  test('un PDF de más de 25 MB se salta sin descargarlo y no se reintenta', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    await page.evaluate((id) => { window.__sizes[id] = 30 * 1024 * 1024; }, R1);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1, skipped: 1 });
    expect((await calls(page)).get).toBe(1);
    expect((await files(page)).find((f) => f.cmid === R1).status).toBe('skipped');
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 2 });
    expect((await calls(page)).get).toBe(1);
  });

  test('un PDF corrupto cuenta como error, el otro se indexa y el error se reintenta', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    await page.evaluate((id) => { window.__corrupt.push(id); }, R1);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1, errors: 1 });
    expect((await files(page)).find((f) => f.cmid === R1).status).toBe('error');
    expect(await search(page, 'laplace')).toHaveLength(1);

    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1, errors: 1 }); // R2 intacto, R1 reintentado
    await page.evaluate(() => { window.__corrupt.length = 0; });
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1, indexed: 1 });
  });

  test('si falla una revisión nueva se conserva el texto de la anterior y se reintenta', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((id) => { window.__revs[id] = 7; }, R1);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    await page.evaluate((id) => { window.__revs[id] = 8; window.__corrupt.push(id); }, R1);
    expect(await run(page)).toEqual({ ...REPORT, errors: 1 });
    expect(await search(page, 'laplace')).toHaveLength(1);
    expect((await files(page))[0]).toMatchObject({ revision: 7, status: 'ok' });
    await page.evaluate(() => { window.__corrupt.length = 0; });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    expect((await files(page))[0].revision).toBe(8);
  });

  // Sesión caducada de verdad: view.php redirige a /add/login/index.php (y de ahí al SSO de otro host).
  for (const [label, mode] of [['el HEAD acaba en la página de login', 'login'], ['la redirección al SSO falla por CORS (TypeError)', 'cors']]) {
    test(`sesión caducada a mitad (${label}): se para, lo indexado sigue buscable, no se borra nada ni se guarda lastRun`, async ({ page }) => {
      const world = { ids: [R1] };
      await open(page, world);
      await run(page);
      const lastRun = await page.evaluate(() => window.__stubStorage['mup:search:lastRun']);
      expect(lastRun).toBeTruthy();
      world.ids = [R2]; // R1 "desaparece", pero la ejecución no debe borrarlo
      await page.evaluate(([id, mode]) => { window.__sessionDown[id] = mode; }, [R2, mode]);
      await page.evaluate(() => { window.__stubStorage['mup:search:lastRun'] = JSON.stringify(1); });
      expect(await run(page)).toEqual({ ...REPORT, sessionExpired: true });
      expect(await search(page, 'laplace')).toHaveLength(1);
      expect((await files(page)).map((f) => f.cmid)).toEqual([R1]);
      expect(await page.evaluate(() => window.__stubStorage['mup:search:lastRun'])).toBe(JSON.stringify(1));
    });
  }

  for (const [label, mode] of [['redirige al login', 'login'], ['devuelve HTML en vez del PDF', 'html']]) {
    test(`sesión caducada al descargar el PDF (${label}): sessionExpired, sin registro de error ni lastRun`, async ({ page }) => {
      const world = { ids: [R1] };
      await open(page, world);
      await run(page);
      world.ids = [R2];
      await page.evaluate(([id, mode]) => { window.__getLogin[id] = mode; window.__stubStorage['mup:search:lastRun'] = JSON.stringify(1); }, [R2, mode]);
      expect(await run(page)).toEqual({ ...REPORT, sessionExpired: true });
      expect((await files(page)).map((f) => f.cmid)).toEqual([R1]); // ni R2 como 'error' ni R1 borrado
      expect(await page.evaluate(() => window.__stubStorage['mup:search:lastRun'])).toBe(JSON.stringify(1));
    });
  }

  test('un archivo que acaba en otro origen no se descarga', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((id) => { window.__foreign.push(id); }, R1);
    expect(await run(page)).toEqual(REPORT);
    expect((await calls(page)).get).toBe(0);
    expect(await files(page)).toEqual([]);
    expect(page.externalRequests).toEqual([]);
  });

  test('un recurso desaparecido se borra del índice', async ({ page }) => {
    const world = { ids: [R1, R2] };
    await open(page, world);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 2 });
    world.ids = [R1];
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1, removed: 1 });
    expect((await files(page)).map((f) => f.cmid)).toEqual([R1]);
    expect((await search(page, 'laplace')).map((h) => h.cmid)).toEqual([R1]);
  });

  test('QuotaExceededError para la ejecución y devuelve lo hecho', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    const report = await page.evaluate(async () => {
      const store = await Idx.openStore();
      const put = store.putFile;
      let n = 0; // la primera escritura entra; la segunda llena la cuota
      store.putFile = (f, p) => (n++ ? Promise.reject(new DOMException('full', 'QuotaExceededError')) : put(f, p));
      return Idx.runIndex();
    });
    expect(report).toEqual({ ...REPORT, indexed: 1, quotaExceeded: true });
    expect(await files(page)).toHaveLength(1);
  });

  test('onProgress informa y signal aborta', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    const progress = await page.evaluate(async () => {
      const seen = [];
      await Idx.runIndex({ onProgress: (p) => seen.push(p) });
      return seen;
    });
    expect(progress.map((p) => [p.done, p.total])).toEqual([[1, 2], [2, 2]]);
    expect(progress[0].current).toEqual(expect.any(String));
    const aborted = await page.evaluate(() => {
      const c = new AbortController();
      c.abort();
      return Idx.runIndex({ signal: c.signal });
    });
    expect(aborted).toEqual(REPORT);
  });

  test('needsRefresh: true solo si hubo ejecución hace más de 24 h', async ({ page }) => {
    await open(page, { ids: [] });
    const now = 2_000_000_000_000;
    const needs = (n) => page.evaluate((n) => Idx.needsRefresh(n), n);
    expect(await needs(now)).toBe(false);
    await page.evaluate((t) => { window.__stubStorage['mup:search:lastRun'] = JSON.stringify(t); }, now - 23 * 3600_000);
    expect(await needs(now)).toBe(false);
    await page.evaluate((t) => { window.__stubStorage['mup:search:lastRun'] = JSON.stringify(t); }, now - 25 * 3600_000);
    expect(await needs(now)).toBe(true);
  });

  test('si no se pudo leer ningún PDF no se guarda la hora de la última ejecución', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    await page.evaluate(([a, b]) => { window.__corrupt.push(a, b); }, [R1, R2]);
    expect(await run(page)).toEqual({ ...REPORT, errors: 2 });
    expect(await page.evaluate(() => window.__stubStorage['mup:search:lastRun'])).toBeUndefined();
    // Con uno legible, sí
    await page.evaluate(() => { window.__corrupt.length = 1; });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1, errors: 1 });
    expect(await page.evaluate(() => JSON.parse(window.__stubStorage['mup:search:lastRun']))).toBeGreaterThan(0);
  });

  test('fallo total: guarda failedAt y needsRefresh se calla 6 h aunque lastRun sea viejo', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    await page.evaluate(([a, b]) => { window.__corrupt.push(a, b); }, [R1, R2]);
    await page.evaluate(() => { window.__stubStorage['mup:search:lastRun'] = JSON.stringify(1); });
    expect(await run(page)).toEqual({ ...REPORT, errors: 2 });
    const failedAt = await page.evaluate(() => JSON.parse(window.__stubStorage['mup:search:failedAt']));
    expect(failedAt).toBeGreaterThan(0);
    const needs = (n) => page.evaluate((n) => Idx.needsRefresh(n), n);
    expect(await needs(failedAt + 5 * 3600_000)).toBe(false);
    expect(await needs(failedAt + 7 * 3600_000)).toBe(true);
  });

  test('errores + vacíos sin indexados: pdf.js funciona, se guarda lastRun y no hay failedAt', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    await page.evaluate(([a, b]) => { window.__corrupt.push(a); window.__empty.push(b); }, [R1, R2]);
    expect(await run(page)).toEqual({ ...REPORT, errors: 1, empty: 1 });
    expect(await page.evaluate(() => JSON.parse(window.__stubStorage['mup:search:lastRun']))).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__stubStorage['mup:search:failedAt'])).toBeUndefined();
  });

  test('un éxito tras un fallo total borra failedAt', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((a) => { window.__corrupt.push(a); }, R1);
    await run(page);
    expect(await page.evaluate(() => window.__stubStorage['mup:search:failedAt'])).toBeDefined();
    await page.evaluate(() => { window.__corrupt.length = 0; });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    expect(await page.evaluate(() => window.__stubStorage['mup:search:failedAt'])).toBeUndefined();
  });

  test('sesión caducada no escribe failedAt', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((id) => { window.__sessionDown[id] = 'login'; }, R1);
    expect((await run(page)).sessionExpired).toBe(true);
    expect(await page.evaluate(() => window.__stubStorage['mup:search:failedAt'])).toBeUndefined();
  });

  test('runIndex guarda la hora de la última ejecución', async ({ page }) => {
    await open(page, { ids: [] });
    await run(page);
    expect(await page.evaluate(() => JSON.parse(window.__stubStorage['mup:search:lastRun']))).toBeGreaterThan(0);
  });
});
