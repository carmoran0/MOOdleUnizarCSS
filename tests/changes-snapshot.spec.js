import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { routeMoodle } from './helpers/moodle.js';

const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';
const state = JSON.parse(JSON.parse(readFileSync('tests/fixtures/moodle/ajax/get_state.json', 'utf8'))[0].data);
const resources = state.cm.filter((c) => c.module === 'resource').map((c) => Number(c.id));
const [R1, R2] = resources;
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

// `world` (lado Node) controla lo que devuelve get_state; las revisiones se controlan en la pagina
// (window.__revs: cmid -> numero | null | 'err' (HTTP 500); por defecto 1). Playwright no enruta el destino de
// redirecciones, asi que el HEAD de recursos se simula con un wrapper de fetch (como en moodle-api.spec).
async function open(page, world) {
  await routeMoodle(page, {
    ajax: {
      core_courseformat_get_state: () => {
        if (world.fail) return [{ error: false, data: 'not-json' }];
        const cm = [...state.cm, ...(world.extra || [])].map((c) => (world.rename?.[c.id] ? { ...c, name: world.rename[c.id] } : c));
        const filtered = world.hide ? cm.filter((c) => !world.hide.includes(Number(c.id))) : cm;
        return [{ error: false, data: JSON.stringify({ ...state, cm: filtered }) }];
      },
    },
  });
  await page.goto(COURSE);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => {
    window.__revs = {};
    window.__calls = { service: 0, head: 0, active: 0, maxActive: 0 };
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('/lib/ajax/service.php')) window.__calls.service++;
      const m = init?.method === 'HEAD' && url.match(/mod\/resource\/view\.php\?id=(\d+)&redirect=1/);
      if (!m) return realFetch(input, init);
      const c = window.__calls;
      c.head++; c.active++; c.maxActive = Math.max(c.maxActive, c.active);
      await new Promise((r) => setTimeout(r, 5));
      c.active--;
      const rev = window.__revs[m[1]] ?? 1;
      if (rev === 'err') return new Response(null, { status: 500 });
      const res = new Response(null, { status: 200 });
      Object.defineProperty(res, 'url', { value: rev === null ? 'https://moodle.unizar.es/add/x.html' : `https://moodle.unizar.es/add/pluginfile.php/9/mod_resource/content/${rev}/f${m[1]}.pdf` });
      return res;
    };
  });
}

const check = (page, now) => page.evaluate((n) => Snap.checkCourse(900006, n), now);
const stored = (page) => page.evaluate(() => window.__stubStorage['mup:changes:900006'] ?? null);
const calls = (page) => page.evaluate(() => ({ ...window.__calls }));
const NEW_CM = { id: 99990001, name: 'Nuevo', module: 'resource', url: 'https://moodle.unizar.es/add/mod/resource/view.php?id=99990001', sectionid: state.cm[0].sectionid, sectionnumber: 0 };

test.describe('instantaneas y diff', () => {
  test('diffSnapshots: anadido, eliminado, renombrado, actualizado', async ({ page }) => {
    await open(page, {});
    const it = (name, revision) => ({ name, modname: 'resource', url: null, section: 'S', ...(revision != null ? { revision } : {}) });
    const base = { takenAt: 1, items: { 1: it('a', 1), 2: it('b', 1), 3: it('c', 1), 4: it('d', 1), 5: it('e') } };
    const cur = { takenAt: 2, items: { 1: it('a', 1), 3: it('c2', 1), 4: it('d', 2), 5: it('e', 3), 6: it('f', 1), 7: it('g2', 4) } };
    const ch = await page.evaluate(([b, c]) => Snap.diffSnapshots(b, c), [base, cur]);
    expect(ch.added.map((i) => i.cmid)).toEqual([6, 7]);
    expect(ch.removed.map((i) => i.cmid)).toEqual([2]);
    expect(ch.renamed).toEqual([{ item: { cmid: 3, ...it('c2', 1) }, oldName: 'c' }]);
    expect(ch.updated).toEqual([{ item: { cmid: 4, ...it('d', 2) }, oldRevision: 1 }]); // 5: sin revision previa -> no cuenta
    const both = await page.evaluate(([b, c]) => Snap.diffSnapshots(b, c), [{ takenAt: 1, items: { 1: it('a', 1) } }, { takenAt: 2, items: { 1: it('a2', 2) } }]);
    expect(both.renamed).toHaveLength(1);
    expect(both.updated).toHaveLength(1);
    expect(await page.evaluate((c) => Snap.countChanges(c), ch)).toBe(5);
  });

  test('primera visita: sin cambios y linea base guardada (con revisiones, maximo 4 en paralelo)', async ({ page }) => {
    await open(page, {});
    const r = await check(page, T0);
    expect(r.firstVisit).toBe(true);
    expect(await page.evaluate((c) => Snap.countChanges(c), r.changes)).toBe(0);
    const s = await stored(page);
    expect(JSON.parse(s).baseline.items[R1].revision).toBe(1);
    expect(Object.keys(JSON.parse(s).baseline.items)).toHaveLength(state.cm.length);
    const c = await calls(page);
    expect(c.head).toBe(resources.length);
    expect(c.maxActive).toBeLessThanOrEqual(4);
    expect(c.maxActive).toBeGreaterThan(1);
  });

  test('segunda visita tras 11 min: detecta anadido, renombrado y actualizado; markSeen lo limpia', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    world.rename = { [R1]: 'Renombrado' };
    await page.evaluate((id) => { window.__revs[id] = 5; }, R2);
    const r = await check(page, T0 + 11 * MIN);
    expect(r.firstVisit).toBe(false);
    expect(r.changes.added.map((i) => i.cmid)).toEqual([99990001]);
    expect(r.changes.renamed.map((x) => [x.item.cmid, x.oldName === 'Renombrado'])).toEqual([[R1, false]]);
    expect(r.changes.updated.map((x) => [x.item.cmid, x.oldRevision, x.item.revision])).toEqual([[R2, 1, 5]]);
    expect(r.changes.removed).toEqual([]);

    await page.evaluate(() => Snap.markSeen(900006));
    const after = await check(page, T0 + 22 * MIN);
    expect(await page.evaluate((c) => Snap.countChanges(c), after.changes)).toBe(0);
  });

  test('detecta eliminados cuando la lista es completa', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.hide = [R1];
    const r = await check(page, T0 + 11 * MIN);
    expect(r.changes.removed.map((i) => i.cmid)).toEqual([R1]);
  });

  test('a los 5 min no hay red y devuelve el mismo resultado', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    const first = await check(page, T0 + 11 * MIN);
    const before = await calls(page);
    const again = await check(page, T0 + 16 * MIN);
    const after = await calls(page);
    expect(again).toEqual(first);
    expect(after.service).toBe(before.service);
    expect(after.head).toBe(before.head);
  });

  test('MoodleSessionError se propaga y el storage no cambia', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    const before = await stored(page);
    await page.evaluate(() => {
      const f = window.fetch;
      window.fetch = (u, i) => (String(u).includes('service.php') ? Promise.resolve(new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } })) : f(u, i));
    });
    const name = await page.evaluate(() => Snap.checkCourse(900006, 1_000_000_000_000 + 11 * 60000).then(() => 'ok', (e) => e.name));
    expect(name).toBe('MoodleSessionError');
    expect(await stored(page)).toBe(before);
  });

  // Sesión caducada de verdad: view.php redirige a /add/login/index.php, y de ahí al SSO de otro host
  // (CORS corta esa redirección y fetch lanza TypeError).
  for (const [label, mode] of [['el HEAD acaba en el login', 'login'], ['la redireccion al SSO falla (TypeError)', 'cors']]) {
    test(`error de sesion al resolver una revision (${label}) deja el storage intacto`, async ({ page }) => {
      await open(page, {});
      await check(page, T0);
      const before = await stored(page);
      await page.evaluate((mode) => {
        const f = window.fetch;
        const login = () => {
          const r = new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } });
          Object.defineProperty(r, 'url', { value: 'https://moodle.unizar.es/add/login/index.php' });
          return r;
        };
        window.fetch = async (u, i) => {
          if (i?.method !== 'HEAD') return f(u, i);
          if (mode === 'cors') throw new TypeError('Failed to fetch');
          return login();
        };
      }, mode);
      const name = await page.evaluate(() => Snap.checkCourse(900006, 1_000_000_000_000 + 11 * 60000).then(() => 'ok', (e) => e.name));
      expect(name).toBe('MoodleSessionError');
      expect(await stored(page)).toBe(before);
    });
  }

  test('revision no resoluble (null o error) conserva la anterior y no cuenta como actualizada', async ({ page }) => {
    await open(page, {});
    await check(page, T0);
    await page.evaluate(([a, b]) => { window.__revs[a] = null; window.__revs[b] = 'err'; }, [R1, R2]);
    const r = await check(page, T0 + 11 * MIN);
    expect(r.changes.updated).toEqual([]);
    const s = JSON.parse(await stored(page));
    expect(s.current.items[R1].revision).toBe(1);
    expect(s.current.items[R2].revision).toBe(1);
  });

  test('update detectado se conserva si la revision falla despues; tras markSeen no se re-reporta', async ({ page }) => {
    await open(page, {});
    await check(page, T0);
    await page.evaluate((id) => { window.__revs[id] = 5; }, R1);
    const c2 = await check(page, T0 + 11 * MIN);
    expect(c2.changes.updated.map((x) => x.item.cmid)).toEqual([R1]);
    await page.evaluate((id) => { window.__revs[id] = 'err'; }, R1);
    const c3 = await check(page, T0 + 22 * MIN);
    expect(c3.changes.updated.map((x) => [x.item.cmid, x.oldRevision, x.item.revision])).toEqual([[R1, 1, 5]]);
    await page.evaluate(() => Snap.markSeen(900006));
    await page.evaluate((id) => { window.__revs[id] = 5; }, R1);
    const c4 = await check(page, T0 + 33 * MIN);
    expect(await page.evaluate((c) => Snap.countChanges(c), c4.changes)).toBe(0);
  });

  test('item anadido sigue reportado si un chequeo parcial no lo ve', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    await check(page, T0 + 11 * MIN);
    world.fail = true;
    const c3 = await check(page, T0 + 22 * MIN);
    expect(c3.changes.added.map((i) => i.cmid)).toEqual([99990001]);
  });

  test('un error de sesion detiene nuevas busquedas de revision', async ({ page }) => {
    await open(page, {});
    await page.evaluate(() => {
      const f = window.fetch;
      window.fetch = (u, i) => (i?.method === 'HEAD' ? new Promise((_, rej) => setTimeout(() => rej(new TypeError('Failed to fetch')), 20)).finally(() => window.__calls.head++) : f(u, i));
    });
    const name = await page.evaluate(() => Snap.checkCourse(900006, 1_000_000_000_000).then(() => 'ok', (e) => e.name));
    expect(name).toBe('MoodleSessionError');
    await page.waitForTimeout(200);
    expect((await calls(page)).head).toBeLessThan(resources.length);
  });

  test.describe('lista incompleta (fallback HTML)', () => {
    test('primera visita: no guarda linea base, si lastCheckedAt (throttle)', async ({ page }) => {
      const world = { fail: true };
      await open(page, world);
      const r = await check(page, T0);
      expect(r.firstVisit).toBe(true);
      expect(await page.evaluate((c) => Snap.countChanges(c), r.changes)).toBe(0);
      const s = JSON.parse(await stored(page));
      expect(s.baseline).toBeNull();
      expect(s.lastCheckedAt).toBe(T0);
      const before = await calls(page);
      const again = await check(page, T0 + 5 * MIN);
      expect(again.firstVisit).toBe(true);
      expect((await calls(page)).service).toBe(before.service);
      // Una comprobacion completa posterior crea la linea base sin falsos "anadidos".
      world.fail = false;
      const full = await check(page, T0 + 11 * MIN);
      expect(full.firstVisit).toBe(true);
      expect(JSON.parse(await stored(page)).baseline).not.toBeNull();
    });

    test('con linea base: removed vacio y lo no visto se conserva (no hay "anadidos" despues)', async ({ page }) => {
      const world = {};
      await open(page, world);
      await check(page, T0);
      world.fail = true;
      const partial = await check(page, T0 + 11 * MIN);
      expect(partial.changes.removed).toEqual([]);
      expect(partial.changes.added).toEqual([]);
      const cur = JSON.parse(await stored(page)).current;
      expect((await calls(page)).head).toBeLessThan(2 * resources.length); // la lista HTML es un subconjunto
      expect(Object.keys(cur.items)).toHaveLength(state.cm.length);
      await page.evaluate(() => Snap.markSeen(900006));
      world.fail = false;
      const full = await check(page, T0 + 22 * MIN);
      expect(await page.evaluate((c) => Snap.countChanges(c), full.changes)).toBe(0);
    });
  });
});
