// Caja de búsqueda en la barra superior: asignaturas y actividades (índice de navegación, solo API AJAX) y, si se
// activa, el texto de los PDF indexados. Nada de eso se toca hasta que el usuario enfoca la caja, y el store y
// pdf.js solo se cargan con el buscador de PDF.
import { isQuizPage, MoodleSessionError } from '../moodle/api.js';
import { safeUrl } from '../core/sanitize.js';
import { loadNavIndex, searchNav } from './navindex.js';

const NAV = '.primary-navigation ul[role=menubar]';
// Fuera del menubar: el «Más» de Moodle (core/moremenu) mueve sus hijos y espera un .nav-link en
// cada uno; sin él lanza un TypeError, deja de recolocar y los elementos se salen de la barra.
const BOX = '[data-mup="search"]';
const STYLE_ID = 'mup-search-styles';
const PDF_LABEL = 'Buscar en apuntes…';
const NAV_PLACEHOLDER = 'Buscar asignaturas…';
const NAV_LABEL = 'Buscar asignaturas y actividades';
const DEBOUNCE_MS = 200;
const MIN_CHARS = 2;
const START_ERROR = 'No se pudo iniciar el buscador';
const SESSION_ERROR = 'Sesión caducada, recarga Moodle';

// Qué busca la caja, según la última configuración aplicada
let mode = { nav: true, pdf: false, past: false };
// Estado del indexado: uno solo por página aunque la caja se vuelva a crear
const state = { running: false, progress: null, message: '', count: null, autoTried: false };
// Índice de asignaturas y actividades de esta página: se carga al enfocar la caja
const navSearch = { index: null, loading: null, message: '' };
let searchSeq = 0;
let outsideListener = false;
let shortcutListener = false;

// Carga diferida: el módulo de pdf.js (store -> pdftext) no se evalúa hasta el primer uso (foco en la caja).
const getStore = async () => (await import('./store.js')).openStore();
const getIndexer = () => import('./indexer.js');

export const shouldRunSearch = (loc) => !isQuizPage(loc);

const modeKey = () => [mode.nav && 'nav', mode.pdf && 'pdf'].filter(Boolean).join(' ');

function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (k === 'class') node.className = v;
        else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
}

const css = (navbarImage) => `
[data-mup="search"] { position: relative; display: flex; align-items: center; flex: 0 1 auto; min-width: 0; }
/* Como el menú principal del tema, que se oculta por debajo de 768 px */
@media (max-width: 767.98px) { [data-mup="search"] { display: none; } }
[data-mup="search"] input[type=search] {
    width: 11rem; max-width: 100%; min-width: 6rem; margin: 0 4px; padding: 6px 10px; border-radius: 6px;
    border: 1px solid var(--mup-nav-text, #fff);
    background: ${navbarImage ? 'rgba(0,0,0,0.55)' : 'transparent'};
    color: var(--mup-nav-text, #fff); text-shadow: none;
}
[data-mup="search"] input[type=search]::placeholder { color: var(--mup-nav-text, #fff); opacity: 1; }
[data-mup="search"] [data-mup-panel] {
    position: absolute; top: 100%; left: 0; z-index: 1050; width: 26rem; max-width: 90vw; max-height: 70vh;
    overflow: auto; background: #fff; color: #1a1a1a; border: 1px solid #bbb; border-radius: 8px;
    box-shadow: 0 6px 20px rgba(0,0,0,0.25); text-shadow: none; font-size: 0.875rem;
}
[data-mup="search"] [data-mup-panel][hidden] { display: none; }
[data-mup="search"] [data-mup-results] a { display: block; padding: 8px 12px; color: #1a1a1a; text-decoration: none; border-bottom: 1px solid #eee; }
[data-mup="search"] [data-mup-results] a:hover, [data-mup="search"] [data-mup-results] a[aria-selected=true] { background: #e8f0fe; }
[data-mup="search"] .mup-group { padding: 6px 12px 4px; color: #555; background: #f6f6f6; font-size: 0.75rem; font-weight: 600; border-bottom: 1px solid #eee; }
[data-mup="search"] .mup-file { font-weight: 600; word-break: break-word; }
[data-mup="search"] .mup-meta { color: #555; font-size: 0.8rem; }
[data-mup="search"] .mup-snippet { margin-top: 2px; }
[data-mup="search"] mark { background: #ffe58a; color: #1a1a1a; padding: 0; }
[data-mup="search"] [data-mup-status] { padding: 8px 12px; color: #a50e0e; background: #f6f6f6; }
[data-mup="search"] [data-mup-footer] { padding: 8px 12px; color: #1a1a1a; background: #f6f6f6; }
[data-mup="search"] [data-mup-footer] button { border: 0; background: none; color: #0b57d0; text-decoration: underline; padding: 0; cursor: pointer; }
[data-mup="search"] [data-mup-footer] .mup-error { display: block; color: #a50e0e; }
`;

function ensureStyle(config) {
    const text = css(!!safeUrl(config?.images?.navbarBg));
    let style = document.getElementById(STYLE_ID);
    if (!style) {
        style = el('style', { id: STYLE_ID });
        document.head.append(style);
    }
    if (style.textContent !== text) style.textContent = text;
}

// El panel se ve si el usuario lo ha abierto (foco, escribir, flechas) y tiene algo que enseñar
function syncPanel(box) {
    const panel = box.querySelector('[data-mup-panel]');
    const open = box.hasAttribute('data-mup-open')
        && !!panel.querySelector('[data-mup-results] a, [data-mup-status]:not([hidden]), [data-mup-footer]');
    panel.hidden = !open;
    box.querySelector('input').setAttribute('aria-expanded', String(open));
}

function setOpen(box, open) {
    box.toggleAttribute('data-mup-open', open);
    syncPanel(box);
}

function renderStatus(box) {
    const status = box.querySelector('[data-mup-status]');
    if (!status) return;
    status.textContent = navSearch.message;
    status.hidden = !navSearch.message;
    syncPanel(box);
}

function renderFooter(box) {
    const footer = box.querySelector('[data-mup-footer]');
    if (!footer) return;
    footer.replaceChildren();
    if (state.running) {
        const p = state.progress;
        footer.append(`Indexando ${p ? p.done : 0}/${p ? p.total : 0}…`);
        return;
    }
    if (state.message) footer.append(el('span', { class: 'mup-error' }, state.message));
    const button = el('button', { type: 'button' }, state.count > 0 ? 'Actualizar' : 'Indexar mis asignaturas');
    button.addEventListener('click', () => startIndex());
    if (state.count > 0) footer.append(`${state.count} PDFs indexados · `);
    footer.append(button);
}

const rerender = () => { const box = document.querySelector(BOX); if (box) renderFooter(box); };

async function loadCount() {
    const files = await (await getStore()).listFiles();
    state.count = files.filter((f) => f.status === 'ok').length;
}

async function startIndex() {
    if (state.running) return;
    state.running = true;
    state.progress = null;
    state.message = '';
    rerender();
    try {
        const { runIndex } = await getIndexer();
        const report = await runIndex({ onProgress: (p) => { state.progress = p; rerender(); }, includePast: mode.past });
        if (report.sessionExpired) state.message = SESSION_ERROR;
        else if (report.quotaExceeded) state.message = 'Sin espacio para el índice';
        else if (report.errors > 0 && report.indexed + report.unchanged + report.empty === 0) state.message = 'No se pudo leer ningún PDF en este navegador';
        else if (report.errors > 0) state.message = `${report.errors} PDFs no se pudieron leer`;
    } catch (e) {
        state.message = e instanceof MoodleSessionError ? SESSION_ERROR : 'No se pudo indexar';
    }
    state.running = false;
    try { await loadCount(); } catch { /* el pie sigue con el recuento anterior */ }
    rerender();
    const input = document.querySelector(`${BOX} input`);
    if (input) runSearch(input);
}

// Carga el índice de navegación (lo reconstruye si toca) y repite la búsqueda en curso. Una sola carga a la vez.
function loadNav() {
    navSearch.loading ??= loadNavIndex()
        .then((index) => {
            navSearch.index = index;
            navSearch.message = '';
        }, (e) => {
            if (e instanceof MoodleSessionError) navSearch.message = SESSION_ERROR;
            else {
                console.error('Moodle Unizar 2: buscador de asignaturas:', e);
                navSearch.message = START_ERROR;
            }
        })
        .finally(() => {
            navSearch.loading = null;
            const box = document.querySelector(BOX);
            if (!box) return;
            renderStatus(box);
            runSearch(box.querySelector('input'));
        });
}

// pdf.js abre el PDF en la página y resalta la palabra encontrada, tal como sale en el PDF (con sus tildes). Sin
// ?forcedownload: con él el navegador descarga el archivo en vez de abrirlo en el visor, y se pierden página y resaltado.
function pdfHref({ url, page, snippet }) {
    let base = url;
    try {
        const u = new URL(url);
        u.searchParams.delete('forcedownload');
        u.hash = '';
        base = u.href;
    } catch { /* URL no válida: tal cual */ }
    return `${base}#page=${page}` + (snippet.match ? `&search=${encodeURIComponent(snippet.match)}&phrase=true` : '');
}

function renderResults(box, places, hits) {
    const list = box.querySelector('[data-mup-results]');
    list.replaceChildren();
    box.querySelector('input').removeAttribute('aria-activedescendant');
    let i = 0; // ids por posición: un cmid puede llevar espacios ("77/Tema 1.pdf")
    const option = (props, ...children) => el('a', { id: `mup-search-opt-${i++}`, role: 'option', 'aria-selected': 'false', ...props }, ...children);
    const group = (label) => el('div', { class: 'mup-group', role: 'presentation' }, label);
    // Las asignaturas y actividades se abren en la misma pestaña; los PDF, en otra
    if (places.length) list.append(group('Asignaturas y actividades'));
    for (const place of places) {
        list.append(option({ href: place.url },
            el('div', { class: 'mup-file' }, place.name),
            el('div', { class: 'mup-meta' }, place.kind === 'course' ? 'Asignatura' : place.courseName)));
    }
    if (hits.length) list.append(group('En los PDF'));
    for (const hit of hits) {
        const { before, match, after } = hit.snippet;
        list.append(option({ href: pdfHref(hit), target: '_blank', rel: 'noopener' },
            el('div', { class: 'mup-file' }, hit.fileName),
            el('div', { class: 'mup-meta' }, `${hit.courseName} · pág. ${hit.page}`),
            el('div', { class: 'mup-snippet' }, before, el('mark', {}, match), after)));
    }
    syncPanel(box);
}

async function runSearch(input) {
    const box = input.closest(BOX);
    const query = input.value.trim();
    const seq = ++searchSeq;
    if (query.length < MIN_CHARS) return renderResults(box, [], []);
    const places = mode.nav && navSearch.index ? searchNav(navSearch.index, query) : [];
    let hits = [];
    if (mode.pdf) {
        try { hits = await (await getStore()).search(query, 20); } catch { /* sin resultados */ }
    }
    if (seq === searchSeq && box.isConnected) renderResults(box, places, hits);
}

function setActive(box, delta) {
    const input = box.querySelector('input');
    const links = [...box.querySelectorAll('[data-mup-results] a')];
    if (!links.length) { input.removeAttribute('aria-activedescendant'); return; }
    const current = links.findIndex((l) => l.getAttribute('aria-selected') === 'true');
    const next = current < 0 ? (delta > 0 ? 0 : links.length - 1) : (current + delta + links.length) % links.length;
    links.forEach((l, i) => l.setAttribute('aria-selected', String(i === next)));
    input.setAttribute('aria-activedescendant', links[next].id);
    links[next].scrollIntoView({ block: 'nearest' });
}

function buildBox() {
    const input = el('input', { type: 'search', class: 'form-control', placeholder: mode.pdf ? PDF_LABEL : NAV_PLACEHOLDER,
        'aria-label': mode.pdf ? PDF_LABEL : NAV_LABEL, 'aria-keyshortcuts': '/', autocomplete: 'off',
        role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'mup-search-results', 'aria-autocomplete': 'list' });
    const results = el('div', { 'data-mup-results': '', id: 'mup-search-results', role: 'listbox' });
    const panel = el('div', { 'data-mup-panel': '', hidden: '' }, results);
    if (mode.nav) panel.append(el('div', { 'data-mup-status': '', hidden: '' }));
    // El pie del indexado, solo con el buscador de PDF
    if (mode.pdf) panel.append(el('div', { 'data-mup-footer': '' }));
    const box = el('div', { 'data-mup': 'search', 'data-mup-mode': modeKey() }, input, panel);

    let timer;
    input.addEventListener('focus', async () => {
        setOpen(box, true);
        if (mode.nav) {
            renderStatus(box);
            loadNav();
        }
        if (!mode.pdf) return;
        renderFooter(box);
        try {
            await loadCount();
            if (state.message === START_ERROR) state.message = '';
            renderFooter(box);
            if (!state.running && !state.autoTried) {
                state.autoTried = true;
                if ((await (await getIndexer()).needsRefresh())) startIndex();
            }
        } catch (e) {
            // Sin IndexedDB (p. ej. navegación privada), o no carga el módulo: que se vea
            console.error('Moodle Unizar 2: buscador:', e);
            state.message = START_ERROR;
            renderFooter(box);
        }
    });
    input.addEventListener('input', () => {
        setOpen(box, true);
        clearTimeout(timer);
        timer = setTimeout(() => runSearch(input), DEBOUNCE_MS);
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); setOpen(box, false); e.stopPropagation(); return; } // sin preventDefault el navegador vacía la caja y el input la reabre
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(box, true);
            setActive(box, e.key === 'ArrowDown' ? 1 : -1);
        } else if (e.key === 'Enter') {
            const link = box.querySelector('[data-mup-results] a[aria-selected=true]') ?? box.querySelector('[data-mup-results] a');
            if (link) { e.preventDefault(); link.click(); }
        }
        // Los manejadores de teclado de la barra de Moodle no deben ver estas teclas
        e.stopPropagation();
    });

    if (!outsideListener) {
        outsideListener = true;
        document.addEventListener('mousedown', (e) => {
            const current = document.querySelector(BOX);
            if (current && !current.contains(e.target)) setOpen(current, false);
        });
    }
    return box;
}

// «/» con el foco fuera de un campo de texto lleva a la caja. Si no se puede enfocar (por debajo de 768 px está
// oculta), la tecla sigue su curso.
function onShortcut(e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const input = document.querySelector(`${BOX} input`);
    if (!input) return;
    input.focus();
    if (document.activeElement === input) e.preventDefault();
}

export function applySearch(config) {
    const features = config?.features ?? {};
    // Asignaturas y actividades: activado salvo que se desactive (solo consulta la API). PDF: desactivado salvo que
    // se active expresamente (el indexado abre cada recurso, y Moodle lo registra como visita).
    const navOn = features.enableNavSearch !== false;
    const pdfOn = features.enableSearch === true;
    if (!navOn && !pdfOn) {
        document.querySelector(BOX)?.remove();
        document.getElementById(STYLE_ID)?.remove();
        return;
    }
    mode = { nav: navOn, pdf: pdfOn, past: features.enableSearchPast === true };
    if (!shortcutListener) {
        shortcutListener = true;
        document.addEventListener('keydown', onShortcut);
    }
    const mine = document.querySelector(`${NAV} > li > a.nav-link[href$="/add/my/courses.php"]`)?.closest('li');
    if (!mine) return;
    ensureStyle(config);
    const nav = mine.closest('.primary-navigation');
    if (!nav) return;
    let existing = document.querySelector(BOX);
    // Ha cambiado lo que busca (p. ej. se ha activado el buscador de PDF): caja nueva
    if (existing && existing.dataset.mupMode !== modeKey()) {
        existing.remove();
        existing = null;
    }
    if (existing) {
        if (existing.previousElementSibling !== nav) nav.after(existing);
        return;
    }
    nav.after(buildBox());
}
