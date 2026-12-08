// Observer más eficiente con debounce incorporado: llama a onChange cuando se
// añaden imágenes, enlaces de navegación o tarjetas.
export function observeRelevantMutations(onChange) {
    let isObserving = false;
    let pendingChanges = false;

    const observer = new MutationObserver((mutations) => {
        if (isObserving) {
            pendingChanges = true;
            return;
        }

        const hasRelevantChanges = mutations.some(mutation => {
            if (mutation.type !== 'childList' || mutation.addedNodes.length === 0) return false;

            for (const node of mutation.addedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                if (node.matches?.('img, .nav-link, .navbar, .card-img-top')) return true;
                if (node.querySelector?.('img, .nav-link, .navbar, .card-img-top')) return true;
            }
            return false;
        });

        if (hasRelevantChanges) {
            isObserving = true;
            pendingChanges = false;

            requestAnimationFrame(() => {
                onChange();
                isObserving = false;

                // Check if new changes arrived during processing
                if (pendingChanges) {
                    pendingChanges = false;
                    requestAnimationFrame(() => onChange());
                }
            });
        }
    });

    observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true
    });

    return observer;
}
