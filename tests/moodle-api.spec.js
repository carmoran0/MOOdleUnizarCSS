import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { routeMoodle } from './helpers/moodle.js';

const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';
const state = JSON.parse(JSON.parse(readFileSync('tests/fixtures/moodle/ajax/get_state.json', 'utf8'))[0].data);

// El cliente se empaqueta como IIFE y se inyecta en la página (mismo origen que Moodle).
const { text: bundle } = (await esbuild.build({
  stdin: {
    contents: "export * from './src/moodle/session.js'; export * from './src/moodle/api.js';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'MoodleClient',
  write: false,
  outdir: 'out',
  logLevel: 'silent',
})).outputFiles[0];

async function open(page, opts, url = COURSE) {
  await routeMoodle(page, opts);
  await page.goto(url);
  await page.addScriptTag({ content: bundle });
}

test.describe('cliente de Moodle', () => {
  test('getSession lee wwwroot, sesskey y courseId', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => MoodleClient.getSession())).toEqual({
      wwwroot: 'https://moodle.unizar.es/add',
      sesskey: 'FIXTURESESSKEY',
      courseId: 900006,
    });
  });

  test('getSession cae al enlace de logout sin M.cfg', async ({ page }) => {
    await open(page);
    const session = await page.evaluate(() => {
      document.querySelectorAll('script').forEach((s) => s.remove());
      return MoodleClient.getSession();
    });
    expect(session.sesskey).toBe('FIXTURESESSKEY');
    expect(session.wwwroot).toBe('https://moodle.unizar.es/add');
  });

  test('fetchCourseItems usa get_state (completo)', async ({ page }) => {
    await open(page);
    const { items, complete } = await page.evaluate(() => MoodleClient.fetchCourseItems(900006));
    expect(complete).toBe(true);
    expect(items).toHaveLength(state.cm.length);
    expect(items.filter((i) => i.modname === 'resource')).toHaveLength(25);
    const first = items.find((i) => i.cmid === 11451890);
    expect(first).toEqual({
      cmid: 11451890,
      name: 'Avisos',
      modname: 'forum',
      url: 'https://moodle.unizar.es/add/mod/forum/view.php?id=11451890',
      section: 'General',
      uservisible: true,
    });
    const guide = items.find((i) => i.cmid === 11469150);
    expect(guide.name).toBe('GUIA DOCENTE');
  });

  test('fetchCourseItems: uservisible false en get_state llega al ítem; el resto, true', async ({ page }) => {
    const hidden = { ...state, cm: state.cm.map((c) => (c.id === '11469150' ? { ...c, uservisible: false } : c)) };
    await open(page, { ajax: { core_courseformat_get_state: [{ error: false, data: JSON.stringify(hidden) }] } });
    const { items } = await page.evaluate(() => MoodleClient.fetchCourseItems(900006));
    expect(items.find((i) => i.cmid === 11469150).uservisible).toBe(false);
    expect(items.filter((i) => i.uservisible === true)).toHaveLength(state.cm.length - 1);
  });

  test('fetchCourseItems con htmlFallback false: si get_state falla, rechaza sin pedir course/view.php', async ({ page }) => {
    await open(page, { ajax: { core_courseformat_get_state: [{ error: true, exception: { errorcode: 'generalexceptionmessage', message: 'boom' } }] } });
    const views = [];
    page.on('request', (r) => { if (r.url().includes('/course/view.php')) views.push(r.url()); });
    const result = await page.evaluate(() => MoodleClient.fetchCourseItems(900006, { htmlFallback: false }).then(() => 'ok', (e) => `${e.name}:${e.message}`));
    expect(result).toBe('Error:core_courseformat_get_state: generalexceptionmessage');
    expect(views).toEqual([]);
  });

  test('fetchCourseItems sin opciones: si get_state falla, rechaza sin pedir course/view.php', async ({ page }) => {
    await open(page, { ajax: { core_courseformat_get_state: [{ error: true, exception: { errorcode: 'generalexceptionmessage', message: 'boom' } }] } });
    const views = [];
    page.on('request', (r) => { if (r.url().includes('/course/view.php')) views.push(r.url()); });
    const result = await page.evaluate(() => MoodleClient.fetchCourseItems(900006).then(() => 'ok', (e) => `${e.name}:${e.message}`));
    expect(result).toBe('Error:core_courseformat_get_state: generalexceptionmessage');
    expect(views).toEqual([]);
  });

  test('fetchCourseItems con htmlFallback false: la sesión caducada sigue siendo MoodleSessionError', async ({ page }) => {
    await open(page, { ajax: { core_courseformat_get_state: [{ error: true, exception: { errorcode: 'invalidsesskey' } }] } });
    const result = await page.evaluate(() => MoodleClient.fetchCourseItems(900006, { htmlFallback: false }).then(() => 'ok', (e) => e instanceof MoodleClient.MoodleSessionError));
    expect(result).toBe(true);
  });

  test('con htmlFallback true y get_state en error cae al HTML (incompleto, subconjunto)', async ({ page }) => {
    const apiIds = state.cm.map((c) => Number(c.id));
    await open(page, { ajax: { core_courseformat_get_state: [{ error: true, exception: { errorcode: 'generalexceptionmessage', message: 'boom' } }] } });
    const { items, complete } = await page.evaluate(() => MoodleClient.fetchCourseItems(900006, { htmlFallback: true }));
    expect(complete).toBe(false);
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) expect(apiIds).toContain(it.cmid);
    for (const it of items) expect(it.uservisible).toBe(true);
    const guide = items.find((i) => i.cmid === 11469150);
    expect(guide.name).toBe('GUIA DOCENTE'); // sin el .accesshide ("Archivo")
    expect(guide.modname).toBe('resource');
    expect(guide.url).toContain('/mod/resource/view.php?id=11469150');
  });

  test('error de sesión lanza MoodleSessionError (sin fallback)', async ({ page }) => {
    const login = JSON.parse(readFileSync('tests/fixtures/moodle/ajax/ajax-login-error.json', 'utf8'));
    await open(page, { ajax: { core_courseformat_get_state: login } });
    const name = await page.evaluate(() => MoodleClient.fetchCourseItems(900006).then(() => 'ok', (e) => e.name + ':' + (e instanceof MoodleClient.MoodleSessionError)));
    expect(name).toBe('MoodleSessionError:true');
  });

  test('respuesta HTML en vez de JSON lanza MoodleSessionError', async ({ page }) => {
    await open(page, { files: { 'lib/ajax/service.php': { headers: { 'content-type': 'text/html' }, body: '<html>login</html>' } } });
    const name = await page.evaluate(() => MoodleClient.ajax('core_x', {}).then(() => 'ok', (e) => e.name));
    expect(name).toBe('MoodleSessionError');
  });

  test('HTTP 500 con HTML no es error de sesión y, con htmlFallback true, permite el fallback', async ({ page }) => {
    await open(page, { files: { 'lib/ajax/service.php': { status: 500, headers: { 'content-type': 'text/html' }, body: '<html>bad gateway</html>' } } });
    const name = await page.evaluate(() => MoodleClient.ajax('core_x', {}).then(() => 'ok', (e) => e.name));
    expect(name).toBe('Error');
    const { items, complete } = await page.evaluate(() => MoodleClient.fetchCourseItems(900006, { htmlFallback: true }));
    expect(complete).toBe(false);
    expect(items.length).toBeGreaterThan(0);
  });

  test('ajax envía sesskey, info y cuerpo', async ({ page }) => {
    let seen;
    await open(page, { ajax: { core_x: (args, ctx) => { seen = { args, sesskey: ctx.sesskey }; return [{ error: false, data: { ok: 1 } }]; } } });
    expect(await page.evaluate(() => MoodleClient.ajax('core_x', { a: 1 }))).toEqual({ ok: 1 });
    expect(seen).toEqual({ args: { a: 1 }, sesskey: 'FIXTURESESSKEY' });
  });

  // Playwright no enruta el destino de una redireccion servida con route.fulfill (iria a la red real),
  // asi que la redireccion se simula en la pagina: HEAD a view.php devuelve una Response con la url final.
  test('resolveResourceRevision lee revision y archivo de la url final (pluginfile)', async ({ page }) => {
    await open(page);
    const { r, cache } = await page.evaluate(async () => {
      const realFetch = window.fetch;
      let cache;
      window.fetch = async (input, init) => {
        if (init?.method !== 'HEAD' || !String(input).includes('/mod/resource/view.php?id=5&redirect=1')) return realFetch(input, init);
        cache = init.cache;
        const res = new Response(null, { status: 200, headers: { 'content-type': 'application/pdf', 'content-length': '1234' } });
        Object.defineProperty(res, 'url', { value: 'https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/7/Tema%201.pdf' });
        return res;
      };
      return { r: await MoodleClient.resolveResourceRevision(5), cache };
    });
    expect(r).toEqual({
      url: 'https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/7/Tema%201.pdf',
      fileName: 'Tema 1.pdf',
      revision: 7,
      size: 1234,
      mime: 'application/pdf',
      fingerprint: null, // ni Etag ni Last-Modified
    });
    expect(cache).toBe('no-store');
  });

  test('resolveResourceRevision devuelve el fingerprint de las cabeceras de la respuesta final', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
      window.fetch = async () => {
        const res = new Response(null, { status: 200, headers: { 'content-type': 'application/pdf', 'content-length': '10', etag: '"c0ffee"' } });
        Object.defineProperty(res, 'url', { value: 'https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/7/T.pdf' });
        return res;
      };
      return MoodleClient.resolveResourceRevision(5);
    });
    expect(r.fingerprint).toBe('etag:c0ffee');
  });

  test('fileFingerprint: Etag (sin comillas ni W/), si no Last-Modified + tamaño, si no null', async ({ page }) => {
    await open(page);
    const out = await page.evaluate(() => {
      const fp = (h) => MoodleClient.fileFingerprint(new Headers(h));
      const lm = 'Wed, 09 Dec 2026 10:00:00 GMT';
      return [
        fp({ etag: 'W/"abc"' }),
        fp({ etag: '"h1"', 'content-length': '10', 'last-modified': lm }),
        fp({ 'last-modified': lm, 'content-length': '10' }),
        fp({ 'last-modified': lm }),
        fp({ 'content-length': '10' }),
        fp({}),
      ];
    });
    expect(out).toEqual(['etag:abc', 'etag:h1', 'lm:Wed, 09 Dec 2026 10:00:00 GMT|10', null, null, null]);
  });

  test('probeFile: HEAD sin caché al pluginfile, con tamaño, tipo y fingerprint', async ({ page }) => {
    await open(page, {
      files: {
        'pluginfile.php/9/mod_resource/content/7/T.pdf': {
          status: 200,
          headers: { etag: '"h1"', 'content-length': '5', 'content-type': 'application/pdf' },
          body: '%PDF-',
        },
      },
    });
    const requests = [];
    page.on('request', (r) => { if (r.url().includes('/pluginfile.php/')) requests.push(r.method()); });
    const { r, init } = await page.evaluate(async () => {
      const realFetch = window.fetch;
      let init;
      window.fetch = (input, opts) => { init = { method: opts?.method, cache: opts?.cache }; return realFetch(input, opts); };
      return { r: await MoodleClient.probeFile('https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/7/T.pdf'), init };
    });
    expect(r).toEqual({ ok: true, size: 5, mime: 'application/pdf', fingerprint: 'etag:h1' });
    expect(init).toEqual({ method: 'HEAD', cache: 'no-store' });
    expect(requests).toEqual(['HEAD']);
  });

  test('probeFile: 404 -> { ok: false, status: 404 }', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => MoodleClient.probeFile('https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/7/no.pdf')))
      .toEqual({ ok: false, status: 404 });
  });

  test('probeFile: otro origen rechaza sin hacer la petición', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(() => MoodleClient.probeFile('https://evil.example/x.pdf').then(() => 'ok', (e) => `${e.name}:${e instanceof MoodleClient.MoodleSessionError}`));
    expect(result).toBe('Error:false');
    expect(page.externalRequests).toEqual([]);
  });

  test('probeFile: acabar en el login o un fetch rechazado es sesión caducada', async ({ page }) => {
    await open(page);
    const results = await page.evaluate(async () => {
      const out = [];
      for (const mode of ['login', 'cors']) {
        window.fetch = async () => {
          if (mode === 'cors') throw new TypeError('Failed to fetch');
          const res = new Response('<html>login</html>', { status: 200, headers: { 'content-type': 'text/html' } });
          Object.defineProperty(res, 'url', { value: 'https://moodle.unizar.es/add/login/index.php' });
          return res;
        };
        out.push(await MoodleClient.probeFile('https://moodle.unizar.es/add/pluginfile.php/9/mod_folder/content/0/T.pdf')
          .then(() => 'ok', (e) => e instanceof MoodleClient.MoodleSessionError));
      }
      return out;
    });
    expect(results).toEqual([true, true]);
  });

  test('resolveResourceRevision devuelve null si no es pluginfile', async ({ page }) => {
    await open(page, { pages: { 'mod/resource/view.php': 'course-view.html' } });
    expect(await page.evaluate(() => MoodleClient.resolveResourceRevision(5))).toBeNull();
  });

  // Sesión caducada en Unizar: view.php -> /add/login/index.php -> SSO (sir.unizar.es, otro host).
  const resolveWith = (page, mode) => page.evaluate(async (mode) => {
    window.fetch = async () => {
      if (mode === 'cors') throw new TypeError('Failed to fetch');
      const res = new Response(mode === '500' ? 'boom' : '<html>login</html>', { status: mode === '500' ? 500 : 200, headers: { 'content-type': 'text/html' } });
      const url = { login: 'https://moodle.unizar.es/add/login/index.php', foreign: 'https://sir.unizar.es/login/x', '500': 'https://moodle.unizar.es/add/mod/resource/view.php?id=5&redirect=1' }[mode];
      Object.defineProperty(res, 'url', { value: url });
      return res;
    };
    return MoodleClient.resolveResourceRevision(5).then((r) => r, (e) => `${e.name}:${e instanceof MoodleClient.MoodleSessionError}`);
  }, mode);

  test('resolveResourceRevision: acabar en el login de Moodle es sesión caducada', async ({ page }) => {
    await open(page);
    expect(await resolveWith(page, 'login')).toBe('MoodleSessionError:true');
  });

  test('resolveResourceRevision: fetch rechazado (redirección al SSO cortada por CORS) es sesión caducada', async ({ page }) => {
    await open(page);
    expect(await resolveWith(page, 'cors')).toBe('MoodleSessionError:true');
  });

  test('resolveResourceRevision: HTTP 500 lanza un Error (transitorio, no de sesión)', async ({ page }) => {
    await open(page);
    expect(await resolveWith(page, '500')).toBe('Error:false');
  });

  test('resolveResourceRevision: un /login/ de otro origen (no es un archivo) devuelve null', async ({ page }) => {
    await open(page);
    expect(await resolveWith(page, 'foreign')).toBeNull();
  });

  test('con un wwwroot de otro origen no se envía nada (ni el sesskey)', async ({ page }) => {
    await open(page);
    const sent = [];
    page.on('request', (r) => { if (!r.url().startsWith('https://moodle.unizar.es/add/course/view.php?id=900006')) sent.push(r.url()); });
    const errors = await page.evaluate(async () => {
      for (const s of document.querySelectorAll('script:not([src])')) {
        s.textContent = s.textContent.replace(/"wwwroot":"[^"]+"/, '"wwwroot":"https:\/\/evil.example\/add"');
      }
      const name = (p) => p.then(() => 'ok', (e) => `${e.name}:${e instanceof MoodleClient.MoodleSessionError}`);
      return [await name(MoodleClient.ajax('core_x', {})), await name(MoodleClient.fetchCourseItems(900006)), await name(MoodleClient.resolveResourceRevision(5))];
    });
    expect(errors).toEqual(['Error:false', 'Error:false', 'Error:false']);
    expect(sent).toEqual([]);
    expect(page.externalRequests).toEqual([]);
  });

  test('fetchInProgressCourses', async ({ page }) => {
    await open(page);
    const courses = await page.evaluate(() => MoodleClient.fetchInProgressCourses());
    expect(courses).toHaveLength(10);
    expect(courses[0]).toEqual({ id: 900001, fullname: 'Asignatura 1', shortname: 'ASIG_1' });
  });

  test('fetchCourses envía la clasificación pedida (inprogress, past)', async ({ page }) => {
    const enrolled = JSON.parse(readFileSync('tests/fixtures/moodle/ajax/enrolled_courses.json', 'utf8'));
    const seen = [];
    await open(page, { ajax: { core_course_get_enrolled_courses_by_timeline_classification: (args) => { seen.push(args.classification); return enrolled; } } });
    const past = await page.evaluate(() => MoodleClient.fetchCourses('past'));
    await page.evaluate(() => MoodleClient.fetchInProgressCourses());
    expect(seen).toEqual(['past', 'inprogress']);
    expect(past[0]).toEqual({ id: 900001, fullname: 'Asignatura 1', shortname: 'ASIG_1' });
  });

  test('isQuizPage', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => MoodleClient.isQuizPage({ pathname: '/add/mod/quiz/view.php' }))).toBe(true);
    expect(await page.evaluate(() => MoodleClient.isQuizPage({ pathname: '/add/course/view.php' }))).toBe(false);
  });
});
