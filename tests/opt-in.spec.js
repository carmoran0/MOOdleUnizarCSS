import { test, expect } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript } from './helpers/moodle.js';

// Novedades y Buscador abren cada recurso en Moodle (HEAD a mod/resource/view.php, que Moodle registra
// como visita): vienen desactivados y solo se activan si la clave es `true`.
const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';
const USERSCRIPT = 'MOOdle-Unizar-Personalizado.user.js';
const TAB = 'li[data-mup="changes-tab"]';
const BOX = 'li[data-mup="search"]';
const WARNING = 'Aviso: para funcionar, esta opción abre cada archivo de tus asignaturas en Moodle. Moodle lo registra como una visita tuya (el profesorado puede verlo) y puede marcar como completadas las actividades que se completan al verlas.';
const ON = { features: { enableChangeDetector: true, enableSearch: true } };
// Configuración guardada por la 1.9.5: sin las claves nuevas
const LEGACY = {
  selectedTheme: 'default',
  enableAutoTheme: false,
  images: { background: '', navbarBg: '', calendarBg: '', tarjeta: '', iconoPDF: '', logo: '', userProfile: '', screamer1: '' },
  fontFamily: 'Comic Sans MS',
  navbarColor: '#213C70',
  textsToHide: ['ADD'],
  urlsToHide: ['privacidad'],
  features: {
    enableBackgroundImages: true,
    enableImageReplacements: true,
    enableHideElements: true,
    enableCustomParagraph: true,
    enableCustomFont: true,
    enableOneko: true,
  },
};

const targets = [
  { name: 'extension', file: 'dist/extension/content.js', stub: (page, config) => stubExtension(page, { config }) },
  { name: 'userscript', file: USERSCRIPT,
    stub: (page, config) => stubUserscript(page, { values: config ? { moodleConfig: JSON.stringify(config) } : {} }) },
];

async function open(page, target, config) {
  await routeMoodle(page);
  await target.stub(page, config);
  page.moodleHits = [];
  page.on('request', (r) => {
    if (/\/lib\/ajax\/service\.php|\/mod\/resource\/view\.php/.test(r.url())) page.moodleHits.push(r.url());
  });
  await page.goto(COURSE);
  await loadContentScript(page, target.file);
}

for (const target of targets) {
  test.describe(`desactivadas por defecto: ${target.name}`, () => {
    for (const [label, config] of [['sin configuración guardada', undefined], ['configuración de la 1.9.5', LEGACY]]) {
      test(`${label}: sin pestaña, sin caja y sin peticiones a service.php ni view.php`, async ({ page }) => {
        await open(page, target, config);
        await expect(page.locator('style#moodle-custom-styles')).toHaveCount(1); // el resto sí se aplica
        await page.waitForTimeout(1000);
        await expect(page.locator(TAB)).toHaveCount(0);
        await expect(page.locator(BOX)).toHaveCount(0);
        expect(page.moodleHits).toEqual([]);
      });
    }

    test('activadas expresamente: pestaña, caja y consulta (control del test anterior)', async ({ page }) => {
      await open(page, target, ON);
      await expect(page.locator(TAB)).toHaveCount(1);
      await expect(page.locator(BOX)).toHaveCount(1);
      await expect.poll(() => page.moodleHits.some((u) => u.includes('/lib/ajax/service.php'))).toBe(true);
      if (target.name === 'extension') {
        // Los datos de las funciones van a storage.local; storage.sync solo guarda la configuración
        await expect.poll(() => page.evaluate(() => Object.keys(window.__extStorage))).toContain('mup:changes:900006');
        expect(await page.evaluate(() => Object.keys(window.__extSyncStorage))).toEqual(['moodleConfig']);
      }
    });
  });
}

test.describe('menú del userscript', () => {
  for (const [label, selector, key] of [
    ['Novedades por asignatura', TAB, 'enableChangeDetector'],
    ['Buscador en apuntes', BOX, 'enableSearch'],
  ]) {
    test(`«Activar/Desactivar ${label}»: avisa al activar, cancelar no cambia nada, aceptar guarda y recarga`, async ({ page }) => {
      await routeMoodle(page);
      await stubUserscript(page);
      await page.goto(COURSE);
      await loadContentScript(page, USERSCRIPT);
      const name = `Activar/Desactivar ${label}`;
      await expect.poll(() => page.evaluate(() => window.__gmMenu.map((m) => m.name))).toContain(name);
      await expect(page.locator(selector)).toHaveCount(0);

      // Cancelar: se ve el aviso y no se guarda nada
      const asked = await page.evaluate(async (name) => {
        const seen = [];
        window.confirm = (m) => { seen.push(m); return false; };
        await window.__gmMenu.find((m) => m.name === name).fn();
        return seen;
      }, name);
      expect(asked).toEqual([WARNING]);
      expect(await page.evaluate(() => window.__gmStore.moodleConfig)).toBeUndefined();

      // Aceptar: guarda `true` y recarga
      let loaded = page.waitForEvent('load');
      await page.evaluate((name) => {
        window.confirm = () => true;
        window.__gmMenu.find((m) => m.name === name).fn();
      }, name);
      await loaded;
      expect(JSON.parse(await page.evaluate(() => window.__gmStore.moodleConfig)).features[key]).toBe(true);
      await loadContentScript(page, USERSCRIPT);
      await expect(page.locator(selector)).toHaveCount(1);

      // Desactivar: sin aviso, guarda `false` y recarga
      loaded = page.waitForEvent('load');
      await page.evaluate((name) => {
        window.confirm = () => { throw new Error('no debe preguntar al desactivar'); };
        window.__gmMenu.find((m) => m.name === name).fn();
      }, name);
      await loaded;
      expect(JSON.parse(await page.evaluate(() => window.__gmStore.moodleConfig)).features[key]).toBe(false);
      await loadContentScript(page, USERSCRIPT);
      await page.waitForTimeout(800);
      await expect(page.locator(selector)).toHaveCount(0);
    });
  }
});

test.describe('página de opciones', () => {
  const OPTIONS = pathToFileURL(path.resolve('dist/extension/options.html')).href;

  for (const [label, config] of [['sin configuración guardada', undefined], ['configuración de la 1.9.5', LEGACY]]) {
    test(`${label}: las dos casillas sin marcar, cada una con el aviso`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await stubExtension(page, { config });
      await page.goto(OPTIONS);
      await expect(page.locator('#selectedTheme option[value="hatsune-miku"]')).toHaveCount(1); // opciones cargadas
      await page.locator('#advancedConfigHeader').click();
      for (const id of ['enableChangeDetector', 'enableSearch']) {
        const box = page.locator(`#${id}`);
        await expect(box).not.toBeChecked();
        const warning = page.locator(`#${id}Warning`);
        await expect(warning).toBeVisible();
        await expect(warning).toHaveText(WARNING);
        await expect(warning).toHaveClass(/feature-warning/);
        await expect(box).toHaveAttribute('aria-describedby', `${id}Warning`);
        // El aviso va junto a su casilla
        expect(await warning.evaluate((p, id) => p.closest('.config-item').contains(document.getElementById(id)), id)).toBe(true);
      }
      expect(errors).toEqual([]);
    });
  }

  test('con las funciones guardadas como activadas, las casillas salen marcadas', async ({ page }) => {
    await stubExtension(page, { config: { ...LEGACY, features: { ...LEGACY.features, ...ON.features } } });
    await page.goto(OPTIONS);
    await expect(page.locator('#enableChangeDetector')).toBeChecked();
    await expect(page.locator('#enableSearch')).toBeChecked();
  });
});
