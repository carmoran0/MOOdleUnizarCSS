import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { stubExtension } from './helpers/moodle.js';

// tests/global-setup.js ejecuta build.mjs antes de este spec.
const read = (p) => readFileSync(p, 'utf8');
const USERSCRIPT = 'MOOdle-Unizar-Personalizado.user.js';
const extensionJs = readdirSync('dist/extension')
  .filter((f) => f.endsWith('.js'))
  .map((f) => path.join('dist/extension', f));

const json = (p) => JSON.parse(read(p));

test('manifest de Firefox: scripts de background, sin service_worker y con data_collection_permissions', () => {
  const base = json('fextension/manifest.json');
  const m = json('dist/extension/manifest.json');
  expect(m.background).toEqual({ scripts: ['background.js'] });
  expect(m.browser_specific_settings.gecko.data_collection_permissions).toEqual({
    required: ['none'], optional: ['websiteContent', 'personallyIdentifyingInfo', 'personalCommunications'],
  });
  expect(m.browser_specific_settings.gecko.id).toBe(base.browser_specific_settings.gecko.id);
  expect(m.browser_specific_settings.gecko.update_url).toBe(base.browser_specific_settings.gecko.update_url);
  expect(m.page_action).toBeTruthy();
  expect(m.action).toBeTruthy();
  expect(m.version).toBe(base.version);
  expect(m.name).toBe(base.name);
  expect(m.description).toBe(base.description);
});

test('manifest de Chrome: service_worker, sin page_action ni ajustes de Firefox', () => {
  const base = json('fextension/manifest.json');
  const m = json('dist/chrome/manifest.json');
  expect(m.background).toEqual({ service_worker: 'background.js' });
  expect(m.page_action).toBeUndefined();
  expect(m.browser_specific_settings).toBeUndefined();
  expect(m.action).toEqual(base.action);
  for (const k of ['name', 'description', 'version', 'permissions', 'host_permissions', 'content_scripts', 'web_accessible_resources', 'options_ui', 'action'])
    expect(m[k], k).toEqual(base[k]);
});

test('dist/chrome contiene los mismos archivos que dist/extension', () => {
  const list = (d) => readdirSync(d, { recursive: true }).map(String).sort();
  expect(list('dist/chrome')).toEqual(list('dist/extension'));
});

test('el userscript lleva la cabecera con la versión del manifest', () => {
  const us = read(USERSCRIPT);
  const { version } = JSON.parse(read('fextension/manifest.json'));
  expect(us.startsWith('// ==UserScript==\n')).toBe(true);
  // Prefijo 2027.: debe superar a la @version 2026-12-08 ya publicada (ver build.mjs)
  const header = us.match(/^\/\/ @version +(\S+)$/m);
  expect(header?.[1]).toBe(`2027.${version}`);
  const raw = 'https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/MOOdle-Unizar-Personalizado.user.js';
  for (const line of [
    // @name y @namespace no cambian nunca: Tampermonkey identifica el script por ellos
    '// @name         MOOdle Unizar Personalizado',
    '// @namespace    http://tampermonkey.net/',
    `// @description  ${JSON.parse(read('fextension/manifest.json')).description}`,
    '// @match        https://moodle.unizar.es/*',
    `// @updateURL    ${raw}`,
    `// @downloadURL  ${raw}`,
    '// @grant        GM_setValue',
    '// @grant        GM_getValue',
    '// @grant        GM_registerMenuCommand',
    '// @run-at       document-start',
  ]) expect(us).toContain(line + '\n');
  expect(us).not.toContain('\r');
});

test('las rutas de assets están resueltas por plataforma', () => {
  expect(extensionJs.map((f) => path.basename(f)).sort()).toEqual(['background.js', 'content.js', 'oneko.js', 'options.js']);
  for (const file of [...extensionJs, USERSCRIPT]) {
    expect(read(file), file).not.toContain('chrome.runtime.getURL("assets/');
  }
  for (const file of extensionJs) expect(read(file), file).not.toMatch(/\bGM_/);
  expect(read(USERSCRIPT)).not.toMatch(/\b(chrome|browser)\.runtime\b/);
  expect(read(USERSCRIPT)).toContain('https://cdn.jsdelivr.net/gh/carmoran0/MOOdleUnizarCSS@main/fextension/');
});

test('el worker de pdf.js va sin minificar (revisión de AMO)', () => {
  for (const file of ['dist/extension/content.js', USERSCRIPT]) {
    const text = read(file);
    expect(text, file).toContain('globalThis.pdfjsWorker = {');
    expect(text, file).not.toContain('globalThis.pdfjsWorker={WorkerMessageHandler}');
  }
});

// Cada bundle arranca sin errores (el orden de evaluación del ciclo
// plataforma <-> defaults/themes depende de la entrada).
test('la página de opciones carga los temas', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await stubExtension(page);
  await page.goto(pathToFileURL(path.resolve('dist/extension/options.html')).href);
  await expect(page.locator('input[name=selectedTheme][value="hatsune-miku"]')).toHaveCount(1);
  const values = await page.$$eval('input[name=selectedTheme]', (o) => o.map((x) => x.value));
  expect(values[0]).toBe('default');
  expect(values.at(-1)).toBe('custom');
  await expect(page.locator('#logo')).toHaveValue('https://ext.invalid/assets/mooodle.png');
  expect(errors).toEqual([]);
});

test('el background responde con un tema aleatorio que no es moodle', async ({ page }) => {
  await stubExtension(page);
  await page.goto('about:blank');
  await page.addScriptTag({ path: path.resolve('dist/extension/background.js') });
  const replies = await page.evaluate(() => Array.from({ length: 50 }, () => {
    let reply;
    for (const fn of window.__extMessageListeners) fn({ action: 'getRandomTheme' }, {}, (r) => { reply = r; });
    return reply;
  }));
  for (const { key, theme } of replies) {
    expect(key).not.toBe('moodle');
    expect(theme.name).toBeTruthy();
  }
});

// Chrome rechaza un content script si no es UTF-8 «válido» para él: además de bytes mal formados,
// tampoco admite no-caracteres Unicode (U+FDD0–U+FDEF y U+xFFFE/U+xFFFF), que Firefox sí acepta.
test('los JS generados son UTF-8 que Chrome acepta (sin no-caracteres Unicode)', () => {
  const files = [...readdirSync('dist/chrome', { recursive: true }).map(String)
    .filter((f) => f.endsWith('.js')).map((f) => path.join('dist/chrome', f)), USERSCRIPT];
  for (const f of files) {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(f));
    const bad = [...text].map((ch) => ch.codePointAt(0))
      .filter((c) => (c >= 0xfdd0 && c <= 0xfdef) || (c & 0xfffe) === 0xfffe);
    expect(bad.map((c) => c.toString(16)), f).toEqual([]);
  }
});
