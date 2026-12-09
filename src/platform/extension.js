// Plataforma: extensión (Firefox/Chrome MV3). Único módulo que toca chrome.storage y getURL.
import { DEFAULT_CONFIG, migrateConfig } from '../defaults.js';

// Ciclo de módulos: defaults.js y themes.js llaman a assetUrl mientras se evalúan,
// a veces antes que este módulo. Por eso aquí solo hay declaraciones de función
// (y objetos que no se usan al cargar): nada de constantes leídas por assetUrl.

// Firefox expone `browser`; Chrome MV3 `chrome` (ambos con promesas).
function ext() {
    return globalThis.browser ?? globalThis.chrome;
}

export function assetUrl(path) {
    return ext().runtime.getURL(path);
}

// Datos locales de las funciones (storage.local)
export const storage = {
    async get(key) {
        const result = await ext().storage.local.get(key);
        return result[key];
    },
    async set(key, value) {
        await ext().storage.local.set({ [key]: value });
    },
    async remove(key) {
        await ext().storage.local.remove(key);
    }
};

// Configuración del usuario: storage.sync, clave `moodleConfig`, migrada al formato actual. Sin guardar -> DEFAULT_CONFIG
export async function loadConfig() {
    try {
        const result = await ext().storage.sync.get('moodleConfig');
        return result.moodleConfig ? migrateConfig(result.moodleConfig) : DEFAULT_CONFIG;
    } catch (error) {
        console.error('Error loading config:', error);
        return DEFAULT_CONFIG;
    }
}

export async function saveConfig(config) {
    await ext().storage.sync.set({ moodleConfig: config });
}

// Tema aleatorio para el auto-tema: lo elige el background (no toca storage)
export function getRandomTheme() {
    return ext().runtime.sendMessage({ action: 'getRandomTheme' });
}
