// Nodo del DOM con atributos e hijos. Los hijos de texto van como texto (append), nunca como HTML: los nombres de
// Moodle y el texto de los PDF no pueden inyectar marcado.
export function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (k === 'class') node.className = v;
        else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
}
