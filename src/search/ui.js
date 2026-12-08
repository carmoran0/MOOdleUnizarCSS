// Caja «Buscar en apuntes» en la barra superior: busca en el texto de los PDF indexados.
// El store y pdf.js no se tocan hasta que el usuario enfoca la caja.
import { isQuizPage, MoodleSessionError } from '../moodle/api.js';
import { safeUrl } from '../core/sanitize.js';

const NAV = '.primary-navigation ul[role=menubar]';
// Fuera del menubar: el «Más» de Moodle (core/moremenu) mueve sus hijos y espera un .nav-link en
// cada uno; sin él lanza un TypeError, deja de recolocar y los elementos se salen de la barra.
const BOX = '[data-mup="search"]';
const STYLE_ID = 'mup-search-styles';
const PLACEHOLDER = 'Buscar en apuntes…';
const DEBOUNCE_MS = 200;
const MIN_CHARS = 2;
const START_ERROR = 'No se pudo iniciar el buscador';

// Estado del indexado: uno solo por página aunque la caja se vuelva a crear
const state = { running: false, progress: null, message: '', count: null, autoTried: false };
let searchSeq = 0;
let outsideListener = false;

// Carga diferida: el módulo de pdf.js (store -> pdftext) no se evalúa hasta el primer uso (foco en la caja).
const getStore = async () => (await import('./store.js')).openStore();
const getIndexer = () => import('./indexer.js');

export const shouldRunSearch = (loc) => !isQuizPage(loc);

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
[data-mup="search"] .mup-file { font-weight: 600; word-break: break-word; }
[data-mup="search"] .mup-meta { color: #555; font-size: 0.8rem; }
[data-mup="search"] .mup-snippet { margin-top: 2px; }
[data-mup="search"] mark { background: #ffe58a; color: #1a1a1a; padding: 0; }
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
        const report = await runIndex({ onProgress: (p) => { state.progress = p; rerender(); } });
        if (report.sessionExpired) state.message = 'Sesión caducada, recarga Moodle';
        else if (report.quotaExceeded) state.message = 'Sin espacio para el índice';
        else if (report.errors > 0 && report.indexed + report.unchanged + report.empty === 0) state.message = 'No se pudo leer ningún PDF en este navegador';
        else if (report.errors > 0) state.message = `${report.errors} PDFs no se pudieron leer`;
    } catch (e) {
        state.message = e instanceof MoodleSessionError ? 'Sesión caducada, recarga Moodle' : 'No se pudo indexar';
    }
    state.running = false;
    try { await loadCount(); } catch { /* el pie sigue con el recuento anterior */ }
    rerender();
    const input = document.querySelector(`${BOX} input`);
    if (input) runSearch(input);
}

function renderResults(box, hits) {
    const list = box.querySelector('[data-mup-results]');
    list.replaceChildren();
    box.querySelector('input').removeAttribute('aria-activedescendant');
    for (const hit of hits) {
        const { before, match, after } = hit.snippet;
        const link = el('a', { id: `mup-search-opt-${hit.cmid}-${hit.page}`, href: `${hit.url}#page=${hit.page}`, target: '_blank', rel: 'noopener', role: 'option', 'aria-selected': 'false' },
            el('div', { class: 'mup-file' }, hit.fileName),
            el('div', { class: 'mup-meta' }, `${hit.courseName} · pág. ${hit.page}`),
            el('div', { class: 'mup-snippet' }, before, el('mark', {}, match), after));
        list.append(link);
    }
}

async function runSearch(input) {
    const box = input.closest(BOX);
    const query = input.value.trim();
    const seq = ++searchSeq;
    if (query.length < MIN_CHARS) return renderResults(box, []);
    let hits = [];
    try { hits = await (await getStore()).search(query, 20); } catch { /* sin resultados */ }
    if (seq === searchSeq && box.isConnected) renderResults(box, hits);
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
    const input = el('input', { type: 'search', class: 'form-control', placeholder: PLACEHOLDER, 'aria-label': PLACEHOLDER, autocomplete: 'off',
        role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'mup-search-results', 'aria-autocomplete': 'list' });
    const results = el('div', { 'data-mup-results': '', id: 'mup-search-results', role: 'listbox' });
    const footer = el('div', { 'data-mup-footer': '' });
    const panel = el('div', { 'data-mup-panel': '', hidden: '' }, results, footer);
    const box = el('div', { 'data-mup': 'search' }, input, panel);

    const setOpen = (open) => {
        panel.hidden = !open;
        input.setAttribute('aria-expanded', String(open));
    };
    let timer;
    input.addEventListener('focus', async () => {
        setOpen(true);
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
            console.error('MOOdle Personalizado: buscador:', e);
            state.message = START_ERROR;
            renderFooter(box);
        }
    });
    input.addEventListener('input', () => {
        setOpen(true);
        clearTimeout(timer);
        timer = setTimeout(() => runSearch(input), DEBOUNCE_MS);
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); setOpen(false); e.stopPropagation(); return; } // sin preventDefault el navegador vacía la caja y el input la reabre
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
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
            if (current && !current.contains(e.target)) {
                current.querySelector('[data-mup-panel]').hidden = true;
                current.querySelector('input').setAttribute('aria-expanded', 'false');
            }
        });
    }
    return box;
}

export function applySearch(config) {
    // Desactivada salvo que se active expresamente: el indexado abre cada recurso (Moodle lo registra como visita)
    if (config?.features?.enableSearch !== true) {
        document.querySelector(BOX)?.remove();
        document.getElementById(STYLE_ID)?.remove();
        return;
    }
    const mine = document.querySelector(`${NAV} > li > a.nav-link[href$="/add/my/courses.php"]`)?.closest('li');
    if (!mine) return;
    ensureStyle(config);
    const nav = mine.closest('.primary-navigation');
    if (!nav) return;
    const existing = document.querySelector(BOX);
    if (existing) {
        if (existing.previousElementSibling !== nav) nav.after(existing);
        return;
    }
    nav.after(buildBox());
}
