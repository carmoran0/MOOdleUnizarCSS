// Texto de PDFs con pdf.js (build `legacy`: el moderno usa APIs que Firefox 115 no tiene).
// El worker entra en el bundle una sola vez, como texto, y se arranca desde un blob: URL. Si el
// contexto no permite Workers (CSP de la página, contenido de extensión...), ese mismo texto se
// importa como módulo y pdf.js corre en el hilo principal (globalThis.pdfjsWorker).
import { getDocument, GlobalWorkerOptions, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerSource from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs' with { type: 'text' };

const WORKER_TIMEOUT = 10000;

/** Minúsculas y sin tildes: «Transformación» -> «transformacion». */
export const foldText = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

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
    await setupWorker();
    const task = getDocument({ data, verbosity: VerbosityLevel.ERRORS, isEvalSupported: false });
    try {
        const pdf = await task.promise;
        const pages = [];
        for (let n = 1; n <= pdf.numPages; n++) {
            const page = await pdf.getPage(n);
            const { items } = await page.getTextContent();
            pages.push(items.map((it) => (it.str ?? '') + (it.hasEOL ? '\n' : '')).join(''));
            page.cleanup();
        }
        return pages;
    } finally {
        await task.destroy();
    }
}

// Una extracción cada vez: con workerPort todos los documentos comparten el PDFWorker del
// puerto, y destruir una tarea mientras otra sigue abierta rompería la segunda.
let queue = Promise.resolve();

/** Un string por página. `data` se transfiere al worker (queda vacío tras la llamada). */
export function extractPdfPages(data) {
    const run = queue.then(() => extract(data));
    queue = run.catch(() => {});
    return run;
}
