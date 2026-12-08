import { assetUrl } from '#platform';
import { onekoSpeed } from '../defaults.js';

// Función para cargar el script de oneko (fextension/oneko.js, el GIF va en data-cat y la velocidad en data-speed)
export function loadOnekoScript(config) {
    const existingOneko = document.getElementById('oneko');
    const existingScript = document.getElementById('oneko-script');

    // Si se ha deshabilitado, eliminar tanto el elemento como el script si existen
    if (!config.features.enableOneko) {
        if (existingOneko) existingOneko.remove();
        if (existingScript) existingScript.remove();
        return;
    }

    const speed = String(onekoSpeed(config));

    // Si el script ya existe
    if (existingScript) {
        // Si el div #oneko ya está presente y la velocidad no ha cambiado, no hacemos nada
        if (existingOneko && existingScript.dataset.speed === speed) return;

        // Velocidad nueva: quitar el gato (su bucle de animación se para al salir del DOM) y reinyectar.
        // Si el script está pero el div falta (posible race), también se reinyecta para re-ejecutarlo
        if (existingOneko) existingOneko.remove();
        existingScript.remove();
    }

    // Inyectar script nuevo
    const script = document.createElement('script');
    script.id = 'oneko-script';
    script.dataset.cat = assetUrl('oneko.gif');
    script.dataset.speed = speed; // oneko.js lo lee; sin él (versión antigua) usa 10
    script.src = assetUrl('oneko.js');
    document.head.appendChild(script);
}
