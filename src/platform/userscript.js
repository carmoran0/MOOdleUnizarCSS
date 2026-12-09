// Plataforma: userscript (Tampermonkey). Único módulo que toca GM_*.
import { DEFAULT_CONFIG, migrateConfig } from '../defaults.js';
import { randomTheme } from '../themes.js';

// Ciclo de módulos: defaults.js y themes.js llaman a assetUrl mientras se evalúan,
// a veces antes que este módulo. assetUrl no puede leer constantes de módulo.

// Los estáticos de fextension/ se sirven desde jsDelivr
export function assetUrl(path) {
    return `https://cdn.jsdelivr.net/gh/carmoran0/MOOdleUnizarCSS@main/fextension/${path}`;
}

// Datos locales de las funciones (GM_*, serializados en JSON)
export const storage = {
    async get(key) {
        const raw = GM_getValue(key, null);
        return raw == null ? undefined : JSON.parse(raw);
    },
    async set(key, value) {
        GM_setValue(key, JSON.stringify(value));
    },
    async remove(key) {
        GM_deleteValue(key);
    }
};

// Configuración del usuario: GM `moodleConfig` (JSON), migrada al formato actual. Sin guardar -> DEFAULT_CONFIG
export async function loadConfig() {
    try {
        const saved = await storage.get('moodleConfig');
        return saved ? migrateConfig(saved) : DEFAULT_CONFIG;
    } catch (error) {
        console.error('Error loading config:', error);
        return DEFAULT_CONFIG;
    }
}

export async function saveConfig(config) {
    await storage.set('moodleConfig', config);
}

export async function getRandomTheme() {
    return randomTheme();
}
