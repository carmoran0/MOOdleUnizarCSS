// Indexado incremental de los PDF de las asignaturas (texto -> store local): los recursos y los PDF dentro de
// carpetas, de las asignaturas en curso y, si se pide, también de las pasadas.
import { storage } from '#platform';
import { fetchCourses, fetchCourseItems, resolveResourceRevision, probeFile, isLoginUrl, isSameOrigin, MoodleSessionError } from '../moodle/api.js';
import { fetchFolderFiles } from '../moodle/folder.js';
import { extractPdfPages } from './pdftext.js';
import { openStore } from './store.js';

const LAST_RUN_KEY = 'mup:search:lastRun';
const FAILED_KEY = 'mup:search:failedAt';
const MAX_SIZE = 25 * 1024 * 1024;
const CONCURRENCY = 2;
const REFRESH_AFTER = 24 * 60 * 60 * 1000;
const FAILURE_BACKOFF = 6 * 60 * 60 * 1000;

const PDF_NAME = /\.pdf$/i;
const isPdf = ({ fileName, mime }) => PDF_NAME.test(fileName) || mime === 'application/pdf';
const isQuota = (e) => e?.name === 'QuotaExceededError';

/** `true` si hubo una ejecución hace más de 24 h y no hay un fallo total en las últimas 6 h. */
export async function needsRefresh(now = Date.now()) {
    const failed = await storage.get(FAILED_KEY);
    if (typeof failed === 'number' && now - failed < FAILURE_BACKOFF) return false;
    const last = await storage.get(LAST_RUN_KEY);
    return typeof last === 'number' && now - last > REFRESH_AFTER;
}

/** Asignaturas en curso y, con `includePast`, también las pasadas (sin repetir ninguna). */
async function listCourses(includePast) {
    const courses = await fetchCourses('inprogress');
    if (!includePast) return courses;
    const ids = new Set(courses.map((c) => c.id));
    return [...courses, ...(await fetchCourses('past')).filter((c) => !ids.has(c.id))];
}

// Texto por páginas de un PDF de pluginfile.php. Sin la caché del navegador: Moodle deja guardar sus archivos
// horas, y la misma URL (la de un archivo de carpeta o la guardada de un recurso) sirve ya el contenido nuevo.
async function downloadPages(url) {
    const response = await fetch(url, { cache: 'no-cache' });
    // Sesión caducada: pluginfile redirige al login, o sirve su HTML en vez del archivo
    if (isLoginUrl(response.url)) throw new MoodleSessionError('pluginfile: redirige al login (sesión caducada)');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (/^text\/html\b/i.test(response.headers.get('content-type') || '')) {
        throw new MoodleSessionError('pluginfile: HTML en vez del archivo (sesión caducada?)');
    }
    return extractPdfPages(await response.arrayBuffer());
}

/**
 * Indexa los PDF nuevos o cambiados. Con la huella guardada (Etag, o Last-Modified y tamaño) basta un HEAD a
 * pluginfile.php para saber si un archivo ha cambiado, sin visita ni completado en Moodle; sin ella (la primera
 * vez, un registro de la 2.0.0 o un servidor que no la envía) el recurso se abre con view.php y se compara su
 * revisión. Devuelve el balance; una sesión caducada o la cuota llena paran la ejecución (sin borrar nada) y
 * conservan lo ya indexado.
 */
export async function runIndex({ onProgress, signal, includePast = false } = {}) {
    const report = { indexed: 0, unchanged: 0, skipped: 0, empty: 0, errors: 0, removed: 0, sessionExpired: false };
    const store = await openStore();
    let stopped = false;

    const stopOn = (e) => {
        if (e instanceof MoodleSessionError) { report.sessionExpired = true; stopped = true; return true; }
        if (isQuota(e)) { report.quotaExceeded = true; stopped = true; return true; }
        return false;
    };

    // 1. Qué hay: los recursos y los PDF de cada carpeta (cada uno, una tarea). Solo las asignaturas con la lista
    // completa (todas sus carpetas leídas) permiten borrar lo que falte.
    const tasks = [];
    const complete = new Map(); // courseId -> Set de claves vigentes: cmid del recurso o `${cmid de la carpeta}/${ruta}`

    // Añade los PDF de la carpeta; false si su página no se pudo leer (la sesión caducada se lanza).
    async function addFolder(course, folder, current) {
        let found;
        try {
            found = await fetchFolderFiles(folder.cmid);
        } catch (e) {
            if (e instanceof MoodleSessionError) throw e;
            console.warn(`Moodle Unizar 2: buscador: no se pudo abrir la carpeta «${folder.name}»:`, e);
            return false;
        }
        for (const { path, url } of found) {
            const key = `${folder.cmid}/${path}`;
            if (!PDF_NAME.test(path) || current.has(key)) continue;
            current.add(key);
            tasks.push({ course, folder, path, url, key, name: `${folder.name}/${path}` });
        }
        return true;
    }

    // Carpeta restringida: Moodle redirige su página y sus archivos a la asignatura (y registra la visita). Ninguna
    // petición: sus archivos ya indexados siguen en la lista de la asignatura, tal como están.
    let storedFiles = null; // registros del store, leídos una sola vez
    async function keepFolder(folder, current) {
        storedFiles ??= await store.listFiles();
        for (const { cmid } of storedFiles) {
            if (typeof cmid !== 'string' || !cmid.startsWith(`${folder.cmid}/`)) continue;
            current.add(cmid);
            report.unchanged++;
        }
    }

    try {
        for (const course of await listCourses(includePast)) {
            if (signal?.aborted) { stopped = true; break; }
            let list;
            try {
                list = await fetchCourseItems(course.id);
            } catch (e) {
                if (stopOn(e)) break;
                continue; // esta asignatura falla: no se indexa ni se le borra nada
            }
            const current = new Set();
            let listed = true;
            for (const item of list.items) {
                if (item.modname === 'resource') {
                    current.add(item.cmid);
                    tasks.push({ course, item, name: item.name });
                } else if (item.modname === 'folder' && item.uservisible === false) {
                    await keepFolder(item, current);
                } else if (item.modname === 'folder' && item.url) {
                    // Las que se muestran en la página del curso (sin url) no se abren: Moodle las redirige a la
                    // asignatura. Si una falla, no se sabe qué falta en la asignatura.
                    if (!(await addFolder(course, item, current))) listed = false;
                }
            }
            if (listed) complete.set(course.id, current);
        }
    } catch (e) {
        if (!stopOn(e)) throw e;
    }

    // 2. Procesar cada tarea (concurrencia 2).
    let done = 0;
    const total = tasks.length;

    // Guarda el archivo: si pasa de 25 MB, sin descargarlo; si no, con el texto de sus páginas.
    async function save(fields, existing, size) {
        const file = { ...fields, indexedAt: Date.now() };
        if (size > MAX_SIZE) {
            await store.putFile({ ...file, status: 'skipped' }, []);
            report.skipped++;
            return;
        }
        let pages;
        try {
            pages = await downloadPages(file.url);
        } catch (e) {
            if (e instanceof MoodleSessionError) throw e;
            console.warn(`Moodle Unizar 2: buscador: no se pudo leer «${file.fileName}»:`, e);
            // Con un registro previo se conserva (su texto sigue buscable y, al diferir la revisión o la huella, se reintenta),
            // salvo que no fuera un PDF ('other'): sin texto que conservar, queda como error con la huella de ahora.
            if (!existing || existing.status === 'other') await store.putFile({ ...file, status: 'error' }, []);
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

    // Recurso que no es un PDF de este Moodle (otro tipo de archivo, ningún archivo u otro origen): un registro sin
    // páginas ('other', no sale en la búsqueda ni en el recuento) para no volver a abrir view.php en cada ejecución.
    // Con URL y huella se comprueba con un HEAD a pluginfile, como los PDF; sin ellas no se vuelve a mirar.
    const saveOther = (fields) => store.putFile({ ...fields, status: 'other', indexedAt: Date.now() }, []);

    async function processResource({ course, item }) {
        const existing = await store.getFile(item.cmid);
        // Restringido: Moodle redirige view.php y pluginfile.php a la asignatura (y registra la visita). Ninguna
        // petición; sigue en la lista de la asignatura, así que lo ya indexado se queda como está.
        if (item.uservisible === false) {
            if (existing && existing.status !== 'other') report.unchanged++;
            return;
        }
        const other = existing?.status === 'other';
        if (other && !(existing.url && existing.fingerprint)) return;
        const base = { cmid: item.cmid, courseId: course.id, courseName: course.fullname };
        // Con huella, un HEAD a la URL guardada (pluginfile ignora su revisión: sirve el archivo actual). Un PDF que no
        // se pudo leer ('error') se vuelve a descargar en cada ejecución, aunque su huella no cambie: el fallo puede
        // ser pasajero (red, HTTP 500, pdf.js), y así sigue contando como error y no como «sin cambios».
        if (existing?.url && existing.fingerprint) {
            const probe = await probeFile(existing.url);
            if (probe.ok && probe.fingerprint) {
                if (probe.fingerprint === existing.fingerprint && existing.status !== 'error') {
                    if (!other) report.unchanged++;
                    return;
                }
                const { fileName, url, revision } = existing;
                if (other && !isPdf({ fileName: '', mime: probe.mime })) {
                    await saveOther({ ...base, fileName, url, revision, fingerprint: probe.fingerprint });
                    return;
                }
                await save({ ...base, fileName, url, revision, fingerprint: probe.fingerprint }, existing, probe.size);
                return;
            }
            // Ya no está en esa URL (otro nombre) o no hay huella: por view.php, como la primera vez
        }
        const resolved = await resolveResourceRevision(item.cmid);
        // No es un archivo de pluginfile, o no es de este mismo Moodle (de otro origen no se descarga nada)
        if (!resolved || !isSameOrigin(resolved.url)) {
            await saveOther({ ...base, fileName: resolved?.fileName.split('/').pop() ?? null, url: null, revision: resolved?.revision ?? null, fingerprint: null });
            return;
        }
        const fileName = resolved.fileName.split('/').pop();
        const { url, revision, fingerprint, size } = resolved;
        if (!isPdf({ fileName, mime: resolved.mime })) {
            await saveOther({ ...base, fileName, url, revision, fingerprint });
            return;
        }
        if (existing && !other && existing.revision === resolved.revision && existing.status !== 'error') {
            // Registro sin huella (de la 2.0.0): se guarda la de ahora para no volver a abrir view.php
            if (!existing.fingerprint && resolved.fingerprint) await store.updateFile(item.cmid, { fingerprint: resolved.fingerprint });
            report.unchanged++;
            return;
        }
        await save({ ...base, fileName, url, revision, fingerprint }, existing, size);
    }

    // PDF de una carpeta: su URL no lleva revisión, así que solo cuenta la huella del HEAD.
    async function processFolderFile({ course, folder, path, url, key }) {
        const existing = await store.getFile(key);
        const probe = await probeFile(url);
        if (!probe.ok) throw new Error(`HTTP ${probe.status}`);
        // Sin huella no se sabe si ha cambiado: con un registro de la misma URL no se descarga en cada ejecución
        const same = probe.fingerprint ? probe.fingerprint === existing?.fingerprint : existing?.url === url;
        if (existing && existing.status !== 'error' && same) {
            report.unchanged++;
            return;
        }
        const file = { cmid: key, courseId: course.id, courseName: course.fullname, fileName: `${folder.name}/${path}`, url, revision: null, fingerprint: probe.fingerprint };
        await save(file, existing, probe.size);
    }

    let next = 0;
    async function worker() {
        while (!stopped && !signal?.aborted && next < total) {
            const task = tasks[next++];
            try {
                await (task.key ? processFolderFile(task) : processResource(task));
            } catch (e) {
                if (!stopOn(e)) {
                    report.errors++;
                    console.warn(`Moodle Unizar 2: buscador: falló «${task.name}»:`, e);
                }
            }
            onProgress?.({ done: ++done, total, current: task.name });
        }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    if (signal?.aborted) stopped = true;

    // 3. Recursos y archivos de carpeta que ya no existen en asignaturas con lista completa.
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
