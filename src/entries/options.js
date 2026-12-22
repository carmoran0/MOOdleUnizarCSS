// Página de opciones de la extensión (popup de la barra y pestaña de opciones)
import { PREDEFINED_THEMES } from '../themes.js';
import { DEFAULT_CONFIG as FULL_DEFAULT_CONFIG, CONFIG_VERSION, migrateConfig, onekoSpeed } from '../defaults.js';
import { loadConfig, saveConfig as storeConfig, storage } from '#platform';
import { AGENT_DATA, hasConsent } from '../agent/consent.js';

globalThis.browser ??= chrome;

// Las opciones nunca han guardado `selectors` (el content script los toma de
// DEFAULT_CONFIG): al restaurar o importar se siguen guardando sin ellos.
const { selectors, ...DEFAULT_CONFIG } = FULL_DEFAULT_CONFIG;

// Filas de «Imágenes»: id del input (clave de config.images) y nombre visible
const IMAGE_FIELDS = [
    ['background', 'Fondo'],
    ['navbarBg', 'Barra de navegación'],
    ['calendarBg', 'Calendario'],
    ['tarjeta', 'Tarjetas'],
    ['iconoPDF', 'Iconos de PDF'],
    ['logo', 'Logo'],
    ['userProfile', 'Foto de perfil'],
];
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

const $ = (id) => document.getElementById(id);
const template = (id) => $(id).content.firstElementChild;

// Guardar configuración
async function saveConfig(config) {
    try {
        await storeConfig(config);
        return true;
    } catch (error) {
        console.error('Error saving config:', error);
        return false;
    }
}

// Aviso flotante sobre el pie (#status, role=status)
let _statusTimeout = null;
function showStatus(message, type = 'info', duration = 3000, action) {
    const status = $('status');
    clearTimeout(_statusTimeout);
    status.textContent = message;
    if (action) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tb';
        btn.textContent = action.label;
        btn.addEventListener('click', action.onClick);
        status.append(btn);
    }
    status.dataset.type = type;
    status.classList.add('visible');
    _statusTimeout = setTimeout(() => status.classList.remove('visible'), duration);
}

// Estado sucio: Guardar solo se habilita con cambios sin guardar
function setDirty(dirty) {
    $('saveConfig').disabled = !dirty;
    $('saveState').dataset.dirty = dirty;
    $('saveStateText').textContent = dirty ? 'Cambios sin guardar' : 'Algunos cambios piden recargar Moodle';
}

function setupDirtyTracking() {
    // importar y el agente ([data-local]) guardan por su cuenta
    const mark = (e) => { if (e.target.type !== 'file' && !e.target.closest('[data-local]')) setDirty(true); };
    document.addEventListener('input', mark);
    document.addEventListener('change', mark);
}

// Pestañas (patrón ARIA tabs): clic, flechas izquierda/derecha, Inicio y Fin
function setupTabs() {
    const tabs = [...document.querySelectorAll('[role=tab]')];
    const select = (tab, focus = false) => {
        for (const t of tabs) {
            const on = t === tab;
            t.setAttribute('aria-selected', on);
            t.tabIndex = on ? 0 : -1;
            $(t.getAttribute('aria-controls')).hidden = !on;
        }
        $('content').scrollTop = 0;
        if (focus) tab.focus();
    };
    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => select(tab));
        tab.addEventListener('keydown', (e) => {
            const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
            if (next === undefined) return;
            e.preventDefault();
            select(tabs[(next + tabs.length) % tabs.length], true);
        });
    });
    select(tabs[0]);
}

// Versión del manifest en la cabecera (sin manifest: oculta)
function showVersion() {
    const version = browser.runtime.getManifest?.()?.version;
    $('version').textContent = version ?? '';
    $('version').hidden = !version;
}

// Tarjeta de tema (miniatura + nombre) a partir de la plantilla; la galería le deja el radio y Recientes lo quita
function themeCard(key) {
    const el = template('themeCardTpl').cloneNode(true);
    const name = themeName(key);
    el.querySelector('input').value = key;
    el.querySelector('.nm').textContent = name;
    el.title = name;
    const thumb = key === 'custom' ? $('customThemeIcon').content.cloneNode(true) : Object.assign(new Image(), { src: `assets/thumbs/${key}.jpg`, alt: '' });
    el.querySelector('.im').prepend(thumb);
    return el;
}

const themeName = (key) => PREDEFINED_THEMES[key]?.name ?? 'Personalizado';
const isTheme = (key) => key === 'custom' || key in PREDEFINED_THEMES;

// Galería de temas: un radio name=selectedTheme por tema, en el orden de PREDEFINED_THEMES, y Personalizado al final
function buildGallery() {
    for (const key of [...Object.keys(PREDEFINED_THEMES), 'custom']) $('themeGallery').append(themeCard(key));
}

// Recientes: hasta 3 claves en storage local (se actualizan al guardar); botones que marcan el radio del tema
const MAX_RECENT = 3;
let _recent = [];

async function loadRecent(selected) {
    let stored;
    try {
        stored = await storage.get('recentThemes');
    } catch (error) {
        console.error('Error loading recent themes:', error);
    }
    _recent = [...new Set(Array.isArray(stored) ? stored : [selected])].filter(isTheme).slice(0, MAX_RECENT);
}

function renderRecent() {
    $('recentGallery').replaceChildren(..._recent.map((key) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'th';
        btn.dataset.theme = key;
        const card = themeCard(key);
        btn.title = card.title;
        btn.append(card.querySelector('.im'), card.querySelector('.nm'));
        btn.addEventListener('click', () => {
            const radio = document.querySelector(`input[name=selectedTheme][value="${CSS.escape(key)}"]`);
            if (radio.checked) return; // ya elegido: no reaplicar el tema sobre las ediciones
            radio.checked = true;
            radio.dispatchEvent(new Event('change', { bubbles: true }));
        });
        return btn;
    }));
    syncRecent();
}

// Marca el tema elegido, atenúa con el tema aleatorio y muestra su nombre junto al título
function syncRecent() {
    const auto = $('enableAutoTheme').checked;
    const current = selectedTheme();
    $('recentThemes').hidden = !_recent.length;
    $('recentGallery').dataset.off = auto;
    $('recentCurrent').textContent = auto ? 'Al azar' : themeName(current);
    for (const btn of $('recentGallery').children) {
        btn.setAttribute('aria-pressed', !auto && btn.dataset.theme === current);
        btn.disabled = auto;
    }
}

async function updateRecent(config) {
    if (config.enableAutoTheme) return;
    _recent = [config.selectedTheme, ..._recent.filter((key) => key !== config.selectedTheme)].slice(0, MAX_RECENT);
    renderRecent();
    try {
        await storage.set('recentThemes', _recent);
    } catch (error) {
        console.error('Error saving recent themes:', error);
    }
}

const selectedTheme = () => document.querySelector('input[name=selectedTheme]:checked')?.value ?? 'default';
function setSelectedTheme(key) {
    const radio = document.querySelector(`input[name=selectedTheme][value="${CSS.escape(key)}"]`);
    if (radio) radio.checked = true;
}

// Elegir un tema rellena imágenes, fuente, color y features con los suyos
function applyTheme(key) {
    const theme = PREDEFINED_THEMES[key];
    if (!theme) return; // custom: se configura a mano
    for (const [field, url] of Object.entries(theme.images)) {
        const input = $(field);
        if (input) input.value = url;
    }
    $('fontFamily').value = theme.fontFamily;
    if (theme.navbarColor) setNavbarColor(theme.navbarColor);
    for (const [feature, on] of Object.entries(theme.features ?? {})) {
        const checkbox = $(feature);
        if (checkbox) checkbox.checked = on;
    }
    refreshImageRows();
    syncControls();
}

// Imágenes: una fila desplegable por imagen con miniatura de la URL actual
function buildImageRows() {
    const tpl = template('imageRowTpl');
    for (const [key, name] of IMAGE_FIELDS) {
        const row = tpl.cloneNode(true);
        const button = row.querySelector('button');
        const edit = row.querySelector('.edit');
        const input = row.querySelector('input');
        const img = row.querySelector('img');
        input.id = key;
        input.placeholder = 'https://…';
        input.setAttribute('aria-label', `Dirección de la imagen: ${name}`);
        edit.id = `${key}Edit`;
        button.setAttribute('aria-controls', edit.id);
        row.querySelector('.t').textContent = name;
        img.addEventListener('load', () => img.classList.add('ok'));
        img.addEventListener('error', () => img.classList.remove('ok'));
        button.addEventListener('click', () => {
            const open = button.getAttribute('aria-expanded') !== 'true';
            button.setAttribute('aria-expanded', open);
            edit.hidden = !open;
            if (open) input.focus();
        });
        input.addEventListener('input', () => refreshImageRow(input));
        $('imageRows').append(row);
    }
}

// URL abreviada: sin el origen de la extensión ni el protocolo; las largas, host/…/archivo
function shortUrl(url) {
    if (!url) return 'Sin imagen';
    const base = browser.runtime.getURL?.('');
    if (base && url.startsWith(base)) return url.slice(base.length);
    return url.replace(/^https?:\/\/(www\.)?/, '').replace(/^([^/]+)\/.+\/([^/]+)$/, '$1/…/$2');
}

function refreshImageRow(input) {
    const row = input.closest('.img-item');
    const img = row.querySelector('img');
    const url = input.value.trim();
    row.querySelector('.ell').textContent = shortUrl(url);
    if ((img.getAttribute('src') ?? '') === url) return;
    img.classList.remove('ok'); // vacía o sin cargar (o que no carga): icono de imagen
    if (url) img.src = url;
    else img.removeAttribute('src');
}

const refreshImageRows = () => IMAGE_FIELDS.forEach(([key]) => refreshImageRow($(key)));

// Color de la barra: selector y texto hex sincronizados
function setNavbarColor(color) {
    $('navbarColor').value = color;
    $('navbarColor').removeAttribute('aria-invalid');
    if (HEX_COLOR.test(color)) $('navbarColorPicker').value = color;
}

function setupNavbarColor() {
    // La imagen de la barra (en mosaico) tapa el color: si se elige un color a mano, se quita.
    // Elegir un tema la vuelve a poner.
    const clearNavbarImage = () => { $('navbarBg').value = ''; refreshImageRow($('navbarBg')); };
    $('navbarColor').addEventListener('input', (e) => {
        const color = e.target.value.trim();
        const valid = HEX_COLOR.test(color);
        e.target.setAttribute('aria-invalid', !valid);
        if (!valid) return;
        $('navbarColorPicker').value = color;
        clearNavbarImage();
    });
    $('navbarColorPicker').addEventListener('input', (e) => {
        setNavbarColor(e.target.value);
        clearNavbarImage();
    });
}

// Etiquetas (chips) de textos y direcciones a ocultar; la lista vive en el input oculto (data-list)
const splitList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean);

function renderChips(box) {
    const hidden = $(box.dataset.list);
    const add = box.querySelector('.add');
    box.querySelectorAll('.chip').forEach((chip) => chip.remove());
    splitList(hidden.value).forEach((item, i) => {
        const chip = template('chipTpl').cloneNode(true);
        chip.querySelector('.chip-t').textContent = item;
        chip.title = item;
        const remove = chip.querySelector('.cx');
        remove.setAttribute('aria-label', `Quitar ${item}`);
        remove.addEventListener('click', () => {
            setChipList(box, splitList(hidden.value).filter((_, j) => j !== i));
            add.focus();
        });
        add.before(chip);
    });
}

function setChipList(box, items) {
    const hidden = $(box.dataset.list);
    hidden.value = items.join(', ');
    hidden.dispatchEvent(new Event('input', { bubbles: true }));
    renderChips(box);
}

const renderAllChips = () => document.querySelectorAll('.chips').forEach(renderChips);

function setupChips() {
    for (const box of document.querySelectorAll('.chips')) {
        const add = box.querySelector('.add');
        const commit = () => {
            const items = splitList(add.value);
            add.value = '';
            if (items.length) setChipList(box, [...splitList($(box.dataset.list).value), ...items]);
        };
        add.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ',') return;
            e.preventDefault();
            commit();
        });
        add.addEventListener('change', commit);
    }
}

// Controles que dependen de otros
function syncSearchControls() {
    const navOn = $('enableNavSearch').checked;
    $('enableSearch').disabled = !navOn; // el buscador de PDF solo funciona con el de asignaturas
    $('enableSearchBlock').dataset.off = !navOn;
    $('enableSearchPastBlock').hidden = !(navOn && $('enableSearch').checked);
}

function syncOnekoControls() {
    const on = $('enableOneko').checked;
    $('onekoSpeed').disabled = !on;
    $('onekoSpeedValue').textContent = $('onekoSpeed').value;
    $('neko').hidden = !on;
}

function syncFontControls() {
    const on = $('enableCustomFont').checked;
    $('fontFamily').disabled = !on;
    $('customFont').disabled = !on;
    $('customFontRow').hidden = $('fontFamily').value !== 'custom';
}

function syncAutoTheme() {
    const auto = $('enableAutoTheme').checked;
    $('themeGallery').dataset.off = auto;
    document.querySelectorAll('input[name=selectedTheme]').forEach((radio) => { radio.disabled = auto; });
}

function syncControls() {
    syncSearchControls();
    syncOnekoControls();
    syncFontControls();
    syncAutoTheme();
    syncRecent();
}

// Llenar formulario con configuración
function fillForm(config) {
    if (config.selectedTheme) setSelectedTheme(config.selectedTheme);
    $('enableAutoTheme').checked = config.enableAutoTheme || false;

    // Imágenes
    for (const [key, url] of Object.entries(config.images)) {
        const input = $(key);
        if (input) input.value = url || '';
    }

    // Fuente
    $('enableCustomFont').checked = config.features.enableCustomFont !== false;
    if (config.features.enableCustomFont !== false) {
        const known = [...$('fontFamily').options].some((opt) => opt.value === config.fontFamily);
        $('fontFamily').value = known ? config.fontFamily : 'custom';
        if (!known) $('customFont').value = config.fontFamily;
    }

    if (config.navbarColor) setNavbarColor(config.navbarColor);

    // Textos y URLs a ocultar
    $('textsToHide').value = config.textsToHide.join(', ');
    $('urlsToHide').value = config.urlsToHide.join(', ');

    // Features
    for (const [key, on] of Object.entries(config.features)) {
        const checkbox = $(key);
        if (checkbox) checkbox.checked = on;
    }
    // Abren archivos en Moodle (registra visitas): solo marcadas si la clave es true
    for (const id of ['enableSearch']) $(id).checked = config.features[id] === true;

    // Velocidad de oneko (sin clave -> la de siempre)
    $('onekoSpeed').value = onekoSpeed(config);

    refreshImageRows();
    renderAllChips();
    syncControls();
}

// Obtener configuración del formulario
function getFormConfig() {
    const config = {
        images: {},
        features: {}
    };

    config.selectedTheme = selectedTheme();
    config.enableAutoTheme = $('enableAutoTheme').checked;

    // Imágenes (campos vacíos = sin personalización)
    Object.keys(DEFAULT_CONFIG.images).forEach(key => {
        const input = $(key);
        if (input) config.images[key] = input.value.trim();
    });

    // Fuente (deshabilitada: la de Moodle)
    if (!$('enableCustomFont').checked) {
        config.fontFamily = '';
    } else if ($('fontFamily').value === 'custom') {
        config.fontFamily = $('customFont').value.trim() || '';
    } else {
        config.fontFamily = $('fontFamily').value;
    }

    // Color de navbar (no válido -> el de por defecto)
    const navbarColor = $('navbarColor').value.trim();
    config.navbarColor = HEX_COLOR.test(navbarColor) ? navbarColor : '#213C70';

    // Textos y URLs a ocultar
    config.textsToHide = splitList($('textsToHide').value);
    config.urlsToHide = splitList($('urlsToHide').value);

    // Features
    Object.keys(DEFAULT_CONFIG.features).forEach(key => {
        const checkbox = $(key);
        if (checkbox) config.features[key] = checkbox.checked;
    });

    config.onekoSpeed = onekoSpeed({ onekoSpeed: $('onekoSpeed').value });
    // Ya en el formato actual: sin la versión, la próxima carga la volvería a migrar
    config.configVersion = CONFIG_VERSION;

    return config;
}

// Notificar a las pestañas de Moodle; devuelve cuántas no lo recibieron. Chrome no inyecta el content script en
// las pestañas que ya estaban abiertas al instalar o recargar la extensión: ahí el mensaje falla («Receiving end
// does not exist») y el cambio solo se ve al recargar la página.
async function notifyMoodleTabs(config) {
    let unreached = 0;
    try {
        const tabs = await browser.tabs.query({ url: "https://moodle.unizar.es/*" });
        for (const tab of tabs) {
            try {
                await browser.tabs.sendMessage(tab.id, { action: 'updateConfig', config });
            } catch (msgError) {
                unreached++;
                console.log(`No se pudo enviar mensaje a la pestaña ${tab.id}:`, msgError);
            }
        }
    } catch (error) {
        console.log('Error al buscar tabs de Moodle:', error);
    }
    return unreached;
}

async function save() {
    const config = getFormConfig();
    if (!await saveConfig(config)) {
        showStatus('Error al guardar la configuración', 'error');
        return;
    }
    setDirty(false);
    await updateRecent(config);
    showStatus('Configuración guardada correctamente', 'success');
    if (await notifyMoodleTabs(config) > 0) {
        showStatus('Configuración guardada. Recarga Moodle para ver los cambios', 'info', 6000);
    }
}

// Restablecer: mantener pulsado HOLD_MS; el aviso ofrece deshacer
const HOLD_MS = 1500;
let _holdTimer = null;
let _doneTimer = null;

async function applyConfig(config) {
    fillForm(config);
    const ok = await saveConfig(config);
    setDirty(!ok); // si falla, el formulario difiere de lo guardado
    return ok;
}

// Copia de antes del primer restablecimiento mientras el aviso de deshacer siga abierto
let _undoPrev = null;
let _undoTimer = null;

async function resetToDefaults() {
    const btn = $('resetConfig');
    // Estado "hecho" antes del await: el relleno no se retrae y no cabe un segundo mantenido
    btn.dataset.done = 'true';
    $('resetFillText').textContent = 'Restablecido';
    clearTimeout(_doneTimer);
    _doneTimer = setTimeout(() => {
        delete btn.dataset.done;
        $('resetFillText').textContent = 'Sigue pulsando';
    }, 1600);
    // Un segundo restablecimiento con el deshacer abierto conserva la primera copia
    const prev = _undoPrev ?? getFormConfig();
    if (!await applyConfig(DEFAULT_CONFIG)) {
        clearTimeout(_doneTimer);
        delete btn.dataset.done;
        $('resetFillText').textContent = 'Sigue pulsando';
        showStatus('Error al guardar la configuración', 'error');
        return;
    }
    _undoPrev = prev;
    clearTimeout(_undoTimer);
    _undoTimer = setTimeout(() => { _undoPrev = null; }, 5000);
    showStatus('Configuración restablecida', 'info', 5000, {
        label: 'Deshacer',
        onClick: async () => {
            clearTimeout(_undoTimer);
            _undoPrev = null;
            showStatus(await applyConfig(prev) ? 'Configuración recuperada' : 'Error al guardar la configuración',
                'info');
        }
    });
}

function setupHoldToReset() {
    const btn = $('resetConfig');
    const start = () => {
        if (_holdTimer || btn.dataset.done) return;
        btn.dataset.h = 'true';
        _holdTimer = setTimeout(() => {
            _holdTimer = null;
            delete btn.dataset.h;
            resetToDefaults();
        }, HOLD_MS);
    };
    const stop = () => {
        clearTimeout(_holdTimer);
        _holdTimer = null;
        delete btn.dataset.h;
    };
    btn.addEventListener('pointerdown', (e) => { if (e.button === 0) start(); });
    ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach(t => btn.addEventListener(t, stop));
    btn.addEventListener('keydown', (e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (!e.repeat) start();
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Exportar configuración
function exportConfig(config) {
    const dataBlob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'moodle-config.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// Importar configuración
function importConfig(file) {
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const config = JSON.parse(e.target.result);

            // Validar estructura básica
            if (!config.images || !config.features) {
                throw new Error('Archivo de configuración inválido');
            }

            // Migrar antes de fusionar: DEFAULT_CONFIG ya trae configVersion y taparía la de un archivo antiguo
            const migrated = migrateConfig(config);
            const mergedConfig = {
                ...DEFAULT_CONFIG,
                ...migrated,
                images: { ...DEFAULT_CONFIG.images, ...migrated.images }
            };

            fillForm(mergedConfig);
            if (!await saveConfig(mergedConfig)) throw new Error('no se pudo guardar');
            setDirty(false);
            showStatus('Configuración importada exitosamente', 'success');
        } catch (error) {
            showStatus('Error al importar configuración: ' + error.message, 'error');
        }
    };
    reader.readAsText(file);
}

// Agente de IA: la clave que empareja la extensión con el puente MCP vive en storage.local, fuera de la
// configuración (no se exporta ni se restablece). Quitarla desconecta el agente.
async function renderAgent() {
    const key = await hasConsent() && await storage.get('agentKey');
    $('agentEnabled').checked = Boolean(key);
    $('agentSetup').hidden = !key;
    if (!key) return;
    $('agentCommand').value = `claude mcp add moodle-unizar --env MOODLE_MCP_KEY=${key} --scope user -- node "$PWD/mcp/server.mjs"`;
    const status = await browser.runtime.sendMessage({ action: 'agentStatus' }).catch(() => null);
    $('agentStatus').textContent = status?.connected ? 'conectado' : 'esperando (no está en marcha)';
}

async function setupAgent() {
    // Se consulta antes: permissions.request() solo vale dentro del gesto del usuario, sin awaits por delante
    const builtInConsent = Boolean((await browser.permissions.getAll()).data_collection);
    $('agentEnabled').addEventListener('change', async (e) => {
        if (e.target.checked) {
            const granted = builtInConsent ? browser.permissions.request({ data_collection: AGENT_DATA }) : true;
            // Sin esperar la respuesta: el aviso de Firefox puede cerrar el popup. Sin permiso, la clave no hace nada
            if (!await storage.get('agentKey')) {
                const bytes = crypto.getRandomValues(new Uint8Array(24));
                await storage.set('agentKey', Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
            }
            if (!await granted) showStatus('Sin ese permiso el agente no puede funcionar', 'info');
        } else {
            await storage.remove('agentKey');
        }
        renderAgent();
    });
    $('copyAgentCommand').addEventListener('click', async () => {
        await navigator.clipboard.writeText($('agentCommand').value);
        showStatus('Comando copiado', 'success');
    });
    setInterval(() => { if (!$('agentSetup').hidden) renderAgent(); }, 3000);
    return renderAgent();
}

// Inicialización cuando se carga la página
document.addEventListener('DOMContentLoaded', async () => {
    const config = await loadConfig();
    // La galería se crea tras cargar la configuración: con ella en el DOM, el formulario ya está relleno
    await loadRecent(config.selectedTheme); // antes de crear la galería: sin esperas entre crearla y marcarla
    buildGallery();
    buildImageRows();
    setupTabs();
    setupChips();
    setupNavbarColor();
    showVersion();
    fillForm(config);
    renderRecent(); // con el radio ya marcado: sin un primer estado equivocado que se anime
    setDirty(false);
    setupDirtyTracking();

    $('saveConfig').addEventListener('click', save);
    setupHoldToReset();
    setupAgent();
    $('exportConfig').addEventListener('click', () => {
        exportConfig(getFormConfig());
        showStatus('Configuración exportada', 'success');
    });
    $('importConfig').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) importConfig(file);
    });

    $('themeGallery').addEventListener('change', (e) => { applyTheme(e.target.value); syncRecent(); });
    $('enableAutoTheme').addEventListener('change', (e) => {
        if (e.target.checked) showStatus('Tema aleatorio activado. Los cambios se aplicarán al refrescar Moodle.', 'info', 4000);
    });
    $('fontFamily').addEventListener('change', (e) => {
        syncFontControls();
        if (e.target.value === 'custom') $('customFont').focus();
    });
    for (const id of ['enableNavSearch', 'enableSearch', 'enableOneko', 'enableCustomFont', 'enableAutoTheme']) {
        $(id).addEventListener('change', syncControls);
    }
    $('onekoSpeed').addEventListener('input', syncOnekoControls);

    // Atajos de teclado
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.key === 's') {
            e.preventDefault();
            $('saveConfig').click();
        }
    });
});
