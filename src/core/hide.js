import { processedElements } from './processed.js';

// Función optimizada para ocultar elementos
export function hideNavbarElements(config) {
    if (!config.features.enableHideElements) return;

    const allElements = document.querySelectorAll(`${config.selectors.navbar}, ${config.selectors.dropdowns}`);
    const textsToHide = config.textsToHide;
    const urlsToHide = config.urlsToHide;

    allElements.forEach(element => {
        if (processedElements.has(element)) return;

        const text = element.textContent.trim();
        const href = element.getAttribute('href') || '';

        // Cache-friendly comparison - avoid recalculating .some() each iteration
        let shouldHide = false;
        for (let i = 0; i < textsToHide.length && !shouldHide; i++) {
            if (text.includes(textsToHide[i])) shouldHide = true;
        }
        if (!shouldHide) {
            for (let i = 0; i < urlsToHide.length && !shouldHide; i++) {
                if (href.includes(urlsToHide[i])) shouldHide = true;
            }
        }

        if (shouldHide) {
            element.style.display = 'none';
            processedElements.add(element);
        }
    });
}
