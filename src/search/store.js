// Índice local de búsqueda: textos por página en IndexedDB (origen de la página) y un índice
// MiniSearch en memoria, construido en la primera búsqueda e invalidado en cada escritura
// (también las de otras pestañas, avisadas por BroadcastChannel).
import MiniSearch from 'minisearch';
import { foldText } from './pdftext.js';

const DB_NAME = 'mup-search';
const CONTEXT = 30; // caracteres a cada lado del término en el fragmento (~60 en total)

// Mismos separadores que el tokenizador por defecto de MiniSearch, pero buscando las palabras.
const WORD = /[^\n\r\p{Z}\p{P}]+/gu;

const request = (req) => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});
// Un error de petición (p. ej. QuotaExceededError) llega a tx.onerror cuando tx.error aún es
// null: se usa el de la petición. La promesa se resuelve una sola vez (lo primero que llegue).
const done = (tx) => new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error ?? tx.error);
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
});

function openDb() {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('files', { keyPath: 'cmid' });
        db.createObjectStore('pages', { keyPath: 'id' }).createIndex('cmid', 'cmid');
    };
    return request(req);
}

const squash = (s) => s.replace(/\s+/g, ' ');

// ~CONTEXT caracteres antes y después del primer término encontrado, sin cortar palabras.
function snippet(text, terms) {
    for (const { 0: word, index } of text.matchAll(WORD)) {
        if (!terms.has(foldText(word))) continue;
        let before = squash(text.slice(0, index));
        let after = squash(text.slice(index + word.length));
        before = before.length > CONTEXT ? '…' + before.slice(-CONTEXT).replace(/^\S*\s/, '') : before.trimStart();
        after = after.length > CONTEXT ? after.slice(0, CONTEXT).replace(/\s\S*$/, '') + '…' : after.trimEnd();
        return { before, match: word, after };
    }
    return { before: '', match: '', after: squash(text).trim().slice(0, 2 * CONTEXT) };
}

function createStore(db) {
    let index = null; // MiniSearch | null
    let generation = 0; // sube con cada escritura: un índice construido durante una escritura se descarta
    // Sin canal (no existe o el navegador lo bloquea): solo se invalida el índice de esta pestaña
    let channel = null;
    try {
        if (typeof BroadcastChannel === 'function') channel = new BroadcastChannel(DB_NAME);
    } catch { /* sin aviso a otras pestañas */ }
    const invalidate = () => { generation++; index = null; };
    if (channel) channel.onmessage = invalidate;

    async function write(stores, fn) {
        const tx = db.transaction(stores, 'readwrite');
        const finished = done(tx);
        try {
            fn(tx);
        } catch (e) {
            finished.catch(() => {}); // el AbortError de abort() no interesa: se relanza `e`
            tx.abort(); // nada a medias: lo ya puesto en la transacción no se guarda
            throw e;
        }
        await finished;
        invalidate();
        channel?.postMessage('changed');
    }

    // Por rango de clave (`${cmid}:…`) y no con el índice `cmid`: así el borrado va en orden con
    // los put() que le siguen en la misma transacción.
    function deletePages(tx, cmid) {
        tx.objectStore('pages').delete(IDBKeyRange.bound(`${cmid}:`, `${cmid}:￿`));
    }

    async function getIndex() {
        if (index) return index;
        const gen = generation;
        const pages = await request(db.transaction('pages').objectStore('pages').getAll());
        const ms = new MiniSearch({
            fields: ['text'],
            storeFields: ['cmid', 'page'],
            processTerm: foldText,
            searchOptions: { prefix: true, fuzzy: 0.2 },
        });
        ms.addAll(pages);
        if (gen === generation) index = ms;
        return ms;
    }

    return {
        /** Guarda el archivo y sustituye sus páginas previas (una sola transacción). */
        putFile(file, pages) {
            return write(['files', 'pages'], (tx) => {
                deletePages(tx, file.cmid);
                const store = tx.objectStore('pages');
                pages.forEach((text, i) => store.put({ id: `${file.cmid}:${i + 1}`, cmid: file.cmid, page: i + 1, text }));
                tx.objectStore('files').put({ ...file, pages: pages.length });
            });
        },

        /** Mezcla `patch` en el registro del archivo sin tocar sus páginas. Si no existe, no hace nada. */
        updateFile(cmid, patch) {
            return write(['files'], (tx) => {
                const files = tx.objectStore('files');
                const req = files.get(cmid);
                req.onsuccess = () => {
                    if (req.result) files.put({ ...req.result, ...patch, cmid });
                };
            });
        },

        getFile(cmid) {
            return request(db.transaction('files').objectStore('files').get(cmid));
        },

        listFiles() {
            return request(db.transaction('files').objectStore('files').getAll());
        },

        deleteFile(cmid) {
            return write(['files', 'pages'], (tx) => {
                deletePages(tx, cmid);
                tx.objectStore('files').delete(cmid);
            });
        },

        /**
         * Hits ordenados por relevancia: { cmid, fileName, courseName, url, page, snippet }. `cmid` es un número
         * (recurso) o un texto `${cmid de la carpeta}/${ruta}` (archivo dentro de una carpeta).
         */
        async search(query, limit = 20) {
            if (!query.trim()) return [];
            const results = (await getIndex()).search(query).slice(0, limit);
            if (!results.length) return [];
            const tx = db.transaction(['files', 'pages']);
            const files = new Map();
            const hits = await Promise.all(results.map(async (r) => {
                if (!files.has(r.cmid)) files.set(r.cmid, request(tx.objectStore('files').get(r.cmid)));
                const [file, page] = await Promise.all([files.get(r.cmid), request(tx.objectStore('pages').get(r.id))]);
                if (!file || !page) return null; // borrado entre la búsqueda y la lectura
                return {
                    cmid: file.cmid,
                    fileName: file.fileName,
                    courseName: file.courseName,
                    url: file.url,
                    page: page.page,
                    snippet: snippet(page.text, new Set(r.terms)),
                };
            }));
            return hits.filter(Boolean);
        },
    };
}

let opening = null;

/** Store compartido por todo el contexto (así una escritura invalida el índice de todos). */
export function openStore() {
    opening ??= openDb().then(createStore, (e) => {
        opening = null;
        throw e;
    });
    return opening;
}
