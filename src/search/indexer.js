// Indexado incremental de los PDF de las asignaturas en curso (texto -> store local).
import { storage } from '#platform';
import { fetchInProgressCourses, fetchCourseItems, resolveResourceRevision, isLoginUrl, isSameOrigin, MoodleSessionError } from '../moodle/api.js';
import { extractPdfPages } from './pdftext.js';
import { openStore } from './store.js';

const LAST_RUN_KEY = 'mup:search:lastRun';
const FAILED_KEY = 'mup:search:failedAt';
const MAX_SIZE = 25 * 1024 * 1024;
const CONCURRENCY = 2;
const REFRESH_AFTER = 24 * 60 * 60 * 1000;
const FAILURE_BACKOFF = 6 * 60 * 60 * 1000;

const isPdf = ({ fileName, mime }) => /\.pdf$/i.test(fileName) || mime === 'application/pdf';
const isQuota = (e) => e?.name === 'QuotaExceededError';

/** `true` si hubo una ejecución hace más de 24 h y no hay un fallo total en las últimas 6 h. */
export async function needsRefresh(now = Date.now()) {
    const failed = await storage.get(FAILED_KEY);
    if (typeof failed === 'number' && now - failed < FAILURE_BACKOFF) return false;
    const last = await storage.get(LAST_RUN_KEY);
    return typeof last === 'number' && now - last > REFRESH_AFTER;
}

/**
 * Indexa los PDF nuevos o con otra revisión. Devuelve el balance; una sesión caducada o la cuota
 * llena paran la ejecución (sin borrar nada) y conservan lo ya indexado.
 */
export async function runIndex({ onProgress, signal } = {}) {
    const report = { indexed: 0, unchanged: 0, skipped: 0, empty: 0, errors: 0, removed: 0, sessionExpired: false };
    const store = await openStore();
    let stopped = false;

    const stopOn = (e) => {
        if (e instanceof MoodleSessionError) { report.sessionExpired = true; stopped = true; return true; }
        if (isQuota(e)) { report.quotaExceeded = true; stopped = true; return true; }
        return false;
    };

    // 1. Qué recursos hay. Solo las asignaturas con lista completa permiten borrar lo que falte.
    const tasks = [];
    const complete = new Map(); // courseId -> Set<cmid> vigentes
    try {
        for (const course of await fetchInProgressCourses()) {
            if (signal?.aborted) { stopped = true; break; }
            let list;
            try {
                list = await fetchCourseItems(course.id);
            } catch (e) {
                if (stopOn(e)) break;
                continue; // esta asignatura falla: no se indexa ni se le borra nada
            }
            const resources = list.items.filter((i) => i.modname === 'resource');
            if (list.complete) complete.set(course.id, new Set(resources.map((i) => i.cmid)));
            for (const item of resources) tasks.push({ course, item });
        }
    } catch (e) {
        if (!stopOn(e)) throw e;
    }

    // 2. Procesar cada recurso (concurrencia 2).
    let done = 0;
    const total = tasks.length;

    async function process({ course, item }) {
        const resolved = await resolveResourceRevision(item.cmid);
        if (!resolved) return; // no es un archivo de pluginfile
        if (!isSameOrigin(resolved.url)) return; // solo se descarga de este mismo Moodle
        const fileName = resolved.fileName.split('/').pop();
        if (!isPdf({ fileName, mime: resolved.mime })) return;

        const existing = await store.getFile(item.cmid);
        if (existing && existing.revision === resolved.revision && existing.status !== 'error') {
            report.unchanged++;
            return;
        }
        const file = {
            cmid: item.cmid,
            courseId: course.id,
            courseName: course.fullname,
            fileName,
            url: resolved.url,
            revision: resolved.revision,
            indexedAt: Date.now(),
        };
        if (resolved.size > MAX_SIZE) {
            await store.putFile({ ...file, status: 'skipped' }, []);
            report.skipped++;
            return;
        }
        let pages;
        try {
            const response = await fetch(resolved.url);
            // Sesión caducada: pluginfile redirige al login, o sirve su HTML en vez del archivo
            if (isLoginUrl(response.url)) throw new MoodleSessionError('pluginfile: redirige al login (sesión caducada)');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            if (/^text\/html\b/i.test(response.headers.get('content-type') || '')) {
                throw new MoodleSessionError('pluginfile: HTML en vez del archivo (sesión caducada?)');
            }
            pages = await extractPdfPages(await response.arrayBuffer());
        } catch (e) {
            if (e instanceof MoodleSessionError) throw e;
            console.warn(`MOOdle Personalizado: buscador: no se pudo leer «${fileName}»:`, e);
            // Con un registro previo se conserva (su texto sigue buscable y, al diferir la revisión, se reintenta).
            if (!existing) await store.putFile({ ...file, status: 'error' }, []);
            report.errors++;
            return;
        }
        if (pages.every((p) => !p.trim())) {
            await store.putFile({ ...file, status: 'empty' }, []);
            report.empty++;
            return;
        }
        await store.putFile({ ...file, status: 'ok' }, pages);
        report.indexed++;
    }

    let next = 0;
    async function worker() {
        while (!stopped && !signal?.aborted && next < total) {
            const task = tasks[next++];
            try {
                await process(task);
            } catch (e) {
                if (!stopOn(e)) {
                    report.errors++;
                    console.warn(`MOOdle Personalizado: buscador: falló «${task.item.name}»:`, e);
                }
            }
            onProgress?.({ done: ++done, total, current: task.item.name });
        }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    if (signal?.aborted) stopped = true;

    // 3. Recursos que ya no existen en asignaturas con lista completa.
    if (!stopped) {
        for (const file of await store.listFiles()) {
            const current = complete.get(file.courseId);
            if (current && !current.has(file.cmid)) {
                await store.deleteFile(file.cmid);
                report.removed++;
            }
        }
    }

    // Sin ningún PDF legible (pdf.js no arranca en este navegador, red...) no cuenta como ejecución:
    // así no se da por actualizado un índice que no se ha podido construir, y se espera 6 h antes de
    // reintentarlo solo (cada intento hace un HEAD por recurso, y Moodle registra cada visita).
    // Un PDF vacío sí cuenta: pdf.js lo abrió.
    if (!report.sessionExpired) {
        if (report.indexed + report.unchanged + report.empty === 0 && report.errors > 0) {
            await storage.set(FAILED_KEY, Date.now());
        } else {
            await storage.set(LAST_RUN_KEY, Date.now());
            await storage.remove(FAILED_KEY);
        }
    }
    return report;
}
