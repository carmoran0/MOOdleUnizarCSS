// Userscript (Tampermonkey): mismo núcleo que la extensión, configuración por menú
import { DEFAULT_CONFIG, OPT_IN_WARNING, ONEKO_SPEED, onekoSpeed } from '../defaults.js';
import { PREDEFINED_THEMES, withTheme } from '../themes.js';
import { loadConfig, saveConfig, getRandomTheme } from '#platform';
import { start } from '../core/index.js';

// Configuración actual
let currentConfig = { ...DEFAULT_CONFIG };
// Config guardada sin aleatorizar: es la que persisten los comandos del menú
let savedUserConfig = null;

// Menú de configuración de Tampermonkey
function setupConfigMenu() {
    GM_registerMenuCommand('⚙️ Seleccionar Tema', async () => {
        const themeName = prompt(
            'Temas disponibles:\n' +
            Object.entries(PREDEFINED_THEMES).map(([key, theme]) => `- ${key}: ${theme.name}`).join('\n') +
            '\n\nEscribe el nombre del tema:',
            currentConfig.selectedTheme
        );

        if (themeName && PREDEFINED_THEMES[themeName]) {
            currentConfig = withTheme(currentConfig, themeName, PREDEFINED_THEMES[themeName]);
            await saveConfig(currentConfig);
            location.reload();
        }
    });

    GM_registerMenuCommand('🎲 Activar/Desactivar Tema Aleatorio', async () => {
        const saved = savedUserConfig || currentConfig;
        saved.enableAutoTheme = !saved.enableAutoTheme;
        currentConfig.enableAutoTheme = saved.enableAutoTheme;
        await saveConfig(saved);
        alert(`Tema aleatorio ${saved.enableAutoTheme ? 'activado' : 'desactivado'}. Recarga la página para aplicar cambios.`);
    });

    GM_registerMenuCommand('🔄 Restaurar Configuración', async () => {
        if (confirm('¿Estás seguro de que quieres restaurar la configuración por defecto?')) {
            currentConfig = { ...DEFAULT_CONFIG };
            await saveConfig(currentConfig);
            location.reload();
        }
    });

    GM_registerMenuCommand('🐱 Activar/Desactivar Oneko', async () => {
        const saved = savedUserConfig || currentConfig;
        saved.features.enableOneko = !saved.features.enableOneko;
        currentConfig.features.enableOneko = saved.features.enableOneko;
        await saveConfig(saved);
        alert(`Oneko ${saved.features.enableOneko ? 'activado' : 'desactivado'}. Recarga la página para aplicar cambios.`);
    });

    GM_registerMenuCommand('🐱 Velocidad de oneko', async () => {
        const saved = savedUserConfig || currentConfig;
        const answer = prompt(`Velocidad de oneko (${ONEKO_SPEED.min}-${ONEKO_SPEED.max}, por defecto ${ONEKO_SPEED.default}):`, onekoSpeed(saved));
        if (answer === null) return;
        const speed = Number(answer.trim());
        if (!Number.isInteger(speed) || speed < ONEKO_SPEED.min || speed > ONEKO_SPEED.max) {
            alert(`La velocidad debe ser un número entero entre ${ONEKO_SPEED.min} y ${ONEKO_SPEED.max}.`);
            return;
        }
        saved.onekoSpeed = speed;
        await saveConfig(saved);
        location.reload();
    });

    // `warn`: abren archivos en Moodle; al activarlas se avisa. Las demás solo consultan la API.
    for (const [key, label, warn] of [
        ['enableChangeDetector', 'Novedades por asignatura', false],
        ['enableChangeRevisions', 'Detectar PDF resubidos', true],
        ['enableNavSearch', 'Buscador de asignaturas y actividades', false],
        ['enableSearch', 'Buscador en apuntes', true],
        ['enableSearchPast', 'Asignaturas pasadas en el buscador', false],
    ]) {
        GM_registerMenuCommand(`Activar/Desactivar ${label}`, async () => {
            const saved = savedUserConfig || currentConfig;
            const enable = saved.features?.[key] !== true;
            if (warn && enable && !confirm(OPT_IN_WARNING)) return;
            saved.features = { ...saved.features, [key]: enable };
            await saveConfig(saved);
            location.reload();
        });
    }
}

async function init() {
    console.log('Inicializando Moodle Unizar 2...');

    try {
        let savedConfig = await loadConfig();
        savedUserConfig = { ...DEFAULT_CONFIG, ...savedConfig };
        savedUserConfig.features = { ...savedUserConfig.features };

        // Si auto-tema está activado, seleccionar tema aleatorio (solo en memoria)
        if (savedConfig.enableAutoTheme) {
            const { key, theme } = await getRandomTheme();
            console.log('Auto-tema activado. Aplicando tema:', key);
            savedConfig = withTheme(savedConfig, key, theme);
        }

        currentConfig = { ...DEFAULT_CONFIG, ...savedConfig };
        console.log('Configuración cargada:', currentConfig);
    } catch (error) {
        console.error('Error al cargar configuración:', error);
        currentConfig = DEFAULT_CONFIG;
    }

    setupConfigMenu();
    start(() => currentConfig);

    console.log('Moodle Unizar 2 inicializado correctamente');
}

init();
