import { safeUrl } from './sanitize.js';
import { composite, parseColor, pickTextColor } from './contrast.js';

// Fondo opaco con el que se ve la barra: mezcla las capas hasta el primer fondo opaco
function renderedBackground(el) {
    const layers = [];
    for (let node = el; node; node = node.parentElement) {
        const c = parseColor(getComputedStyle(node).backgroundColor);
        if (c && (c.a ?? 1) > 0) layers.push(c);
        if (c && (c.a ?? 1) === 1) break;
    }
    let base = layers.length && (layers[layers.length - 1].a ?? 1) === 1 ? layers.pop() : { r: 255, g: 255, b: 255 };
    while (layers.length) base = composite(layers.pop(), base);
    return base;
}

// Calcula el color de texto de la barra a partir de cómo se pinta (tras inyectar los estilos)
// y lo publica en variables CSS que usan las reglas de styles.js. Se recalcula en cada aplicación.
export function applyNavbarContrast(config) {
    const root = document.documentElement;
    // Con imagen en la barra no se puede conocer el fondo real: cada enlace lleva su fondo
    // oscuro propio (ver styles.js) y el texto es blanco.
    let text = '#ffffff';
    const bar = document.querySelector('nav.navbar');
    if (!safeUrl(config.images.navbarBg) && bar) text = pickTextColor(renderedBackground(bar));

    const light = text === '#ffffff';
    root.style.setProperty('--mup-nav-text', text);
    root.style.setProperty('--mup-nav-shadow', light ? '0 1px 2px rgba(0,0,0,0.65)' : '0 1px 0 rgba(255,255,255,0.6)');
    // Hover/activo refuerzan el contraste: oscurecen el fondo bajo texto blanco y lo aclaran bajo texto oscuro
    root.style.setProperty('--mup-nav-hover', light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)');
    root.style.setProperty('--mup-nav-active', light ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.18)');
}
