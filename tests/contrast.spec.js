import { test, expect } from '@playwright/test';
import * as esbuild from 'esbuild';
import { contrastRatio, parseColor, pickTextColor } from '../src/core/contrast.js';
import { routeMoodle, stubExtension, loadContentScript } from './helpers/moodle.js';

// themes.js y defaults.js dependen de '#platform': se empaquetan con un stub para leerlos desde Node.
const { text } = (await esbuild.build({
  stdin: {
    contents: "export { PREDEFINED_THEMES, withTheme } from './src/themes.js'; export { DEFAULT_CONFIG } from './src/defaults.js';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  write: false,
  outdir: 'out',
  alias: { '#platform': './tests/helpers/platform-stub.js' },
  logLevel: 'silent',
})).outputFiles[0];
const { PREDEFINED_THEMES, withTheme, DEFAULT_CONFIG } = await import('data:text/javascript;base64,' + Buffer.from(text).toString('base64'));

test.describe('contraste: utilidades', () => {
  test('contrastRatio blanco/negro = 21', () => {
    expect(contrastRatio({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 })).toBeCloseTo(21, 2);
  });
  test('pickTextColor elige el de mayor ratio', () => {
    expect(pickTextColor(parseColor('#213C70'))).toBe('#ffffff');
    expect(pickTextColor(parseColor('#86CECB'))).toBe('#111111');
  });
  test('parseColor acepta hex, rgb y rgba', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseColor('rgb(33, 60, 112)')).toEqual({ r: 33, g: 60, b: 112 });
    expect(parseColor('rgba(0, 0, 0, 0.55)')).toEqual({ r: 0, g: 0, b: 0, a: 0.55 });
    expect(parseColor('nope')).toBeNull();
  });
});

// Mide en la página cada elemento de texto de la barra: color y fondo efectivo
// (se mezclan las capas semitransparentes hasta el primer fondo opaco).
function measureNavbar() {
  const parse = (s) => {
    const m = s.match(/rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?\)/);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
  };
  const effectiveBg = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) layers.push(c);
      if (c && c.a === 1) break;
    }
    let base = layers.some((l) => l.a === 1) ? layers.pop() : { r: 255, g: 255, b: 255, a: 1 };
    while (layers.length) {
      const t = layers.pop();
      base = { r: t.r * t.a + base.r * (1 - t.a), g: t.g * t.a + base.g * (1 - t.a), b: t.b * t.a + base.b * (1 - t.a), a: 1 };
    }
    return base;
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const targets = [
    ...document.querySelectorAll('.primary-navigation ul[role=menubar] > li > a.nav-link'),
    ...document.querySelectorAll('#usernavigation .nav-link'),
    ...document.querySelectorAll('#usernavigation .nav-link .icon, #user-menu-toggle'),
  ];
  return targets
    .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
    .map((el) => {
      const cs = getComputedStyle(el);
      const color = parse(cs.color);
      const own = parse(cs.backgroundColor);
      return {
        label: (el.id || el.getAttribute('aria-label') || el.textContent.trim() || el.className).toString().slice(0, 30),
        color: cs.color,
        isLink: !el.matches('.icon'),
        ownAlpha: own ? own.a : 0,
        ratio: ratio(color, effectiveBg(el)),
      };
    });
}

for (const [key, theme] of Object.entries(PREDEFINED_THEMES)) {
  test(`contraste AA en la barra superior: ${key}`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await routeMoodle(page);
    await stubExtension(page, { config: withTheme(DEFAULT_CONFIG, key, theme) });
    await page.goto('https://moodle.unizar.es/add/my/');
    await loadContentScript(page, 'dist/extension/content.js');
    // applyAllModifications corre en requestAnimationFrame tras init
    await expect(page.locator('style#moodle-custom-styles')).toHaveCount(1);
    await page.waitForTimeout(400);
    // los enlaces tienen transition en background-color/color: se mide con el estilo ya asentado
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

    const results = await page.evaluate(measureNavbar);
    if (theme.navbarColor) {
      const bar = await page.evaluate(() => getComputedStyle(document.querySelector('nav.navbar')).backgroundColor);
      const { r, g, b } = parseColor(theme.navbarColor);
      expect(bar, `${key}: la barra se pinta con navbarColor`).toBe(`rgb(${r}, ${g}, ${b})`);
    }
    const primary = results.filter((r) => ['Página Principal', 'Área personal', 'Mis cursos'].includes(r.label));
    expect(primary.length, 'enlaces principales visibles').toBe(3);
    expect(results.length).toBeGreaterThanOrEqual(5);
    for (const r of results) {
      expect(r.ratio, `${key}: "${r.label}" color ${r.color}`).toBeGreaterThanOrEqual(4.5);
      if (theme.images.navbarBg && r.isLink) expect(r.ownAlpha, `${key}: "${r.label}" fondo propio`).toBeGreaterThanOrEqual(0.45);
    }
  });
}
