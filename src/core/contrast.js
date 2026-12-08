// Contraste WCAG 2.x. Colores como { r, g, b } (0-255) y, si vienen de CSS, `a` (0-1).

export function parseColor(css) {
    if (typeof css !== 'string') return null;
    const s = css.trim();
    const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
        const h = hex[1].length === 3 ? hex[1].replace(/./g, (c) => c + c) : hex[1];
        return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
    }
    const rgb = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
    if (rgb) {
        const out = { r: +rgb[1], g: +rgb[2], b: +rgb[3] };
        if (rgb[4] !== undefined) out.a = rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : +rgb[4];
        return out;
    }
    return null;
}

function luminance({ r, g, b }) {
    const lin = (v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

// Pinta `top` (con su alfa) sobre `bottom` opaco
export function composite(top, bottom) {
    const a = top.a ?? 1;
    return {
        r: top.r * a + bottom.r * (1 - a),
        g: top.g * a + bottom.g * (1 - a),
        b: top.b * a + bottom.b * (1 - a),
    };
}

export function pickTextColor(bg) {
    return contrastRatio({ r: 255, g: 255, b: 255 }, bg) >= contrastRatio({ r: 17, g: 17, b: 17 }, bg) ? '#ffffff' : '#111111';
}
