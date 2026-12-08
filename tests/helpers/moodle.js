import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'moodle');
const BASE = 'https://moodle.unizar.es/add/';

// Ruta (sin query) bajo /add/ -> fixture HTML
const DEFAULT_PAGES = {
  'my/': 'my.html',
  'my/courses.php': 'courses.html',
  'course/view.php': 'course-view.html',
  'user/index.php': 'course-participants.html',
  'mod/quiz/view.php': 'quiz.html',
  'theme/styles.php/boost_union/1/all': 'theme/all.css',
};

// Método de service.php (info=...) -> fixture JSON
const DEFAULT_AJAX = {
  core_courseformat_get_state: 'ajax/get_state.json',
  core_course_get_enrolled_courses_by_timeline_classification: 'ajax/enrolled_courses.json',
};

const fixture = (rel) => readFileSync(path.join(FIXTURES, rel));
const json = (body) => ({ status: 200, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

/**
 * Sirve https://moodle.unizar.es/add/** desde tests/fixtures/moodle/.
 * Otras rutas de moodle.unizar.es -> 404. Cualquier otro host -> abortado y
 * registrado en page.externalRequests.
 */
export async function routeMoodle(page, { pages = {}, ajax = {}, files = {} } = {}) {
  const pageMap = { ...DEFAULT_PAGES, ...pages };
  page.externalRequests = [];

  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:') return route.continue();
    if (url.host === 'ext.invalid') return route.fulfill({ status: 404, body: '' }); // assets de la extensión (stub)
    if (url.host !== 'moodle.unizar.es') {
      page.externalRequests.push(url.href);
      return route.abort();
    }

    const rel = url.pathname.startsWith('/add/') ? url.pathname.slice('/add/'.length) : null;
    if (rel === null) return route.fulfill({ status: 404, body: '' });

    if (files[rel]) {
      const { status = 200, headers = {}, body } = files[rel];
      return route.fulfill({ status, headers, body });
    }

    if (rel === 'lib/ajax/service.php') {
      const info = url.searchParams.get('info');
      const custom = ajax[info];
      if (custom !== undefined) {
        const args = (() => { try { return JSON.parse(route.request().postData() || '[]')[0]?.args; } catch { return undefined; } })();
        return route.fulfill(json(typeof custom === 'function' ? custom(args, { url, sesskey: url.searchParams.get('sesskey') }) : custom));
      }
      if (DEFAULT_AJAX[info]) return route.fulfill(json(fixture(DEFAULT_AJAX[info]).toString('utf8')));
      return route.fulfill(json(fixture('ajax/ajax-login-error.json').toString('utf8')));
    }

    const file = pageMap[rel];
    if (file && existsSync(path.join(FIXTURES, file))) {
      const type = file.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8';
      return route.fulfill({ status: 200, contentType: type, body: fixture(file) });
    }
    return route.fulfill({ status: 404, body: '' });
  });
}

/**
 * chrome falso (runtime.* y storage en memoria) para dist/extension/. Como en el navegador, sync y local
 * son áreas separadas: `config` va a sync (moodleConfig) y `storage` a local (datos de las funciones).
 */
export async function stubExtension(page, { config, storage = {} } = {}) {
  await page.addInitScript(({ config, storage }) => {
    const local = { ...storage };
    const sync = config ? { moodleConfig: config } : {};
    const makeArea = (data) => ({
      get(keys, cb) {
        const list = keys == null ? Object.keys(data) : Array.isArray(keys) ? keys : [keys];
        const out = {};
        for (const k of list) if (k in data) out[k] = data[k];
        if (cb) { cb(out); return undefined; }
        return Promise.resolve(out);
      },
      set(items, cb) {
        Object.assign(data, items);
        if (cb) { cb(); return undefined; }
        return Promise.resolve();
      },
      remove(keys, cb) {
        for (const k of Array.isArray(keys) ? keys : [keys]) delete data[k];
        if (cb) { cb(); return undefined; }
        return Promise.resolve();
      },
    });
    const listeners = [];
    window.chrome = {
      storage: { sync: makeArea(sync), local: makeArea(local) },
      runtime: {
        getURL: (p) => 'https://ext.invalid/' + p,
        sendMessage: async () => ({}),
        onMessage: { addListener: (fn) => listeners.push(fn) },
      },
    };
    window.__extStorage = local;
    window.__extSyncStorage = sync;
    window.__extMessageListeners = listeners;
  }, { config, storage });
}

/**
 * GM_* falsos en memoria para el userscript. Lo guardado se copia en sessionStorage para que
 * sobreviva a location.reload() (los comandos del menú guardan y recargan).
 */
export async function stubUserscript(page, { values = {} } = {}) {
  await page.addInitScript((values) => {
    // about:blank y similares (origen opaco) no tienen sessionStorage: ahí solo en memoria
    const session = (() => { try { return window.sessionStorage; } catch { return null; } })();
    const persisted = session?.getItem('__gmStore');
    const store = persisted ? JSON.parse(persisted) : { ...values };
    const persist = () => session?.setItem('__gmStore', JSON.stringify(store));
    window.__gmStore = store;
    window.__gmMenu = [];
    window.GM_getValue = (key, def) => (key in store ? store[key] : def);
    window.GM_setValue = (key, value) => { store[key] = value; persist(); };
    window.GM_deleteValue = (key) => { delete store[key]; persist(); };
    window.GM_registerMenuCommand = (name, fn) => { window.__gmMenu.push({ name, fn }); };
  }, values);
}

/** Inyecta un script de contenido tras goto (el userscript real corre en document-start). */
export async function loadContentScript(page, file) {
  await page.addScriptTag({ path: path.resolve(file) });
}
