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
// Con «Detectar PDF resubidos» (por defecto, checkCourse no hace ningún HEAD)
const REV = { revisions: true };
// Con el respaldo HTML (course/view.php), que ningún llamador pide: lo usan los tests de listas incompletas
const FALLBACK = { htmlFallback: true };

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

// `world` (lado Node) controla lo que devuelve get_state (`restricted`: cmids con uservisible false); los archivos se
// controlan en la pagina, por cmid: window.__revs = revision de la URL final de view.php (numero | null: no lleva a un
// archivo | 'err': HTTP 500; por defecto 1); window.__etags = Etag del archivo (sin clave: ni Etag ni Last-Modified,
// fingerprint null); window.__names = nombre del archivo (por defecto f<cmid>.pdf). Como resource_pluginfile,
// pluginfile.php ignora la revision de la URL y da 404 si el nombre ya no es el del archivo.
// Playwright no enruta el destino de redirecciones, asi que los HEAD se simulan con un wrapper de fetch (como en
// moodle-api.spec). __calls: head = todos los HEAD, view = a mod/resource/view.php, file = a pluginfile.php,
// byCmid = HEAD a view.php o pluginfile.php por cmid, course = peticiones a course/view.php (el fallback HTML).
async function open(page, world) {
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
    },
  });
  await page.goto(COURSE);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => {
    window.__revs = {};
    window.__etags = {};
    window.__names = {};
    window.__calls = { service: 0, course: 0, head: 0, view: 0, file: 0, byCmid: {}, active: 0, maxActive: 0 };
    const realFetch = window.fetch;
    const fileName = (cmid) => window.__names[cmid] ?? `f${cmid}.pdf`;
    const headers = (cmid) => (window.__etags[cmid] != null ? { etag: `"${window.__etags[cmid]}"` } : {});
    window.fetch = async (input, init) => {
      const url = String(input);
      const c = window.__calls;
      if (url.includes('/lib/ajax/service.php')) c.service++;
      if (url.includes('/course/view.php')) c.course++;
      if (init?.method !== 'HEAD') return realFetch(input, init);
      c.head++;
      const view = url.match(/mod\/resource\/view\.php\?id=(\d+)&redirect=1/);
      const file = url.match(/pluginfile\.php\/(\d+)\/mod_resource\/content\/\d+\/([^?]+)/);
      if (!view && !file) return realFetch(input, init);
      const cmid = (view ?? file)[1];
      c[view ? 'view' : 'file']++; c.byCmid[cmid] = (c.byCmid[cmid] ?? 0) + 1;
      c.active++; c.maxActive = Math.max(c.maxActive, c.active);
      await new Promise((r) => setTimeout(r, 5));
      c.active--;
      if (file) {
        if (decodeURIComponent(file[2]) !== fileName(cmid)) return new Response(null, { status: 404 });
        return new Response(null, { status: 200, headers: headers(cmid) });
      }
      const rev = cmid in window.__revs ? window.__revs[cmid] : 1;
      if (rev === 'err') return new Response(null, { status: 500 });
      const res = new Response(null, { status: 200, headers: headers(cmid) });
      Object.defineProperty(res, 'url', { value: rev === null ? 'https://moodle.unizar.es/add/x.html' : `https://moodle.unizar.es/add/pluginfile.php/${cmid}/mod_resource/content/${rev}/${encodeURIComponent(fileName(cmid))}` });
      return res;
    };
  });
}

const check = (page, now, opts) => page.evaluate(([n, o]) => Snap.checkCourse(900006, n, o), [now, opts]);
const stored = (page) => page.evaluate(() => window.__stubStorage['mup:changes:900006'] ?? null);
const calls = (page) => page.evaluate(() => ({ ...window.__calls }));
// Todos los recursos con Etag (el hash del contenido que envía Moodle)
const withEtags = (page) => page.evaluate((ids) => { for (const id of ids) window.__etags[id] = `h${id}`; }, resources);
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
    const r = await check(page, T0, REV);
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
    await check(page, T0, REV);
    world.extra = [NEW_CM];
    world.rename = { [R1]: 'Renombrado' };
    await page.evaluate((id) => { window.__revs[id] = 5; }, R2);
    const r = await check(page, T0 + 11 * MIN, REV);
    expect(r.firstVisit).toBe(false);
    expect(r.changes.added.map((i) => i.cmid)).toEqual([99990001]);
    expect(r.changes.renamed.map((x) => [x.item.cmid, x.oldName === 'Renombrado'])).toEqual([[R1, false]]);
    expect(r.changes.updated.map((x) => [x.item.cmid, x.oldRevision, x.item.revision])).toEqual([[R2, 1, 5]]);
    expect(r.changes.removed).toEqual([]);

    await page.evaluate(() => Snap.markSeen(900006));
    const after = await check(page, T0 + 22 * MIN, REV);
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
    await check(page, T0, REV);
    world.extra = [NEW_CM];
    const first = await check(page, T0 + 11 * MIN, REV);
    const before = await calls(page);
    const again = await check(page, T0 + 16 * MIN, REV);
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
      await check(page, T0, REV);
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
      const name = await page.evaluate(() => Snap.checkCourse(900006, 1_000_000_000_000 + 11 * 60000, { revisions: true }).then(() => 'ok', (e) => e.name));
      expect(name).toBe('MoodleSessionError');
      expect(await stored(page)).toBe(before);
    });
  }

  test('revision no resoluble (null o error) conserva la anterior y no cuenta como actualizada', async ({ page }) => {
    await open(page, {});
    await check(page, T0, REV);
    await page.evaluate(([a, b]) => { window.__revs[a] = null; window.__revs[b] = 'err'; }, [R1, R2]);
    const r = await check(page, T0 + 11 * MIN, REV);
    expect(r.changes.updated).toEqual([]);
    const s = JSON.parse(await stored(page));
    expect(s.current.items[R1].revision).toBe(1);
    expect(s.current.items[R2].revision).toBe(1);
  });

  test('update detectado se conserva si la revision falla despues; tras markSeen no se re-reporta', async ({ page }) => {
    await open(page, {});
    await check(page, T0, REV);
    await page.evaluate((id) => { window.__revs[id] = 5; }, R1);
    const c2 = await check(page, T0 + 11 * MIN, REV);
    expect(c2.changes.updated.map((x) => x.item.cmid)).toEqual([R1]);
    await page.evaluate((id) => { window.__revs[id] = 'err'; }, R1);
    const c3 = await check(page, T0 + 22 * MIN, REV);
    expect(c3.changes.updated.map((x) => [x.item.cmid, x.oldRevision, x.item.revision])).toEqual([[R1, 1, 5]]);
    await page.evaluate(() => Snap.markSeen(900006));
    await page.evaluate((id) => { window.__revs[id] = 5; }, R1);
    const c4 = await check(page, T0 + 33 * MIN, REV);
    expect(await page.evaluate((c) => Snap.countChanges(c), c4.changes)).toBe(0);
  });

  test('item anadido sigue reportado si un chequeo parcial no lo ve', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    await check(page, T0 + 11 * MIN);
    world.fail = true;
    const c3 = await check(page, T0 + 22 * MIN, FALLBACK);
    expect(c3.changes.added.map((i) => i.cmid)).toEqual([99990001]);
  });

  test('un error de sesion detiene nuevas busquedas de revision', async ({ page }) => {
    await open(page, {});
    await page.evaluate(() => {
      const f = window.fetch;
      window.fetch = (u, i) => (i?.method === 'HEAD' ? new Promise((_, rej) => setTimeout(() => rej(new TypeError('Failed to fetch')), 20)).finally(() => window.__calls.head++) : f(u, i));
    });
    const name = await page.evaluate(() => Snap.checkCourse(900006, 1_000_000_000_000, { revisions: true }).then(() => 'ok', (e) => e.name));
    expect(name).toBe('MoodleSessionError');
    await page.waitForTimeout(200);
    expect((await calls(page)).head).toBeLessThan(resources.length);
  });

  test.describe('lista incompleta (fallback HTML)', () => {
    test('primera visita: no guarda linea base, si lastCheckedAt (throttle)', async ({ page }) => {
      const world = { fail: true };
      await open(page, world);
      const r = await check(page, T0, FALLBACK);
      expect(r.firstVisit).toBe(true);
      expect(await page.evaluate((c) => Snap.countChanges(c), r.changes)).toBe(0);
      const s = JSON.parse(await stored(page));
      expect(s.baseline).toBeNull();
      expect(s.lastCheckedAt).toBe(T0);
      const before = await calls(page);
      const again = await check(page, T0 + 5 * MIN, FALLBACK);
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
      await check(page, T0, REV);
      world.fail = true;
      const partial = await check(page, T0 + 11 * MIN, { ...REV, ...FALLBACK });
      expect(partial.changes.removed).toEqual([]);
      expect(partial.changes.added).toEqual([]);
      const cur = JSON.parse(await stored(page)).current;
      expect((await calls(page)).head).toBeLessThan(2 * resources.length); // la lista HTML es un subconjunto
      expect(Object.keys(cur.items)).toHaveLength(state.cm.length);
      await page.evaluate(() => Snap.markSeen(900006));
      world.fail = false;
      const full = await check(page, T0 + 22 * MIN, REV);
      expect(await page.evaluate((c) => Snap.countChanges(c), full.changes)).toBe(0);
    });
  });
});

test.describe('sin huella y PDF resubidos', () => {
  test('view.php que responde 500: sin marca y se reintenta', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await page.evaluate((id) => { window.__revs[id] = 'err'; }, R1);
    await check(page, T0, REV);
    expect((await calls(page)).byCmid[R1]).toBe(1);
    expect(JSON.parse(await stored(page)).current.items[R1].fileUrl).toBeUndefined();
    await check(page, T0 + 11 * MIN, REV);
    expect((await calls(page)).byCmid[R1]).toBe(2); // se reintenta
    expect(JSON.parse(await stored(page)).current.items[R1].fileUrl).toBeUndefined();
    await page.evaluate((id) => { delete window.__revs[id]; }, R1);
    await check(page, T0 + 22 * MIN, REV);
    expect((await calls(page)).byCmid[R1]).toBe(3);
    expect(JSON.parse(await stored(page)).current.items[R1].fileUrl).toContain(`/pluginfile.php/${R1}/`);
  });

  test('resubidos: recurso sin archivo no vuelve a abrir view.php', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await page.evaluate((id) => { window.__revs[id] = null; }, R1); // view.php no lleva a un archivo
    await check(page, T0, REV);
    expect((await calls(page)).byCmid[R1]).toBe(1);
    const first = JSON.parse(await stored(page));
    expect(first.current.items[R1].fileUrl).toBe(false);
    expect(first.baseline.items[R1].fileUrl).toBe(false);
    for (const n of [1, 2]) {
      const r = await check(page, T0 + n * 11 * MIN, REV);
      expect(await page.evaluate((c) => Snap.countChanges(c), r.changes)).toBe(0);
    }
    expect((await calls(page)).byCmid[R1]).toBe(1);
    expect(JSON.parse(await stored(page)).current.items[R1].fileUrl).toBe(false);
    // Los demás recursos siguen con su archivo
    expect(JSON.parse(await stored(page)).current.items[R2].fileUrl).toContain(`/pluginfile.php/${R2}/`);
  });

  test('sin revisions: 0 HEAD y detecta añadido, renombrado y eliminado', async ({ page }) => {
    const world = {};
    await open(page, world);
    await check(page, T0);
    world.extra = [NEW_CM];
    world.rename = { [R1]: 'Renombrado' };
    world.hide = [R2];
    const r = await check(page, T0 + 11 * MIN);
    expect(r.changes.added.map((i) => i.cmid)).toEqual([99990001]);
    expect(r.changes.renamed.map((x) => x.item.cmid)).toEqual([R1]);
    expect(r.changes.removed.map((i) => i.cmid)).toEqual([R2]);
    expect(r.changes.updated).toEqual([]);
    expect((await calls(page)).head).toBe(0);
  });

  test('restringido que pasa a disponible cuenta como añadido', async ({ page }) => {
    const world = { restricted: [R1] };
    await open(page, world);
    await check(page, T0);
    expect(JSON.parse(await stored(page)).baseline.items[R1].uservisible).toBe(false);
    world.restricted = [];
    const r = await check(page, T0 + 11 * MIN);
    expect(r.changes.added.map((i) => i.cmid)).toEqual([R1]);
    expect(await page.evaluate((c) => Snap.countChanges(c), r.changes)).toBe(1);
  });

  test('con revisions: la primera vez un HEAD a view.php por recurso; a los 11 min, 0 a view.php y uno a pluginfile por recurso', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await check(page, T0, REV);
    let c = await calls(page);
    expect([c.view, c.file]).toEqual([resources.length, 0]);
    expect(JSON.parse(await stored(page)).current.items[R1]).toMatchObject({
      revision: 1,
      fileUrl: `https://moodle.unizar.es/add/pluginfile.php/${R1}/mod_resource/content/1/f${R1}.pdf`,
      fingerprint: `etag:h${R1}`,
    });
    await check(page, T0 + 11 * MIN, REV);
    c = await calls(page);
    expect([c.view, c.file]).toEqual([resources.length, resources.length]);
  });

  test('fingerprint distinto → 1 updated; igual → 0', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await check(page, T0, REV);
    const same = await check(page, T0 + 11 * MIN, REV);
    expect(same.changes.updated).toEqual([]);
    // Resubido con el mismo nombre: misma URL (y revisión), otro contenido
    await page.evaluate((id) => { window.__etags[id] = 'otro'; }, R1);
    const r = await check(page, T0 + 22 * MIN, REV);
    expect(r.changes.updated.map((x) => [x.item.cmid, x.item.fingerprint])).toEqual([[R1, 'etag:otro']]);
    expect((await calls(page)).view).toBe(resources.length); // sin volver a abrir view.php
  });

  test('probeFile 404 → un HEAD a view.php solo para ese recurso', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await check(page, T0, REV);
    // Sustituido por un archivo con otro nombre: la URL guardada ya no existe
    await page.evaluate((id) => { window.__names[id] = 'Tema 1 v2.pdf'; window.__etags[id] = 'v2'; window.__revs[id] = 2; }, R1);
    const before = await calls(page);
    const r = await check(page, T0 + 11 * MIN, REV);
    const after = await calls(page);
    expect([after.view - before.view, after.file - before.file]).toEqual([1, resources.length]);
    expect(JSON.parse(await stored(page)).current.items[R1]).toMatchObject({
      revision: 2,
      fileUrl: `https://moodle.unizar.es/add/pluginfile.php/${R1}/mod_resource/content/2/Tema%201%20v2.pdf`,
      fingerprint: 'etag:v2',
    });
    expect(r.changes.updated.map((x) => x.item.cmid)).toEqual([R1]);
  });

  test('fingerprint null en todas las respuestas → compara revisiones y no da falsos updated', async ({ page }) => {
    await open(page, {}); // ni Etag ni Last-Modified
    await check(page, T0, REV);
    const r = await check(page, T0 + 11 * MIN, REV);
    expect(r.changes.updated).toEqual([]);
    const c = await calls(page);
    expect([c.view, c.file]).toEqual([2 * resources.length, 0]); // sin huella no hay con qué comparar en pluginfile.php
    await page.evaluate((id) => { window.__revs[id] = 5; }, R2);
    const r3 = await check(page, T0 + 22 * MIN, REV);
    expect(r3.changes.updated.map((x) => [x.item.cmid, x.oldRevision, x.item.revision])).toEqual([[R2, 1, 5]]);
  });

  test('Etag que deja de llegar (proxy): vuelve a view.php y no da falsos updated', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await check(page, T0, REV);
    await page.evaluate(() => { window.__etags = {}; });
    const before = await calls(page);
    const r = await check(page, T0 + 11 * MIN, REV);
    const after = await calls(page);
    expect(r.changes.updated).toEqual([]);
    expect([after.view - before.view, after.file - before.file]).toEqual([resources.length, resources.length]);
  });

  // Moodle responde a view.php y a pluginfile.php de un recurso restringido redirigiendo a course/view.php, que
  // registra una visita a la asignatura
  test('restringido con revisions: 0 HEAD y conserva lo anterior', async ({ page }) => {
    const world = { restricted: [R2] }; // R2, restringido desde el principio: no se sabe nada de su archivo
    await open(page, world);
    await withEtags(page);
    await check(page, T0, REV);
    const known = JSON.parse(await stored(page)).current.items[R1];
    expect(known).toMatchObject({ revision: 1, fileUrl: expect.any(String), fingerprint: `etag:h${R1}` });
    world.restricted = [R1, R2]; // R1 pasa a restringido con su archivo ya conocido
    const before = (await calls(page)).byCmid;
    const r = await check(page, T0 + 11 * MIN, REV);
    const after = (await calls(page)).byCmid;
    const delta = (id) => (after[id] ?? 0) - (before[id] ?? 0);
    expect([delta(R1), delta(R2)]).toEqual([0, 0]);
    const s = JSON.parse(await stored(page));
    expect(s.current.items[R1]).toEqual({ ...known, uservisible: false });
    for (const k of ['revision', 'fileUrl', 'fingerprint']) {
      expect(s.current.items[R2]).not.toHaveProperty(k);
      expect(s.baseline.items[R2]).not.toHaveProperty(k); // ni se completa la línea base
    }
    expect(await page.evaluate((c) => Snap.countChanges(c), r.changes)).toBe(0);

    // Disponibles otra vez, las reglas de siempre: R1 (archivo conocido) a pluginfile.php, R2 (desconocido) a view.php
    world.restricted = [];
    const c2 = await calls(page);
    const r3 = await check(page, T0 + 22 * MIN, REV);
    const c3 = await calls(page);
    expect([c3.byCmid[R1] - (c2.byCmid[R1] ?? 0), (c3.byCmid[R2] ?? 0) - (c2.byCmid[R2] ?? 0)]).toEqual([1, 1]);
    expect([c3.view - c2.view, c3.file - c2.file]).toEqual([1, resources.length - 1]);
    expect(r3.changes.added.map((i) => i.cmid)).toEqual([R2]);
  });

  test('baseline sin huella digital: la primera comprobación con resubidos la completa y un Etag nuevo después da 1 updated', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await check(page, T0); // línea base sin resubidos: no sabe nada del archivo
    expect(JSON.parse(await stored(page)).baseline.items[R1].fingerprint).toBeUndefined();
    const r = await check(page, T0 + 11 * MIN, REV);
    expect(r.changes.updated).toEqual([]);
    expect(JSON.parse(await stored(page)).baseline.items[R1]).toMatchObject({
      fileUrl: `https://moodle.unizar.es/add/pluginfile.php/${R1}/mod_resource/content/1/f${R1}.pdf`,
      revision: 1,
      fingerprint: `etag:h${R1}`,
    });
    // Resubido con el mismo nombre: solo lo delata el Etag
    await page.evaluate((id) => { window.__etags[id] = 'otro'; }, R1);
    const r3 = await check(page, T0 + 22 * MIN, REV);
    expect(r3.changes.updated.map((x) => x.item.cmid)).toEqual([R1]);
  });

  test('baseline de la 2.0.0 con otra revisión: no se completa y cuenta como updated', async ({ page }) => {
    await open(page, {});
    // Registro guardado por la 2.0.0: cada recurso con la revisión 1, sin fileUrl ni fingerprint
    const legacy = (c) => ({ name: c.name, modname: c.module, url: c.url, section: 'S', ...(c.module === 'resource' ? { revision: 1 } : {}) });
    await page.evaluate(([items, t]) => {
      const snap = { takenAt: t, items };
      window.__stubStorage['mup:changes:900006'] = JSON.stringify({ baseline: snap, current: snap, lastCheckedAt: t, lastResult: { added: [], removed: [], renamed: [], updated: [] } });
    }, [Object.fromEntries(state.cm.map((c) => [c.id, legacy(c)])), T0]);
    await withEtags(page);
    await page.evaluate((id) => { window.__revs[id] = 2; }, R1); // R1 ya está en la revisión 2
    const r = await check(page, T0 + 11 * MIN, REV);
    expect(r.changes.updated.map((x) => [x.item.cmid, x.oldRevision, x.item.revision])).toEqual([[R1, 1, 2]]);
    const { baseline } = JSON.parse(await stored(page));
    expect(baseline.items[R1]).toEqual(legacy(state.cm.find((c) => Number(c.id) === R1))); // sin completar
    expect(baseline.items[R2]).toMatchObject({ revision: 1, fingerprint: `etag:h${R2}` }); // misma revisión: completada
  });

  test('throttles separados', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await check(page, T0, REV);
    // Peticiones de una comprobación a los `min` minutos de T0
    const at = async (min, opts) => {
      const before = await calls(page);
      await check(page, T0 + min * MIN, opts);
      const after = await calls(page);
      return { service: after.service - before.service, view: after.view - before.view, file: after.file - before.file };
    };
    const none = { service: 0, view: 0, file: 0 };
    // Sin huella a los 2 min de una completa: ni HEAD (ni get_state)
    expect(await at(2)).toEqual(none);
    // Sin huella pasados 10 min: get_state y ningún HEAD
    expect(await at(11)).toEqual({ service: 1, view: 0, file: 0 });
    // Completa 5 min después de esa sin huella (16 después de la última completa): un HEAD a pluginfile.php por
    // recurso, con el archivo que la sin huella conservó de la instantánea anterior
    expect(await at(16, REV)).toEqual({ service: 1, view: 0, file: resources.length });
    // A los 2 y 4 min de esa completa: nada, ni sin huella ni completa
    expect(await at(18)).toEqual(none);
    expect(await at(20, REV)).toEqual(none);
  });

  test('htmlFallback false con get_state en 500 → rechaza, 0 peticiones a course/view.php y storage igual', async ({ page }) => {
    await open(page, {});
    await check(page, T0);
    const before = await stored(page);
    await page.evaluate(() => {
      const f = window.fetch;
      window.fetch = (u, i) => (String(u).includes('service.php')
        ? Promise.resolve(new Response('<html>Error</html>', { status: 500, headers: { 'content-type': 'text/html' } }))
        : f(u, i));
    });
    const result = await page.evaluate((now) => Snap.checkCourse(900006, now, { htmlFallback: false }).then(() => 'ok', (e) => `${e.name}: ${e.message}`), T0 + 11 * MIN);
    expect(result).toBe('Error: core_courseformat_get_state: HTTP 500');
    expect((await calls(page)).course).toBe(0);
    expect(await stored(page)).toBe(before);
  });

  test('sesion caducada en el HEAD a pluginfile.php: MoodleSessionError, sin abrir view.php y storage intacto', async ({ page }) => {
    await open(page, {});
    await withEtags(page);
    await check(page, T0, REV);
    const before = await stored(page);
    await page.evaluate(() => {
      const f = window.fetch;
      // La redirección al SSO la corta CORS: TypeError
      window.fetch = (u, i) => (i?.method === 'HEAD' && String(u).includes('/pluginfile.php/') ? Promise.reject(new TypeError('Failed to fetch')) : f(u, i));
    });
    const name = await page.evaluate((now) => Snap.checkCourse(900006, now, { revisions: true }).then(() => 'ok', (e) => e.name), T0 + 11 * MIN);
    expect(name).toBe('MoodleSessionError');
    expect(await stored(page)).toBe(before);
    expect((await calls(page)).view).toBe(resources.length);
  });
});
