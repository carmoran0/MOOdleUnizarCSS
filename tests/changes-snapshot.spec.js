import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { routeMoodle } from './helpers/moodle.js';

const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';
const state = JSON.parse(JSON.parse(readFileSync('tests/fixtures/moodle/ajax/get_state.json', 'utf8'))[0].data);
const LOGIN_ERROR = JSON.parse(readFileSync('tests/fixtures/moodle/ajax/ajax-login-error.json', 'utf8'));
const resources = state.cm.filter((c) => c.module === 'resource').map((c) => Number(c.id));
const [R1, R2] = resources;
const FORUM = 11451890;
const ASSIGN = 11452030;
const MIN = 60 * 1000;
const T0 = 1_000_000_000_000;

const { text: bundle } = (await esbuild.build({
  stdin: {
    contents: "export * from './src/changes/snapshot.js'; export * from './src/moodle/api.js';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'Snap',
  write: false,
  outdir: 'out',
  logLevel: 'silent',
  alias: { '#platform': './tests/helpers/platform-stub.js' },
})).outputFiles[0];

// `world` (lado Node) controla get_state (`extra`, `rename`, `restricted`, `hide`, `fail`) y get_updates_since
// (`updates`: cmid -> { nombre: itemids }; `updatesSession`: error de sesión). `world.since` guarda el `since` de
// cada llamada a get_updates_since. En la página, window.__date pone la cabecera Date de get_state y __calls cuenta
// peticiones: service, head, y las que dejan rastro (view = mod/*/view.php, course = course/view.php, file = pluginfile.php).
async function open(page, world) {
  world.since = [];
  await routeMoodle(page, {
    ajax: {
      core_courseformat_get_state: () => {
        if (world.fail) return [{ error: false, data: 'not-json' }];
        const cm = [...state.cm, ...(world.extra || [])]
          .map((c) => (world.rename?.[c.id] ? { ...c, name: world.rename[c.id] } : c))
          .map((c) => (world.restricted?.includes(Number(c.id)) ? { ...c, uservisible: false } : c));
        const filtered = world.hide ? cm.filter((c) => !world.hide.includes(Number(c.id))) : cm;
        return [{ error: false, data: JSON.stringify({ ...state, cm: filtered }) }];
      },
      core_course_get_updates_since: (args) => {
        world.since.push(args.since);
        if (world.updatesSession) return LOGIN_ERROR;
        const instances = Object.entries(world.updates || {}).map(([id, u]) => ({
          contextlevel: 'module', id: Number(id), updates: Object.entries(u).map(([name, itemids]) => ({ name, itemids })),
        }));
        return [{ error: false, data: { instances, warnings: [] } }];
      },
    },
  });
  await page.goto(COURSE);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => {
    window.__date = null;
    window.__calls = { service: 0, head: 0, view: 0, course: 0, file: 0 };
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
      const url = String(input);
      const c = window.__calls;
      if (url.includes('/lib/ajax/service.php')) c.service++;
      if (init?.method === 'HEAD') c.head++;
      if (/\/mod\/[a-z]+\/view\.php/.test(url)) c.view++;
      if (url.includes('/course/view.php')) c.course++;
      if (url.includes('/pluginfile.php')) c.file++;
      const res = await realFetch(input, init);
      if (!window.__date || !url.includes('info=core_courseformat_get_state')) return res;
      const headers = new Headers(res.headers);
      headers.set('date', window.__date);
      return new Response(await res.text(), { status: res.status, headers });
    };
  });
}

const check = (page, now) => page.evaluate((n) => Snap.checkCourse(900006, n), now);
const stored = (page) => page.evaluate(() => window.__stubStorage['mup:changes:900006'] ?? null);
const calls = (page) => page.evaluate(() => ({ ...window.__calls }));
const count = (page, changes) => page.evaluate((c) => Snap.countChanges(c), changes);
const ids = (list) => list.map((x) => (x.item ?? x).cmid);
const NEW_CM = { id: 99990001, name: 'Nuevo', module: 'resource', url: 'https://moodle.unizar.es/add/mod/resource/view.php?id=99990001', sectionid: state.cm[0].sectionid, sectionnumber: 0 };

// Sin rastro en ninguna comprobación: ni HEAD, ni mod/*/view.php, ni course/view.php, ni pluginfile.php
test.afterEach(async ({ page }) => {
  const c = await page.evaluate(() => window.__calls ?? null).catch(() => null);
  if (c) expect({ head: c.head, view: c.view, course: c.course, file: c.file }).toEqual({ head: 0, view: 0, course: 0, file: 0 });
});

test.describe('instantáneas y diff', () => {
  test('diffSnapshots: añadido, eliminado y renombrado; las listas de updates quedan vacías', async ({ page }) => {
    await open(page, {});
    const it = (name) => ({ name, modname: 'resource', url: null, section: 'S' });
    const base = { takenAt: 1, items: { 1: it('a'), 2: it('b'), 3: it('c') } };
    const cur = { takenAt: 2, items: { 1: it('a'), 3: it('c2'), 6: it('f') } };
    const ch = await page.evaluate(([b, c]) => Snap.diffSnapshots(b, c), [base, cur]);
    expect(ids(ch.added)).toEqual([6]);
    expect(ids(ch.removed)).toEqual([2]);
    expect(ch.renamed).toEqual([{ item: { cmid: 3, ...it('c2') }, oldName: 'c' }]);
    expect([ch.updated, ch.graded, ch.forums]).toEqual([[], [], []]);
    expect(await count(page, ch)).toBe(3);
  });

  test('primera visita: sin cambios, línea base guardada y sin llamar a get_updates_since', async ({ page }) => {
    const world = {};
    await open(page, world);
    const r = await check(page, T0);
    expect(r.firstVisit).toBe(true);
    expect(await count(page, r.changes)).toBe(0);
    expect(Object.keys(JSON.parse(await stored(page)).baseline.items)).toHaveLength(state.cm.length);
    expect(world.since).toEqual([]);
  });

  test('segunda visita: since = línea base en segundos; detecta añadido y renombrado; markSeen mueve since', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    world.rename = { [R1]: 'Renombrado' };
    const r = await check(page, T0 + 11 * MIN);
    expect(world.since).toEqual([Math.floor(T0 / 1000)]);
    expect(r.firstVisit).toBe(false);
    expect(ids(r.changes.added)).toEqual([99990001]);
    expect(ids(r.changes.renamed)).toEqual([R1]);

    await page.evaluate(() => Snap.markSeen(900006));
    const after = await check(page, T0 + 22 * MIN);
    expect(world.since.at(-1)).toBe(Math.floor((T0 + 11 * MIN) / 1000));
    expect(await count(page, after.changes)).toBe(0);
  });

  test('detecta eliminados', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.hide = [R1];
    expect(ids((await check(page, T0 + 11 * MIN)).changes.removed)).toEqual([R1]);
  });

  test('restringido que pasa a disponible cuenta como añadido', async ({ page }) => {
    const world = { restricted: [R1] };
    await open(page, world);
    await check(page, T0);
    world.restricted = [];
    expect(ids((await check(page, T0 + 11 * MIN)).changes.added)).toEqual([R1]);
  });

  test('a los 5 min no hay red y devuelve el mismo resultado', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    const first = await check(page, T0 + 11 * MIN);
    const before = await calls(page);
    const again = await check(page, T0 + 16 * MIN);
    expect(again).toEqual(first);
    expect((await calls(page)).service).toBe(before.service);
  });
});

test.describe('get_updates_since', () => {
  test('contentfiles → updated, gradeitems → graded, discussions → forums con count; introfiles no cuenta', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.updates = { [R1]: { contentfiles: [7] }, [R2]: { introfiles: [8] }, [ASSIGN]: { gradeitems: [3], grades: [4] }, [FORUM]: { discussions: [1, 2] } };
    const { changes } = await check(page, T0 + 11 * MIN);
    expect(ids(changes.updated)).toEqual([R1]);
    expect(ids(changes.graded)).toEqual([ASSIGN]);
    expect(changes.forums.map((f) => [f.item.cmid, f.count])).toEqual([[FORUM, 2]]);
    expect(changes.forums[0].item.name).toBe('Avisos');
    expect(await count(page, changes)).toBe(3);
  });

  test('tarea: solo tu entrega (submissions + gradeitems) no cuenta como nota; con grades, sí; gradeitems solo, sí', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.updates = { [ASSIGN]: { gradeitems: [3], submissions: [5] } };
    expect((await check(page, T0 + 11 * MIN)).changes.graded).toEqual([]);
    world.updates = { [ASSIGN]: { gradeitems: [3], submissions: [5], grades: [4] } };
    expect(ids((await check(page, T0 + 22 * MIN)).changes.graded)).toEqual([ASSIGN]);
    world.updates = { [ASSIGN]: { gradeitems: [3] } };
    expect(ids((await check(page, T0 + 33 * MIN)).changes.graded)).toEqual([ASSIGN]);
  });

  test('ítem nuevo con contentfiles y gradeitems solo sale en added', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    world.updates = { [NEW_CM.id]: { contentfiles: [1], gradeitems: [2] } };
    const { changes } = await check(page, T0 + 11 * MIN);
    expect(ids(changes.added)).toEqual([NEW_CM.id]);
    expect([changes.updated, changes.graded]).toEqual([[], []]);
  });

  test('cmid de updates ausente de la instantánea se ignora', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.updates = { 123456: { contentfiles: [1], gradeitems: [2], discussions: [3] } };
    expect(await count(page, (await check(page, T0 + 11 * MIN)).changes)).toBe(0);
  });

  test('takenAt = hora de Moodle (cabecera Date); sin cabecera, now', async ({ page }) => {
    const world = {};
    await open(page, world);
    await page.evaluate((t) => { window.__date = new Date(t).toUTCString(); }, T0 - 60 * MIN);
    await check(page, T0);
    expect(JSON.parse(await stored(page)).baseline.takenAt).toBe(T0 - 60 * MIN);
    await check(page, T0 + 11 * MIN);
    expect(world.since).toEqual([Math.floor((T0 - 60 * MIN) / 1000)]);
    await page.evaluate(() => { window.__date = null; });
    await check(page, T0 + 22 * MIN);
    expect(JSON.parse(await stored(page)).current.takenAt).toBe(T0 + 22 * MIN);
  });

  test('sesión caducada en get_updates_since → MoodleSessionError y storage igual', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    const before = await stored(page);
    world.updatesSession = true;
    const name = await page.evaluate((now) => Snap.checkCourse(900006, now).then(() => 'ok', (e) => e.name), T0 + 11 * MIN);
    expect(name).toBe('MoodleSessionError');
    expect(await stored(page)).toBe(before);
  });
});

test.describe('errores y datos guardados por versiones anteriores', () => {
  test('MoodleSessionError en get_state se propaga y el storage no cambia', async ({ page }) => {
    await open(page, {});
    await check(page, T0);
    const before = await stored(page);
    await page.evaluate(() => {
      const f = window.fetch;
      window.fetch = (u, i) => (String(u).includes('service.php') ? Promise.resolve(new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } })) : f(u, i));
    });
    const name = await page.evaluate((now) => Snap.checkCourse(900006, now).then(() => 'ok', (e) => e.name), T0 + 11 * MIN);
    expect(name).toBe('MoodleSessionError');
    expect(await stored(page)).toBe(before);
  });

  test('get_state en 500 → rechaza y storage igual', async ({ page }) => {
    await open(page, {});
    await check(page, T0);
    const before = await stored(page);
    await page.evaluate(() => {
      const f = window.fetch;
      window.fetch = (u, i) => (String(u).includes('service.php')
        ? Promise.resolve(new Response('<html>Error</html>', { status: 500, headers: { 'content-type': 'text/html' } }))
        : f(u, i));
    });
    const result = await page.evaluate((now) => Snap.checkCourse(900006, now).then(() => 'ok', (e) => `${e.name}: ${e.message}`), T0 + 11 * MIN);
    expect(result).toBe('Error: core_courseformat_get_state: HTTP 500');
    expect(await stored(page)).toBe(before);
  });

  test('ítem añadido sigue reportado si get_state falla en una comprobación', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    await check(page, T0 + 11 * MIN);
    world.fail = true;
    const failed = await page.evaluate((now) => Snap.checkCourse(900006, now).then(() => 'ok', (e) => e.name), T0 + 22 * MIN);
    expect(failed).toBe('SyntaxError');
    world.fail = false;
    expect(ids((await check(page, T0 + 33 * MIN)).changes.added)).toEqual([99990001]);
  });

  test('registro de la 2.1.0 con baseline null: la siguiente comprobación crea la línea base sin falsos añadidos', async ({ page }) => {
    await open(page, {});
    await page.evaluate((t) => {
      window.__stubStorage['mup:changes:900006'] = JSON.stringify({ baseline: null, lastCheckedAt: t, lastResult: { added: [], removed: [], renamed: [], updated: [] } });
    }, T0);
    const full = await check(page, T0 + 11 * MIN);
    expect(full.firstVisit).toBe(true);
    expect(await count(page, full.changes)).toBe(0);
  });

  test('lastResult de la 2.1.x dentro del throttle → graded y forums vacíos', async ({ page }) => {
    await open(page, {});
    await check(page, T0);
    await page.evaluate(() => {
      const s = JSON.parse(window.__stubStorage['mup:changes:900006']);
      s.lastResult = { added: [], removed: [], renamed: [], updated: [] };
      window.__stubStorage['mup:changes:900006'] = JSON.stringify(s);
    });
    const { changes } = await check(page, T0 + 2 * MIN);
    expect(changes.graded).toEqual([]);
    expect(changes.forums).toEqual([]);
  });

  test('instantánea de la 2.1.x con fileUrl, fingerprint y lastRevisionCheckAt: funciona y no abre nada', async ({ page }) => {
    const world = {};
    await open(page, world);
    await page.evaluate(([t, r1, cms]) => {
      const items = {};
      for (const c of cms) items[c.id] = { name: c.name, modname: c.module, url: c.url, section: 'S' };
      items[r1] = { ...items[r1], revision: 1, fileUrl: `https://moodle.unizar.es/add/pluginfile.php/${r1}/mod_resource/content/1/f.pdf`, fingerprint: 'etag:h1' };
      const snap = { takenAt: t, items };
      window.__stubStorage['mup:changes:900006'] = JSON.stringify({ baseline: snap, current: snap, lastCheckedAt: t, lastRevisionCheckAt: t, lastResult: { added: [], removed: [], renamed: [], updated: [] } });
    }, [T0, R1, state.cm]);
    world.updates = { [R1]: { contentfiles: [9] } };
    const { changes } = await check(page, T0 + 11 * MIN);
    expect(ids(changes.updated)).toEqual([R1]);
  });
});
