// Índice de asignaturas y actividades para la caja de búsqueda de la barra superior. Solo usa la API AJAX
// (core_course_get_enrolled_courses_by_timeline_classification y core_courseformat_get_state), que en
// Moodle 4.5 no registra nada ni actualiza el último acceso a las asignaturas.
// No importa pdftext.js ni store.js: pdf.js solo se carga con el buscador de PDF.
import { storage } from '#platform';
import { fetchCourses, fetchCourseItems, MoodleSessionError } from '../moodle/api.js';
import { getSession } from '../moodle/session.js';

const KEY = 'mup:nav:index';
const MAX_AGE = 6 * 60 * 60 * 1000;
const PARTIAL_MAX_AGE = 10 * 60 * 1000; // le faltan las actividades de alguna asignatura: se reintenta antes
const CONCURRENCY = 2;

/** @typedef {{ kind: 'course' | 'item', name: string, courseName: string, modname: string | null, url: string }} NavEntry */

// Minúsculas, sin tildes y con un solo espacio entre palabras: «Cálculo  II» -> «calculo ii».
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Asignaturas en curso y sus actividades visibles con enlace, en el orden de Moodle. Si las actividades de una
// asignatura no se pueden leer por algo que no es la sesión, la asignatura sale igual (la lista de asignaturas sí
// se ha leído), sin ellas, y `partial` es true. Con la sesión caducada se para y se lanza el error.
async function buildEntries() {
    const courses = await fetchCourses('inprogress');
    const { wwwroot } = getSession();
    const items = []; // posición de la asignatura -> sus actividades (sin entrada si han fallado)
    let next = 0;
    let sessionError = null;
    let partial = false;
    async function worker() {
        while (!sessionError && next < courses.length) {
            const i = next++;
            try {
                items[i] = (await fetchCourseItems(courses[i].id, { htmlFallback: false })).items;
            } catch (e) {
                if (e instanceof MoodleSessionError) sessionError = e;
                else partial = true;
            }
        }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    if (sessionError) throw sessionError;

    const entries = courses.flatMap((course, i) => {
        const courseName = course.fullname;
        return [
            { kind: 'course', name: courseName, courseName, modname: null, url: `${wwwroot}/course/view.php?id=${course.id}` },
            ...(items[i] ?? [])
                .filter((item) => item.url && item.uservisible !== false && item.modname !== 'label')
                .map((item) => ({ kind: 'item', name: item.name, courseName, modname: item.modname, url: item.url })),
        ];
    });
    return { entries, partial };
}

/**
 * Índice guardado en `mup:nav:index`; se reconstruye si falta o tiene más de 6 h. Uno parcial (con `partial: true`:
 * le faltan las actividades de alguna asignatura) se reconstruye pasados 10 min.
 * @returns {Promise<{ builtAt: number, entries: NavEntry[], partial?: true }>}
 */
export async function loadNavIndex({ now = Date.now() } = {}) {
    const saved = await storage.get(KEY);
    const maxAge = saved?.partial ? PARTIAL_MAX_AGE : MAX_AGE;
    if (Array.isArray(saved?.entries) && now - saved.builtAt <= maxAge) return saved;
    const { entries, partial } = await buildEntries();
    const index = partial ? { builtAt: now, entries, partial: true } : { builtAt: now, entries };
    await storage.set(KEY, index);
    return index;
}

/**
 * Entradas cuyo nombre contiene todas las palabras de la consulta. Primero las que empiezan por la consulta, luego
 * las que tienen una palabra que empieza por su primera palabra y luego el resto; a igualdad, asignaturas antes
 * que actividades y después el nombre más corto.
 * @returns {NavEntry[]}
 */
export function searchNav(index, query, limit = 8) {
    const words = fold(query).split(' ').filter(Boolean);
    if (!words.length) return [];
    const phrase = words.join(' ');
    const found = [];
    for (const entry of index.entries) {
        const name = fold(entry.name);
        if (!words.every((w) => name.includes(w))) continue;
        const rank = name.startsWith(phrase) ? 0 : name.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(words[0])) ? 1 : 2;
        found.push({ entry, rank, kind: entry.kind === 'course' ? 0 : 1, length: name.length });
    }
    found.sort((a, b) => a.rank - b.rank || a.kind - b.kind || a.length - b.length);
    return found.slice(0, limit).map((f) => f.entry);
}
