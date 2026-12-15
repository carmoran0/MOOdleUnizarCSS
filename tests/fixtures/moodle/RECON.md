# Recon Moodle Unizar (2026-12-08)

Capturado con la sesión de un alumno en `https://moodle.unizar.es/add`. Saneado: nombres → `Alumno Prueba`/`Prueba`/`Persona N`, correos → `alumno@example.com`, `sesskey` → `FIXTURESESSKEY`, id de usuario → `1`, contexto de usuario → `2`, asignaturas → `Asignatura N` / `ASIG_N` con ids `900001…900010`. Se han quitado todos los `<script>` salvo un `M.cfg` mínimo, modales, pie, cajones, bloques, resúmenes y descripciones.

## Plataforma

- Moodle **4.5** (los enlaces de error apuntan a `docs.moodle.org/405`), tema **boost_union**.
- `M.cfg.wwwroot` = `https://moodle.unizar.es/add`; el `sesskey` está en `M.cfg` dentro de un `<script>` en línea (`"sesskey":"…"`).
- Id de la asignatura en `body` con la clase `course-<id>` (en `my.html` es `course-1`, la portada).

## Fixtures

| Archivo | Ruta real | Notas |
|---|---|---|
| `my.html` | `/add/my/` | región principal vaciada |
| `courses.html` | `/add/my/courses.php` | listado vaciado (lo pinta JS) |
| `course-view.html` | `/add/course/view.php?id=900006` | solo **4** `li.activity` en el HTML servido (el resto se carga por JS) |
| `course-participants.html` | `/add/user/index.php?id=900006` | tabla de participantes quitada; barra secundaria intacta |
| `quiz.html` | servir en `/add/mod/quiz/view.php?id=…` | **sintético**: copia de participantes con `body#page-mod-quiz-view.path-mod-quiz` (no había cuestionarios en las asignaturas en curso) |
| `folder-view.html` | servir en `/add/mod/folder/view.php?id=…` | **sintético**: el árbol de `mod/folder/renderer.php` (`div.foldertree > .filemanager > ul > li`, archivos en `a[href]` con `span.fp-filename`) de «Carpeta de prueba» (cmid `990001`, contexto `17357001`): subcarpeta «Prácticas» con `P1.pdf`, `Tema 1.pdf` y un `.docx`, enlaces `…/pluginfile.php/17357001/mod_folder/content/0/<ruta>?forcedownload=1`; en la descripción, un enlace repetido sin `forcedownload` y otro de otro origen |
| `ajax/get_state.json` | `core_courseformat_get_state {courseid:900006}` | respuesta completa de `service.php` |
| `ajax/enrolled_courses.json` | `core_course_get_enrolled_courses_by_timeline_classification` | 10 asignaturas, `summary`/`courseimage` vaciados |
| `ajax/ajax-login-error.json` | `service.php` con `sesskey` falso | `errorcode: "invalidsesskey"` |
| `theme/all.css` | `/add/theme/styles.php/boost_union/<rev>/all` | CSS público del tema (sin sesión), servir en `/add/theme/styles.php/boost_union/1/all` |

## API

- `core_courseformat_get_state` **funciona** por AJAX. `data` es un **string JSON** con `{course, section[], cm[]}`.
  - `cm[]`: `id` (**string**), `name`, `module` (tipo real: `resource`, `forum`, `assign`, `url`, `choice`…), `modname` (**nombre traducido**, p. ej. «Foro» — no usar como tipo), `url`, `sectionid`, `sectionnumber`, `visible`, `uservisible`.
  - `section[]`: `id`, `number`, `title`, `cmlist`.
  - ⇒ `CourseItem.modname` debe salir de `cm.module`; `cmid` = `Number(cm.id)`.
  - Asignatura del fixture: 32 cm, 25 `resource`.
- El fallback HTML (`li.activity[data-id]`) **no es completo** en Moodle 4.5: el HTML servido solo trae 4 actividades. Desde la 2.1.1 no se usa: además, `course/view.php` registra una visita a la asignatura.
- `HEAD /add/mod/resource/view.php?id=<cmid>&redirect=1` → 200, `response.url` = `…/pluginfile.php/<ctx>/mod_resource/content/<revisión>/<archivo>`, con `content-length` y `content-type: application/pdf`. Confirmado.
- `core_course_get_updates_since {courseid, since, filter: ['fileareas', 'gradeitems']}` **funciona** para un alumno (comprobado el 2026-12-15 en 10 asignaturas en curso; la respuesta trae cabecera `Date`). `data` es un objeto (no string): `{instances: [{contextlevel: 'module', id: <cmid número>, updates: [{name, itemids?, timeupdated?}]}], warnings: [{warningcode: 'missingcallback'…}]}`. Nombres vistos: `contentfiles` (resource, folder), `discussions` (forum, aunque no esté en el filtro), `gradeitems`, `grades` y `submissions` (assign: `grades` = registro de calificación tuyo modificado, `submissions` = tu entrega), `introfiles`, `introattachmentfiles`, `answers` (choice). Solo incluye actividades visibles para el usuario. No registra visitas.
- Error de sesión: `[{error:true, exception:{errorcode:"invalidsesskey", …}}]`.

## Selectores

- Barra superior: `nav.navbar.fixed-top.navbar-dark.bg-primary`. Es el elemento que pinta el fondo (`.bg-primary`).
- Navegación principal: `.primary-navigation ul[role=menubar]` (`ul.more-nav.navbar-nav`), con ítems `li > a.nav-link[role=menuitem]` (Página Principal → `/add/?redirect=0`, Área personal → `/add/my/`, Mis cursos → `/add/my/courses.php`).
- Barra secundaria del curso: `.secondary-navigation ul.nav-tabs[role=menubar]`.
- «Más»: `li.dropdownmoremenu[data-region=morebutton]` (con `d-none` en el HTML; lo muestra el JS de moremenu) y su lista `ul[data-region=moredropdown]`.
- Menú de usuario: `#usernavigation`, `#user-menu-toggle`.

## Contraste (para Task 3)

- El tema define `.primary-navigation .navigation .nav-link{color:#1d2125}` (texto casi negro) sobre la barra `bg-primary` azul `#213C70`. Si la regla de la extensión no gana o elige `#111`, el texto queda oscuro sobre el azul (la captura del usuario).
- El tema también define en `bg-primary` los colores del menú desplegable y de `#searchform-navbar` (`#213C70`).
