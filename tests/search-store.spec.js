import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { routeMoodle } from './helpers/moodle.js';

const MY = 'https://moodle.unizar.es/add/my/';
const PDF_PATH = 'pluginfile.php/1/mod_resource/content/1/laplace.pdf';
const PDF = readFileSync('tests/fixtures/pdf/laplace.pdf');

// Mismo empaquetado que en producción (IIFE, mismo target): el worker de pdf.js entra como
// texto mediante el atributo de importación `with { type: 'text' }` de src/search/pdftext.js.
const build = await esbuild.build({
  stdin: {
    contents: "export * from './src/search/pdftext.js'; export * from './src/search/store.js';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'Search',
  target: ['firefox115', 'chrome120'],
  write: false,
  outdir: 'out',
  logLevel: 'silent',
});
const bundle = build.outputFiles[0].text;

const FILE = {
  cmid: 11469150,
  courseId: 900006,
  courseName: 'Matemáticas II',
  fileName: 'Tema 3.pdf',
  url: `https://moodle.unizar.es/add/${PDF_PATH}`,
  revision: 1,
  status: 'ok',
  indexedAt: 1_000_000_000_000,
};

// `headers` permite servir my.html con una CSP (p. ej. worker-src 'none') para forzar el fallback.
async function open(page, { headers, firefoxContentScript } = {}) {
  const files = { [PDF_PATH]: { headers: { 'content-type': 'application/pdf' }, body: PDF } };
  if (headers) {
    files['my/'] = { headers: { 'content-type': 'text/html; charset=utf-8', ...headers }, body: readFileSync('tests/fixtures/moodle/my.html') };
  }
  await routeMoodle(page, { files });
  page.consoleMessages = [];
  // Los recursos de my.html que no están en las fixtures dan 404: no son de pdf.js.
  // Ruido del navegador con el fixture: recursos 404 (Chromium), fuentes del tema que no se sirven y el aviso de
  // microtareas reordenadas (Firefox; el de Playwright lo envuelve en «[JavaScript Error: "…"]»)
  const noise = (text) => text.startsWith('Failed to load resource') || text.includes('downloadable font:')
    || text.includes('microtasks on this page was reordered');
  page.on('console', (m) => { if (!noise(m.text())) page.consoleMessages.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => { if (!noise(String(e))) page.consoleMessages.push(`pageerror: ${e}`); });
  await page.goto(MY);
  if (firefoxContentScript) {
    // Como en un content script de Firefox: ReadableStream es el de la página (Xray) y no puede leer
    // el underlying source que le pasa el script (comprobado en Firefox real con pdf.js).
    await page.evaluate(() => {
      const Native = window.ReadableStream;
      window.ReadableStream = function ReadableStream(source) {
        if (source !== undefined) throw new Error('Permission denied to access property "autoAllocateChunkSize"');
        return new Native();
      };
      window.ReadableStream.prototype = Native.prototype;
    });
  }
  await page.addScriptTag({ content: bundle });
}

const extract = (page) => page.evaluate(async (path) => {
  const data = await (await fetch('/add/' + path)).arrayBuffer();
  return Search.extractPdfPages(data);
}, PDF_PATH);

test('el bundle compila sin avisos para el target de producción', () => {
  expect(build.warnings).toEqual([]);
});

test('el PDF de prueba tiene la tabla xref correcta', () => {
  const pdf = PDF.toString('latin1');
  const xref = Number(pdf.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
  expect(pdf.slice(xref, xref + 5)).toBe('xref\n');
  const entries = pdf.slice(xref).match(/^\d{10} \d{5} n \n/gm);
  expect(entries).toHaveLength(7);
  entries.forEach((line, i) => expect(pdf.slice(Number(line.slice(0, 10))).startsWith(`${i + 1} 0 obj\n`)).toBe(true));
});

test('foldText pasa a minúsculas y quita tildes', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => Search.foldText('TransFormación ÚLTIMA Ñandú'))).toBe('transformacion ultima nandu');
});

test.describe('extractPdfPages', () => {
  test('extrae una cadena por página en un Worker', async ({ page }) => {
    await open(page);
    const pages = await extract(page);
    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain('transformación de Laplace');
    expect(pages[1]).toContain('Series de Fourier');
    // Se usó el Worker: el worker de pdf.js no se cargó en el hilo principal.
    expect(await page.evaluate(() => globalThis.pdfjsWorker)).toBeUndefined();
    // Llamadas concurrentes reutilizando el mismo Worker.
    const again = await page.evaluate(async (path) => {
      const get = async () => Search.extractPdfPages(await (await fetch('/add/' + path)).arrayBuffer());
      return Promise.all([get(), get()]);
    }, PDF_PATH);
    expect(again).toEqual([pages, pages]);
    expect(page.consoleMessages).toEqual([]);
    expect(page.externalRequests).toEqual([]);
  });

  test('un documento que excede el tiempo rechaza y libera la cola', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async (path) => {
      const get = async () => (await fetch('/add/' + path)).arrayBuffer();
      await Search.extractPdfPages(await get()); // calienta el worker
      Search.setExtractTimeout(1);
      const timedOut = await Search.extractPdfPages(await get()).then(() => null, (e) => e.message);
      Search.setExtractTimeout(60000);
      const next = await Search.extractPdfPages(await get());
      return { timedOut, next: next.length };
    }, PDF_PATH);
    expect(result.timedOut).toMatch(/timed out/);
    expect(result.next).toBe(2);
  });

  test('en un content script de Firefox (ReadableStream de la página inutilizable) también extrae', async ({ page }) => {
    await open(page, { firefoxContentScript: true });
    const pages = await extract(page);
    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain('transformación de Laplace');
    expect(pages[1]).toContain('Series de Fourier');
  });

  test('acepta un ArrayBuffer de otro contexto (fetch en un content script de Firefox)', async ({ page }) => {
    await open(page);
    const pages = await page.evaluate(async (path) => {
      const data = await (await fetch('/add/' + path)).arrayBuffer();
      const frame = document.body.appendChild(document.createElement('iframe'));
      const foreign = new frame.contentWindow.Uint8Array(new Uint8Array(data)).buffer;
      if (foreign instanceof ArrayBuffer) throw new Error('el ArrayBuffer debería ser de otro contexto');
      return Search.extractPdfPages(foreign);
    }, PDF_PATH);
    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain('transformación de Laplace');
  });

  test("con la CSP bloqueando Workers cae al hilo principal", async ({ page }) => {
    await open(page, { headers: { 'content-security-policy': "worker-src 'none'" } });
    const pages = await extract(page);
    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain('transformación de Laplace');
    expect(pages[1]).toContain('Series de Fourier');
    expect(await page.evaluate(() => typeof globalThis.pdfjsWorker?.WorkerMessageHandler)).toBe('function');
    // Solo el aviso de la propia CSP; pdf.js no escribe nada (verbosity: errores).
    expect(page.consoleMessages.filter((m) => !/Content.Security.Policy/.test(m))).toEqual([]); // Chromium: «Content Security Policy»; Firefox: «Content-Security-Policy»
    expect(page.externalRequests).toEqual([]);
  });

  test('si la CSP bloquea Workers y blob: en scripts, rechaza con un error claro', async ({ page }) => {
    // Sin worker-src, script-src rige también los Workers.
    await open(page, { headers: { 'content-security-policy': "script-src 'unsafe-inline'" } });
    const error = await page.evaluate(async (path) => {
      const data = await (await fetch('/add/' + path)).arrayBuffer();
      return Search.extractPdfPages(data).then(() => null, (e) => e.message);
    }, PDF_PATH);
    expect(error).toMatch(/^pdf\.js could not start \(worker: .+; main thread: .+\)$/);
  });
});

test.describe('índice local (IndexedDB + MiniSearch)', () => {
  const PAGES = ['Tema 3: la transformación de Laplace', 'Series de Fourier'];

  test('putFile y búsqueda sin tildes', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async ({ file, pages }) => {
      const store = await Search.openStore();
      await store.putFile(file, pages);
      return {
        accent: await store.search('transformacion'),
        prefix: await store.search('fourie'),
        fuzzy: await store.search('laplase'),
        none: await store.search('integral'),
        empty: await store.search('   '),
        file: await store.getFile(file.cmid),
        list: await store.listFiles(),
        sameStore: (await Search.openStore()) === store,
      };
    }, { file: FILE, pages: PAGES });

    expect(result.accent).toEqual([{
      cmid: FILE.cmid,
      fileName: 'Tema 3.pdf',
      courseName: 'Matemáticas II',
      url: FILE.url,
      page: 1,
      snippet: { before: 'Tema 3: la ', match: 'transformación', after: ' de Laplace' },
    }]);
    expect(result.prefix).toHaveLength(1);
    expect(result.prefix[0].page).toBe(2);
    expect(result.prefix[0].snippet).toEqual({ before: 'Series de ', match: 'Fourier', after: '' });
    expect(result.fuzzy.map((h) => h.page)).toEqual([1]);
    expect(result.none).toEqual([]);
    expect(result.empty).toEqual([]);
    expect(result.file).toEqual({ ...FILE, pages: 2 });
    expect(result.list).toEqual([{ ...FILE, pages: 2 }]);
    expect(result.sameStore).toBe(true);
  });

  test('putFile sustituye las páginas previas y deleteFile las borra', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async ({ file, pages }) => {
      const store = await Search.openStore();
      await store.putFile(file, pages);
      const before = await store.search('fourier'); // construye el índice
      await store.putFile({ ...file, revision: 2 }, ['Tema 3 revisado: Laplace']);
      const replaced = {
        fourier: await store.search('fourier'),
        laplace: await store.search('laplace'),
        file: await store.getFile(file.cmid),
      };
      await store.deleteFile(file.cmid);
      return {
        before,
        replaced,
        deleted: { laplace: await store.search('laplace'), file: await store.getFile(file.cmid), list: await store.listFiles() },
      };
    }, { file: FILE, pages: PAGES });

    expect(result.before).toHaveLength(1);
    expect(result.replaced.fourier).toEqual([]);
    expect(result.replaced.laplace.map((h) => h.page)).toEqual([1]);
    expect(result.replaced.laplace[0].snippet.match).toBe('Laplace');
    expect(result.replaced.file).toMatchObject({ revision: 2, pages: 1 });
    expect(result.deleted).toEqual({ laplace: [], file: undefined, list: [] });
  });

  test('updateFile cambia el registro y no las páginas (la búsqueda da lo mismo)', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async ({ file, pages }) => {
      const store = await Search.openStore();
      await store.putFile(file, pages);
      const before = await store.search('laplace'); // construye el índice
      await store.updateFile(file.cmid, { fingerprint: 'etag:h1' });
      await store.updateFile(12345, { fingerprint: 'etag:x' }); // no existe: no hace nada
      return {
        before,
        after: await store.search('laplace'),
        fourier: await store.search('fourier'),
        file: await store.getFile(file.cmid),
        list: await store.listFiles(),
      };
    }, { file: FILE, pages: PAGES });

    expect(result.before).toHaveLength(1);
    expect(result.after).toEqual(result.before);
    expect(result.fourier.map((h) => h.page)).toEqual([2]);
    expect(result.file).toEqual({ ...FILE, pages: 2, fingerprint: 'etag:h1' });
    expect(result.list).toEqual([result.file]);
  });

  test('putFile, search y deleteFile con cmid "77/Tema 1.pdf" no tocan las páginas del recurso 77', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async (file) => {
      const store = await Search.openStore();
      const hits = async (q) => (await store.search(q)).map((h) => `${h.cmid}#${h.page}`).sort();
      const inFolder = { ...file, cmid: '77/Tema 1.pdf', fileName: 'Carpeta/Tema 1.pdf', revision: null };
      await store.putFile({ ...file, cmid: 77 }, ['Tema 3: la transformación de Laplace', 'Series de Fourier']);
      await store.putFile(inFolder, ['Laplace en la carpeta']);
      const both = await hits('laplace');
      await store.putFile(inFolder, ['Otra versión, con Fourier']); // sustituye solo sus páginas
      const replaced = { laplace: await hits('laplace'), fourier: await hits('fourier') };
      const [hit] = await store.search('version');
      await store.deleteFile('77/Tema 1.pdf');
      return {
        both,
        replaced,
        hit,
        deleted: { laplace: await hits('laplace'), fourier: await hits('fourier'), list: (await store.listFiles()).map((f) => f.cmid) },
      };
    }, FILE);

    expect(result.both).toEqual(['77#1', '77/Tema 1.pdf#1']);
    expect(result.replaced).toEqual({ laplace: ['77#1'], fourier: ['77#2', '77/Tema 1.pdf#1'] });
    expect(result.hit).toMatchObject({ cmid: '77/Tema 1.pdf', fileName: 'Carpeta/Tema 1.pdf', page: 1 });
    expect(result.deleted).toEqual({ laplace: ['77#1'], fourier: ['77#2'], list: [77] });
  });

  test('los errores de escritura rechazan con un DOMException con nombre y no dejan nada a medias', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async ({ file, pages }) => {
      const store = await Search.openStore();
      const failure = (p) => p.then(() => null, (e) => ({ isError: e instanceof Error || e instanceof DOMException, name: e?.name }));
      const countPages = () => new Promise((resolve) => {
        indexedDB.open('mup-search').onsuccess = (e) => {
          e.target.result.transaction('pages').objectStore('pages').count().onsuccess = (c) => resolve(c.target.result);
        };
      });
      // Síncrono: un archivo sin cmid hace que put() lance; las páginas ya puestas no se guardan.
      const { cmid, ...noCmid } = file;
      const sync = await failure(store.putFile(noCmid, pages));
      const afterSync = await countPages();
      // Asíncrono: error de una petición (como QuotaExceededError). put() -> add() sobre un archivo existente.
      await store.putFile(file, pages);
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value) { return this.name === 'files' ? this.add(value) : put.call(this, value); };
      const async = await failure(store.putFile(file, ['Otra cosa']));
      IDBObjectStore.prototype.put = put;
      return { sync, afterSync, async, kept: (await store.search('fourier')).length };
    }, { file: FILE, pages: PAGES });

    expect(result.sync).toEqual({ isError: true, name: 'DataError' });
    expect(result.afterSync).toBe(0);
    expect(result.async).toEqual({ isError: true, name: 'ConstraintError' });
    expect(result.kept).toBe(1); // la transacción fallida no sustituyó las páginas
  });

  test('el fragmento recorta el contexto a unos 60 caracteres', async ({ page }) => {
    await open(page);
    const long = 'Introducción general al curso con muchos detalles previos.\n\n  Aquí   aparece la transformación de Laplace, seguida de un texto muy largo que continúa bastante más allá.';
    const [hit] = await page.evaluate(async ({ file, long }) => {
      const store = await Search.openStore();
      await store.putFile(file, [long]);
      return store.search('transformacion');
    }, { file: FILE, long });
    const { before, match, after } = hit.snippet;
    expect(match).toBe('transformación');
    expect(before.startsWith('…')).toBe(true);
    expect(after.endsWith('…')).toBe(true);
    expect(before).toContain('Aquí aparece la ');
    expect(after.startsWith(' de Laplace, seguida')).toBe(true);
    expect((before + after).length).toBeLessThanOrEqual(64);
  });

  test('sin BroadcastChannel (lanza al crearlo) el store funciona en esta pestaña', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async (file) => {
      window.BroadcastChannel = function () { throw new DOMException('blocked', 'SecurityError'); };
      const store = await Search.openStore();
      await store.putFile(file, ['Tema 3: la transformación de Laplace']);
      const first = (await store.search('laplace')).length;
      await store.putFile(file, ['Series de Fourier']); // la escritura invalida el índice de esta pestaña
      return { first, laplace: (await store.search('laplace')).length, fourier: (await store.search('fourier')).length };
    }, FILE);
    expect(result).toEqual({ first: 1, laplace: 0, fourier: 1 });
  });

  test('una escritura en otra pestaña invalida el índice', async ({ context }) => {
    const [a, b] = [await context.newPage(), await context.newPage()];
    await open(a);
    await open(b);
    await a.evaluate(async (file) => {
      const store = await Search.openStore();
      await store.putFile(file, ['Series de Fourier']);
    }, FILE);
    expect(await b.evaluate(() => Search.openStore().then((s) => s.search('fourier')))).toHaveLength(1);
    await a.evaluate(async (file) => (await Search.openStore()).putFile(file, ['Tema de Laplace']), FILE);
    await expect.poll(() => b.evaluate(() => Search.openStore().then((s) => s.search('fourier')))).toEqual([]);
  });
});
