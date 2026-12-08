import { assetUrl } from '#platform';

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
        enableSearch: true
    },
    enableAutoTheme: false,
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
