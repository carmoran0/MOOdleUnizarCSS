// Content script de la extensión
import { DEFAULT_CONFIG } from '../defaults.js';
import { withTheme } from '../themes.js';
import { loadConfig, getRandomTheme } from '#platform';
import { start, reapply } from '../core/index.js';

// Configuración actual (será cargada desde storage)
let currentConfig = { ...DEFAULT_CONFIG };

// Función para actualizar toda la configuración
function updateConfiguration(newConfig) {
    currentConfig = { ...DEFAULT_CONFIG, ...newConfig };
    reapply(currentConfig);
    console.log('Configuración actualizada:', currentConfig);
}

// Escuchar mensajes de actualización de configuración (desde las opciones)
function setupMessageListener() {
    (globalThis.browser ?? globalThis.chrome).runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.action === 'updateConfig') {
            updateConfiguration(message.config);
            sendResponse({ success: true });
            return true;
        }
    });
}

async function init() {
    console.log('Inicializando MOOdle Personalizado...');

    try {
        let savedConfig = await loadConfig();

        // Auto-tema: tema aleatorio solo en memoria, sin escribir en storage
        if (savedConfig.enableAutoTheme) {
            try {
                const reply = await getRandomTheme();
                if (reply && reply.theme) {
                    savedConfig = withTheme(savedConfig, reply.key, reply.theme);
                }
            } catch (e) {
                console.log('No se pudo obtener el tema aleatorio:', e);
            }
        }

        currentConfig = { ...DEFAULT_CONFIG, ...savedConfig };
        console.log('Configuración cargada:', currentConfig);
    } catch (error) {
        console.error('Error al cargar configuración, usando por defecto:', error);
        currentConfig = DEFAULT_CONFIG;
    }

    setupMessageListener();
    start(() => currentConfig);

    console.log('MOOdle Personalizado inicializado correctamente');
}

init();
