import { test, expect } from '@playwright/test';
import { routeExtension, stubExtension } from './helpers/moodle.js';

// Estructura del popup 2.3 (options.html): pestañas, Guardar con estado sucio, buscador anidado, etiquetas,
// color de la barra y gato de la cabecera. dist/extension servido en el origen de runtime.getURL.
const OPTIONS = 'https://ext.invalid/options.html';
const TABS = ['temas', 'personalizar', 'funciones', 'avanzado'];
// Configuración guardada completa
const SAVED = {
  selectedTheme: 'default',
  enableAutoTheme: false,
  images: { background: '', navbarBg: '', calendarBg: '', tarjeta: '', iconoPDF: '', logo: '', userProfile: '', screamer1: '' },
  fontFamily: 'Comic Sans MS',
  navbarColor: '#213C70',
  textsToHide: ['ADD'],
  urlsToHide: ['privacidad'],
  features: { enableHideElements: true, enableOneko: true, enableNavSearch: true, enableSearch: false },
  onekoSpeed: 10,
  configVersion: 2,
};

async function openOptions(page, opts = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await routeExtension(page, 'dist/extension');
  await stubExtension(page, opts);
  await page.goto(OPTIONS);
  await expect(page.locator('input[name=selectedTheme][value="dark"]')).toHaveCount(1); // opciones cargadas
  return errors;
}

const saved = (page) => page.evaluate(() => window.__extSyncStorage.moodleConfig);

async function expectTab(page, name) {
  for (const tab of TABS) {
    await expect(page.locator(`#tab-${tab}`)).toHaveAttribute('aria-selected', String(tab === name));
    if (tab === name) await expect(page.locator(`#panel-${tab}`)).toBeVisible();
    else await expect(page.locator(`#panel-${tab}`)).toBeHidden();
  }
}

test('pestañas: abre en Temas, se cambia con clic y con las flechas (en bucle)', async ({ page }) => {
  const errors = await openOptions(page);
  await expect(page.getByRole('tablist')).toBeVisible();
  await expectTab(page, 'temas');

  await page.locator('#tab-funciones').click();
  await expectTab(page, 'funciones');

  await page.locator('#tab-funciones').press('ArrowRight');
  await expectTab(page, 'avanzado');
  await expect(page.locator('#tab-avanzado')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expectTab(page, 'temas');
  await page.keyboard.press('ArrowLeft');
  await expectTab(page, 'avanzado');
  await expect(page.locator('#tab-avanzado')).toBeFocused();
  await expect(page.locator('#tab-temas')).toHaveAttribute('tabindex', '-1');
  expect(errors).toEqual([]);
});

test('Guardar: deshabilitado al abrir, se habilita con un cambio y vuelve a deshabilitarse al guardar', async ({ page }) => {
  await openOptions(page);
  const save = page.locator('#saveConfig');
  await expect(save).toBeDisabled();
  await expect(page.locator('#saveState')).toHaveText('Algunos cambios piden recargar Moodle');
  await expect(page.locator('#status')).toBeEmpty(); // sin «Configuración cargada» al abrir

  await page.locator('input[name=selectedTheme][value="vaca"]').check();
  await expect(save).toBeEnabled();
  await expect(page.locator('#saveState')).toHaveText('Cambios sin guardar');

  await save.click();
  await expect.poll(async () => (await saved(page))?.selectedTheme).toBe('vaca');
  await expect(save).toBeDisabled();
  await expect(page.locator('#saveState')).toHaveText('Algunos cambios piden recargar Moodle');
  await expect(page.locator('#status')).toHaveText('Configuración guardada correctamente');
  await expect(page.locator('#status')).toHaveAttribute('role', 'status');
});

test('tema aleatorio: la galería no deja elegir tema', async ({ page }) => {
  await openOptions(page, { config: { ...SAVED, enableAutoTheme: true } });
  await expect(page.locator('#themeGallery')).toHaveAttribute('data-off', 'true');
  await expect(page.locator('input[name=selectedTheme][value="dark"]')).toBeDisabled();
  await page.locator('#enableAutoTheme').uncheck();
  await expect(page.locator('input[name=selectedTheme][value="dark"]')).toBeEnabled();
});

test('buscador de PDF: deshabilitado sin el de asignaturas; asignaturas pasadas solo con los dos', async ({ page }) => {
  await openOptions(page);
  await page.locator('#tab-funciones').click();
  const nav = page.locator('#enableNavSearch');
  const pdf = page.locator('#enableSearch');
  const past = page.locator('#enableSearchPast');

  await expect(nav).toBeChecked();
  await expect(pdf).toBeEnabled();
  await expect(pdf).not.toBeChecked();
  await expect(past).toBeHidden();

  await pdf.check();
  await expect(past).toBeVisible();

  await nav.uncheck();
  await expect(pdf).toBeDisabled();
  await expect(page.locator('#enableSearchBlock')).toHaveAttribute('data-off', 'true');
  await expect(past).toBeHidden();

  await nav.check();
  await expect(pdf).toBeEnabled();
  await expect(past).toBeVisible();
});

test('etiquetas: Enter y coma añaden, Quitar elimina, y se guarda la lista', async ({ page }) => {
  await openOptions(page, { config: { ...SAVED, textsToHide: ['ADD', 'Recursos'], urlsToHide: ['privacidad'] } });
  await page.locator('#tab-avanzado').click();
  const texts = page.locator('.chips[data-list="textsToHide"]');
  await expect(texts.locator('.chip')).toHaveText(['ADD', 'Recursos']);

  const add = page.getByRole('textbox', { name: 'Añadir texto a ocultar' });
  await add.fill('Uno');
  await add.press('Enter');
  await add.pressSequentially('Dos,Tres');
  await add.press('Enter');
  await expect(texts.locator('.chip')).toHaveText(['ADD', 'Recursos', 'Uno', 'Dos', 'Tres']);
  await expect(add).toHaveValue('');

  await page.getByRole('button', { name: 'Quitar Recursos' }).click();
  await expect(texts.locator('.chip')).toHaveText(['ADD', 'Uno', 'Dos', 'Tres']);
  await expect(add).toBeFocused();

  await page.getByRole('textbox', { name: 'Añadir dirección a ocultar' }).fill('example.org');
  await page.getByRole('textbox', { name: 'Añadir dirección a ocultar' }).press('Enter');

  await page.locator('#saveConfig').click();
  await expect.poll(async () => (await saved(page))?.textsToHide).toEqual(['ADD', 'Uno', 'Dos', 'Tres']);
  expect((await saved(page)).urlsToHide).toEqual(['privacidad', 'example.org']);
});

test('color de la barra: el selector y el texto hex van sincronizados y quitan la imagen de la barra', async ({ page }) => {
  await openOptions(page);
  await page.locator('#tab-personalizar').click();
  const picker = page.locator('#navbarColorPicker');
  const text = page.locator('#navbarColor');
  await expect(picker).toHaveValue('#213c70');
  await expect(page.locator('#navbarBg')).toHaveValue(/default\/giggity\.png$/);

  await picker.fill('#ff0000');
  await expect(text).toHaveValue('#ff0000');
  await expect(page.locator('#navbarBg')).toHaveValue('');

  await text.fill('#00AA11');
  await expect(picker).toHaveValue('#00aa11');
  await text.fill('#00AA1');
  await expect(text).toHaveAttribute('aria-invalid', 'true');
  await expect(picker).toHaveValue('#00aa11');
});

test('gato dormido en la cabecera solo con oneko activado', async ({ page }) => {
  await openOptions(page);
  await expect(page.locator('#neko')).toBeVisible();
  await page.locator('#tab-funciones').click();
  await page.locator('#enableOneko').uncheck();
  await expect(page.locator('#neko')).toBeHidden();
});

test('gato oculto al abrir si oneko está desactivado', async ({ page }) => {
  await openOptions(page, { config: { ...SAVED, features: { ...SAVED.features, enableOneko: false } } });
  await expect(page.locator('#neko')).toBeHidden();
});

test('imágenes: la fila despliega su campo y la miniatura sigue a la URL', async ({ page }) => {
  await openOptions(page);
  await page.locator('#tab-personalizar').click();
  const row = page.getByRole('button', { name: /^Logo/ });
  await expect(row).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#logo')).toBeHidden();
  await row.click();
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#logo')).toBeVisible();
  await expect(row).toContainText('assets/mooodle.png');
  const thumb = row.locator('img');
  await expect(thumb).toHaveClass(/\bok\b/); // carga: se ve la miniatura

  await page.locator('#logo').fill('https://ext.invalid/assets/no-existe.png');
  await expect(row).toContainText('assets/no-existe.png');
  await expect(thumb).not.toHaveClass(/\bok\b/); // no carga: icono de imagen
});

test('sin scroll horizontal a 400px en ninguna pestaña', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 600 });
  const errors = await openOptions(page);
  for (const tab of TABS) {
    await page.locator(`#tab-${tab}`).click();
    const overflow = await page.evaluate(() => [document.documentElement, document.getElementById('content')]
      .map((el) => el.scrollWidth - el.clientWidth));
    expect(overflow, tab).toEqual([0, 0]);
  }
  expect(errors).toEqual([]);
});

test.describe('agente de IA: consentimiento de datos', () => {
  const toggle = async (page) => {
    await page.locator('#tab-avanzado').click();
    await page.locator('#agentEnabled').click();
  };
  const key = (page) => page.evaluate(() => window.__extStorage.agentKey);
  const requests = (page) => page.evaluate(() => window.__extPermissionRequests);
  const DATA = { data_collection: ['websiteContent', 'personallyIdentifyingInfo', 'personalCommunications'] };

  test('Firefox: si el usuario acepta, se activa', async ({ page }) => {
    await openOptions(page, { dataConsent: true });
    await toggle(page);
    await expect(page.locator('#agentSetup')).toBeVisible();
    expect(await requests(page)).toEqual([DATA]);
    expect(await key(page)).toMatch(/^[0-9a-f]{48}$/);
    // Se pega tal cual: sin marcadores <...>, que PowerShell rechaza
    await expect(page.locator('#agentCommand')).toHaveValue(/^claude mcp add moodle-unizar --env MOODLE_MCP_KEY=[0-9a-f]{48} --scope user -- node "\$PWD\/mcp\/server\.mjs"$/);
  });

  test('Firefox: si lo rechaza, sigue desactivado', async ({ page }) => {
    await openOptions(page, { dataConsent: false });
    await toggle(page);
    await expect(page.locator('#status')).toContainText('Sin ese permiso');
    await expect(page.locator('#agentEnabled')).not.toBeChecked();
    await expect(page.locator('#agentSetup')).toBeHidden();
  });

  test('Firefox: activado en la 2.4.0 sin permiso, sale desactivado y al aceptar conserva su clave', async ({ page }) => {
    const old = 'ab'.repeat(24);
    await openOptions(page, { dataConsent: true, storage: { agentKey: old } });
    await expect(page.locator('#agentEnabled')).not.toBeChecked();
    await toggle(page);
    await expect(page.locator('#agentSetup')).toBeVisible();
    expect(await key(page)).toBe(old);
  });

  test('sin consentimiento integrado (Chrome): el interruptor explica qué se envía y no pide permiso', async ({ page }) => {
    await openOptions(page);
    await toggle(page);
    await expect(page.locator('#agentDesc')).toContainText('sale del navegador');
    await expect(page.locator('#agentSetup')).toBeVisible();
    expect(await requests(page)).toEqual([]);
  });
});
