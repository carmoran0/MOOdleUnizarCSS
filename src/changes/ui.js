// Pestaña «Novedades» en la navegación de la asignatura y panel con los cambios detectados.
import { checkCourse, markSeen, countChanges } from './snapshot.js';
import { getSession } from '../moodle/session.js';
import { isQuizPage, MoodleSessionError } from '../moodle/api.js';

const SECTIONS = [
    ['added', 'Nuevos'],
    ['updated', 'Actualizados'],
    ['renamed', 'Renombrados'],
    ['removed', 'Eliminados'],
];
const NAV = '.secondary-navigation ul.nav-tabs[role=menubar]';
const TAB = 'li[data-mup="changes-tab"]';
const PANEL = 'dialog[data-mup="changes-panel"]';
// Enlace a la asignatura que abre el panel al cargar (lo usa el resumen de Área personal)
const OPEN_HASH = '#mup-novedades';
const REVISIONS_HINT = 'Los PDF que se vuelven a subir con el mismo nombre no salen aquí. Para verlos, activa «Detectar PDF resubidos» en las opciones o en el menú de Tampermonkey.';

// Una consulta por asignatura y página: { promise, changes, sessionError, failedAt, revisions }
const states = new Map();
// OPEN_HASH abre el panel una sola vez por carga (applyChanges se repite con cada cambio del DOM)
let openedFromHash = false;

export const shouldRunChanges = (loc) => !isQuizPage(loc) && getSession().courseId != null && getSession().courseId !== 1;

function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (k === 'class') node.className = v;
        else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
}

const RETRY_MS = 60 * 1000;

// `revisions`: con «Detectar PDF resubidos»
function startCheck(courseId, revisions) {
    let state = states.get(courseId);
    // Un fallo que no es de sesión puede reintentarse, como mucho una vez por minuto
    if (state && !(state.failedAt != null && Date.now() - state.failedAt >= RETRY_MS)) return state;
    state = { changes: null, sessionError: false, failedAt: null, revisions };
    state.promise = checkCourse(courseId, Date.now(), { revisions })
        .then(({ changes }) => { state.changes = changes; })
        .catch((err) => {
            if (err instanceof MoodleSessionError) state.sessionError = true;
            else state.failedAt = Date.now();
        })
        .then(() => refresh(courseId));
    states.set(courseId, state);
    return state;
}

function renderBadge(courseId) {
    const link = document.querySelector(`${TAB} > a`);
    if (!link) return;
    const state = states.get(courseId);
    const n = state?.changes ? countChanges(state.changes) : 0;
    let badge = link.querySelector('.badge');
    if (n > 0) {
        if (!badge) {
            badge = el('span', { class: 'badge bg-secondary ms-1' });
            link.append(badge);
        }
        if (badge.textContent !== String(n)) badge.textContent = String(n);
    } else if (badge) {
        badge.remove();
    }
}

function renderPanel(courseId, dialog) {
    const state = states.get(courseId);
    dialog.replaceChildren();
    dialog.append(el('h2', { class: 'h4' }, 'Novedades'));
    if (state.sessionError) {
        dialog.append(el('p', { class: 'text-danger' }, 'Sesión caducada, recarga Moodle'));
    } else if (state.failedAt != null) {
        dialog.append(el('p', { class: 'text-danger' }, 'No se pudo comprobar las novedades'));
    } else if (!state.changes) {
        dialog.append(el('p', {}, 'Comprobando…'));
    } else if (countChanges(state.changes) === 0) {
        dialog.append(el('p', {}, 'Sin novedades.'));
    }
    if (state.changes) {
        for (const [kind, title] of SECTIONS) {
            const entries = state.changes[kind];
            if (!entries.length) continue;
            const list = el('ul', { class: 'list-unstyled' });
            for (const entry of entries) {
                const item = kind === 'renamed' || kind === 'updated' ? entry.item : entry;
                const label = kind === 'renamed' ? `${item.name} (antes: ${entry.oldName})` : item.name;
                const li = el('li', {});
                if (kind !== 'removed' && item.url) li.append(el('a', { href: item.url }, label));
                else li.append(label);
                list.append(li);
            }
            dialog.append(el('h3', { class: 'h5 mt-3' }, title), list);
        }
    }
    if (!state.revisions) dialog.append(el('p', { class: 'small text-muted mt-3', 'data-mup': 'changes-hint' }, REVISIONS_HINT));
    const markBtn = el('button', { type: 'button', class: 'btn btn-primary me-2' }, 'Marcar como visto');
    markBtn.addEventListener('click', async () => {
        await markSeen(courseId);
        state.changes = { added: [], removed: [], renamed: [], updated: [] };
        renderBadge(courseId);
        dialog.close();
    });
    const closeBtn = el('button', { type: 'button', class: 'btn btn-secondary' }, 'Cerrar');
    closeBtn.addEventListener('click', () => dialog.close());
    dialog.append(el('div', { class: 'mt-3' }, markBtn, closeBtn));
}

function openPanel(courseId) {
    let dialog = document.querySelector(PANEL);
    if (!dialog) {
        dialog = el('dialog', { 'data-mup': 'changes-panel' });
        document.body.append(dialog);
    }
    renderPanel(courseId, dialog);
    if (!dialog.open) dialog.showModal();
}

function refresh(courseId) {
    renderBadge(courseId);
    const dialog = document.querySelector(PANEL);
    if (dialog?.open) renderPanel(courseId, dialog);
}

function ensureTab(courseId) {
    if (document.querySelector(TAB)) return;
    const nav = document.querySelector(NAV);
    if (!nav) return;
    const link = el('a', { class: 'nav-link', role: 'menuitem', href: '#', tabindex: '0' }, 'Novedades');
    link.addEventListener('click', (e) => { e.preventDefault(); openPanel(courseId); });
    const tab = el('li', { class: 'nav-item', role: 'none', 'data-mup': 'changes-tab' }, link);
    const more = nav.querySelector(':scope > li[data-region="morebutton"]');
    if (more) more.before(tab);
    else nav.append(tab);
}

export function applyChanges(config) {
    if (config?.features?.enableChangeDetector !== true) {
        document.querySelector(TAB)?.remove();
        document.querySelector(PANEL)?.remove();
        return;
    }
    const { courseId } = getSession();
    if (courseId == null || courseId === 1) return;
    startCheck(courseId, config.features.enableChangeRevisions === true);
    ensureTab(courseId);
    renderBadge(courseId);
    // Antes de que acabe la comprobación, el panel dice «Comprobando…» y se actualiza al terminar
    if (!openedFromHash && location.hash === OPEN_HASH) {
        openedFromHash = true;
        openPanel(courseId);
    }
}
