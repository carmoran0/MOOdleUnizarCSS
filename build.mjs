// Build único: src/ -> dist/extension/ (extensión firmable) y userscript en la raíz.
// Uso: node build.mjs  (o npm run build)
import * as esbuild from 'esbuild';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(ROOT, ...p);

const manifest = JSON.parse(readFileSync(at('fextension', 'manifest.json'), 'utf8'));

// @version del userscript = "2027." + versión del manifest. El prefijo existe porque ya se
// publicó @version 2026-12-08: Tampermonkey solo actualiza si la versión nueva es mayor,
// y 2027.x lo es (comparación numérica y de texto). NUNCA debe bajar: no quitar ni
// reducir el prefijo.
const USERSCRIPT_VERSION = `2027.${manifest.version}`;

// La plataforma se elige al empaquetar: `import ... from '#platform'`
const common = (platform) => ({
    absWorkingDir: ROOT,
    bundle: true,
    format: 'iife',
    minify: false,
    target: ['firefox115', 'chrome120'],
    charset: 'utf8',
    logLevel: 'warning',
    alias: { '#platform': `./src/platform/${platform}.js` },
});

const USERSCRIPT_HEADER = `// ==UserScript==
// @name         MOOdle Unizar Personalizado
// @namespace    http://tampermonkey.net/
// @version      ${USERSCRIPT_VERSION}
// @description  Personaliza el aspecto de Moodle Unizar con temas y opciones personalizables
// @author       Calo
// @match        https://moodle.unizar.es/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=unizar.es
// @updateURL    https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/MOOdle-Unizar-Personalizado.user.js
// @downloadURL  https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/MOOdle-Unizar-Personalizado.user.js
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @run-at       document-start
// ==/UserScript==

// GENERADO por build.mjs desde src/ — no editar a mano: edita src/ y ejecuta npm run build.
`;

// 1. Extensión: estáticos de fextension/ + bundles
const DIST = at('dist', 'extension');
rmSync(DIST, { recursive: true, force: true });
cpSync(at('fextension'), DIST, { recursive: true });

await esbuild.build({
    ...common('extension'),
    entryPoints: ['content', 'background', 'options'].map((name) => `src/entries/${name}.js`),
    outdir: 'dist/extension',
});

// 2. Userscript (commiteado en la raíz; @updateURL apunta a él). Siempre con \n.
const { outputFiles } = await esbuild.build({
    ...common('userscript'),
    entryPoints: ['src/entries/userscript.js'],
    write: false,
});
const body = outputFiles[0].text.replace(/\r\n/g, '\n');
writeFileSync(at('MOOdle-Unizar-Personalizado.user.js'), USERSCRIPT_HEADER + '\n' + body);

console.log(`build ok: dist/extension/ y MOOdle-Unizar-Personalizado.user.js (v${USERSCRIPT_VERSION})`);
