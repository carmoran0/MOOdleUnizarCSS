// Cache de elementos ya procesados (imágenes, fondos, enlaces ocultos)
export let processedElements = new WeakSet();

// Al cambiar la configuración todo se vuelve a aplicar
export function resetProcessed() {
    processedElements = new WeakSet();
}
