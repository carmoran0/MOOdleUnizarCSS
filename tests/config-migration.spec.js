import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';

// migrateConfig es pura: se empaqueta como ESM y se importa en Node (sin navegador).
const { text } = (await esbuild.build({
  stdin: { contents: "export * from './src/defaults.js';", resolveDir: process.cwd() },
  bundle: true,
  format: 'esm',
  write: false,
  outdir: 'out',
  logLevel: 'silent',
  alias: { '#platform': './tests/helpers/platform-stub.js' },
})).outputFiles[0];
const { DEFAULT_CONFIG, CONFIG_VERSION, migrateConfig } = await import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);

// Configuración guardada por la 1.9.5: sin las claves de Novedades ni del buscador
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

test.describe('migrateConfig', () => {
  test('DEFAULT_CONFIG trae la versión 2 y las claves nuevas', () => {
    expect(CONFIG_VERSION).toBe(2);
    expect(DEFAULT_CONFIG.configVersion).toBe(2);
    expect(DEFAULT_CONFIG.features).toMatchObject({ enableChangeDetector: true, enableChangeRevisions: false, enableNavSearch: true, enableSearchPast: false });
  });

  test('config 2.0.0 con Novedades activada: conserva resubidos y el resto', () => {
    const out = migrateConfig({ selectedTheme: 'vaca', features: { enableChangeDetector: true, enableOneko: false } });
    expect(out.features.enableChangeRevisions).toBe(true);
    expect(out.features.enableOneko).toBe(false);
    expect(out.features.enableNavSearch).toBe(true);
    expect(out.selectedTheme).toBe('vaca');
    expect(out.configVersion).toBe(2);
  });

  test('config 2.0.0 sin Novedades: resubidos desactivado', () => {
    const out = migrateConfig({ features: { enableChangeDetector: false, enableSearch: true } });
    expect(out.features.enableChangeRevisions).toBe(false);
    expect(out.features.enableSearch).toBe(true);
  });

  test('config 2.0.0 sin Novedades: Novedades (ya sin rastro) queda activada y resubidos desactivado', () => {
    const out = migrateConfig({ features: { enableChangeDetector: false } });
    expect(out.features.enableChangeDetector).toBe(true);
    expect(out.features.enableChangeRevisions).toBe(false);
  });

  test('config ya migrada con Novedades desactivada: sigue desactivada', () => {
    const out = migrateConfig({ configVersion: 2, features: { enableChangeDetector: false } });
    expect(out.features.enableChangeDetector).toBe(false);
  });

  test('config 1.9.5: aparecen todas las claves de DEFAULT_CONFIG.features', () => {
    const out = migrateConfig(LEGACY);
    expect(Object.keys(out.features).sort()).toEqual(Object.keys(DEFAULT_CONFIG.features).sort());
    expect(out.features.enableChangeRevisions).toBe(false);
    expect(out.textsToHide).toEqual(['ADD']);
    expect(out.images).toEqual(LEGACY.images);
  });

  test('config ya migrada: no se vuelve a copiar Novedades en resubidos', () => {
    const out = migrateConfig({ configVersion: 2, features: { enableChangeDetector: true, enableChangeRevisions: false } });
    expect(out.features.enableChangeRevisions).toBe(false);
    expect(out.configVersion).toBe(2);
  });

  test('sin features: las de DEFAULT_CONFIG', () => {
    const out = migrateConfig({});
    expect(out.features).toEqual({ ...DEFAULT_CONFIG.features, enableChangeRevisions: false });
  });

  test('no muta la entrada', () => {
    const input = { selectedTheme: 'vaca', features: { enableChangeDetector: true } };
    const before = JSON.stringify(input);
    migrateConfig(input);
    expect(JSON.stringify(input)).toBe(before);
  });
});
