# Novedades sin huella y buscador ampliado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que «Novedades por asignatura» funcione sin dejar rastro en Moodle (activada por defecto y con resumen en Área personal) y ampliar el buscador: PDF dentro de carpetas, asignaturas pasadas, palabra resaltada al abrir el PDF, asignaturas y actividades en los resultados y atajo `/`.

**Architecture:** Las comprobaciones sin huella usan solo la API AJAX (`core_courseformat_get_state`, `core_course_get_enrolled_courses_by_timeline_classification`), que en Moodle 4.5 no registra eventos ni actualiza el último acceso. Lo que necesita abrir archivos (PDF resubidos, indexado) comprueba los cambios con un HEAD a `pluginfile.php` (ETag = hash del contenido, sin evento de visita ni completado) y solo abre `mod/resource/view.php` la primera vez que ve cada recurso. Una base común (Task 1) y después tres líneas en paralelo con archivos disjuntos (A: Novedades, B: indexado, C: interfaz del buscador), que se juntan al final (Task 6).

**Tech Stack:** JS ES2022 sin TypeScript, esbuild, @playwright/test (Chromium), pdfjs-dist, minisearch, Node 22.

**Spec:** No hay documento de diseño aparte. Las ideas aceptadas el 2026-12-09 están en «Decisiones» y lo comprobado en el código de Moodle en «Hechos verificados». Lo marcado *(decisión de Claude)* puede corregirse en la revisión.

## Hechos verificados (Moodle 4.5, rama MOODLE_405_STABLE)

- `lib/ajax/service.php` define `AJAX_SCRIPT`, y `require_login()` no llama a `user_accesstime_log()` con `AJAX_SCRIPT` ni `WS_SERVER`: las llamadas AJAX no actualizan el «último acceso».
- `core_courseformat_get_state::execute()` solo lee (ni eventos ni logs). Tienen `'ajax' => true`: `core_courseformat_get_state` y `core_course_get_enrolled_courses_by_timeline_classification`.
- No tienen `'ajax' => true` (no sirven desde `service.php`): `mod_resource_get_resources_by_courses`, `mod_folder_get_folders_by_courses`, `core_course_get_contents`.
- `mod/resource/view.php` llama a `resource_view()` (evento `course_module_viewed` y completado) antes de redirigir, también con `redirect=1`. `mod/folder/view.php` igual, salvo las carpetas que se muestran en la página del curso (redirigen antes).
- `pluginfile.php` → `resource_pluginfile()` / `folder_pluginfile()`: sin eventos ni completado; ignoran el segmento de revisión de la URL; llaman a `require_course_login()`, que sí actualiza el último acceso a la asignatura (no es AJAX).
- `send_file()` envía `Last-Modified` (fecha del archivo) y, para archivos guardados, `Etag: "<contenthash>"`.
- Archivos de carpeta: los enlaces de `mod/folder/view.php` son `/pluginfile.php/<ctx>/mod_folder/content/0/<ruta>/<archivo>` (itemid 0: sin revisión).
- `course/view.php` (el fallback HTML de `fetchCourseItems`) es una visita normal: registra `course_viewed` y el último acceso.
- pdf.js: `#search=<texto>&phrase=true` busca y resalta al abrir. La búsqueda desde el hash distingue tildes (`matchDiacritics: true`, leído de un resumen, no literal): se pasa la palabra tal como está en el PDF.

## Decisiones

- **Sin huella:** con la configuración por defecto, la extensión solo hace POST a `service.php` con `core_courseformat_get_state` y `core_course_get_enrolled_courses_by_timeline_classification`. Nunca pide `mod/*/view.php`, `course/view.php` ni `pluginfile.php`.
- **Novedades sin huella:** activada por defecto, también para quien actualiza desde la 2.0.0 (migración). Nuevos, renombrados y eliminados salen solo de `get_state`. Un recurso restringido que pasa a disponible (`uservisible` de false a true) cuenta como nuevo *(decisión de Claude)*.
- **PDF resubidos (opcional, con aviso):** casilla nueva «Detectar PDF resubidos», desactivada por defecto. Quien tenía Novedades activada en la 2.0.0 la conserva activada. Abre `mod/resource/view.php` solo la primera vez que ve cada recurso y después compara el ETag con un HEAD a `pluginfile.php` *(decisión de Claude)*.
- **Resumen en Área personal:** tarjeta «Novedades en tus asignaturas» al principio de `#region-main` en `/my/`, con las asignaturas en curso que tienen novedades y cuántas. Cada una enlaza a `course/view.php?id=N#mup-novedades`, que abre el panel *(decisión de Claude)*. Siempre sin huella: sin resubidos y sin fallback HTML.
- **Buscador de asignaturas y actividades:** casilla nueva `enableNavSearch`, **activada por defecto** y sin aviso (solo usa `get_state`). La caja aparece aunque el buscador de PDF esté desactivado *(decisión de Claude)*. Sus resultados van antes que los de PDF.
- **Carpetas:** el indexado entra en las carpetas (`mod_folder`), subcarpetas incluidas, e indexa sus PDF. Abre la página de cada carpeta en cada actualización (lo cubre el aviso del buscador).
- **Asignaturas pasadas:** casilla `enableSearchPast` (desactivada). El indexado añade las asignaturas `past`. Desactivarla no borra lo ya indexado *(decisión de Claude)*.
- **Resaltar:** el enlace del resultado añade `&search=<palabra encontrada>&phrase=true`.
- **Atajo:** `/` con el foco fuera de un campo de texto enfoca la caja.
- **IndexedDB sin esquema nuevo:** la clave `cmid` de `files` admite texto (`"<cmid de la carpeta>/<ruta>"`) para los archivos de carpeta *(decisión de Claude)*.
- Versión 2.1.0.

## Global Constraints

- `manifest.json`: sin permisos nuevos (solo `storage` + `https://moodle.unizar.es/*`).
- Ninguna petición fuera de `moodle.unizar.es`.
- Nada nuevo se ejecuta en `/mod/quiz/` (ni tarjeta, ni índice, ni atajo).
- Interfaz con `textContent` y nodos creados; nunca `innerHTML` con datos de Moodle o de PDF.
- Textos de interfaz en español.
- Bundles sin minificar.
- `MOOdle-Unizar-Personalizado.user.js` solo se commitea en Task 6. En las líneas paralelas, `git checkout -- MOOdle-Unizar-Personalizado.user.js` antes de cada commit.
- `tests/helpers/moodle.js` no se modifica en las líneas paralelas: un helper nuevo va en un archivo nuevo de la línea (`tests/helpers/<línea>.js`).
- Fixtures anonimizados (los comprueba `tests/fixtures-privacy.spec.js`); los nuevos son sintéticos y se anotan en `tests/fixtures/moodle/RECON.md`.
- Mensajes de commit sin `Co-Authored-By` ni ninguna atribución a IA.
- El aviso de las opciones que dejan rastro es `OPT_IN_WARNING`, sin cambiar el texto.

## Review Focus

1. Configuración guardada por la 2.0.0 (sin `configVersion`, con `enableChangeDetector` true o false): tras actualizar, Novedades activada; resubidos activado solo si antes tenía Novedades; tema, imágenes y demás claves intactos. Y guardar desde las opciones no la vuelve a migrar. → tests en Task 1 y Task 2.
2. Moodle o un proxy sin `Etag` ni `Last-Modified` (`fingerprint: null`): se vuelve a la revisión, sin falsos «Actualizados» ni reindexados. → tests en Task 2 y Task 4.
3. Sesión caducada a mitad del resumen de Área personal o del índice de navegación: «Sesión caducada, recarga Moodle» y nada guardado a medias. → tests en Task 3 y Task 5.
4. Carpeta con subcarpetas, nombres con espacios y tildes, enlaces con `?forcedownload=1` y archivos que no son PDF: solo PDF, ruta legible, URL sin `forcedownload`. → test en Task 4.
5. `/` escrito en un campo de Moodle (editor de un foro, buscador del curso): se escribe la barra y el foco no salta a la caja. → test en Task 5.

---

## Ejecución en paralelo

1. **Task 1**, secuencial, la hace el controlador en la rama `feat/sin-huella` (worktree propio: en `main` hay trabajo sin commitear de otros temas).
2. Tres líneas en paralelo, cada una en su worktree y rama cortada del commit de Task 1:

| Línea | Tasks | Archivos que puede tocar |
|---|---|---|
| A — Novedades | 2 → 3 | `src/changes/**`, `src/core/index.js`, `src/defaults.js` (solo la línea de `enableChangeDetector` y la de la migración), `tests/changes-*.spec.js`, `tests/config-migration.spec.js`, y los specs existentes que rompa su cambio de valores por defecto |
| B — Indexado | 4 | `src/search/indexer.js`, `src/search/store.js`, `src/moodle/folder.js`, `tests/search-indexer.spec.js`, `tests/search-store.spec.js`, `tests/fixtures/moodle/folder-view.html`, `tests/fixtures/moodle/RECON.md` |
| C — Interfaz del buscador | 5 | `src/search/ui.js`, `src/search/navindex.js`, `tests/search-ui.spec.js`, `tests/search-nav.spec.js`, y los specs existentes que rompa el cambio de valores por defecto |

3. **Task 6**, el controlador: merge, userscript, test de huella, README, versión y revisión de la rama entera.

Cada línea ejecuta `npm ci` en su worktree, sigue TDD, hace un commit por task y termina con `npm test` en verde.

---

### Task 1: Base común — configuración, migración y cliente de Moodle

**Files:**
- Modify: `src/defaults.js`, `src/platform/extension.js`, `src/platform/userscript.js`, `src/entries/options.js`, `fextension/options.html`, `src/entries/userscript.js`, `src/moodle/api.js`
- Test: `tests/config-migration.spec.js` (nuevo), `tests/moodle-api.spec.js`, `tests/opt-in.spec.js`

**Interfaces:**
- Produces (`src/defaults.js`):
  - `DEFAULT_CONFIG.features` gana `enableChangeRevisions: false`, `enableNavSearch: true`, `enableSearchPast: false`. `enableChangeDetector` sigue en `false` hasta Task 2. `CONFIG_VERSION = 2` y `DEFAULT_CONFIG.configVersion = CONFIG_VERSION`.
  - `migrateConfig(saved: object): object`, pura (no muta `saved`): `{ ...saved, features: { ...DEFAULT_CONFIG.features, ...saved.features }, configVersion: CONFIG_VERSION }`; si `saved.configVersion` falta o es menor que 2, además `features.enableChangeRevisions = saved.features?.enableChangeDetector === true`.
  - `loadConfig()` de las dos plataformas devuelve `migrateConfig(guardada)` (o `DEFAULT_CONFIG`). `options.js` migra también al importar y guarda `configVersion` en `getFormConfig()`.
- Produces (`src/moodle/api.js`):
  - `CourseItem` gana `uservisible: boolean` (`cm.uservisible !== false`; en el fallback HTML, `true`).
  - `fetchCourseItems(courseId, { htmlFallback = true } = {})`: con `htmlFallback: false`, si `get_state` falla relanza el error en vez de pedir `course/view.php`.
  - `fetchCourses(classification: 'inprogress' | 'past'): Promise<{ id, fullname, shortname }[]>`. `fetchInProgressCourses()` pasa a ser `fetchCourses('inprogress')`.
  - `fileFingerprint(headers: Headers): string | null`: con `Etag` (sin comillas ni `W/`) → `` `etag:${valor}` ``; si no, con `last-modified` y `content-length` → `` `lm:${lastModified}|${length}` ``; si falta algo, `null`.
  - `probeFile(url: string): Promise<{ ok: true, size: number | null, mime: string | null, fingerprint: string | null } | { ok: false, status: number }>`: `HEAD` con `cache: 'no-store'`. Otro origen → lanza `Error` sin hacer la petición. Login o `TypeError` → `MoodleSessionError`, igual que `resolveResourceRevision`.
  - `resolveResourceRevision(cmid)` devuelve además `fingerprint` (cabeceras de la respuesta final) y usa `cache: 'no-store'`.

- [ ] **Step 1: tests que fallan**
  - `tests/config-migration.spec.js` (bundle de `src/defaults.js` con el stub de plataforma, como hace `changes-snapshot.spec.js`):
    - `config 2.0.0 con Novedades activada`: `migrateConfig({ selectedTheme: 'vaca', features: { enableChangeDetector: true, enableOneko: false } })` → `features.enableChangeRevisions === true`, `features.enableOneko === false`, `features.enableNavSearch === true`, `selectedTheme === 'vaca'`, `configVersion === 2`.
    - `config 2.0.0 sin Novedades`: con `enableChangeDetector: false` → `enableChangeRevisions === false`.
    - `config 1.9.5`: el `LEGACY` de `opt-in.spec.js` → están todas las claves de `DEFAULT_CONFIG.features`.
    - `config ya migrada`: `{ configVersion: 2, features: { enableChangeDetector: true, enableChangeRevisions: false } }` → `enableChangeRevisions === false`.
    - `no muta la entrada`: el `JSON.stringify` de la entrada no cambia.
  - `tests/moodle-api.spec.js`:
    - `uservisible`: un `cm.uservisible: false` en `get_state` → ese ítem con `uservisible: false`; el resto `true`.
    - `htmlFallback false`: `get_state` en 500 → rechaza y 0 peticiones a `course/view.php`.
    - `fetchCourses past`: el cuerpo enviado a `service.php` lleva `classification: 'past'`.
    - `fileFingerprint`: `Etag: W/"abc"` → `'etag:abc'`; sin Etag, con `Last-Modified` y `Content-Length: 10` → `` `lm:${fecha}|10` ``; sin nada → `null`.
    - `probeFile`: 200 con `Etag: "h1"` y `content-length: 5` → `{ ok: true, size: 5, fingerprint: 'etag:h1' }`; 404 → `{ ok: false, status: 404 }`; `https://evil.example/x.pdf` → rechaza sin petición; redirección a `/login/` → `MoodleSessionError`.
  - `tests/opt-in.spec.js`, reescrito. Los tests de «desactivadas por defecto» y el de control se quitan (vuelven en Task 2 y Task 5, con el comportamiento nuevo):
    - Opciones: «Novedades por asignatura» y «Buscador de asignaturas y actividades» sin aviso; «Detectar PDF resubidos» y «Buscador en apuntes» con el aviso (`aria-describedby` → `OPT_IN_WARNING`); «Incluir asignaturas pasadas en el buscador de apuntes» sin aviso.
    - Menú del userscript: activar «Detectar PDF resubidos» o «Buscador en apuntes» pide `confirm(OPT_IN_WARNING)` y cancelar no guarda; «Novedades por asignatura», «Buscador de asignaturas y actividades» y «Asignaturas pasadas en el buscador» cambian sin `confirm`.
    - Una configuración de la 2.0.0 con `enableChangeDetector: true` → en las opciones salen marcadas «Novedades por asignatura» y «Detectar PDF resubidos».
    - Desmarcar «Detectar PDF resubidos», guardar y volver a abrir las opciones → sigue desmarcada (lo guardado lleva `configVersion: 2`).
- [ ] **Step 2:** `npx playwright test tests/config-migration.spec.js tests/moodle-api.spec.js tests/opt-in.spec.js` → FAIL.
- [ ] **Step 3:** Implementar. En `options.html`, dentro de la configuración avanzada y en este orden: Novedades por asignatura · Detectar PDF resubidos (con aviso) · Buscador de asignaturas y actividades · Buscador en apuntes (con aviso) · Incluir asignaturas pasadas en el buscador de apuntes. Bajo las dos primeras sin aviso, una nota `p.feature-note`: «No deja rastro en Moodle.». Menú del userscript: esas cinco entradas como `Activar/Desactivar <texto>`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add config migration, new toggles and Moodle client helpers for footprint-free checks` (con este plan).

---

### Task 2: Novedades sin huella (Línea A)

**Files:**
- Modify: `src/changes/snapshot.js`, `src/changes/ui.js`, `src/defaults.js`
- Test: `tests/changes-snapshot.spec.js`, `tests/changes-ui.spec.js`, `tests/config-migration.spec.js`

**Interfaces:**
- Consumes (Task 1): `fetchCourseItems(id, { htmlFallback })`, `CourseItem.uservisible`, `resolveResourceRevision(cmid) → { url, revision, fingerprint, … }`, `probeFile(url)`.
- Produces:
  - `checkCourse(courseId, now = Date.now(), { revisions = false, htmlFallback = true } = {}): Promise<{ changes, firstVisit }>`.
    - Registro en storage: `{ baseline, current, lastCheckedAt, lastRevisionCheckAt?, lastResult }`.
    - Devuelve `lastResult` sin red si `now - lastCheckedAt < 10 min` y (sin `revisions`, o `now - lastRevisionCheckAt < 10 min`).
    - Sin `revisions`: ningún HEAD; cada ítem conserva `revision`, `fileUrl` y `fingerprint` de la instantánea anterior.
    - Con `revisions`, por recurso: si la instantánea anterior tiene `fileUrl` y `fingerprint` → `probeFile(fileUrl)`; con `ok` y `fingerprint` no nulo se guarda el `fingerprint` nuevo y se conservan `fileUrl` y `revision`. En otro caso (sin `fileUrl`, `ok: false` o `fingerprint` nulo) → `resolveResourceRevision(cmid)` y se guardan `fileUrl = url`, `revision` y `fingerprint`.
  - `diffSnapshots(base, current)`:
    - `added` incluye además los ítems con `base.uservisible === false` y `current.uservisible !== false`.
    - `updated` cuando `b.fingerprint && c.fingerprint ? b.fingerprint !== c.fingerprint : (b.revision != null && c.revision != null && b.revision !== c.revision)`.
  - `applyChanges(config)` llama con `{ revisions: config.features.enableChangeRevisions === true }`.
  - Con `location.hash === '#mup-novedades'` en una asignatura, el panel se abre solo, una vez por carga.
  - Sin resubidos, el panel muestra `p[data-mup="changes-hint"]` con el texto: Los PDF que se vuelven a subir con el mismo nombre no salen aquí. Para verlos, activa «Detectar PDF resubidos» en las opciones.
  - `DEFAULT_CONFIG.features.enableChangeDetector = true`, y `migrateConfig` con versión menor que 2 pone `features.enableChangeDetector = true` (después de copiar el valor anterior a `enableChangeRevisions`).

- [ ] **Step 1: tests que fallan**
  - `tests/changes-snapshot.spec.js`:
    - `sin revisions: 0 HEAD y detecta añadido, renombrado y eliminado`.
    - `restringido que pasa a disponible cuenta como añadido`: línea base con `uservisible: false`, actual `true` → `added.length === 1`.
    - `con revisions: la primera vez un HEAD a view.php por recurso; a los 11 min, 0 a view.php y uno a pluginfile por recurso`.
    - `fingerprint distinto → 1 updated; igual → 0`.
    - `probeFile 404 → un HEAD a view.php solo para ese recurso`.
    - `fingerprint null en todas las respuestas → compara revisiones y no da falsos updated`.
    - `throttles separados`: una sin huella a los 2 min de una completa no hace HEAD; una completa 5 min después de una sin huella (y 11 min después de la última completa) sí.
    - `htmlFallback false con get_state en 500 → rechaza, 0 peticiones a course/view.php y storage igual`.
  - `tests/changes-ui.spec.js` (extensión y userscript):
    - `sin configuración guardada: pestaña y 0 peticiones a mod/resource/view.php`.
    - `configuración 2.0.0 con enableChangeDetector false → pestaña visible`.
    - `sin resubidos se ve data-mup=changes-hint; con resubidos, no`.
    - `#mup-novedades abre el panel al cargar`.
    - Los tests que esperan HEAD pasan a configurar `enableChangeRevisions: true`.
  - `tests/config-migration.spec.js`: tras migrar una 2.0.0 con `enableChangeDetector: false`, `enableChangeDetector === true` y `enableChangeRevisions === false`.
- [ ] **Step 2:** `npx playwright test tests/changes-snapshot.spec.js tests/changes-ui.spec.js tests/config-migration.spec.js` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: make course changes footprint-free by default, with optional re-upload detection via ETag`.

---

### Task 3: Resumen en Área personal (Línea A)

**Files:**
- Create: `src/changes/summary.js`, `tests/changes-summary.spec.js`
- Modify: `src/core/index.js`

**Interfaces:**
- Consumes: `checkCourse(id, now, { revisions: false, htmlFallback: false })`, `countChanges`, `fetchInProgressCourses`, `getSession().wwwroot`, `MoodleSessionError`, `isQuizPage`.
- Produces: `shouldRunChangesSummary(loc)` → `true` solo si `loc.pathname` acaba en `/my/` o en `/my/index.php`; `applyChangesSummary(config)`; en `src/core/index.js`, `registerFeature({ id: 'changes-summary', apply: applyChangesSummary, shouldRun: shouldRunChangesSummary })`.

Comportamiento: con `enableChangeDetector === true`, `section[data-mup="changes-summary"]` como primer hijo de `#region-main`. Las consultas se hacen una vez por carga; si Moodle quita la tarjeta, se vuelve a poner sin repetirlas. Título `h2.h5` «Novedades en tus asignaturas». Mientras comprueba, «Comprobando…». Después, una lista de las asignaturas con novedades: `a` a `` `${wwwroot}/course/view.php?id=${id}#mup-novedades` `` con el `fullname` y un `span.badge` con el número, de más a menos novedades. Sin ninguna, «Sin novedades en tus asignaturas.». Concurrencia 2. Una asignatura que falla por algo que no es la sesión se omite. `MoodleSessionError` → «Sesión caducada, recarga Moodle». Desactivada → se quita la tarjeta.

- [ ] **Step 1: tests que fallan** (`my.html`, `enrolled_courses.json` y `get_state` por asignatura con `routeMoodle`):
  - `tras la primera carga (línea base), un ítem nuevo en una asignatura → la tarjeta la lista con 1 y enlaza a #mup-novedades`.
  - `0 peticiones a mod/*/view.php, course/view.php y pluginfile.php`.
  - `sin novedades → «Sin novedades en tus asignaturas.»`.
  - `nombre de asignatura con <img src=x onerror=window.__xss=1> → texto y window.__xss undefined`.
  - `mutaciones del DOM y cambio de tema → una sola tarjeta y ninguna consulta repetida`.
  - `sesión caducada → «Sesión caducada, recarga Moodle» y storage igual`.
  - `en course/view.php no hay tarjeta; con enableChangeDetector false tampoco en /my/`.
- [ ] **Step 2:** `npx playwright test tests/changes-summary.spec.js` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: summarize course changes on the dashboard`.

---

### Task 4: Indexado con menos huella, carpetas y asignaturas pasadas (Línea B)

**Files:**
- Create: `src/moodle/folder.js`, `tests/fixtures/moodle/folder-view.html` (sintético: estructura de `mod/folder/renderer.php`, enlaces `pluginfile.php/<ctx>/mod_folder/content/0/…?forcedownload=1`)
- Modify: `src/search/indexer.js`, `src/search/store.js`, `tests/fixtures/moodle/RECON.md`
- Test: `tests/search-indexer.spec.js`, `tests/search-store.spec.js`

**Interfaces:**
- Consumes (Task 1): `fetchCourses`, `fetchCourseItems`, `resolveResourceRevision → fingerprint`, `probeFile`.
- Produces:
  - `fetchFolderFiles(cmid: number): Promise<{ path: string, url: string }[]>` en `src/moodle/folder.js`: `GET ${wwwroot}/mod/folder/view.php?id=${cmid}`; login o `TypeError` → `MoodleSessionError`; respuesta no OK → `Error`. Toma los `a[href*="/mod_folder/content/"]` del mismo origen, quita el parámetro `forcedownload` y los duplicados; `path` = ruta decodificada después de `/mod_folder/content/<n>/`.
  - `runIndex({ onProgress, signal, includePast = false })`: con `includePast` añade `fetchCourses('past')`, sin repetir ids.
  - Registro de `files`: gana `fingerprint: string | null`. Archivos de carpeta: `` cmid = `${folderCmid}/${path}` `` (texto), `` fileName = `${nombre de la carpeta}/${path}` ``, `url` sin `forcedownload`.
  - `Store.updateFile(cmid, patch: object): Promise<void>`: mezcla `patch` en el registro de `files` sin tocar `pages`; no hace nada si no existe.
  - `Hit.cmid` puede ser texto.
- Reglas por recurso:
  - Registro previo con `url` y `fingerprint` y `status !== 'error'` → `probeFile(url)`. `ok` con el mismo `fingerprint` → `unchanged`, sin `view.php`. `ok` con otro → descargar `url` y reindexar. `ok: false` o `fingerprint` nulo → como ahora, con `resolveResourceRevision`.
  - Por `resolveResourceRevision`, misma `revision` y registro sin `fingerprint` → `updateFile(cmid, { fingerprint })` y `unchanged`.
- Reglas por carpeta: `fetchFolderFiles` en la fase 1. Por cada PDF (extensión `.pdf`), `probeFile(url)` para tamaño y `fingerprint`: mismo `fingerprint` → `unchanged`; más de 25 MB → `skipped`; si no, descargar y extraer. Las claves de carpeta entran en el conjunto de la asignatura que decide `removed`.

- [ ] **Step 1: tests que fallan**
  - `tests/search-indexer.spec.js`:
    - `segunda ejecución con fingerprints: 0 HEAD a view.php, 0 GET de PDF y unchanged 1`.
    - `fingerprint cambiado: 0 HEAD a view.php, 1 GET e indexed 1`.
    - `probeFile 404: vuelve a view.php para ese recurso`.
    - `registro de la 2.0.0 sin fingerprint y misma revisión: 0 GET y el fingerprint queda guardado`.
    - `sin Etag ni Last-Modified: sigue con la revisión y no reindexa`.
    - `carpeta con subcarpeta, espacios y tildes, ?forcedownload=1 y un .docx: 2 PDF indexados, fileName «<carpeta>/Prácticas/P1.pdf», url sin forcedownload y la búsqueda encuentra su texto`.
    - `carpeta: un PDF que desaparece de la página → removed 1`.
    - `carpeta: la página redirige al login → sessionExpired y nada borrado`.
    - `includePast true indexa un recurso de una asignatura pasada; false no envía classification 'past'`.
  - `tests/search-store.spec.js`:
    - `updateFile cambia el registro y no las páginas (la búsqueda da lo mismo)`.
    - `putFile, search y deleteFile con cmid "77/Tema 1.pdf" no tocan las páginas del recurso 77`.
- [ ] **Step 2:** `npx playwright test tests/search-indexer.spec.js tests/search-store.spec.js` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: index PDFs inside folders and past courses, and detect changed files via ETag`.

---

### Task 5: Asignaturas y actividades en el buscador, resaltado y atajo (Línea C)

**Files:**
- Create: `src/search/navindex.js`, `tests/search-nav.spec.js`
- Modify: `src/search/ui.js`
- Test: `tests/search-ui.spec.js`

**Interfaces:**
- Consumes (Task 1): `fetchCourses('inprogress')`, `fetchCourseItems(id, { htmlFallback: false })`, `CourseItem.uservisible`, `getSession().wwwroot`, `storage` de `#platform`. De Task 4: `runIndex({ includePast })` (mientras no esté, la opción se ignora sin error).
- Produces (`src/search/navindex.js`; no importa `pdftext.js` ni `store.js`, para que pdf.js siga cargando solo con el buscador de PDF):
  - `NavEntry = { kind: 'course' | 'item', name: string, courseName: string, modname: string | null, url: string }`.
  - `loadNavIndex({ now = Date.now() } = {}): Promise<{ builtAt: number, entries: NavEntry[] }>`: clave `mup:nav:index`; se reconstruye si falta o tiene más de 6 h. Asignaturas en curso (url `` `${wwwroot}/course/view.php?id=${id}` ``) y sus ítems con `url`, `uservisible !== false` y `modname !== 'label'`. Concurrencia 2. Una asignatura que falla por algo que no es la sesión se omite; `MoodleSessionError` se propaga sin guardar nada.
  - `searchNav(index, query, limit = 8): NavEntry[]`, pura, con plegado propio (NFD, sin marcas, minúsculas). Todas las palabras de la consulta tienen que estar en el nombre. Orden: el nombre empieza por la consulta → 0; alguna palabra del nombre empieza por la primera palabra de la consulta → 1; el resto → 2. A igualdad, asignaturas antes que actividades y después el nombre más corto.
- Comportamiento de `src/search/ui.js`:
  - La caja existe si `enableNavSearch !== false || enableSearch === true`; si no, se quita con su estilo.
  - Con buscador de PDF: placeholder y `aria-label` «Buscar en apuntes…». Sin él: placeholder «Buscar asignaturas…» y `aria-label` «Buscar asignaturas y actividades».
  - Resultados: grupo «Asignaturas y actividades» (con `enableNavSearch`) y luego «En los PDF» (con `enableSearch`), cada uno con una cabecera `div.mup-group[role=presentation]`. Los de navegación abren en la misma pestaña; `.mup-file` = nombre, `.mup-meta` = «Asignatura» o el nombre de la asignatura. Las flechas recorren los dos grupos.
  - El pie del indexado solo sale con `enableSearch`.
  - El índice de navegación se carga al enfocar la caja; antes, ninguna petición.
  - Ids de opción por posición: `mup-search-opt-${i}`.
  - Enlace de PDF: `` `${url}#page=${page}` `` y, si hay `snippet.match`, `` `&search=${encodeURIComponent(snippet.match)}&phrase=true` ``.
  - `startIndex` llama a `runIndex({ onProgress, includePast: config.features.enableSearchPast === true })`.
  - Atajo: un solo listener `keydown` en `document`. `/` sin Ctrl, Meta ni Alt, con el foco fuera de `input`, `textarea`, `select` y `[contenteditable]` → `preventDefault()` y foco en la caja. El input lleva `aria-keyshortcuts="/"`.

- [ ] **Step 1: tests que fallan**
  - `tests/search-nav.spec.js` (los de peticiones, en `courses.html` servido en `/add/my/courses.php`: ahí no corren ni Novedades ni la tarjeta del resumen, que también llaman a `service.php`):
    - `searchNav`: «calculo» encuentra «Cálculo II» (asignatura) antes que «Apuntes de cálculo» (actividad); «tema 3 laplace» exige las tres palabras; como mucho 8.
    - `sin configuración guardada: caja con placeholder «Buscar asignaturas…», sin pie y 0 peticiones hasta enfocar` (extensión y userscript).
    - `escribir el nombre de una asignatura del fixture → enlace a course/view.php?id=…; el de un recurso → su url`.
    - `solo peticiones POST a service.php (get_state y enrolled_courses); 0 a view.php, course/view.php y pluginfile.php`.
    - `segunda vez en menos de 6 h → 0 peticiones nuevas`.
    - `sesión caducada al construir → «Sesión caducada, recarga Moodle» y nada guardado`.
    - `nombre de actividad con <img src=x onerror=window.__xss=1> → texto y window.__xss undefined`.
    - `/ fuera de un campo enfoca la caja; / en un textarea de la página se escribe y el foco no se mueve`.
    - `en un cuestionario no hay caja; con enableNavSearch y enableSearch a false, tampoco`.
  - `tests/search-ui.spec.js`:
    - `con los dos buscadores: dos grupos, navegación primero, y las flechas pasan de uno a otro`.
    - `«transformacion» → el href acaba en #page=1&search=transformaci%C3%B3n&phrase=true`.
    - `con un archivo de cmid "77/Tema 1.pdf" en el store, los ids de opción son únicos y sin espacios`.
    - Los existentes se ajustan al placeholder nuevo y a los ids por posición.
- [ ] **Step 2:** `npx playwright test tests/search-nav.spec.js tests/search-ui.spec.js` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS (arreglar los specs que rompa la caja activada por defecto, p. ej. los que cuentan `<style>`).
- [ ] **Step 5:** Commit `feat: search courses and activities, highlight the match in the PDF and focus search with /`.

---

### Task 6: Integración, huella, documentación y versión (controlador)

**Files:**
- Create: `tests/footprint.spec.js`
- Modify: `README.md`, `fextension/manifest.json` (`version` → `2.1.0`), `MOOdle-Unizar-Personalizado.user.js` (regenerado)

- [ ] **Step 1:** Merge de las ramas de A, B y C en `feat/sin-huella`, resolver conflictos (los probables: specs existentes que A y C ajustaron a la vez) y `npm run build`.
- [ ] **Step 2: test** `tests/footprint.spec.js` (extensión y userscript, sin configuración guardada): abrir `course/view.php` y `/my/`, enfocar la caja y escribir. Las únicas peticiones a `moodle.unizar.es` aparte de las navegaciones del test son POST a `service.php` con `info` en {`core_courseformat_get_state`, `core_course_get_enrolled_courses_by_timeline_classification`}: 0 a `mod/*/view.php`, a `course/view.php` y a `pluginfile.php`. Otro: con `enableSearch` y `enableSearchPast`, «Indexar mis asignaturas» pide `classification: 'past'`.
- [ ] **Step 3:** `npx playwright test tests/footprint.spec.js` → PASS (si falla, corregir en la línea que corresponda).
- [ ] **Step 4:** README: Novedades (sin rastro, activada, resubidos opcional, resumen en Área personal); buscador (asignaturas y actividades sin rastro; PDF con carpetas, pasadas, resaltado y `/`); «Aviso» (qué opciones dejan rastro y cuánto: visita y completado la primera vez por archivo, la página de cada carpeta en cada actualización, último acceso a la asignatura); «Privacidad»; menú del userscript; «Solución de problemas» (fuera la fila de los PDF en carpetas). `version` 2.1.0.
- [ ] **Step 5:** `npm test` → PASS; `npm run build && git diff --exit-code MOOdle-Unizar-Personalizado.user.js` → sin diferencias.
- [ ] **Step 6:** Revisión de la rama entera con un subagente nuevo; corregir lo que encuentre y volver a pasar `npm test`.
- [ ] **Step 7:** Commit `chore: release 2.1.0 with footprint-free changes and wider search`.
