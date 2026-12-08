import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'moodle');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

test('las fixtures no contienen sesskey reales ni correos @unizar.es', () => {
  const files = walk(ROOT);
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const m of text.matchAll(/sesskey["'=:\s]+([A-Za-z0-9]{10,})/g)) {
      expect(m[1], `sesskey en ${rel}`).toBe('FIXTURESESSKEY');
    }
    expect(text, `correo @unizar.es en ${rel}`).not.toContain('@unizar.es');
  }
});
