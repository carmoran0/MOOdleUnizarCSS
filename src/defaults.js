import { assetUrl } from '#platform';

// Versión del formato de la configuración guardada (ver migrateConfig). Sin clave = 1.9.x o 2.0.0.
export const CONFIG_VERSION = 2;

// Configuración por defecto (fallback si no hay configuración guardada): el tema `default`.
// No se importa de themes.js: los dos módulos se evalúan dentro del ciclo con la plataforma
// (plataforma -> defaults/themes -> plataforma) y no pueden leerse entre sí al cargar.
export const DEFAULT_CONFIG = {
    selectedTheme: 'default',
    images: {
        background: assetUrl('assets/default/peterIRL.png'),
        navbarBg: assetUrl('assets/default/giggity.png'),
        calendarBg: 'https://raw.githubusercontent.com/carmoran0/carmoran0.github.io/refs/heads/main/images/gatos.gif',
        tarjeta: assetUrl('assets/default/peter.jpg'),
        iconoPDF: assetUrl('assets/default/PETERRRRR.png'),
        logo: assetUrl('assets/mooodle.png'),
        userProfile: 'https://www.thispersondoesnotexist.com/',
        screamer1: 'https://raw.githubusercontent.com/carmoran0/carmoran0.github.io/refs/heads/main/images/screamer1.jpeg'
    },
    fontFamily: 'Comic Sans MS',
    navbarColor: '#213C70',
    textsToHide: ['Recursos y manuales', 'ADD', 'Política de privacidad'],
    urlsToHide: ['add.unizar.es', 'privacidad', 'recursos', 'manuales'],
    features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true,
        enableChangeDetector: true,
        enableChangeRevisions: false,
        enableNavSearch: true,
        enableSearch: false,
        enableSearchPast: false
    },
    enableAutoTheme: false,
    onekoSpeed: 10,
    configVersion: CONFIG_VERSION,
    selectors: {
        navbar: '.navbar .nav-link, .navbar .dropdown-toggle, .navbar a',
        dropdowns: '.dropdown-menu .dropdown-item, .nav-item',
        backgroundElements: ['.rounded.list-image.mw-100', '.summary-image.rounded.mw-100', '.card-img-top'],
        pdfIcons: 'img[src*="theme/image.php/boost_union/core"][src*="/f/pdf"]',
        userPictures: 'img.userpicture',
        logo: 'img.logo',
        banner: '#themeboostunioninfobanner1'
    }
};

// Configuración guardada sin versión (1.9.x, 2.0.0) o de una versión anterior: las claves de `features` que
// falten salen de DEFAULT_CONFIG. En la 2.0.0, Novedades abría cada archivo para ver si se había resubido: quien
// la tenía activada conserva esa comprobación, que ahora es «Detectar PDF resubidos». Novedades ya no deja rastro
// y queda activada para todos.
export function migrateConfig(saved) {
    const features = { ...DEFAULT_CONFIG.features, ...saved?.features };
    if (!(saved?.configVersion >= CONFIG_VERSION)) {
        features.enableChangeRevisions = saved?.features?.enableChangeDetector === true;
        features.enableChangeDetector = true;
    }
    return { ...saved, features, configVersion: CONFIG_VERSION };
}

// «Detectar PDF resubidos» y «Buscador en apuntes» vienen desactivados: abren archivos de Moodle
// (mod/resource/view.php la primera vez que ven un recurso, mod/folder/view.php en cada actualización), y no hay
// alternativa de solo lectura en la API de Unizar. Mismo texto en fextension/options.html.
export const OPT_IN_WARNING = 'Aviso: para funcionar, esta opción abre cada archivo de tus asignaturas en Moodle. Moodle lo registra como una visita tuya (el profesorado puede verlo) y puede marcar como completadas las actividades que se completan al verlas.';

// Velocidad de oneko (px por tick). 10 es la de fextension/oneko.js; sin clave o no válida -> 10.
export const ONEKO_SPEED = { default: 10, min: 2, max: 40 };
export function onekoSpeed(config) {
    const speed = Math.round(parseFloat(config?.onekoSpeed)); // null, "" o texto -> NaN
    if (!Number.isFinite(speed)) return ONEKO_SPEED.default;
    return Math.min(ONEKO_SPEED.max, Math.max(ONEKO_SPEED.min, speed));
}
