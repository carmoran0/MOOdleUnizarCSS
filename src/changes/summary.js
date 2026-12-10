// Tarjeta «Novedades en tus asignaturas» en Área personal: las asignaturas en curso con cambios.
// Usa la misma comprobación sin huella que la pestaña de la asignatura (solo get_state).
import { checkCourse, countChanges } from './snapshot.js';
import { getSession } from '../moodle/session.js';
import { fetchInProgressCourses, MoodleSessionError } from '../moodle/api.js';

const CARD = 'section[data-mup="changes-summary"]';
const CONCURRENCY = 2;

// Una consulta por carga de página: { status: 'checking' | 'done' | 'session', rows: [{ id, fullname, count }] }
let state = null;
let card = null;

export const shouldRunChangesSummary = (loc) => /\/my\/(index\.php)?$/.test(loc.pathname);

function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (k === 'class') node.className = v;
        else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
}

async function run(current) {
    const courses = await fetchInProgressCourses();
    const found = [];
    let next = 0;
    const worker = async () => {
        while (current.status === 'checking' && next < courses.length) {
            const course = courses[next++];
            try {
                const { changes } = await checkCourse(course.id, Date.now(), { revisions: false, htmlFallback: false });
                const count = countChanges(changes);
                if (count > 0) found.push({ order: next, id: course.id, fullname: course.fullname, count });
            } catch (err) {
                if (err instanceof MoodleSessionError) current.status = 'session';
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, courses.length) }, worker));
    // Estable: a igualdad de número, el orden de Moodle
    current.rows = found.sort((a, b) => b.count - a.count || a.order - b.order);
    if (current.status === 'checking') current.status = 'done';
}

function start() {
    const current = { status: 'checking', rows: [] };
    state = current;
    run(current)
        .catch((err) => { current.status = err instanceof MoodleSessionError ? 'session' : 'done'; })
        .then(() => render());
}

function render() {
    if (!card) return;
    card.replaceChildren(el('h2', { class: 'h5' }, 'Novedades en tus asignaturas'));
    if (state.status === 'checking') {
        card.append(el('p', {}, 'Comprobando…'));
    } else if (state.status === 'session') {
        card.append(el('p', { class: 'text-danger' }, 'Sesión caducada, recarga Moodle'));
    } else if (!state.rows.length) {
        card.append(el('p', {}, 'Sin novedades en tus asignaturas.'));
    } else {
        const { wwwroot } = getSession();
        const list = el('ul', { class: 'list-unstyled mb-0' });
        for (const row of state.rows) {
            const link = el('a', { href: `${wwwroot}/course/view.php?id=${row.id}#mup-novedades` }, row.fullname);
            list.append(el('li', { class: 'd-flex justify-content-between align-items-center py-1' }, link, el('span', { class: 'badge bg-secondary ms-2' }, String(row.count))));
        }
        card.append(list);
    }
}

export function applyChangesSummary(config) {
    if (config?.features?.enableChangeDetector !== true) {
        document.querySelector(CARD)?.remove();
        return;
    }
    const main = document.getElementById('region-main');
    if (!main) return;
    if (!state) start();
    if (!card) card = el('section', { class: 'card card-body mb-3', 'data-mup': 'changes-summary' });
    if (main.firstElementChild !== card) {
        main.prepend(card);
        render();
    }
}
