// Build único: src/ -> dist/extension/ (Firefox, firmable) y dist/chrome/ y userscript en la raíz.
// Uso: node build.mjs  (o npm run build)
import * as esbuild from 'esbuild';
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENT_DATA } from './src/agent/consent.js';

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
// @description  Temas, modo oscuro, novedades por asignatura y buscador dentro de los PDF del Moodle de la Universidad de Zaragoza (ADD Unizar).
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

// Chrome no carga un content script con no-caracteres Unicode (U+FDD0–U+FDEF, U+xFFFE/U+xFFFF):
// lo da por «no codificado con UTF-8». Con charset utf8 esbuild los escribe tal cual (p. ej. el
// límite superior de un rango de IndexedDB en src/search/store.js). En JS válido solo pueden ir en
// cadenas, plantillas, regex o comentarios, donde la secuencia \uXXXX equivale al carácter.
const escapeNonchars = (text) => text.replace(/\p{Noncharacter_Code_Point}/gu, (ch) =>
    Array.from({ length: ch.length }, (_, i) => // astral: par sustituto, 🿾
        '\\u' + ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join(''));
for (const f of readdirSync(DIST).filter((f) => f.endsWith('.js'))) {
    const p = path.join(DIST, f);
    writeFileSync(p, escapeNonchars(readFileSync(p, 'utf8')));
}

// 1b. Manifests por navegador, derivados de fextension/manifest.json (base común).
// Firefox (dist/extension, lo que firma deploy.yml): background con scripts, sin service_worker
// (Firefox lo ignora y avisa) y data_collection_permissions obligatorio en gecko.
const firefox = structuredClone(manifest);
firefox.background = { scripts: ['background.js'] };
firefox.browser_specific_settings.gecko.data_collection_permissions = { required: ['none'], optional: AGENT_DATA };
// La CSP MV3 por defecto de Firefox lleva upgrade-insecure-requests, que convierte el ws://127.0.0.1 del
// puente del agente (src/agent/bridge.js) en wss:// y la conexión falla. Es la misma CSP sin esa directiva.
firefox.content_security_policy = { extension_pages: "script-src 'self';" };
writeFileSync(path.join(DIST, 'manifest.json'), JSON.stringify(firefox, null, 2) + '\n');

// Chrome (dist/chrome): service_worker, sin page_action ni browser_specific_settings (solo Firefox).
const chrome = structuredClone(manifest);
chrome.background = { service_worker: 'background.js' };
delete chrome.page_action;
delete chrome.browser_specific_settings;
const CHROME_DIST = at('dist', 'chrome');
rmSync(CHROME_DIST, { recursive: true, force: true });
cpSync(DIST, CHROME_DIST, { recursive: true });
writeFileSync(path.join(CHROME_DIST, 'manifest.json'), JSON.stringify(chrome, null, 2) + '\n');

// 2. Userscript (commiteado en la raíz; @updateURL apunta a él). Siempre con \n.
const { outputFiles } = await esbuild.build({
    ...common('userscript'),
    entryPoints: ['src/entries/userscript.js'],
    write: false,
});
const body = escapeNonchars(outputFiles[0].text).replace(/\r\n/g, '\n');
writeFileSync(at('MOOdle-Unizar-Personalizado.user.js'), USERSCRIPT_HEADER + '\n' + body);

console.log(`build ok: dist/extension/ (Firefox), dist/chrome/ y MOOdle-Unizar-Personalizado.user.js (v${USERSCRIPT_VERSION})`);
