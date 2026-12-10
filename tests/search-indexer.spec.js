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
// Primera asignatura en curso de enrolled_courses.json: la que recibe `world.ids`.
const [COURSE] = JSON.parse(readFileSync('tests/fixtures/moodle/ajax/enrolled_courses.json', 'utf8'))[0].data.courses;

// Carpetas sintéticas: cm de get_state con module 'folder'. La página de cualquiera es folder-view.html: dos PDF
// (uno en la subcarpeta «Prácticas»), un .docx, enlaces con ?forcedownload=1, uno repetido y otro de otro origen.
const FOLDER = 990001;
const INLINE_FOLDER = 990002; // se muestra en la página del curso: get_state no trae su url
const HIDDEN_FOLDER = 990003; // restringida: uservisible false
const FOLDER_HTML = readFileSync('tests/fixtures/moodle/folder-view.html', 'utf8');
const FOLDER_REL = 'pluginfile.php/17357001/mod_folder/content/0/';
const FOLDER_BASE = `https://moodle.unizar.es/add/${FOLDER_REL}`;
const FOLDER_PDFS = ['Pr%C3%A1cticas/P1.pdf', 'Tema%201.pdf'];
const folderCm = (id, extra) => ({
  ...state.cm.find((c) => c.module === 'resource'),
  id: String(id),
  anchor: `module-${id}`,
  name: 'Carpeta de prueba',
  modname: 'Carpeta',
  module: 'folder',
  plugin: 'mod_folder',
  url: `https://moodle.unizar.es/add/mod/folder/view.php?id=${id}`,
  ...extra,
});
const CMS = [...state.cm, folderCm(FOLDER), folderCm(INLINE_FOLDER, { url: undefined }), folderCm(HIDDEN_FOLDER, { uservisible: false })];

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
    contents: "export * from './src/search/indexer.js'; export * from './src/search/store.js'; export * from './src/moodle/api.js'; export * from './src/moodle/folder.js';",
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

// `world.ids`: cmids (recursos y carpetas) que devuelve get_state para la primera asignatura (el resto, vacías).
// `world.courses` (courseId -> cmids) lo sustituye por asignatura; `world.enrolled` (clasificación -> asignaturas)
// sustituye las listas de enrolled_courses y apunta cada clasificación pedida en `world.classifications`;
// `world.stateCalls` apunta cada asignatura pedida a get_state; `world.restricted`: cmids que get_state devuelve con
// uservisible false; `world.folderEtags: false` sirve los PDF de la
// carpeta sin Etag (ni Last-Modified). `page.folderRequests`: «MÉTODO url» de las peticiones a la página de la
// carpeta y a sus archivos (se sirven por la red de prueba: routeMoodle).
// En la página: window.__revs (cmid -> revisión, por defecto 1), __sizes, __etags (cmid -> Etag del archivo, en el
// HEAD a view.php y en el HEAD al pluginfile), __docs (cmids cuyo archivo es f<id>.docx, no un PDF), __mimes (cmid ->
// content-type del archivo), __nofile (cmids cuyo view.php no lleva a un archivo: resolve null), __viewErr (cmids cuyo view.php
// responde 500), __gone (URL de
// pluginfile que da 404), __corrupt, __sessionDown
// (cmid -> 'login': el HEAD acaba en la página de login; 'cors': la redirección al SSO de otro host
// hace fallar fetch con TypeError), __getLogin (cmid -> 'login' | 'html': el GET del PDF acaba en el
// login o devuelve HTML), __folderLogin (la página de la carpeta acaba en el login) y contadores: HEAD a view.php
// (`head`, con sus cmids en `viewIds`), HEAD al pluginfile (`probe`) y GET del PDF (`get`, con `getUrls` y el modo
// de caché en `getCache`). Playwright no enruta el destino de redirecciones: el HEAD se simula con un
// wrapper de fetch y el GET del pluginfile se sirve con el PDF de prueba.
async function open(page, world) {
  let firstCourse;
  const folderHeaders = (i) => ({ 'content-type': 'application/pdf', ...(world.folderEtags !== false && { etag: `"carpeta-${i}"` }) });
  await routeMoodle(page, {
    files: {
      [PDF_PATH]: { headers: { 'content-type': 'application/pdf' }, body: PDF },
      ...Object.fromEntries(FOLDER_PDFS.map((p, i) => [FOLDER_REL + p, { headers: folderHeaders(i), body: PDF }])),
    },
    pages: { 'mod/folder/view.php': 'folder-view.html' },
    ajax: {
      core_courseformat_get_state: (args) => {
        firstCourse ??= args.courseid;
        world.stateCalls?.push(args.courseid);
        const ids = world.courses ? world.courses[args.courseid] ?? [] : args.courseid === firstCourse ? world.ids : [];
        const cm = CMS.filter((c) => ids.includes(Number(c.id)))
          .map((c) => (world.restricted?.includes(Number(c.id)) ? { ...c, uservisible: false } : c));
        return [{ error: false, data: JSON.stringify({ ...state, cm }) }];
      },
      ...(world.enrolled && {
        core_course_get_enrolled_courses_by_timeline_classification: (args) => {
          world.classifications.push(args.classification);
          return [{ error: false, data: { courses: world.enrolled[args.classification] } }];
        },
      }),
    },
  });
  page.folderRequests = [];
  page.on('request', (r) => {
    if (/\/mod\/folder\/view\.php|\/mod_folder\/content\//.test(r.url())) page.folderRequests.push(`${r.method()} ${r.url()}`);
  });
  await page.goto(MY);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(([path, emptyPdf]) => {
    Object.assign(window, {
      __revs: {}, __sizes: {}, __etags: {}, __docs: [], __mimes: {}, __nofile: [], __viewErr: [], __gone: [], __corrupt: [], __empty: [], __sessionDown: {}, __getLogin: {}, __foreign: [], __folderLogin: false,
      __calls: { head: 0, probe: 0, get: 0, viewIds: [], getUrls: [], getCache: [] },
    });
    const LOGIN = 'https://moodle.unizar.es/add/login/index.php';
    const html = (url) => {
      const res = new Response('<html>login</html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (url) Object.defineProperty(res, 'url', { value: url });
      return res;
    };
    const realFetch = window.fetch;
    const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const fileName = (id) => `f${id}.${window.__docs.includes(id) ? 'docx' : 'pdf'}`;
    // Cabeceras del archivo f<id>.pdf (las mismas en el HEAD que acaba en él y en el HEAD directo)
    const fileHeaders = (id) => {
      const headers = { 'content-type': window.__mimes[id] ?? (window.__docs.includes(id) ? DOCX : 'application/pdf') };
      if (window.__sizes[id]) headers['content-length'] = String(window.__sizes[id]);
      if (window.__etags[id]) headers.etag = `"${window.__etags[id]}"`;
      return headers;
    };
    window.fetch = async (input, init) => {
      const url = String(input);
      const m = init?.method === 'HEAD' && url.match(/mod\/resource\/view\.php\?id=(\d+)&redirect=1/);
      if (m) {
        const id = Number(m[1]);
        window.__calls.head++;
        window.__calls.viewIds.push(id);
        if (window.__sessionDown[id] === 'cors') throw new TypeError('Failed to fetch');
        if (window.__sessionDown[id] === 'login') return html(LOGIN);
        if (window.__nofile.includes(id)) return html(url);
        if (window.__viewErr.includes(id)) return new Response('boom', { status: 500 });
        const res = new Response(null, { status: 200, headers: fileHeaders(id) });
        const host = window.__foreign.includes(id) ? 'evil.example' : 'moodle.unizar.es';
        Object.defineProperty(res, 'url', { value: `https://${host}/add/pluginfile.php/9/mod_resource/content/${window.__revs[id] ?? 1}/${fileName(id)}` });
        return res;
      }
      if (window.__folderLogin && url.includes('/mod/folder/view.php')) return html(LOGIN);
      if (url.includes('/pluginfile.php/9/')) {
        const id = Number(url.match(/\/f(\d+)\.\w+/)[1]);
        if (init?.method === 'HEAD') {
          window.__calls.probe++;
          if (window.__gone.includes(url)) return new Response(null, { status: 404 });
          const res = new Response(null, { status: 200, headers: fileHeaders(id) });
          Object.defineProperty(res, 'url', { value: url });
          return res;
        }
        window.__calls.get++;
        window.__calls.getUrls.push(url);
        window.__calls.getCache.push(init?.cache ?? null);
        if (window.__gone.includes(url)) return new Response(null, { status: 404 });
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

  test('un archivo que acaba en otro origen no se descarga ni se vuelve a abrir view.php', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((id) => { window.__foreign.push(id); }, R1);
    expect(await run(page)).toEqual(REPORT);
    expect((await calls(page)).get).toBe(0);
    expect(await files(page)).toEqual([expect.objectContaining({ cmid: R1, status: 'other', url: null, pages: 0 })]);
    expect(page.externalRequests).toEqual([]);
    expect(await run(page)).toEqual(REPORT);
    expect((await calls(page)).head).toBe(1);
  });

  test('recurso que no es PDF: un HEAD a view.php la primera vez y ninguno en la siguiente ejecución', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((id) => { window.__docs.push(id); window.__etags[id] = 'd1'; }, R1);
    expect(await run(page)).toEqual(REPORT);
    expect(await calls(page)).toMatchObject({ head: 1, get: 0 });
    const [stub] = await files(page);
    expect(stub).toMatchObject({ cmid: R1, status: 'other', fileName: `f${R1}.docx`, revision: 1, fingerprint: 'etag:d1', pages: 0, courseName: COURSE.fullname });
    expect(stub.url).toContain(`/f${R1}.docx`);

    expect(await run(page)).toEqual(REPORT);
    expect(await calls(page)).toMatchObject({ head: 1, probe: 1, get: 0 }); // solo HEAD a pluginfile

    // Otro archivo con el mismo nombre (otro Etag): se actualiza el stub, sin view.php ni descarga
    await page.evaluate((id) => { window.__etags[id] = 'd2'; }, R1);
    expect(await run(page)).toEqual(REPORT);
    expect(await calls(page)).toMatchObject({ head: 1, probe: 2, get: 0 });
    expect((await files(page))[0]).toMatchObject({ status: 'other', fingerprint: 'etag:d2' });

    // El HEAD dice que ahora es un PDF: se descarga y se indexa, sin view.php
    await page.evaluate((id) => { window.__etags[id] = 'd3'; window.__mimes[id] = 'application/pdf'; }, R1);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    expect(await calls(page)).toMatchObject({ head: 1, probe: 3, get: 1 });
    expect((await files(page))[0]).toMatchObject({ status: 'ok', fingerprint: 'etag:d3' });
  });

  test('recurso que no es PDF y cambia de nombre (404): se vuelve a abrir view.php una vez', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((id) => { window.__docs.push(id); window.__etags[id] = 'd1'; }, R1);
    await run(page);
    // Ahora es f<id>.pdf: la URL guardada (f<id>.docx) da 404
    await page.evaluate((id) => { window.__gone.push(`https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/1/f${id}.docx`); window.__docs.length = 0; window.__etags[id] = 'p1'; }, R1);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    expect(await calls(page)).toMatchObject({ head: 2, probe: 1, get: 1 });
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1 });
    expect((await calls(page)).head).toBe(2);
  });

  test('view.php que responde 500: no se guarda stub, el registro existente se conserva y se reintenta', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    await page.evaluate((id) => { window.__etags[id] = 'p1'; }, R1);
    await page.evaluate((id) => { window.__viewErr.push(id); }, R2);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1, errors: 1 });
    expect((await files(page)).map((f) => f.cmid)).toEqual([R1]); // R2 sin stub
    const before = (await files(page))[0];
    // R1 cambia de nombre (404 en pluginfile) y su view.php también falla: se conserva tal cual
    await page.evaluate((id) => {
      window.__gone.push(`https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/1/f${id}.pdf`);
      window.__viewErr.push(id);
    }, R1);
    expect(await run(page)).toEqual({ ...REPORT, errors: 2 });
    expect(await files(page)).toEqual([before]);
    expect((await search(page, 'laplace')).map((h) => h.cmid)).toEqual([R1]);
    expect((await calls(page)).viewIds.filter((id) => id === R2)).toHaveLength(2); // R2 se reintenta
    // view.php vuelve: R2 se indexa
    await page.evaluate(() => { window.__viewErr.length = 0; });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1, unchanged: 1 });
    expect((await files(page)).find((f) => f.cmid === R2)).toMatchObject({ status: 'ok' });
  });

  test('recurso sin archivo (resolve null): no se vuelve a abrir view.php', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((id) => { window.__nofile.push(id); }, R1);
    expect(await run(page)).toEqual(REPORT);
    expect((await calls(page)).head).toBe(1);
    expect(await files(page)).toEqual([expect.objectContaining({ cmid: R1, status: 'other', url: null, pages: 0 })]);
    expect(await run(page)).toEqual(REPORT);
    expect(await run(page)).toEqual(REPORT);
    expect(await calls(page)).toMatchObject({ head: 1, probe: 0, get: 0 });
  });

  test('PDF que no se pudo leer: se reintenta desde pluginfile (sin view.php) aunque su huella no cambie', async ({ page }) => {
    await open(page, { ids: [R1] });
    await page.evaluate((id) => { window.__etags[id] = 'e1'; window.__corrupt.push(id); }, R1);
    expect(await run(page)).toEqual({ ...REPORT, errors: 1 });
    expect((await files(page))[0]).toMatchObject({ status: 'error', fingerprint: 'etag:e1' });
    expect(await calls(page)).toMatchObject({ head: 1, probe: 0, get: 1 });

    // Mismo Etag y sigue fallando: cuenta como error, no como «sin cambios»
    expect(await run(page)).toEqual({ ...REPORT, errors: 1 });
    expect(await calls(page)).toMatchObject({ head: 1, probe: 1, get: 2 });

    // Fallo pasajero que se arregla (mismo archivo, mismo Etag): se indexa, sin view.php
    await page.evaluate(() => { window.__corrupt.length = 0; });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    expect(await calls(page)).toMatchObject({ head: 1, probe: 2, get: 3 });
    expect((await files(page))[0]).toMatchObject({ status: 'ok', fingerprint: 'etag:e1' });

    // Ya indexado y sin cambios: solo el HEAD
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1 });
    expect(await calls(page)).toMatchObject({ head: 1, probe: 3, get: 3 });
  });

  test('el stub no sale en la búsqueda ni en el recuento', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    await page.evaluate((id) => { window.__docs.push(id); window.__etags[id] = 'd1'; }, R2);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    const all = await files(page);
    expect(all.map((f) => [f.cmid, f.status]).sort()).toEqual([[R1, 'ok'], [R2, 'other']].sort());
    expect((await search(page, 'laplace')).map((h) => h.cmid)).toEqual([R1]);
    expect((await search(page, `f${R2}`)).map((h) => h.cmid)).toEqual([]);
    expect(all.filter((f) => f.status === 'ok')).toHaveLength(1); // lo que cuenta el pie («N PDFs indexados»)
  });

  test('un stub de un recurso eliminado se borra', async ({ page }) => {
    const world = { ids: [R1, R2] };
    await open(page, world);
    await page.evaluate((id) => { window.__nofile.push(id); }, R2);
    await run(page);
    expect((await files(page)).map((f) => f.cmid).sort()).toEqual([R1, R2].sort());
    world.ids = [R1];
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1, removed: 1 });
    expect((await files(page)).map((f) => f.cmid)).toEqual([R1]);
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

test.describe('menos huella: Etag, carpetas y asignaturas pasadas', () => {
  // URL de f<id>.pdf que guarda el índice (la final del HEAD a view.php)
  const stored = (id, rev = 1) => `https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/${rev}/f${id}.pdf`;
  const setEtag = (page, id, etag) => page.evaluate(([id, etag]) => { window.__etags[id] = etag; }, [id, etag]);
  const fileOf = async (page, cmid) => (await files(page)).find((f) => f.cmid === cmid);
  const folderGets = (page) => page.folderRequests.filter((r) => r.startsWith('GET ') && r.includes('/mod_folder/content/'));
  const P1 = `${FOLDER}/Prácticas/P1.pdf`;
  const T1 = `${FOLDER}/Tema 1.pdf`;

  test('segunda ejecución con fingerprints: 0 HEAD a view.php, 0 GET de PDF y unchanged 1', async ({ page }) => {
    await open(page, { ids: [R1] });
    await setEtag(page, R1, 'h1');
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    expect(await fileOf(page, R1)).toMatchObject({ url: stored(R1), revision: 1, fingerprint: 'etag:h1', status: 'ok' });
    expect(await calls(page)).toMatchObject({ head: 1, probe: 0, get: 1 });

    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1 });
    expect(await calls(page)).toMatchObject({ head: 1, probe: 1, get: 1 });
  });

  test('fingerprint cambiado: 0 HEAD a view.php, 1 GET e indexed 1', async ({ page }) => {
    await open(page, { ids: [R1] });
    await setEtag(page, R1, 'h1');
    await run(page);
    await setEtag(page, R1, 'h2'); // resubido con el mismo nombre: la URL guardada sirve el archivo nuevo
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1 });
    const c = await calls(page);
    expect(c).toMatchObject({ head: 1, probe: 1, get: 2 });
    // La URL guardada, sin la caché del navegador (Moodle deja guardar los archivos horas con la misma URL)
    expect(c.getUrls[1]).toBe(stored(R1));
    expect(c.getCache[1]).toBe('no-cache');
    expect(await fileOf(page, R1)).toMatchObject({ url: stored(R1), revision: 1, fingerprint: 'etag:h2', status: 'ok', pages: 2 });
    expect(await search(page, 'laplace')).toHaveLength(1);
  });

  test('probeFile 404: vuelve a view.php para ese recurso', async ({ page }) => {
    await open(page, { ids: [R1, R2] });
    await page.evaluate(([a, b]) => { window.__etags[a] = 'a1'; window.__etags[b] = 'b1'; }, [R1, R2]);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 2 });
    // R1 se resube con otro nombre: su URL guardada da 404 y view.php lleva a la revisión nueva
    await page.evaluate(([id, url]) => {
      window.__gone.push(url);
      window.__revs[id] = 2;
      window.__etags[id] = 'a2';
      window.__calls.viewIds = [];
    }, [R1, stored(R1)]);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1, unchanged: 1 });
    expect((await calls(page)).viewIds).toEqual([R1]);
    expect(await fileOf(page, R1)).toMatchObject({ url: stored(R1, 2), revision: 2, fingerprint: 'etag:a2', status: 'ok' });
  });

  test('registro de la 2.0.0 sin fingerprint y misma revisión: 0 GET y el fingerprint queda guardado', async ({ page }) => {
    await open(page, { ids: [R1] });
    // Lo que guardaba la 2.0.0: el registro sin la clave fingerprint
    const old = { cmid: R1, courseId: COURSE.id, courseName: COURSE.fullname, fileName: `f${R1}.pdf`, url: stored(R1), revision: 1, indexedAt: 1, status: 'ok' };
    await page.evaluate((file) => Idx.openStore().then((s) => s.putFile(file, ['Tema 1: la transformación de Laplace'])), old);
    await setEtag(page, R1, 'h1');
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1 });
    expect(await calls(page)).toMatchObject({ head: 1, get: 0 });
    expect(await fileOf(page, R1)).toEqual({ ...old, pages: 1, fingerprint: 'etag:h1' });
    expect(await search(page, 'laplace')).toHaveLength(1);
    // La siguiente ya no pasa por view.php
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1 });
    expect(await calls(page)).toMatchObject({ head: 1, probe: 1, get: 0 });
  });

  test('sin Etag ni Last-Modified: sigue con la revisión y no reindexa', async ({ page }) => {
    await open(page, { ids: [R1, R2, FOLDER], folderEtags: false });
    await setEtag(page, R2, 'b1'); // R2 se indexa con Etag; después un proxy lo quita
    expect(await run(page)).toEqual({ ...REPORT, indexed: 4 });
    expect(await fileOf(page, R1)).toMatchObject({ fingerprint: null });
    expect(await fileOf(page, P1)).toMatchObject({ fingerprint: null, status: 'ok' });
    await page.evaluate(() => { window.__etags = {}; });
    const before = await calls(page);

    expect(await run(page)).toEqual({ ...REPORT, unchanged: 4 });
    const after = await calls(page);
    expect(after.get).toBe(before.get);
    expect(after.head - before.head).toBe(2); // R1 y R2, por su revisión
    expect(folderGets(page)).toHaveLength(2); // solo los de la primera ejecución
    expect(await fileOf(page, R2)).toMatchObject({ fingerprint: 'etag:b1' }); // no se pisa con null

    await page.evaluate((id) => { window.__revs[id] = 2; }, R1); // otra revisión sí se reindexa
    expect(await run(page)).toEqual({ ...REPORT, indexed: 1, unchanged: 3 });
    expect(await fileOf(page, R1)).toMatchObject({ revision: 2 });
  });

  test('carpeta con subcarpeta, espacios y tildes, ?forcedownload=1 y un .docx: 2 PDF indexados, fileName «<carpeta>/Prácticas/P1.pdf», url sin forcedownload y la búsqueda encuentra su texto', async ({ page }) => {
    await open(page, { ids: [FOLDER] });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 2 });
    expect((await files(page)).map((f) => f.cmid)).toEqual([P1, T1]);
    expect(await fileOf(page, P1)).toEqual({
      cmid: P1,
      courseId: COURSE.id,
      courseName: COURSE.fullname,
      fileName: 'Carpeta de prueba/Prácticas/P1.pdf',
      url: `${FOLDER_BASE}Pr%C3%A1cticas/P1.pdf`,
      revision: null,
      fingerprint: 'etag:carpeta-0',
      indexedAt: expect.any(Number),
      status: 'ok',
      pages: 2,
    });
    // La página de la carpeta una vez y, por PDF, un HEAD y un GET sin forcedownload: ni el .docx, ni el repetido,
    // ni el enlace de otro origen
    expect(page.folderRequests.filter((r) => r.includes('/mod/folder/view.php'))).toEqual([`GET https://moodle.unizar.es/add/mod/folder/view.php?id=${FOLDER}`]);
    expect(page.folderRequests.filter((r) => r.includes('/mod_folder/content/')).sort()).toEqual([
      `GET ${FOLDER_BASE}Pr%C3%A1cticas/P1.pdf`,
      `GET ${FOLDER_BASE}Tema%201.pdf`,
      `HEAD ${FOLDER_BASE}Pr%C3%A1cticas/P1.pdf`,
      `HEAD ${FOLDER_BASE}Tema%201.pdf`,
    ]);
    expect(page.externalRequests).toEqual([]);

    const hits = await search(page, 'laplace');
    expect(hits.map((h) => h.fileName).sort()).toEqual(['Carpeta de prueba/Prácticas/P1.pdf', 'Carpeta de prueba/Tema 1.pdf']);
    expect(hits.find((h) => h.cmid === P1)).toMatchObject({ url: `${FOLDER_BASE}Pr%C3%A1cticas/P1.pdf`, page: 1, courseName: COURSE.fullname });

    // fetchFolderFiles da todos los archivos (también el .docx), en el orden de la página y sin repetidos
    expect(await page.evaluate((id) => Idx.fetchFolderFiles(id), FOLDER)).toEqual([
      { path: 'Tema 1.pdf', url: `${FOLDER_BASE}Tema%201.pdf` },
      { path: 'Prácticas/P1.pdf', url: `${FOLDER_BASE}Pr%C3%A1cticas/P1.pdf` },
      { path: 'Normas de entrega.docx', url: `${FOLDER_BASE}Normas%20de%20entrega.docx` },
    ]);
  });

  test('carpeta: un PDF que desaparece de la página → removed 1', async ({ page }) => {
    await open(page, { ids: [FOLDER] });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 2 });
    // La página ya no enlaza «Tema 1.pdf» (ni en el árbol ni en la descripción)
    const html = FOLDER_HTML.split('\n').filter((line) => !line.includes('Tema%201.pdf')).join('\n');
    await page.route('**/add/mod/folder/view.php?*', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1, removed: 1 });
    expect((await files(page)).map((f) => f.cmid)).toEqual([P1]);
    expect((await search(page, 'laplace')).map((h) => h.cmid)).toEqual([P1]);
    expect(folderGets(page)).toHaveLength(2); // P1 no se vuelve a descargar
  });

  test('carpeta: la página redirige al login → sessionExpired y nada borrado', async ({ page }) => {
    const world = { ids: [R1, FOLDER] };
    await open(page, world);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 3 });
    world.ids = [FOLDER]; // R1 «desaparece», pero una ejecución cortada no borra nada
    await page.evaluate(() => { window.__folderLogin = true; window.__stubStorage['mup:search:lastRun'] = JSON.stringify(1); });
    expect(await run(page)).toEqual({ ...REPORT, sessionExpired: true });
    expect((await files(page)).map((f) => f.cmid)).toEqual([R1, P1, T1]);
    expect(await search(page, 'laplace')).toHaveLength(3);
    expect(await page.evaluate(() => window.__stubStorage['mup:search:lastRun'])).toBe(JSON.stringify(1));
  });

  test("includePast true indexa un recurso de una asignatura pasada; false no envía classification 'past'", async ({ page }) => {
    const current = { id: 900001, fullname: 'Asignatura 1', shortname: 'ASIG_1' };
    const past = { id: 900099, fullname: 'Asignatura pasada', shortname: 'ASIG_P' };
    // `current` sale en las dos listas: no se repite
    const world = { enrolled: { inprogress: [current], past: [current, past] }, courses: { [past.id]: [R1] }, classifications: [], stateCalls: [] };
    await open(page, world);
    expect(await page.evaluate(() => Idx.runIndex({ includePast: false }))).toEqual(REPORT);
    expect(world.classifications).toEqual(['inprogress']);

    expect(await page.evaluate(() => Idx.runIndex({ includePast: true }))).toEqual({ ...REPORT, indexed: 1 });
    expect(world.classifications).toEqual(['inprogress', 'inprogress', 'past']);
    expect(world.stateCalls).toEqual([current.id, current.id, past.id]);
    expect(await files(page)).toEqual([expect.objectContaining({ cmid: R1, courseId: past.id, courseName: 'Asignatura pasada', status: 'ok' })]);
  });

  test('recurso con uservisible false: 0 peticiones y su registro se conserva', async ({ page }) => {
    // R1, indexado antes de restringirse (con un Etag que ya no coincide); R2, restringido sin haberse indexado nunca.
    // Moodle redirige view.php y pluginfile.php de un recurso restringido a la asignatura, y registra la visita.
    await open(page, { ids: [R1, R2], restricted: [R1, R2] });
    const old = { cmid: R1, courseId: COURSE.id, courseName: COURSE.fullname, fileName: `f${R1}.pdf`, url: stored(R1), revision: 1, fingerprint: 'etag:h1', indexedAt: 1, status: 'ok' };
    await page.evaluate((file) => Idx.openStore().then((s) => s.putFile(file, ['Tema 1: la transformación de Laplace'])), old);
    const before = await search(page, 'laplace');
    await page.evaluate((id) => { window.__etags[id] = 'h2'; }, R1);

    expect(await run(page)).toEqual({ ...REPORT, unchanged: 1 });
    expect(await calls(page)).toMatchObject({ head: 0, probe: 0, get: 0, viewIds: [], getUrls: [] });
    expect(await files(page)).toEqual([{ ...old, pages: 1 }]); // el de R1 intacto y nada de R2
    expect(await search(page, 'laplace')).toEqual(before);
    expect(before).toHaveLength(1);
  });

  test('carpeta con uservisible false: 0 peticiones y sus archivos se conservan', async ({ page }) => {
    // FOLDER se indexa y después se restringe; HIDDEN_FOLDER está restringida desde el principio (nunca indexada).
    // Moodle redirige la página y los archivos de una carpeta restringida a la asignatura, y registra la visita.
    const world = { ids: [FOLDER, HIDDEN_FOLDER] };
    await open(page, world);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 2 });
    expect(page.folderRequests.filter((r) => r.includes('/mod/folder/view.php'))).toEqual([`GET https://moodle.unizar.es/add/mod/folder/view.php?id=${FOLDER}`]);
    const kept = await files(page);
    expect(kept.map((f) => f.cmid)).toEqual([P1, T1]); // nada de HIDDEN_FOLDER
    const before = await search(page, 'laplace');

    world.restricted = [FOLDER];
    page.folderRequests.length = 0;
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 2 });
    expect(page.folderRequests).toEqual([]); // ni su página, ni HEAD, ni GET
    expect(await files(page)).toEqual(kept);
    expect(await search(page, 'laplace')).toEqual(before);
    expect(before).toHaveLength(2);
  });

  test('carpeta que se muestra en la página del curso (sin url): no se abre su página', async ({ page }) => {
    await open(page, { ids: [FOLDER, INLINE_FOLDER] });
    expect(await run(page)).toEqual({ ...REPORT, indexed: 2 });
    expect(page.folderRequests.filter((r) => r.includes('/mod/folder/view.php'))).toEqual([`GET https://moodle.unizar.es/add/mod/folder/view.php?id=${FOLDER}`]);
  });

  test('carpeta: si su página falla, esa ejecución no borra nada de la asignatura', async ({ page }) => {
    const world = { ids: [R1, FOLDER] };
    await open(page, world);
    expect(await run(page)).toEqual({ ...REPORT, indexed: 3 });
    world.ids = [FOLDER]; // R1 desaparece...
    await page.route('**/add/mod/folder/view.php?*', (route) => route.fulfill({ status: 500, body: '' }));
    expect(await run(page)).toEqual(REPORT); // ...pero la lista de la asignatura está incompleta
    expect((await files(page)).map((f) => f.cmid)).toEqual([R1, P1, T1]);
    await page.unroute('**/add/mod/folder/view.php?*');
    expect(await run(page)).toEqual({ ...REPORT, unchanged: 2, removed: 1 });
    expect((await files(page)).map((f) => f.cmid)).toEqual([P1, T1]);
  });
});
