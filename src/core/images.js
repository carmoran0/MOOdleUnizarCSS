import { processedElements } from './processed.js';
import { safeUrl } from './sanitize.js';

// Función optimizada para reemplazar imágenes
export function replaceImages(config) {
    if (!config.features.enableImageReplacements) return;

    const replacements = [
        {
            selector: `${config.selectors.pdfIcons}, img[data-mup-role="pdf"]`,
            newSrc: config.images.iconoPDF,
            role: 'pdf',
            condition: null
        },
        {
            selector: `${config.selectors.userPictures}, img[data-mup-role="user"]`,
            newSrc: config.images.userProfile,
            role: 'user',
            condition: (img) => img.dataset.mupRole === 'user' || img.src.includes('moodle.unizar.es/add/pluginfile.php')
        },
        {
            selector: `${config.selectors.logo}, img[data-mup-role="logo"]`,
            newSrc: config.images.logo,
            role: 'logo',
            condition: null
        }
    ];

    replacements.forEach(({ selector, newSrc, role, condition }) => {
        // Solo aplicar reemplazo si la URL no está vacía
        if (!newSrc || !newSrc.trim()) return;

        const elements = document.querySelectorAll(selector);
        for (const img of elements) {
            if (processedElements.has(img)) continue;

            if (!condition || condition(img)) {
                img.src = newSrc;
                img.dataset.mupRole = role;
                processedElements.add(img);
            }
        }
    });
}

// Función optimizada para aplicar fondos
export function applyCustomBackgrounds(config) {
    if (!config.features.enableBackgroundImages) return;

    // Solo aplicar fondos si la imagen no está vacía
    const tarjetaUrl = safeUrl(config.images.tarjeta);
    if (!tarjetaUrl) return;

    // Concatenar todos los selectores en una sola consulta
    const combinedSelector = config.selectors.backgroundElements.join(', ');
    const elements = document.querySelectorAll(combinedSelector);

    // Pre-crear el string de CSS para reutilizar
    const bgImage = `url("${tarjetaUrl}")`;

    elements.forEach(element => {
        if (processedElements.has(element)) return;

        const style = element.style;
        style.backgroundImage = bgImage;
        style.backgroundSize = 'cover';
        style.backgroundPosition = 'center';
        style.backgroundRepeat = 'no-repeat';

        processedElements.add(element);
    });
}
