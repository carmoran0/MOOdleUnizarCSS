// Núcleo común de extensión y userscript: estilos + funciones que se aplican
// sobre la página y se reaplican cuando Moodle añade contenido al DOM.
import { applyCustomStyles } from './styles.js';
import { replaceImages, applyCustomBackgrounds } from './images.js';
import { hideNavbarElements } from './hide.js';
import { addCustomParagraph } from './paragraph.js';
import { loadOnekoScript } from './oneko.js';
import { observeRelevantMutations } from './observer.js';
import { applyNavbarContrast } from './navbar-contrast.js';
import { resetProcessed } from './processed.js';
import { applyChanges, shouldRunChanges } from '../changes/ui.js';
import { applyChangesSummary, shouldRunChangesSummary } from '../changes/summary.js';
import { applySearch, shouldRunSearch } from '../search/ui.js';

const features = [];

/**
 * Registra una función: apply(config) se ejecuta en cada applyAllModifications
 * si shouldRun(location) es cierto (por defecto, siempre). Se aplican en orden de registro.
 */
export function registerFeature({ id, apply, shouldRun = () => true }) {
    features.push({ id, apply, shouldRun });
}

// Funciones de siempre (antes, el cuerpo de applyAllModifications)
registerFeature({ id: 'navbar-contrast', apply: applyNavbarContrast });
registerFeature({ id: 'images', apply: replaceImages });
registerFeature({ id: 'backgrounds', apply: applyCustomBackgrounds });
registerFeature({ id: 'hide', apply: hideNavbarElements });
registerFeature({ id: 'paragraph', apply: addCustomParagraph });
registerFeature({ id: 'oneko', apply: loadOnekoScript });
registerFeature({ id: 'changes', apply: applyChanges, shouldRun: shouldRunChanges });
registerFeature({ id: 'changes-summary', apply: applyChangesSummary, shouldRun: shouldRunChangesSummary });
registerFeature({ id: 'search', apply: applySearch, shouldRun: shouldRunSearch });

// Función para aplicar todas las modificaciones de una vez
export function applyAllModifications(config) {
    requestAnimationFrame(() => {
        for (const feature of features) {
            if (!feature.shouldRun(location)) continue;
            try {
                feature.apply(config);
            } catch (error) {
                console.error(`Moodle Unizar 2: error en "${feature.id}":`, error);
            }
        }
    });
}

// Reaplica todo cuando Moodle añade contenido relevante al DOM
export function setupDOMObserver(getConfig) {
    return observeRelevantMutations(() => applyAllModifications(getConfig()));
}

// Arranque: estilos ya, modificaciones al tener el DOM, observer tras la carga inicial
export function start(getConfig) {
    applyCustomStyles(getConfig());

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => applyAllModifications(getConfig()), { once: true });
    } else {
        applyAllModifications(getConfig());
    }

    setTimeout(() => {
        setupDOMObserver(getConfig);
    }, 500);
}

// Nueva configuración: todo se vuelve a aplicar desde cero
export function reapply(config) {
    resetProcessed();
    applyCustomStyles(config);
    applyAllModifications(config);
}
