// Texto de PDFs con pdf.js (build `legacy`: el moderno usa APIs que Firefox 115 no tiene).
// El worker entra en el bundle una sola vez, como texto, y se arranca desde un blob: URL. Si el
// contexto no permite Workers (CSP de la página, contenido de extensión...), ese mismo texto se
// importa como módulo y pdf.js corre en el hilo principal (globalThis.pdfjsWorker).
import { getDocument, GlobalWorkerOptions, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
// Sin minificar, como el resto de los bundles (revisión de AMO).
import workerText from 'pdfjs-dist/legacy/build/pdf.worker.mjs' with { type: 'text' };
import { ReadableStream as OwnReadableStream } from 'web-streams-polyfill';

// En un content script de Firefox, ReadableStream es el de la página (Xray) y no puede leer el
// objeto que le pasa el script: «Permission denied to access property "autoAllocateChunkSize"»,
// y pdf.js no saca texto de ningún PDF. Allí pdf.js usa uno propio (lo busca como global al
// llamarlo). En Chrome y en una página normal el nativo funciona y no se toca.
function useOwnReadableStreamIfNeeded() {
    try {
        new ReadableStream({});
    } catch {
        globalThis.ReadableStream = OwnReadableStream;
    }
}

const WORKER_TIMEOUT = 10000;
let extractTimeout = 60000;

/** Solo para tests: tiempo máximo por documento. */
export const setExtractTimeout = (ms) => { extractTimeout = ms; };

/** Minúsculas y sin tildes: «Transformación» -> «transformacion». */
export const foldText = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Sin el comentario del source map: el .map no se empaqueta y, desde un blob:, no se podría resolver.
const workerSource = workerText.replace(/\n\/\/# sourceMappingURL=\S*\s*$/, '\n');
const workerUrl = () => URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));

// Resuelve con el Worker cuando pdf.js avisa de que está listo (su primer mensaje).
function startWorker() {
    return new Promise((resolve, reject) => {
        const url = workerUrl();
        let worker;
        let timer;
        const done = (error) => {
            clearTimeout(timer);
            URL.revokeObjectURL(url);
            worker?.removeEventListener('message', onMessage);
            worker?.removeEventListener('error', onError);
            if (!error) return resolve(worker);
            worker?.terminate();
            reject(error);
        };
        const onMessage = () => done();
        const onError = () => done(new Error('pdf.js worker failed to start'));
        try {
            worker = new Worker(url, { type: 'module' });
        } catch (e) {
            return done(e);
        }
        worker.addEventListener('message', onMessage);
        worker.addEventListener('error', onError);
        timer = setTimeout(onError, WORKER_TIMEOUT);
    });
}

// Hilo principal: import() de una variable, que esbuild deja tal cual (no duplica el worker).
async function importWorker() {
    const url = workerUrl();
    try {
        globalThis.pdfjsWorker = await import(url);
    } finally {
        URL.revokeObjectURL(url);
    }
}

let setup;
const setupWorker = () => (setup ??= startWorker().then(
    (worker) => { GlobalWorkerOptions.workerPort = worker; },
    (workerError) => importWorker().catch((importError) => {
        throw new Error(`pdf.js could not start (worker: ${workerError?.message ?? workerError}; main thread: ${importError?.message ?? importError})`);
    }),
));

async function extract(data) {
    useOwnReadableStreamIfNeeded();
    await setupWorker();
    const task = getDocument({ data, verbosity: VerbosityLevel.ERRORS, isEvalSupported: false });
    let timer;
    // Si se cuelga, destruir la tarea libera la cola; un Promise.race por fuera la dejaría atascada.
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
            task.destroy().catch(() => {});
            reject(new Error(`pdf.js extraction timed out after ${extractTimeout} ms`));
        }, extractTimeout);
    });
    const read = async () => {
        const pdf = await task.promise;
        const pages = [];
        for (let n = 1; n <= pdf.numPages; n++) {
            const page = await pdf.getPage(n);
            const { items } = await page.getTextContent();
            pages.push(items.map((it) => (it.str ?? '') + (it.hasEOL ? '\n' : '')).join(''));
            page.cleanup();
        }
        return pages;
    };
    const reading = read();
    reading.catch(() => {}); // tras el timeout, su rechazo ya no importa
    try {
        return await Promise.race([reading, timeout]);
    } finally {
        clearTimeout(timer);
        await task.destroy();
    }
}

// Una extracción cada vez: con workerPort todos los documentos comparten el PDFWorker del
// puerto, y destruir una tarea mientras otra sigue abierta rompería la segunda.
let queue = Promise.resolve();

/** Un string por página. `data` se transfiere al worker (queda vacío tras la llamada). */
export function extractPdfPages(data) {
    // En un content script de Firefox el ArrayBuffer de fetch() es de otro contexto: pdf.js no lo
    // reconoce (instanceof ArrayBuffer falla) y rechaza todos los PDF. Un Uint8Array de aquí sí.
    if (!(data instanceof Uint8Array)) data = new Uint8Array(data);
    const run = queue.then(() => extract(data));
    queue = run.catch(() => {});
    return run;
}
