// #platform para tests que importan src/ en Node (sin chrome ni GM_*).
export const assetUrl = (p) => 'https://ext.invalid/' + p;

// Almacenamiento en memoria (JSON), legible desde los tests via window.__stubStorage.
const data = (globalThis.__stubStorage ??= {});
export const storage = {
  async get(key) { return key in data ? JSON.parse(data[key]) : undefined; },
  async set(key, value) { data[key] = JSON.stringify(value); },
  async remove(key) { delete data[key]; },
};
