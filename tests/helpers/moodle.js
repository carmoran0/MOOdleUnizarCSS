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
  core_course_get_updates_since: 'ajax/get_updates_since.json',
};

const fixture = (rel) => readFileSync(path.join(FIXTURES, rel));
const json = (body) => ({ status: 200, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

/** Cuerpo de una petición a service.php; en Firefox por BiDi sale de la cabecera que pone routeMoodle. */
export const requestBody = (request) => request.postData() ?? (request.headers()['x-test-body'] ? decodeURIComponent(request.headers()['x-test-body']) : null);

/**
 * Sirve https://moodle.unizar.es/add/** desde tests/fixtures/moodle/.
 * Otras rutas de moodle.unizar.es -> 404. Cualquier otro host -> abortado y
 * registrado en page.externalRequests.
 */
export async function routeMoodle(page, { pages = {}, ajax = {}, files = {} } = {}) {
  const pageMap = { ...DEFAULT_PAGES, ...pages };
  page.externalRequests = [];
  // Firefox por WebDriver BiDi (canal moz-firefox) no da el cuerpo de la petición en page.route: se copia en una cabecera
  await page.addInitScript(() => {
    const realFetch = window.fetch;
    window.fetch = (input, init) => (typeof init?.body === 'string' && String(input).includes('/lib/ajax/service.php')
      ? realFetch(input, { ...init, headers: { ...init.headers, 'x-test-body': encodeURIComponent(init.body) } })
      : realFetch(input, init));
  });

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
        const args = (() => { try { return JSON.parse(requestBody(route.request()) || '[]')[0]?.args; } catch { return undefined; } })();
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
 * chrome falso (runtime.*, tabs.* y storage en memoria) para dist/extension/ y dist/chrome/. Solo define
 * `chrome`, nunca `browser`: es lo que ve una página o un content script de la extensión en Chrome. Como en
 * el navegador, sync y local son áreas separadas: `config` va a sync (moodleConfig) y `storage` a local.
 * `tabs`: pestañas abiertas ({ id, url }) para tabs.query. tabs.sendMessage falla como en Chrome cuando la
 * pestaña no tiene content script que escuche, salvo que connectTab() la una a una página real.
 * `dataConsent` (true/false): simula el consentimiento de datos integrado de Firefox 140+ y lo que responde el usuario.
 */
export async function stubExtension(page, { config, storage = {}, tabs = [], dataConsent } = {}) {
  await page.addInitScript(({ config, storage, tabs, dataConsent }) => {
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
    // Como Chrome MV3: sin callback devuelve una promesa; con callback no, y el error va en runtime.lastError
    const reply = (promise, cb) => {
      if (!cb) return promise;
      promise.then(cb, (error) => {
        window.chrome.runtime.lastError = { message: error.message };
        try { cb(undefined); } finally { delete window.chrome.runtime.lastError; }
      });
      return undefined;
    };
    const matches = (pattern, url) => new RegExp('^' + pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(url);
    const tabMessages = [];
    window.__extPermissionRequests = [];
    let granted = [];
    window.chrome = {
      permissions: {
        getAll: async () => ({ permissions: [], origins: [], ...(dataConsent === undefined ? {} : { data_collection: granted }) }),
        request: async (p) => { window.__extPermissionRequests.push(p); if (dataConsent) granted = p.data_collection; return dataConsent; },
      },
      storage: { sync: makeArea(sync), local: makeArea(local) },
      runtime: {
        getURL: (p) => 'https://ext.invalid/' + p,
        sendMessage: async () => ({}),
        onMessage: { addListener: (fn) => listeners.push(fn) },
      },
      tabs: {
        query(query = {}, cb) {
          const patterns = query.url == null ? null : [].concat(query.url);
          const found = tabs.filter((t) => !patterns || patterns.some((p) => matches(p, t.url)));
          return reply(Promise.resolve(found.map((t) => ({ ...t }))), cb);
        },
        sendMessage(tabId, message, cb) {
          tabMessages.push({ tabId, message });
          const delivered = window.__extDeliverToTab
            ? window.__extDeliverToTab(tabId, message)
            : Promise.reject(new Error('Could not establish connection. Receiving end does not exist.'));
          return reply(delivered, cb);
        },
      },
    };
    window.__extStorage = local;
    window.__extSyncStorage = sync;
    window.__extMessageListeners = listeners;
    window.__extTabMessages = tabMessages;
  }, { config, storage, tabs, dataConsent });
}

/**
 * Une la pestaña `tabId` de `extPage` (que llama a chrome.tabs.sendMessage) con `tabPage`, donde corre el
 * content script con stubExtension: el mensaje llega a sus runtime.onMessage y vuelve su sendResponse.
 * Sin oyente que responda, falla como en Chrome.
 */
export async function connectTab(extPage, tabPage, tabId) {
  await extPage.exposeFunction('__extDeliverToTab', async (id, message) => {
    if (id !== tabId) throw new Error('Could not establish connection. Receiving end does not exist.');
    const { ok, response } = await tabPage.evaluate((message) => new Promise((resolve) => {
      let async = false;
      for (const listener of window.__extMessageListeners ?? []) {
        if (listener(message, { id: 'stub' }, (response) => resolve({ ok: true, response })) === true) async = true;
      }
      if (!async) resolve({ ok: false });
    }), message);
    if (!ok) throw new Error('Could not establish connection. Receiving end does not exist.');
    return response;
  });
}

/**
 * Sirve `dir` (p. ej. dist/chrome) en https://ext.invalid/, el origen de runtime.getURL en stubExtension:
 * así options.html y sus assets se cargan como en la extensión. Cualquier otro host -> abortado.
 */
export async function routeExtension(page, dir) {
  const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif' };
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:') return route.continue();
    if (url.host !== 'ext.invalid') return route.abort();
    const file = path.join(path.resolve(dir), decodeURIComponent(url.pathname));
    if (!file.startsWith(path.resolve(dir)) || !existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)], body: readFileSync(file) });
  });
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
