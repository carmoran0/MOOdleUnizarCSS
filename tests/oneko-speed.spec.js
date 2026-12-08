import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { routeMoodle, routeExtension, stubExtension, stubUserscript, loadContentScript } from './helpers/moodle.js';

// Issue #9: velocidad de oneko configurable (2–40, por defecto la de siempre: 10).
// La extensión/userscript la pasan en data-speed del <script> que inyecta fextension/oneko.js.
const OPTIONS = 'https://ext.invalid/options.html';
const MY = 'https://moodle.unizar.es/add/my/';
const USERSCRIPT = 'MOOdle-Unizar-Personalizado.user.js';
const ONEKO = readFileSync('fextension/oneko.js', 'utf8');
// Configuración guardada antes de esta opción (sin onekoSpeed)
const SAVED = {
  selectedTheme: 'default',
  enableAutoTheme: false,
  images: { background: '', navbarBg: '', calendarBg: '', tarjeta: '', iconoPDF: '', logo: '', userProfile: '', screamer1: '' },
  fontFamily: 'Comic Sans MS',
  navbarColor: '#213C70',
  textsToHide: ['ADD'],
  urlsToHide: ['privacidad'],
  features: { enableBackgroundImages: true, enableImageReplacements: true, enableHideElements: true, enableCustomParagraph: true, enableCustomFont: true, enableOneko: true },
};

async function openOptions(page, opts = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await routeExtension(page, 'dist/chrome');
  await stubExtension(page, opts);
  await page.goto(OPTIONS);
  await expect(page.locator('#selectedTheme option[value="dark"]')).toHaveCount(1); // opciones cargadas
  await page.locator('#advancedConfigHeader').click();
  return errors;
}

test.describe('opciones: slider de velocidad de oneko', () => {
  test('configuración guardada sin onekoSpeed: el slider sale en 10', async ({ page }) => {
    await openOptions(page, { config: SAVED });
    await expect(page.locator('#onekoSpeed')).toHaveValue('10');
    await expect(page.locator('#onekoSpeedValue')).toHaveText('10');
  });

  test('sin configuración guardada: slider 2–40 paso 1 en la sección avanzada, con 10 y el valor visible', async ({ page }) => {
    const errors = await openOptions(page);
    const slider = page.locator('#onekoSpeed');
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute('type', 'range');
    await expect(slider).toHaveAttribute('min', '2');
    await expect(slider).toHaveAttribute('max', '40');
    await expect(slider).toHaveAttribute('step', '1');
    await expect(slider).toHaveValue('10');
    await expect(slider).toBeEnabled();
    await expect(page.locator('label[for="onekoSpeed"]')).toContainText('Velocidad de oneko');
    await expect(page.locator('#onekoSpeedValue')).toHaveText('10');
    expect(await slider.evaluate((el) => !!el.closest('#advancedConfigContent'))).toBe(true);
    expect(errors).toEqual([]);
  });

  test('mover el slider a 25 actualiza el valor visible y guardar persiste onekoSpeed: 25', async ({ page }) => {
    const errors = await openOptions(page);
    await page.locator('#onekoSpeed').fill('25');
    await expect(page.locator('#onekoSpeedValue')).toHaveText('25');
    await page.locator('#saveConfig').click();
    await expect.poll(() => page.evaluate(() => window.__extSyncStorage.moodleConfig?.onekoSpeed)).toBe(25);
    expect(errors).toEqual([]);
  });

  test('con onekoSpeed guardado, el slider y el valor lo muestran', async ({ page }) => {
    await openOptions(page, { config: { ...SAVED, onekoSpeed: 33 } });
    await expect(page.locator('#onekoSpeed')).toHaveValue('33');
    await expect(page.locator('#onekoSpeedValue')).toHaveText('33');
  });

  test('deshabilitado cuando el gato está desactivado, y se habilita al activarlo', async ({ page }) => {
    await openOptions(page, { config: { ...SAVED, features: { ...SAVED.features, enableOneko: false } } });
    await expect(page.locator('#enableOneko')).not.toBeChecked();
    await expect(page.locator('#onekoSpeed')).toBeDisabled();
    await page.locator('#enableOneko').check();
    await expect(page.locator('#onekoSpeed')).toBeEnabled();
    await page.locator('#enableOneko').uncheck();
    await expect(page.locator('#onekoSpeed')).toBeDisabled();
  });
});

test.describe('inyección de oneko.js con data-speed', () => {
  const SCRIPT = 'script#oneko-script';

  for (const [label, config, speed] of [
    ['sin configuración guardada', undefined, '10'],
    ['configuración sin onekoSpeed (anterior a 2.0)', { features: { enableOneko: true } }, '10'],
    ['onekoSpeed: 25', { onekoSpeed: 25, features: { enableOneko: true } }, '25'],
    ['fuera de rango (99) se limita a 40', { onekoSpeed: 99, features: { enableOneko: true } }, '40'],
  ]) {
    test(`extensión, ${label}: data-speed="${speed}"`, async ({ page }) => {
      await routeMoodle(page);
      await stubExtension(page, { config });
      await page.goto(MY);
      await loadContentScript(page, 'dist/extension/content.js');
      await expect(page.locator(SCRIPT)).toHaveAttribute('data-speed', speed);
      await expect(page.locator(SCRIPT)).toHaveAttribute('src', /oneko\.js$/);
    });
  }

  test('extensión: cambiar la velocidad desde las opciones reinyecta oneko con la nueva', async ({ page }) => {
    await routeMoodle(page);
    await stubExtension(page, { config: { onekoSpeed: 25, features: { enableOneko: true } } });
    await page.goto(MY);
    await loadContentScript(page, 'dist/extension/content.js');
    await expect(page.locator(SCRIPT)).toHaveAttribute('data-speed', '25');
    // Simula #oneko creado por oneko.js (en el test el script no carga)
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 'oneko'; document.body.appendChild(d); });
    await page.evaluate(() => new Promise((resolve) => {
      for (const l of window.__extMessageListeners) l({ action: 'updateConfig', config: { onekoSpeed: 30, features: { enableOneko: true } } }, {}, resolve);
    }));
    await expect(page.locator(SCRIPT)).toHaveAttribute('data-speed', '30');
    await expect(page.locator(SCRIPT)).toHaveCount(1);
    await expect(page.locator('#oneko')).toHaveCount(0); // el gato viejo se quita (oneko.js lo vuelve a crear)
  });

  test('userscript, onekoSpeed: 25: data-speed="25"', async ({ page }) => {
    await routeMoodle(page);
    await stubUserscript(page, { values: { moodleConfig: JSON.stringify({ onekoSpeed: 25, features: { enableOneko: true } }) } });
    await page.goto(MY);
    await loadContentScript(page, USERSCRIPT);
    await expect(page.locator(SCRIPT)).toHaveAttribute('data-speed', '25');
  });
});

test.describe('menú del userscript: «Velocidad de oneko»', () => {
  const NAME = '🐱 Velocidad de oneko';

  async function open(page) {
    await routeMoodle(page);
    await stubUserscript(page);
    await page.goto(MY);
    await loadContentScript(page, USERSCRIPT);
    await expect.poll(() => page.evaluate(() => window.__gmMenu.map((m) => m.name))).toContain(NAME);
  }

  test('pide un número con prompt (valor actual 10), guarda 25 y recarga', async ({ page }) => {
    await open(page);
    const loaded = page.waitForEvent('load');
    const asked = await page.evaluate((name) => {
      const seen = [];
      window.prompt = (msg, def) => { seen.push([msg, def]); return '25'; };
      window.__gmMenu.find((m) => m.name === name).fn();
      return seen;
    }, NAME);
    expect(asked).toHaveLength(1);
    expect(asked[0][0]).toMatch(/2.*40/);
    expect(String(asked[0][1])).toBe('10');
    await loaded;
    expect(JSON.parse(await page.evaluate(() => window.__gmStore.moodleConfig)).onekoSpeed).toBe(25);
    await loadContentScript(page, USERSCRIPT);
    await expect(page.locator('script#oneko-script')).toHaveAttribute('data-speed', '25');
  });

  for (const [label, answer] of [['cancelar', null], ['fuera de rango (41)', '41'], ['no numérico', 'rápido']]) {
    test(`${label}: no guarda nada`, async ({ page }) => {
      await open(page);
      await page.evaluate(async ([name, answer]) => {
        window.prompt = () => answer;
        window.alert = () => {};
        await window.__gmMenu.find((m) => m.name === name).fn();
      }, [NAME, answer]);
      expect(await page.evaluate(() => window.__gmStore.moodleConfig)).toBeUndefined();
    });
  }
});

test.describe('fextension/oneko.js usa data-speed', () => {
  // Carga oneko.js como lo inyecta la extensión (un <script> con data-*) y mide cuánto avanza el gato
  // por tick hacia el ratón, que está lejos a la derecha.
  async function stepsWith(page, speed) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.setContent('<!DOCTYPE html><html><head></head><body></body></html>');
    return page.evaluate(({ code, speed }) => new Promise((resolve) => {
      const lefts = [];
      const script = document.createElement('script');
      if (speed !== undefined) script.dataset.speed = speed;
      script.textContent = code;
      document.head.appendChild(script);
      const neko = document.getElementById('oneko');
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 1200, clientY: 32 }));
      new MutationObserver(() => {
        const left = parseFloat(neko.style.left);
        if (lefts.at(-1) !== left) lefts.push(left);
        if (lefts.length >= 4) resolve(lefts.slice(1).map((l, i) => l - lefts[i]));
      }).observe(neko, { attributes: true, attributeFilter: ['style'] });
    }), { code: ONEKO, speed });
  }

  test('data-speed="25": avanza 25px por tick', async ({ page }) => {
    expect(await stepsWith(page, '25')).toEqual([25, 25, 25]);
  });

  test('sin data-speed (userscript con oneko.js antiguo de jsDelivr o script sin dato): 10px por tick, como siempre', async ({ page }) => {
    expect(await stepsWith(page, undefined)).toEqual([10, 10, 10]);
  });

  test('data-speed no válido: 10px por tick', async ({ page }) => {
    expect(await stepsWith(page, 'abc')).toEqual([10, 10, 10]);
  });
});
