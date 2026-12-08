// Los valores de la configuración (que puede venir de un JSON importado) se pegan en CSS:
// un valor que no pasa la comprobación se trata como vacío.
export function safeColor(value) {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : '';
}

export function safeFont(value) {
    return typeof value === 'string' && /^(?:[\w ,-]|'[\w -]*'|"[\w -]*")*$/.test(value) ? value.trim() : '';
}

export function safeUrl(value) {
    if (typeof value !== 'string') return '';
    const url = value.trim();
    if (!/^(https?:|moz-extension:|chrome-extension:|data:image\/)/i.test(url)) return '';
    return url.replace(/["'()\\\s]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
}
