# Novedades por asignatura, buscador en PDFs, build único, tests y contraste — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir a la extensión (y al userscript) un detector de cambios por asignatura y un buscador de texto dentro de los PDFs de todas las asignaturas, generar extensión y userscript desde un único código con esbuild, cubrirlo con tests Playwright sobre HTML guardado de Moodle Unizar y arreglar el contraste de la barra superior.

**Architecture:** El código pasa a `src/` como módulos ES. Un adaptador de plataforma (`src/platform/extension.js` / `src/platform/userscript.js`) aísla `chrome.*`/`GM_*`; esbuild empaqueta las entradas en `dist/extension/` (extensión firmable) y en `MOOdle-Unizar-Personalizado.user.js` (raíz, commiteado). Las funciones nuevas hablan con Moodle por la API AJAX interna (`/lib/ajax/service.php`) usando la sesión del usuario, guardan todo localmente (storage de la plataforma para instantáneas, IndexedDB del origen de Moodle para el índice de PDFs) y no envían nada fuera.

**Tech Stack:** JS (ES2022, sin TypeScript), esbuild, @playwright/test (Chromium), pdfjs-dist, minisearch, Node 20.

**Spec:** No hay documento de diseño aparte; las decisiones acordadas en la conversación del 2026-12-08 están en la sección «Decisiones» de abajo. Lo marcado *(decisión de Claude)* no lo fijó el usuario y puede corregirse en la revisión.

## Decisiones

- **Novedades (punto 1):** pestaña nueva **«Novedades»** con contador en la barra secundaria del curso (la de *Curso · Participantes · Calificaciones · Más*), insertada justo antes de «Más». Al pulsarla abre un panel con: *Nuevos*, *Actualizados* (PDF resubido aunque se llame igual), *Renombrados*, *Eliminados*, y un botón **«Marcar como visto»** que fija la línea base.
  - Primera visita a una asignatura: se guarda la línea base en silencio, sin marcar todo como nuevo. *(decisión de Claude)*
  - Comprobación solo al visitar páginas de esa asignatura, como mucho cada 10 min por asignatura; sin tareas en segundo plano ni permisos nuevos. *(decisión de Claude)*
- **Buscador (punto 2):** caja **«Buscar en apuntes…»** en la barra superior, justo después de «Mis cursos». Busca en el texto de los PDF de tipo *Recurso* (`mod_resource`) de las asignaturas en curso. Resultado: archivo, asignatura, página y fragmento resaltado; al pulsarlo se abre `url#page=N` en una pestaña nueva.
  - Primera indexación solo al pulsar **«Indexar mis asignaturas»**; después, actualización incremental (solo lo nuevo o modificado, por revisión) al enfocar la caja si el último indexado tiene más de 24 h. *(decisión de Claude)*
  - Fuera de la v1: PDFs dentro de *Carpetas* (`mod_folder`), OCR de PDFs escaneados y asignaturas pasadas. *(decisión de Claude)*
- **Build único (punto 7):** esbuild, `src/` como fuente única, sin `sync-themes.js`. La extensión y el userscript tienen las mismas funciones, incluido el buscador (el userscript crece ~1,5 MB por pdf.js). *(decisión de Claude)*
- **Tests (punto 8):** Playwright (Chromium) cargando los bundles reales sobre HTML de Moodle Unizar guardado y saneado; las peticiones a `https://moodle.unizar.es/**` se sirven con `page.route` desde `tests/fixtures/`.
- **Contraste (punto 9):** la barra superior debe cumplir WCAG AA (≥ 4,5:1) en todos los temas. Causa probable, ya vista en el código: el color del texto se elige a partir de `config.navbarColor` (Miku: `#86CECB`, claro → texto `#111`), pero la barra se pinta azul oscuro; además hay colores fijos `#3e3e3e`/`#000` en iconos y menú de usuario.

## Global Constraints

- Sin peticiones a servidores externos en las funciones nuevas; todo se queda en el navegador.
- `manifest.json`: sin permisos nuevos (solo `storage` + `https://moodle.unizar.es/*`). Se mantienen `browser_specific_settings.gecko.id = "moodle-unizar-personalizado@carmoran"` y `update_url`.
- Rutas públicas que no cambian: `MOOdle-Unizar-Personalizado.user.js` en la raíz (lo usa `@updateURL`) y `fextension/oneko.js` (el userscript lo carga desde jsDelivr).
- Ninguna función nueva se ejecuta en páginas `/mod/quiz/` (ni pestaña, ni comprobaciones, ni indexado, ni buscador).
- Bundles sin minificar (revisión de AMO); `pdfjs-dist` se incluye tal cual.
- `wwwroot` = `https://moodle.unizar.es/add`.
- Textos de interfaz en español.
- Los fixtures commiteados no contienen nombres reales, correos, `sesskey` reales ni fotos de personas (el repo es público). Un test lo comprueba.
- Toda la interfaz nueva usa `textContent`/nodos creados, nunca `innerHTML` con datos de Moodle o de PDFs.

## Review Focus

1. **Sesión caducada a mitad de comprobación o indexado** (la API devuelve `errorcode` de login o el HTML de la página de login): parar, mostrar «Sesión caducada, recarga Moodle» y **no** sobrescribir instantánea ni índice. → test en Task 4 y Task 8.
2. **Primera visita a una asignatura:** 0 novedades, sin avalancha. → test en Task 5.
3. **Nombre de archivo o texto de PDF con `<img onerror=…>`:** se muestra como texto. → test en Task 6 y Task 9.
4. **PDF enorme (> 25 MB), escaneado o corrupto, o cuota de IndexedDB agotada:** se salta o se marca y el indexado sigue; el resto del índice no se pierde. → test en Task 8.
5. **Cambio de tema, MutationObserver o pantalla estrecha** («Más» se lleva la pestaña al desplegable): la pestaña y la caja de búsqueda no se duplican y siguen accesibles. → test en Task 6 y Task 9.

---

## File Structure

```
package.json                      scripts: build, test; devDeps
build.mjs                         esbuild → dist/extension/ + userscript raíz
playwright.config.js
fextension/                       SOLO estáticos: manifest.json, options.html, options.css,
                                  acorn-tokens.css, icon-*.png, oneko.js, oneko.gif, assets/
src/
  themes.js                       PREDEFINED_THEMES (antes en options.js) con asset("ruta")
  defaults.js                     DEFAULT_CONFIG único
  platform/extension.js           assetUrl, storage, loadConfig, saveConfig
  platform/userscript.js          misma interfaz sobre GM_*
  core/                           lo que era el bloque SHARED de content.js
    styles.js  contrast.js  images.js  hide.js  observer.js  oneko.js
  moodle/session.js               wwwroot, sesskey, courseId de la página
  moodle/api.js                   ajax(), fetchCourseItems(), resolveResourceRevision(), fetchInProgressCourses()
  changes/snapshot.js             diffSnapshots(), estado por asignatura
  changes/ui.js                   pestaña «Novedades» + panel
  search/pdftext.js               extractPdfPages()
  search/store.js                 IndexedDB + MiniSearch
  search/indexer.js               indexado incremental
  search/ui.js                    caja de búsqueda + resultados
  entries/content.js  entries/userscript.js  entries/background.js  entries/options.js
tests/
  fixtures/moodle/…               HTML/JSON saneados (Task 0)
  fixtures/pdf/laplace.pdf        PDF de prueba generado
  helpers/moodle.js               routing de fixtures + stubs chrome/GM
  *.spec.js
```

---

### Task 0: Capturar fixtures y verificar la API (lo hace el controlador con el usuario, no un subagente)

Necesita la sesión de Moodle del usuario. Se hace con el navegador integrado, con el usuario ya identificado en `moodle.unizar.es`.

**Files:**
- Create: `tests/fixtures/moodle/my.html`, `courses.html`, `course-view.html`, `course-participants.html`, `quiz.html`
- Create: `tests/fixtures/moodle/ajax/get_state.json`, `enrolled_courses.json`, `ajax-login-error.json`
- Create: `tests/fixtures/moodle/RECON.md`

- [ ] **Step 1:** El usuario se identifica en Moodle en el navegador integrado. El controlador guarda `document.documentElement.outerHTML` de: `/add/my/`, `/add/my/courses.php`, `/add/course/view.php?id=<una asignatura con PDFs>`, `/add/user/index.php?id=<misma>` y cualquier página `/add/mod/quiz/view.php`.
- [ ] **Step 2:** Desde la consola de esa página, llamar a `core_courseformat_get_state` (`{courseid}`) y a `core_course_get_enrolled_courses_by_timeline_classification` (`{classification:'inprogress', limit:0, offset:0, sort:'fullname'}`) vía `POST /add/lib/ajax/service.php?sesskey=…&info=<método>`, y guardar las respuestas. Con un `sesskey` falso, guardar también la respuesta de error.
- [ ] **Step 3:** Para un recurso PDF, hacer `fetch('/add/mod/resource/view.php?id=<cmid>&redirect=1', {method:'HEAD'})` y anotar `response.url` (se espera `/pluginfile.php/<ctx>/mod_resource/content/<revisión>/<archivo>.pdf`) y `content-length`.
- [ ] **Step 4:** Sanear: nombres y apellidos → `Alumno Prueba` / `Persona N`; correos → `alumno@example.com`; `sesskey` → `FIXTURESESSKEY`; `src` de fotos de usuario → `/add/theme/image.php/boost_union/core/1/u/f1`. Borrar `<script>` con tokens que no hagan falta. Anotar en `RECON.md`: versión de Moodle, si `get_state` responde (sí/no), forma del JSON, selectores reales de la barra superior (`.primary-navigation`?), de la secundaria y de «Más», y qué elemento pinta el fondo de la barra (para Task 3).
- [ ] **Step 5:** Si `core_courseformat_get_state` **no** está disponible, anotarlo en `RECON.md`: Task 4 usa entonces solo el análisis del HTML de `course/view.php`. El resto del plan no cambia.
- [ ] **Step 6:** Commit `test: add sanitized Moodle Unizar fixtures and API recon notes`.

---

### Task 1: Harness de Playwright y tests de caracterización del código actual (punto 8)

Fija el comportamiento actual **antes** de migrar, para que Task 2 lo conserve.

**Files:**
- Create: `package.json`, `playwright.config.js`, `tests/helpers/moodle.js`, `tests/characterization.spec.js`, `tests/fixtures-privacy.spec.js`
- Modify: `.gitignore` (añadir `node_modules/`, `dist/`, `test-results/`, `playwright-report/`)

**Interfaces:**
- Produces (`tests/helpers/moodle.js`):
  - `routeMoodle(page, { pages?: Record<string,string>, ajax?: Record<string, object|((args)=>object)>, files?: Record<string,{status?,headers?,body:Buffer}> }): Promise<void>`. Sirve `https://moodle.unizar.es/add/<ruta>` desde `tests/fixtures/moodle/`; `service.php` responde según `info=<método>`; el resto de `moodle.unizar.es/**` devuelve 404; cualquier otro host se aborta (los tests detectan llamadas externas).
  - `stubExtension(page, { config?, storage? }): Promise<void>`. `addInitScript` con un `chrome`/`browser` falso (`storage.sync/local` en memoria, `runtime.getURL(p) → 'https://ext.invalid/'+p`, `runtime.sendMessage`).
  - `stubUserscript(page, { values? }): Promise<void>`. `GM_getValue`/`GM_setValue`/`GM_registerMenuCommand` en memoria.
  - `loadContentScript(page, file: string)`. Inyecta el bundle con `page.addScriptTag({ path })` tras `goto`.
- `package.json` scripts: `"build": "node build.mjs"`, `"test": "playwright test"`.

- [ ] **Step 1: Write failing tests** en `tests/characterization.spec.js`, contra `fextension/content.js` y `MOOdle-Unizar-Personalizado.user.js` **actuales**, sobre `course-view.html` con el tema `default`:
  - `aplica estilos del tema`: existe exactamente 1 `<style>` inyectado y su texto contiene `Comic Sans MS`.
  - `reemplaza el logo`: `img.logo` tiene `src` acabado en `assets/mooodle.png`.
  - `oculta enlaces configurados`: ningún `.navbar a` visible contiene «Política de privacidad».
  - `no duplica al mutar el DOM`: tras añadir un `<div>` al `body` y esperar 300 ms, sigue habiendo 1 `<style>` y 1 `.custom-info-paragraph`.
  - El mismo bloque con `stubUserscript` sobre el userscript.
- [ ] **Step 2:** `tests/fixtures-privacy.spec.js`: ningún archivo de `tests/fixtures/moodle/` contiene un `sesskey` distinto de `FIXTURESESSKEY` (regex `sesskey["'=:\s]+([A-Za-z0-9]{10})`) ni `@unizar.es`.
- [ ] **Step 3:** `npm i -D @playwright/test && npx playwright install chromium`, luego `npx playwright test`. Esperado: PASS (caracterizan código existente; si alguno falla, ajustar el test a lo que el código hace hoy, no el código).
- [ ] **Step 4:** Commit `test: add Playwright harness and characterization tests`.

---

### Task 2: Un solo código con esbuild (punto 7)

**Files:**
- Create: `build.mjs`, `src/**` (según File Structure), `.github/workflows/check.yml` (reescrito)
- Modify: `.github/workflows/deploy.yml`, `README.md` (sección Desarrollo), `tests/characterization.spec.js` (apuntar a bundles)
- Delete: `sync-themes.js`, `fextension/content.js`, `fextension/background.js`, `fextension/options.js`

**Interfaces:**
- Produces (`src/platform/*.js`, misma forma en ambos):
  - `assetUrl(path: string): string`. Extensión: `chrome.runtime.getURL(path)`. Userscript: `` `https://cdn.jsdelivr.net/gh/carmoran0/MOOdleUnizarCSS@main/fextension/${path}` ``.
  - `storage: { get(key: string): Promise<any>, set(key: string, value: any): Promise<void>, remove(key): Promise<void> }`. Extensión: `storage.local`. Userscript: `GM_getValue`/`GM_setValue` con JSON.
  - `loadConfig(): Promise<Config>`, `saveConfig(c: Config): Promise<void>` (extensión: `storage.sync` clave `moodleConfig`, igual que hoy).
  - `getRandomTheme(): Promise<{key, theme}>`.
- Produces: `src/themes.js` exporta `PREDEFINED_THEMES` construido con `asset(p)` = `assetUrl('assets/' + p)`; `src/defaults.js` exporta `DEFAULT_CONFIG`.
- Produces (`src/core/index.js`): `applyAllModifications(config)`, `setupDOMObserver(getConfig)`. Lo usan las Tasks 3, 6 y 9 para registrar módulos: `registerFeature({ id, apply(config), shouldRun?(location) })`.
- `build.mjs`: entradas `src/entries/{content,background,options}.js` → `dist/extension/*.js` (formato `iife`, `bundle`, `minify:false`, `target: ['firefox115','chrome120']`); copia `fextension/**` a `dist/extension/`; `src/entries/userscript.js` → `MOOdle-Unizar-Personalizado.user.js` con banner `==UserScript==` (mismos `@match`, `@grant`, `@updateURL`, `@downloadURL`; `@version` = `manifest.version`). La plataforma se elige con un alias de esbuild (`#platform` → `src/platform/extension.js` | `src/platform/userscript.js`).

- [ ] **Step 1:** Cambiar los tests de caracterización para que carguen `dist/extension/content.js` y el userscript generado, con `test.beforeAll` → `execSync('node build.mjs')`. Ejecutar `npx playwright test`. Esperado: FAIL (`build.mjs` no existe).
- [ ] **Step 2:** Mover el código a `src/` según el mapa; `options.js` importa `PREDEFINED_THEMES` de `src/themes.js` (no más copias). El comportamiento no cambia.
- [ ] **Step 3:** Escribir `build.mjs` y borrar `sync-themes.js` y los JS de `fextension/`.
- [ ] **Step 4:** `npm run build && npx playwright test`. Esperado: PASS todos los de Task 1.
- [ ] **Step 5:** Test nuevo `build.spec.js`: `dist/extension/manifest.json` es idéntico a `fextension/manifest.json`; el userscript empieza por `// ==UserScript==` y su `@version` coincide con el manifest; ningún bundle contiene `chrome.runtime.getURL("assets/` sin resolver ni `GM_` en `dist/extension/`.
- [ ] **Step 6:** `check.yml`: `npm ci` → `npm run build` → `git diff --exit-code MOOdle-Unizar-Personalizado.user.js` (userscript commiteado al día) → `npx playwright install --with-deps chromium` → `npm test`. `deploy.yml`: sustituir el paso de sync por `npm ci && npm run build` y firmar `--source-dir dist/extension`.
- [ ] **Step 7:** README, sección Desarrollo: «edita `src/`, ejecuta `npm run build`, commitea también el userscript generado». Quitar las menciones a `sync-themes.js`.
- [ ] **Step 8:** Commit `build: single source in src/ bundled with esbuild for extension and userscript`.

---

### Task 3: Contraste de la barra superior (punto 9)

**Files:**
- Create: `src/core/contrast.js`, `tests/contrast.spec.js`
- Modify: `src/core/styles.js` (bloque `advancedNavbarStyles` y reglas con `#3e3e3e` / `#000`)

**Interfaces:**
- Produces: `contrastRatio(a: RGB, b: RGB): number` (WCAG 2.x), `parseColor(css: string): RGB|null` (hex, `rgb()`, `rgba()`), `pickTextColor(bg: RGB): '#ffffff'|'#111111'` (el de mayor ratio).

- [ ] **Step 1: Failing tests** (`tests/contrast.spec.js`):
  - `contrastRatio` de `#ffffff`/`#000000` = 21 (±0,01); `pickTextColor(#213C70)` = `#ffffff`; `pickTextColor(#86CECB)` = `#111111`.
  - Para **cada** clave de `PREDEFINED_THEMES`, cargar `my.html` con el bundle y ese tema y, para cada enlace visible de la barra superior (selector de `RECON.md`) y el menú de usuario: obtener `color` y el fondo efectivo (primer ancestro con `background-color` no transparente). Si el tema tiene `navbarBg` (imagen), exigir además que el enlace tenga fondo propio con alfa ≥ 0,45. Esperado: ratio ≥ 4,5.
- [ ] **Step 2:** Ejecutar. Esperado: FAIL al menos con `hatsune-miku` (la captura del usuario: texto oscuro sobre azul oscuro).
- [ ] **Step 3:** Corregir en `styles.js`:
  - (a) que el fondo de `navbarColor` se aplique al elemento que de verdad pinta la barra (anotado en `RECON.md`);
  - (b) calcular el color del texto **después** de inyectar el estilo, leyendo `getComputedStyle` de ese elemento, con `pickTextColor`;
  - (c) con `navbarBg` (imagen), dar a cada enlace un fondo `rgba(0,0,0,.55)` con texto `#ffffff`;
  - (d) sustituir los `#3e3e3e`/`#000` fijos de iconos, menú de usuario y `editmode-switch` por el mismo color de texto. Recalcular en cada `applyAllModifications`.
- [ ] **Step 4:** `npx playwright test tests/contrast.spec.js tests/characterization.spec.js`. Esperado: PASS.
- [ ] **Step 5:** Commit `fix: compute navbar text color from rendered background (WCAG AA) for all themes`.

---

### Task 4: Cliente de Moodle

**Files:**
- Create: `src/moodle/session.js`, `src/moodle/api.js`, `tests/moodle-api.spec.js`

**Interfaces:**
- Produces:
  - `getSession(doc = document): { wwwroot: string, sesskey: string|null, courseId: number|null }`. `sesskey`/`wwwroot` de `M.cfg` en los `<script>` en línea (regex `"sesskey":"([^"]+)"`); si no, del enlace de logout. `courseId` de la clase `course-<n>` del `body`.
  - `class MoodleSessionError extends Error`. Se lanza si la respuesta trae `errorcode` de sesión (`servicerequireslogin`, `invalidsesskey`, `requireloginerror`) o si llega HTML en vez de JSON.
  - `ajax(method: string, args: object): Promise<any>`. `POST ${wwwroot}/lib/ajax/service.php?sesskey=…&info=<method>`, cuerpo `[{index:0, methodname, args}]`; devuelve `data` o lanza.
  - `fetchCourseItems(courseId: number): Promise<CourseItem[]>`, con `CourseItem = { cmid: number, name: string, modname: string, url: string|null, section: string }`. Fuente: `core_courseformat_get_state` (JSON en string: `cm[]` + `section[]`); si esa llamada falla con un error que **no** es de sesión, fallback a parsear `GET /course/view.php?id=…` (`li.activity[data-id]`, nombre en `.instancename` sin el `.accesshide`). Según `RECON.md`, puede ser solo HTML.
  - `resolveResourceRevision(cmid: number): Promise<{ url: string, fileName: string, revision: number, size: number|null, mime: string|null } | null>`. `HEAD /mod/resource/view.php?id=<cmid>&redirect=1`; parsea `response.url` con `/mod_resource\/content\/(\d+)\/(.+)$/`; `null` si la URL final no es un pluginfile.
  - `fetchInProgressCourses(): Promise<{ id: number, fullname: string, shortname: string }[]>`.
  - `isQuizPage(loc = location): boolean`. `true` si la ruta contiene `/mod/quiz/`.

- [ ] **Step 1: Failing tests** con `routeMoodle`: `getSession` sobre `course-view.html` → `wwwroot` `https://moodle.unizar.es/add`, `sesskey` `FIXTURESESSKEY`, `courseId` el del fixture; `fetchCourseItems` devuelve los ítems del fixture (comprobar 2 por cmid y nombre); con `get_state` en 500 cae al HTML y devuelve los mismos cmids; con `ajax-login-error.json` lanza `MoodleSessionError`; `resolveResourceRevision` con la redirección simulada a `/pluginfile.php/9/mod_resource/content/7/Tema%201.pdf` → `{revision:7, fileName:'Tema 1.pdf'}`; con URL final no pluginfile → `null`.
- [ ] **Step 2:** Ejecutar → FAIL. **Step 3:** Implementar. **Step 4:** Ejecutar → PASS.
- [ ] **Step 5:** Commit `feat: add Moodle AJAX client and course item fetching`.

---

### Task 5: Instantáneas y diff de asignaturas (punto 1, lógica)

**Files:**
- Create: `src/changes/snapshot.js`, `tests/changes-snapshot.spec.js`

**Interfaces:**
- Consumes: `CourseItem`, `fetchCourseItems`, `resolveResourceRevision`, `storage` (plataforma).
- Produces:
  - `Snapshot = { takenAt: number, items: Record<cmid, { name, modname, url, section, revision?: number }> }`.
  - `diffSnapshots(base: Snapshot, current: Snapshot): Changes`, con `Changes = { added: Item[], removed: Item[], renamed: {item, oldName}[], updated: {item, oldRevision}[] }`. `updated` solo si ambos tienen `revision` y es distinta; un cambio de nombre y de revisión a la vez aparece en las dos listas.
  - `checkCourse(courseId: number, now = Date.now()): Promise<{ changes: Changes, firstVisit: boolean }>`. Clave de storage `mup:changes:<courseId>` = `{ baseline: Snapshot, lastCheckedAt, lastResult: Changes }`. Si `now - lastCheckedAt < 600000`, devuelve `lastResult` sin red. La primera vez guarda la línea base y devuelve `firstVisit:true` con cambios vacíos. Las revisiones se resuelven solo para `modname === 'resource'`, con 4 peticiones simultáneas como máximo.
  - `markSeen(courseId: number): Promise<void>`. La línea base pasa a ser la última instantánea actual; `lastResult` queda vacío.
  - `countChanges(c: Changes): number`.

- [ ] **Step 1: Failing tests:**
  - `diffSnapshots` cubre añadido, eliminado, renombrado y actualizado.
  - Primera visita → 0 cambios y línea base guardada.
  - Segunda llamada con un ítem nuevo y `now + 11 min` → 1 añadido.
  - Llamada a los 5 min → sin red (contar peticiones en `routeMoodle`) y mismo resultado.
  - `markSeen` → la siguiente comprobación da 0.
  - Un `MoodleSessionError` → se propaga y el storage queda igual que antes (comparar el JSON).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: add per-course snapshot diffing for change detection`.

---

### Task 6: Pestaña «Novedades» y panel (punto 1, UI)

**Files:**
- Create: `src/changes/ui.js`, `tests/changes-ui.spec.js`
- Modify: `src/entries/content.js`, `src/entries/userscript.js` (registrar la función), `src/defaults.js` + `fextension/options.html` + `src/entries/options.js` (casilla `enableChangeDetector`, por defecto `true`, texto «Novedades por asignatura»)

**Interfaces:**
- Consumes: `checkCourse`, `markSeen`, `countChanges`, `getSession`, `isQuizPage`, `registerFeature`.
- Produces: `registerFeature({ id: 'changes', shouldRun: loc => !isQuizPage(loc) && getSession().courseId != null, apply })`.

Comportamiento: `li[data-mup="changes-tab"]` insertado en la lista de la barra secundaria justo antes del `li` de «Más» (selectores de `RECON.md`), con el texto «Novedades» y un contador (`<span class="badge">N</span>`) si N > 0. Al pulsarla se abre un `<dialog data-mup="changes-panel">` con cuatro secciones (encabezado y lista con enlaces a `url`; las que estén vacías se ocultan), el botón «Marcar como visto» y, si hay error de sesión, el texto «Sesión caducada, recarga Moodle».

- [ ] **Step 1: Failing tests** (`course-view.html` y `course-participants.html`, storage precargado con una línea base a la que le falta un ítem y con otra revisión en un PDF):
  - Existe 1 pestaña con contador `2`, antes del «Más».
  - Al pulsarla, el panel muestra el nombre del nuevo y el del actualizado.
  - «Marcar como visto» → el contador desaparece.
  - Un ítem llamado `<img src=x onerror=window.__xss=1>` se ve como texto y `window.__xss` queda `undefined`.
  - Disparar 5 mutaciones del DOM y volver a aplicar el tema → sigue habiendo 1 pestaña.
  - Viewport de 500 px → la pestaña existe en el DOM (dentro de «Más» o visible).
  - En `quiz.html` → 0 pestañas y 0 peticiones a `service.php`.
  - Con `enableChangeDetector:false` → 0 pestañas.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS (más `characterization` y `contrast`).
- [ ] **Step 5:** Commit `feat: add "Novedades" tab with change panel in course navigation`.

---

### Task 7: Texto de PDF e índice local (punto 2, almacenamiento)

**Files:**
- Create: `src/search/pdftext.js`, `src/search/store.js`, `tests/fixtures/pdf/make-pdf.mjs`, `tests/fixtures/pdf/laplace.pdf`, `tests/search-store.spec.js`

**Interfaces:**
- Produces:
  - `extractPdfPages(data: ArrayBuffer): Promise<string[]>`. Un string por página, con pdfjs-dist. Worker: `new Worker(blobURL del worker empaquetado, {type:'module'})` pasado por `GlobalWorkerOptions.workerPort`; si falla, `globalThis.pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.mjs')` (worker falso en el hilo principal). El worker entra en el bundle con el loader `text` de esbuild (ajustar `build.mjs`).
  - `foldText(s: string): string`. Minúsculas, sin tildes (`NFD` y quitar `\p{M}`).
  - `openStore(): Promise<Store>`. IndexedDB `mup-search` v1, stores `files` (keyPath `cmid`: `{cmid, courseId, courseName, fileName, url, revision, pages, status: 'ok'|'empty'|'skipped'|'error', indexedAt}`) y `pages` (keyPath `id` = `` `${cmid}:${page}` ``, índice `cmid`).
  - `Store.putFile(file, pages: string[]): Promise<void>`. Sustituye las páginas previas de ese `cmid` en una sola transacción.
  - `Store.getFile(cmid)`, `Store.listFiles()`, `Store.deleteFile(cmid)`.
  - `Store.search(query: string, limit = 20): Promise<Hit[]>`, con `Hit = { cmid, fileName, courseName, url, page, snippet: { before, match, after } }`. MiniSearch sobre `pages` (`processTerm: foldText`, `prefix: true`, `fuzzy: 0.2`), reconstruido de forma perezosa en la primera búsqueda e invalidado en cada escritura. El fragmento son unos 60 caracteres de contexto alrededor del primer término encontrado.

- [ ] **Step 1:** `make-pdf.mjs` genera a mano (sin dependencias) un PDF de 2 páginas con Helvetica/WinAnsi: página 1 «Tema 3: la transformación de Laplace», página 2 «Series de Fourier». Commitear el PDF generado.
- [ ] **Step 2: Failing tests** (en la página `my.html` servida, para tener origen `moodle.unizar.es`):
  - `extractPdfPages(laplace.pdf)` → 2 páginas, la 1 contiene «transformación de Laplace».
  - Tras `putFile`, `search('transformacion')` → 1 hit con página 1 y `snippet.match` que contiene «transformación».
  - `search('fourie')` → página 2.
  - Volver a `putFile` del mismo cmid con 1 página → `search('fourier')` = 0.
- [ ] **Step 3:** `npm i -D pdfjs-dist minisearch`; FAIL. **Step 4:** Implementar. **Step 5:** PASS.
- [ ] **Step 6:** Commit `feat: add PDF text extraction and local search index`.

---

### Task 8: Indexado incremental (punto 2, orquestación)

**Files:**
- Create: `src/search/indexer.js`, `tests/search-indexer.spec.js`

**Interfaces:**
- Consumes: `fetchInProgressCourses`, `fetchCourseItems`, `resolveResourceRevision`, `extractPdfPages`, `openStore`, `storage`.
- Produces:
  - `runIndex({ onProgress?: (p: { done, total, current: string }) => void, signal?: AbortSignal }): Promise<IndexReport>`, con `IndexReport = { indexed, unchanged, skipped, empty, errors, removed, sessionExpired: boolean }`.
    - Por cada recurso de cada asignatura en curso: `resolveResourceRevision`.
    - Saltar si no es PDF (`.pdf` o `application/pdf`).
    - Si `size > 25*1024*1024` → `status:'skipped'`.
    - Si la revisión es la misma que en `files` → `unchanged` (sin descargar).
    - Si no: `GET`, extraer y `putFile`. PDF sin texto → `'empty'`.
    - Excepción en un archivo → `'error'` y seguir.
    - `QuotaExceededError` → parar y devolver lo hecho.
    - `MoodleSessionError` → parar con `sessionExpired:true` sin borrar nada.
    - Al final, `deleteFile` de los cmid que ya no existen (`removed`).
    - Concurrencia 2. Guarda `mup:search:lastRun` = timestamp.
  - `needsRefresh(now = Date.now()): Promise<boolean>`. `true` si `lastRun` existe y tiene más de 24 h.

- [ ] **Step 1: Failing tests** (con `routeMoodle` sirviendo cursos e ítems de fixture y `laplace.pdf` como pluginfile):
  - Primera ejecución → `indexed:1`.
  - Segunda ejecución → `unchanged:1` y 0 GET de PDF.
  - Con revisión 8 → `indexed:1` otra vez.
  - Un recurso con `content-length` 30 MB → `skipped` y sin GET.
  - Un PDF corrupto → `errors:1` y el otro se indexa igual.
  - Sesión caducada a mitad → `sessionExpired:true` y el archivo ya indexado sigue buscable.
  - Recurso desaparecido → `removed:1`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: add incremental PDF indexer across in-progress courses`.

---

### Task 9: Caja de búsqueda en la barra superior (punto 2, UI)

**Files:**
- Create: `src/search/ui.js`, `tests/search-ui.spec.js`
- Modify: entradas (registrar), `src/defaults.js` + `fextension/options.html` + `src/entries/options.js` (casilla `enableSearch`, por defecto `true`, texto «Buscador en apuntes»)

**Interfaces:**
- Consumes: `openStore().search`, `runIndex`, `needsRefresh`, `isQuizPage`, `registerFeature`.
- Produces: `registerFeature({ id: 'search', shouldRun: loc => !isQuizPage(loc), apply })`.

Comportamiento:
- `li[data-mup="search"]` justo después del enlace «Mis cursos» de la barra superior, con un `input type=search` (placeholder «Buscar en apuntes…», `aria-label` igual).
- Al escribir (debounce de 200 ms, desde 2 caracteres) se despliega una lista de hasta 20 resultados: nombre del archivo, asignatura, «pág. N» y fragmento con `<mark>` creado como nodo. Cada resultado es un enlace a `` `${url}#page=${page}` `` con `target=_blank rel=noopener`.
- Pie del desplegable:
  - sin índice → botón «Indexar mis asignaturas»;
  - con índice → «N PDFs indexados · Actualizar»;
  - durante el indexado → «Indexando X/Y…»;
  - según el resultado → «Sesión caducada, recarga Moodle» o «Sin espacio para el índice».
- Al enfocar la caja con `needsRefresh()` → `runIndex` en segundo plano.
- `Esc` cierra el desplegable; flechas ↑/↓ y `Enter` navegan entre resultados.
- Los colores salen del contraste de Task 3 (el texto sobre la barra cumple ≥ 4,5).

- [ ] **Step 1: Failing tests:**
  - Hay 1 caja, justo después de «Mis cursos».
  - Con el índice vacío se ve el botón; al pulsarlo se indexa `laplace.pdf` (por las rutas de fixture) y el pie dice «1 PDFs indexados».
  - Escribir «laplace» → 1 resultado con `href` acabado en `#page=1`.
  - Un archivo indexado llamado `<img src=x onerror=window.__xss=1>.pdf` → se ve como texto y `window.__xss` queda `undefined`.
  - Cambio de tema y mutaciones → sigue habiendo 1 caja.
  - En `quiz.html` → 0 cajas.
  - Con `enableSearch:false` → 0 cajas.
  - Contraste del placeholder y del texto contra el fondo de la barra ≥ 4,5 en el tema `hatsune-miku`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** `npm test` completo → PASS.
- [ ] **Step 5:** Commit `feat: add PDF content search box to top navigation`.

---

### Task 10: Versión, documentación y verificación final

**Files:**
- Modify: `fextension/manifest.json` (`version` → `2.0.0`), `README.md` (Características: «Novedades por asignatura», «Buscador en apuntes», con 2-3 líneas cada una sobre qué se guarda localmente; quitar «Esta extensión es únicamente visual»), `MOOdle-Unizar-Personalizado.user.js` (regenerado)

- [ ] **Step 1:** Subir la versión y actualizar el README. `npm run build`.
- [ ] **Step 2:** `npm test` → PASS. `git diff --exit-code MOOdle-Unizar-Personalizado.user.js` tras otro `npm run build` → sin diferencias.
- [ ] **Step 3:** Prueba manual (el controlador, con el usuario) en el navegador integrado con su sesión real: cargar `dist/extension` como temporal en Firefox o el userscript; comprobar la pestaña «Novedades» en una asignatura, indexar, buscar una palabra conocida y revisar la barra con el tema Miku. Apuntar lo que falle.
- [ ] **Step 4:** Commit `chore: release 2.0.0 with change detector and PDF search`.
