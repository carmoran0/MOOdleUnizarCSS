import { test, expect } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { routeMoodle, stubExtension, stubUserscript, loadContentScript } from './helpers/moodle.js';

// Las opciones que abren archivos en Moodle (Detectar PDF resubidos, Buscador en apuntes) vienen desactivadas y
// avisan al activarlas. Las que solo consultan la API (Novedades, buscador de asignaturas y actividades, asignaturas
// pasadas) no avisan. Lo que hace cada función por defecto en la página se prueba en sus propios specs.
const COURSE = 'https://moodle.unizar.es/add/course/view.php?id=900006';
const USERSCRIPT = 'MOOdle-Unizar-Personalizado.user.js';
const BOX = '[data-mup="search"]';
const WARNING = 'Aviso: para funcionar, esta opción abre cada archivo de tus asignaturas en Moodle. Moodle lo registra como una visita tuya (el profesorado puede verlo) y puede marcar como completadas las actividades que se completan al verlas.';
const NOTE = 'No deja rastro en Moodle.';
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
// Configuración guardada por la 2.0.0 (sin configVersion), con Novedades activada
const V200_ON = { ...LEGACY, features: { ...LEGACY.features, enableChangeDetector: true, enableSearch: false } };

const WARNED = [
  ['Detectar PDF resubidos', 'enableChangeRevisions'],
  ['Buscador en apuntes', 'enableSearch'],
];
const QUIET = [
  ['Novedades por asignatura', 'enableChangeDetector'],
  ['Buscador de asignaturas y actividades', 'enableNavSearch'],
  ['Asignaturas pasadas en el buscador', 'enableSearchPast'],
];

async function openUserscript(page) {
  await routeMoodle(page);
  await stubUserscript(page);
  await page.goto(COURSE);
  await loadContentScript(page, USERSCRIPT);
}

const savedFeatures = async (page) => JSON.parse(await page.evaluate(() => window.__gmStore.moodleConfig)).features;

test.describe('menú del userscript', () => {
  for (const [label, key] of WARNED) {
    test(`«Activar/Desactivar ${label}»: avisa al activar, cancelar no cambia nada, aceptar guarda y recarga`, async ({ page }) => {
      await openUserscript(page);
      const name = `Activar/Desactivar ${label}`;
      await expect.poll(() => page.evaluate(() => window.__gmMenu.map((m) => m.name))).toContain(name);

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
      expect((await savedFeatures(page))[key]).toBe(true);
      await loadContentScript(page, USERSCRIPT);
      await expect.poll(() => page.evaluate(() => window.__gmMenu.map((m) => m.name))).toContain(name);
      if (key === 'enableSearch') await expect(page.locator(BOX)).toHaveCount(1);

      // Desactivar: sin aviso, guarda `false` y recarga
      loaded = page.waitForEvent('load');
      await page.evaluate((name) => {
        window.confirm = () => { throw new Error('no debe preguntar al desactivar'); };
        window.__gmMenu.find((m) => m.name === name).fn();
      }, name);
      await loaded;
      expect((await savedFeatures(page))[key]).toBe(false);
    });
  }

  for (const [label, key] of QUIET) {
    test(`«Activar/Desactivar ${label}»: cambia sin preguntar, en los dos sentidos`, async ({ page }) => {
      await openUserscript(page);
      const name = `Activar/Desactivar ${label}`;
      await expect.poll(() => page.evaluate(() => window.__gmMenu.map((m) => m.name))).toContain(name);

      const toggle = async () => {
        const loaded = page.waitForEvent('load');
        await page.evaluate((name) => {
          window.confirm = () => { throw new Error('no debe preguntar'); };
          window.__gmMenu.find((m) => m.name === name).fn();
        }, name);
        await loaded;
        await loadContentScript(page, USERSCRIPT);
        await expect.poll(() => page.evaluate(() => window.__gmMenu.length)).toBeGreaterThan(0);
        return (await savedFeatures(page))[key];
      };
      const first = await toggle();
      expect(typeof first).toBe('boolean');
      expect(await toggle()).toBe(!first);
    });
  }

  test('los comandos guardan configVersion 2', async ({ page }) => {
    await openUserscript(page);
    const loaded = page.waitForEvent('load');
    await page.evaluate(() => window.__gmMenu.find((m) => m.name === 'Activar/Desactivar Asignaturas pasadas en el buscador').fn());
    await loaded;
    expect(JSON.parse(await page.evaluate(() => window.__gmStore.moodleConfig)).configVersion).toBe(2);
  });
});

test.describe('página de opciones', () => {
  const OPTIONS = pathToFileURL(path.resolve('dist/extension/options.html')).href;

  async function openOptions(page, config) {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await stubExtension(page, { config });
    await page.goto(OPTIONS);
    await expect(page.locator('#selectedTheme option[value="hatsune-miku"]')).toHaveCount(1); // opciones cargadas
    await page.locator('#advancedConfigHeader').click();
    return errors;
  }

  for (const [label, config] of [['sin configuración guardada', undefined], ['configuración de la 1.9.5', LEGACY]]) {
    test(`${label}: casillas, avisos y notas`, async ({ page }) => {
      const errors = await openOptions(page, config);

      // Con aviso: desmarcadas, con el texto de OPT_IN_WARNING junto a la casilla
      for (const id of ['enableChangeRevisions', 'enableSearch']) {
        const box = page.locator(`#${id}`);
        await expect(box).not.toBeChecked();
        const warning = page.locator(`#${id}Warning`);
        await expect(warning).toBeVisible();
        await expect(warning).toHaveText(WARNING);
        await expect(warning).toHaveClass(/feature-warning/);
        await expect(box).toHaveAttribute('aria-describedby', `${id}Warning`);
        expect(await warning.evaluate((p, id) => p.closest('.config-item').contains(document.getElementById(id)), id)).toBe(true);
      }

      // Sin rastro: sin aviso y con la nota
      for (const id of ['enableChangeDetector', 'enableNavSearch']) {
        await expect(page.locator(`#${id}Warning`)).toHaveCount(0);
        const note = page.locator(`#${id}Note`);
        await expect(note).toBeVisible();
        await expect(note).toHaveText(NOTE);
        await expect(note).toHaveClass(/feature-note/);
        await expect(page.locator(`#${id}`)).toHaveAttribute('aria-describedby', `${id}Note`);
      }
      await expect(page.locator('#enableNavSearch')).toBeChecked();

      // Asignaturas pasadas: sin aviso propio, desmarcada
      await expect(page.locator('#enableSearchPastWarning')).toHaveCount(0);
      await expect(page.locator('#enableSearchPast')).not.toBeChecked();

      // Orden de las casillas
      const order = await page.locator('#enableChangeDetector, #enableChangeRevisions, #enableNavSearch, #enableSearch, #enableSearchPast')
        .evaluateAll((els) => els.map((e) => e.id));
      expect(order).toEqual(['enableChangeDetector', 'enableChangeRevisions', 'enableNavSearch', 'enableSearch', 'enableSearchPast']);
      expect(errors).toEqual([]);
    });
  }

  test('configuración de la 2.0.0 con Novedades activada: Novedades y Detectar PDF resubidos marcadas', async ({ page }) => {
    await openOptions(page, V200_ON);
    await expect(page.locator('#enableChangeDetector')).toBeChecked();
    await expect(page.locator('#enableChangeRevisions')).toBeChecked();
    await expect(page.locator('#enableSearch')).not.toBeChecked();
  });

  test('desmarcar Detectar PDF resubidos y guardar: lo guardado lleva configVersion 2 y no se vuelve a migrar', async ({ page, context }) => {
    await openOptions(page, V200_ON);
    await page.locator('#enableChangeRevisions').uncheck();
    await page.locator('#saveConfig').click();
    await expect.poll(() => page.evaluate(() => window.__extSyncStorage.moodleConfig?.features?.enableChangeRevisions)).toBe(false);
    const saved = await page.evaluate(() => window.__extSyncStorage.moodleConfig);
    expect(saved.configVersion).toBe(2);
    expect(saved.features.enableChangeDetector).toBe(true);

    // Volver a abrir las opciones con lo guardado
    const again = await context.newPage();
    await openOptions(again, saved);
    await expect(again.locator('#enableChangeRevisions')).not.toBeChecked();
    await expect(again.locator('#enableChangeDetector')).toBeChecked();
  });

  test('importar una configuración de la 2.0.0 la migra', async ({ page }) => {
    await openOptions(page);
    await page.locator('#importFile').setInputFiles({ name: 'moodle-config.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(V200_ON)) });
    await expect.poll(() => page.evaluate(() => window.__extSyncStorage.moodleConfig?.configVersion)).toBe(2);
    const saved = await page.evaluate(() => window.__extSyncStorage.moodleConfig);
    expect(saved.features.enableChangeRevisions).toBe(true);
    expect(saved.features.enableNavSearch).toBe(true);
    await expect(page.locator('#enableChangeRevisions')).toBeChecked();
  });
});
