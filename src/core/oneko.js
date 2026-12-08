import { assetUrl } from '#platform';

// Función para cargar el script de oneko (fextension/oneko.js, el GIF va en data-cat)
export function loadOnekoScript(config) {
    const existingOneko = document.getElementById('oneko');
    const existingScript = document.getElementById('oneko-script');

    // Si se ha deshabilitado, eliminar tanto el elemento como el script si existen
    if (!config.features.enableOneko) {
        if (existingOneko) existingOneko.remove();
        if (existingScript) existingScript.remove();
        return;
    }

    // Si el script ya existe
    if (existingScript) {
        // Si el div #oneko ya está presente, no hacemos nada
        if (existingOneko) return;

        // Si el script está pero el div falta (posible race), reinyectar el script para re-ejecutarlo
        existingScript.remove();
    }

    // Inyectar script nuevo
    const script = document.createElement('script');
    script.id = 'oneko-script';
    script.dataset.cat = assetUrl('oneko.gif');
    script.src = assetUrl('oneko.js');
    document.head.appendChild(script);
}
