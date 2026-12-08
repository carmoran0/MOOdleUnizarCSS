// Genera laplace.pdf a mano (sin dependencias): 2 páginas, Helvetica con WinAnsiEncoding.
// Uso: node tests/fixtures/pdf/make-pdf.mjs
// Las cadenas van en latin1: en WinAnsi «ó» es 0xF3 (octal \363 dentro de la cadena PDF).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PAGES = [String.raw`Tema 3: la transformaci\363n de Laplace`, 'Series de Fourier'];

const objects = [];
const add = (body) => objects.push(body); // número de objeto = índice + 1

const stream = (text) => {
    const content = `BT /F1 24 Tf 72 720 Td (${text}) Tj ET`;
    return `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`;
};

add('<< /Type /Catalog /Pages 2 0 R >>'); // 1
add(`<< /Type /Pages /Kids [${PAGES.map((_, i) => `${3 + i * 2} 0 R`).join(' ')}] /Count ${PAGES.length} >>`); // 2
const FONT = 3 + PAGES.length * 2;
PAGES.forEach((text, i) => {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${FONT} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`);
    add(stream(text));
});
add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); // FONT

let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
const offsets = objects.map((body, i) => {
    const at = Buffer.byteLength(out, 'latin1');
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
});
const xref = Buffer.byteLength(out, 'latin1');
// Cada entrada de la tabla xref mide exactamente 20 bytes (termina en " \n").
out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (const at of offsets) out += `${String(at).padStart(10, '0')} 00000 n \n`;
out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

writeFileSync(fileURLToPath(new URL('laplace.pdf', import.meta.url)), Buffer.from(out, 'latin1'));
