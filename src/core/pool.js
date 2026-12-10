// Aplica `fn(elemento, posición)` a cada elemento de la lista, como mucho `limit` a la vez y en el orden de la lista.
// El primer error para la cola (no se empieza ningún elemento más) y se relanza.
export async function mapLimit(list, limit, fn) {
    let next = 0;
    let failed = false;
    const worker = async () => {
        while (!failed && next < list.length) {
            const i = next++;
            try { await fn(list[i], i); } catch (err) { failed = true; throw err; }
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
}
