import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript } from './helpers/moodle.js';

// Cambiar de tema (a mano o con el tema aleatorio) no debe tocar los interruptores que no son del
// tema: Novedades y Buscador se conservan, activados o no.
const MY = 'https://moodle.unizar.es/add/my/';
const USERSCRIPT = 'MOOdle-Unizar-Personalizado.user.js';
// La caja sale también con el buscador de asignaturas (activado por defecto): la del buscador de PDF se
// reconoce por su etiqueta.
const PDF_SEARCH = '[data-mup="search"] input[aria-label="Buscar en apuntes…"]';

const { text: themeBundle } = (await esbuild.build({
  stdin: {
    contents: "export { PREDEFINED_THEMES, withTheme } from './src/themes.js'; export { DEFAULT_CONFIG } from './src/defaults.js';",
    resolveDir: process.cwd(),
  },
  bundle: true, format: 'esm', write: false, outdir: 'out', logLevel: 'silent',
  alias: { '#platform': './tests/helpers/platform-stub.js' },
})).outputFiles[0];
const { PREDEFINED_THEMES, withTheme, DEFAULT_CONFIG } = await import('data:text/javascript;base64,' + Buffer.from(themeBundle).toString('base64'));

const VISUAL = ['enableBackgroundImages', 'enableImageReplacements', 'enableHideElements', 'enableCustomParagraph', 'enableCustomFont', 'enableOneko'];
const withSearch = (enableSearch, extra = {}) => ({ ...DEFAULT_CONFIG, ...extra, features: { ...DEFAULT_CONFIG.features, enableSearch, enableChangeDetector: enableSearch } });

test('withTheme: los interruptores visuales del tema mandan y Novedades/Buscador se conservan', () => {
  for (const [key, theme] of Object.entries(PREDEFINED_THEMES)) {
    expect(Object.keys(theme.features).sort(), key).toEqual([...VISUAL].sort());
    for (const on of [true, false]) {
      // Visuales al revés que el tema, para ver que ganan los del tema
      const base = { ...DEFAULT_CONFIG, features: { ...Object.fromEntries(VISUAL.map((k) => [k, !theme.features[k]])), enableSearch: on, enableChangeDetector: on } };
      const out = withTheme(base, key, theme);
      expect(out.features, key).toEqual({ ...theme.features, enableSearch: on, enableChangeDetector: on });
      expect(out.selectedTheme).toBe(key);
    }
  }
});

for (const on of [true, false]) {
  const expected = on ? 1 : 0;

  test(`extensión, tema aleatorio: enableSearch:${on} se mantiene`, async ({ page }) => {
    await routeMoodle(page);
    await stubExtension(page, { config: withSearch(on, { enableAutoTheme: true }) });
    await page.addInitScript((theme) => {
      window.chrome.runtime.sendMessage = async (m) => (m.action === 'getRandomTheme' ? { key: 'dark', theme } : {});
    }, PREDEFINED_THEMES.dark);
    await page.goto(MY);
    await loadContentScript(page, 'dist/extension/content.js');
    await expect(page.locator('style#moodle-custom-styles')).toHaveCount(1);
    await page.waitForTimeout(800);
    await expect(page.locator(PDF_SEARCH)).toHaveCount(expected);
  });

  test(`opciones: elegir otro tema y guardar mantiene enableSearch:${on}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const { selectors, ...saved } = withSearch(on);
    await stubExtension(page, { config: saved });
    await page.goto(pathToFileURL(path.resolve('dist/extension/options.html')).href);
    await expect(page.locator('input[name=selectedTheme][value="dark"]')).toHaveCount(1);
    await page.locator('input[name=selectedTheme][value="dark"]').check();
    await page.locator('#saveConfig').click();
    await expect.poll(() => page.evaluate(() => window.chrome.storage.sync.get('moodleConfig').then((r) => r.moodleConfig?.selectedTheme))).toBe('dark');
    const features = await page.evaluate(() => window.chrome.storage.sync.get('moodleConfig').then((r) => r.moodleConfig.features));
    expect(features).toMatchObject({ enableSearch: on, enableChangeDetector: on, ...PREDEFINED_THEMES.dark.features });
    expect(await page.evaluate(() => Object.keys(window.__extStorage))).toEqual(['recentThemes']); // la configuración va a sync; en local solo los recientes
    expect(errors).toEqual([]);
  });

  test(`userscript, «Seleccionar Tema»: enableSearch:${on} se mantiene`, async ({ page }) => {
    await routeMoodle(page);
    await stubUserscript(page, { values: { moodleConfig: JSON.stringify(withSearch(on)) } });
    await page.goto(MY);
    await loadContentScript(page, USERSCRIPT);
    await expect.poll(() => page.evaluate(() => window.__gmMenu.length)).toBeGreaterThan(0);
    const loaded = page.waitForEvent('load');
    await page.evaluate(() => {
      window.prompt = () => 'dark';
      window.__gmMenu.find((m) => m.name.includes('Seleccionar Tema')).fn();
    });
    await loaded;
    const saved = JSON.parse(await page.evaluate(() => window.__gmStore.moodleConfig));
    expect(saved.selectedTheme).toBe('dark');
    expect(saved.features).toMatchObject({ enableSearch: on, enableChangeDetector: on });
    await loadContentScript(page, USERSCRIPT);
    await expect(page.locator('style#moodle-custom-styles')).toHaveCount(1);
    await page.waitForTimeout(800);
    await expect(page.locator(PDF_SEARCH)).toHaveCount(expected);
  });

  test(`userscript, tema aleatorio: enableSearch:${on} se mantiene`, async ({ page }) => {
    await routeMoodle(page);
    await stubUserscript(page, { values: { moodleConfig: JSON.stringify(withSearch(on, { enableAutoTheme: true })) } });
    await page.goto(MY);
    await loadContentScript(page, USERSCRIPT);
    await expect(page.locator('style#moodle-custom-styles')).toHaveCount(1);
    await page.waitForTimeout(800);
    await expect(page.locator(PDF_SEARCH)).toHaveCount(expected);
  });
}

// Cada piel CSS va con su tema y solo con él
const SHINES = ['mup-aero-shine', 'mup-dark-aero-shine', 'mup-evil-aero-shine'];
for (const [key, own] of [
  ['frutiger-aero', 'mup-aero-shine'],
  ['dark-aero', 'mup-dark-aero-shine'],
  ['evil-aero', 'mup-evil-aero-shine'],
  ['default', null],
]) {
  test(`piel de tema: ${key} lleva solo su CSS`, async ({ page }) => {
    await routeMoodle(page);
    const { selectors, ...base } = DEFAULT_CONFIG;
    await stubExtension(page, { config: withTheme(base, key, PREDEFINED_THEMES[key]) });
    await page.goto(MY);
    await loadContentScript(page, 'dist/extension/content.js');
    const css = await page.locator('style#moodle-custom-styles').textContent();
    for (const shine of SHINES) expect(css.includes(shine)).toBe(shine === own);
  });
}
