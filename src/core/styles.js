import { safeColor, safeFont, safeUrl } from './sanitize.js';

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
    
    // Estilos básicos (sin la opción 'liquid glass')
    let advancedNavbarStyles = (() => {
        function parseColor(str) {
            if (!str) return null;
            str = str.trim();
            // rgb/rgba
            const rgbMatch = str.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/i);
            if (rgbMatch) return { r: +rgbMatch[1], g: +rgbMatch[2], b: +rgbMatch[3] };
            // hex #rrggbb or #rgb
            const hexMatch = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
            if (hexMatch) {
                let hex = hexMatch[1];
                if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
                return {
                    r: parseInt(hex.slice(0, 2), 16),
                    g: parseInt(hex.slice(2, 4), 16),
                    b: parseInt(hex.slice(4, 6), 16)
                };
            }
            return null;
        }

        function getNavbarBaseColor() {
            // Prefer explicit config.navbarColor, si no existe intentar leer el estilo computado
            if (navbarColor) return navbarColor;
            const el = document.querySelector('.bg-primary') || document.querySelector('.navbar') || document.querySelector('.navbar.navbar-dark');
            if (!el) return null;
            return window.getComputedStyle(el).backgroundColor;
        }

        const base = getNavbarBaseColor();
        const rgb = parseColor(base);
        // contraste por luminancia: si luminancia alta -> texto oscuro, si baja -> texto claro
        let textColor = '#fff';
        if (rgb) {
            const L = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
            textColor = L > 0.6 ? '#111' : '#fff';
        } else {
            // fallback si no se puede determinar
            textColor = '#fff';
        }

        const shadow = textColor === '#fff' ? '0 1px 2px rgba(0,0,0,0.65)' : '0 1px 0 rgba(255,255,255,0.6)';
        const hoverBg = textColor === '#fff' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
        const activeBg = textColor === '#fff' ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)';

        // Scopear las reglas a .navbar para no romper otros elementos que compartan la clase .nav-link
        return `
            .navbar .nav-link {
                color: ${textColor} !important;
                text-shadow: ${shadow} !important;
                border-radius: 6px !important;
                padding: 8px 12px !important;
                margin: 0 2px !important;
                transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease !important;
                /* Fondo semitransparente para asegurar contraste sobre imágenes */
                background-color: rgba(255,255,255,0.03) !important;
                backdrop-filter: blur(6px) saturate(120%) !important;
                -webkit-backdrop-filter: blur(6px) saturate(120%) !important;
            }
            .navbar .nav-link:hover {
                background-color: ${hoverBg} !important;
                box-shadow: 0 2px 8px rgba(0,0,0,0.08) !important;
                color: ${textColor} !important;
            }
            .navbar .nav-link.active, .navbar .nav-link[aria-current="page"] {
                background-color: ${activeBg} !important;
                backdrop-filter: blur(8px) !important;
                -webkit-backdrop-filter: blur(8px) !important;
                border: 1px solid rgba(0,0,0,0.06) !important;
                padding: 0.8rem 1.5rem !important;
            }`;
    })();
    
    style.textContent = `
        body {
            ${fontStyles}
            ${backgroundStyles}
        }
        .bg-primary {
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
            color: #000 !important;
        }
        .navbar.navbar-dark.bg-primary .nav-link .icon, .navbar.navbar-dark.bg-primary .nav-link a .icon, .navbar.navbar-dark.bg-primary .usermenu .dropdown-toggle {
            color: #3e3e3e !important;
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
    `;
    
    (document.head || document.documentElement).appendChild(style);
    styleElement = style;
}
