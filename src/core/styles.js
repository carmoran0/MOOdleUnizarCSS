import { safeColor, safeFont, safeUrl } from './sanitize.js';
import { themeSkin } from '../skins.js';

// <style> inyectado; se sustituye en cada llamada
let styleElement = null;

// Aplicar estilos CSS personalizados
export function applyCustomStyles(config) {
    // Remover estilos anteriores si existen
    if (styleElement) {
        styleElement.remove();
    }

    const style = document.createElement('style');
    style.id = 'moodle-custom-styles';
    
    // Usar la fuente configurada solo si está habilitada y no está vacía
    let fontStyles = '';
    const fontFamily = safeFont(config.fontFamily);
    if (config.features.enableCustomFont && fontFamily) {
        fontStyles = `font-family: ${fontFamily};`;
    }
    
    // Usar imagen de fondo solo si no está vacía
    let backgroundStyles = '';
    const backgroundUrl = safeUrl(config.images.background);
    if (backgroundUrl) {
        backgroundStyles = `
            background-image: url("${backgroundUrl}");
            background-repeat: repeat;`;
    }
    
    // Usar color personalizado de navbar si está configurado
    let navbarColorStyles = '';
    const navbarColor = safeColor(config.navbarColor);
    if (navbarColor) {
        navbarColorStyles = `background-color: ${navbarColor} !important;`;
    }
    const navbarBgUrl = safeUrl(config.images.navbarBg);
    const calendarBgUrl = safeUrl(config.images.calendarBg);
    const screamerUrl = safeUrl(config.images.screamer1);
    
    // El color de texto de la barra lo calcula navbar-contrast.js (--mup-nav-*) con el fondo ya pintado.
    // Con imagen en la barra, cada enlace lleva un fondo oscuro propio para asegurar el contraste.
    const linkBg = navbarBgUrl ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.03)';
    const advancedNavbarStyles = `
        /* Scopear las reglas a .navbar para no romper otros elementos que compartan la clase .nav-link */
        .navbar .nav-link, .navbar #user-menu-toggle {
            color: var(--mup-nav-text, #ffffff) !important;
            text-shadow: var(--mup-nav-shadow, 0 1px 2px rgba(0,0,0,0.65)) !important;
            border-radius: 6px !important;
            transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease !important;
            background-color: ${linkBg} !important;
            backdrop-filter: blur(6px) saturate(120%) !important;
            -webkit-backdrop-filter: blur(6px) saturate(120%) !important;
        }
        .navbar .nav-link {
            padding: 8px 12px !important;
            margin: 0 2px !important;
        }
        .navbar .nav-link:hover {
            background-color: ${navbarBgUrl ? 'rgba(0,0,0,0.7)' : 'var(--mup-nav-hover, rgba(0,0,0,0.12))'} !important;
            box-shadow: 0 2px 8px rgba(0,0,0,0.08) !important;
            color: var(--mup-nav-text, #ffffff) !important;
        }
        .navbar .nav-link.active, .navbar .nav-link[aria-current="page"] {
            background-color: ${navbarBgUrl ? 'rgba(0,0,0,0.7)' : 'var(--mup-nav-active, rgba(0,0,0,0.18))'} !important;
            backdrop-filter: blur(8px) !important;
            -webkit-backdrop-filter: blur(8px) !important;
            border: 1px solid rgba(0,0,0,0.06) !important;
            padding: 0.8rem 1.5rem !important;
        }`;
    
    style.textContent = `
        body {
            ${fontStyles}
            ${backgroundStyles}
        }
        /* El tema de Moodle fija .navbar.bg-primary con !important: hace falta más especificidad */
        .bg-primary, nav.navbar.fixed-top.navbar-dark.bg-primary {
            ${navbarColorStyles}
            ${navbarBgUrl ? `
            background-image: url("${navbarBgUrl}") !important;
            background-repeat: repeat !important;
            background-size: 10% !important;` : ''}
        }
        ${advancedNavbarStyles}
        #themeboostunioninfobanner2 {
            display: none !important;
        }
        .navbar.fixed-top {
            height: 71px;
        }
        .pagelayout-standard #page.drawers .main-inner, body.limitedwidth #page.drawers .main-inner {
            max-width: 1000px !important;
        }
        .navbar.navbar-dark.bg-dark .editmode-switch-form, .navbar.navbar-dark.bg-dark .editmode-switch-form label, .navbar.navbar-dark.bg-primary .editmode-switch-form, .navbar.navbar-dark.bg-primary .editmode-switch-form label {
            color: var(--mup-nav-text, #ffffff) !important;
        }
        .navbar.navbar-dark.bg-primary .nav-link .icon, .navbar.navbar-dark.bg-primary .nav-link a .icon, .navbar.navbar-dark.bg-primary .usermenu .dropdown-toggle {
            color: var(--mup-nav-text, #ffffff) !important;
        }
        .activityiconcontainer.content:not(.isbranded) .activityicon:not(.nofilter), .activityiconcontainer.content:not(.isbranded) .icon:not(.nofilter) {
            filter: hue-rotate(1.5turn);
        }
        .btn-footer-popover {
            display: none !important;
        }
        .maincalendar .calendarmonth {
            background-color: rgba(255, 255, 255, 0.75);
            ${calendarBgUrl ? `
            background-image: url("${calendarBgUrl}");
            background-blend-mode: color-burn;` : ''}
        }
        .custom-info-paragraph {
            font-weight: bold !important;
            color: #2c3e50 !important;
            font-size: 32px !important;
            margin: 10px 0 !important;
            padding: 8px !important;
            background-color: rgba(255, 255, 255, 0.8) !important;
            border-radius: 5px !important;
            text-align: center !important;
            background-size: contain;
            background-color: rgba(255, 255, 255, 0.75);
            ${screamerUrl ? `
            background-image: url("${screamerUrl}");
            background-blend-mode: color-burn;` : ''}
        }
        ${themeSkin(config, { navbarBgUrl })}
    `;
    
    (document.head || document.documentElement).appendChild(style);
    styleElement = style;
}
