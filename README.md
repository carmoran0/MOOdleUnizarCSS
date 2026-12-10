# Moodle Unizar 2: mejoras para el Moodle

![GitHub release (latest by date)](https://img.shields.io/github/v/release/carmoran0/MOOdleUnizarCSS)
![GitHub last commit](https://img.shields.io/github/last-commit/carmoran0/MOOdleUnizarCSS)
![GitHub issues](https://img.shields.io/github/issues/carmoran0/MOOdleUnizarCSS)
[![listed on awesome-aragon](https://img.shields.io/badge/listed%20on-awesome--aragon-FFD700?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNCAxNCI+PGcgZmlsbD0iI0ZGRDcwMCI+PHJlY3QgeD0iMiIgeT0iMCIgd2lkdGg9IjEwIiBoZWlnaHQ9IjIiLz48cmVjdCB4PSIyIiB5PSI0IiB3aWR0aD0iMTAiIGhlaWdodD0iMiIvPjxyZWN0IHg9IjIiIHk9IjgiIHdpZHRoPSIxMCIgaGVpZ2h0PSIyIi8+PHJlY3QgeD0iMiIgeT0iMTIiIHdpZHRoPSIxMCIgaGVpZ2h0PSIyIi8+PHJlY3QgeD0iMCIgeT0iMCIgd2lkdGg9IjIiIGhlaWdodD0iMTQiLz48L2c+PC9zdmc+&labelColor=D40000)](https://github.com/GeiserX/awesome-aragon#readme)

Extensión para Firefox y Chrome, y userscript para Tampermonkey, que añade funciones y temas al Moodle de la Universidad de Zaragoza (ADD Unizar, `moodle.unizar.es`).

Solo funciona en el Moodle de Unizar. Para usarla en otro Moodle hay que cambiar las URL `https://moodle.unizar.es/*` de `fextension/manifest.json` y el `@match` de `build.mjs`, y aun así puede que algo no funcione.

![](/assets/preview.png)

---

## Qué hace

### Novedades por asignatura

Añade una pestaña «Novedades» a la barra de navegación de cada asignatura. Muestra lo que es nuevo, lo renombrado y lo eliminado desde la última vez que pulsaste «Marcar como visto», y lo que estaba restringido y ya se puede abrir. La primera visita a una asignatura sirve de punto de partida.

En el Área personal, la tarjeta «Novedades en tus asignaturas» dice qué asignaturas en curso tienen novedades y cuántas. Cada una lleva a su asignatura con el panel abierto.

- Viene activada y no deja rastro: solo pide a Moodle la lista de actividades, una llamada que Moodle no registra ni como visita ni como último acceso.
- Comprueba cada asignatura como mucho una vez cada 10 minutos.
- Guarda una instantánea por asignatura en el almacenamiento de la extensión o de Tampermonkey.
- No se ejecuta en las páginas de cuestionarios.

Con «Detectar PDF resubidos» avisa también de los PDF que se vuelven a subir. Esta opción viene desactivada: lee el [aviso](#aviso).

### Buscador

Añade una caja de búsqueda a la barra superior. Pulsa `/` fuera de un campo de texto para ir a ella.

Sin configurar nada, encuentra tus asignaturas en curso y sus actividades por el nombre. Tampoco deja rastro: usa las mismas llamadas que Novedades.

Con «Buscador en apuntes» busca además dentro del texto de los PDF. Cada resultado muestra el archivo, la asignatura, la página y un fragmento, y abre el PDF en esa página. En el visor de PDF de Firefox, la palabra buscada sale resaltada.

- La primera vez hay que pulsar «Indexar mis asignaturas». El texto se guarda en el IndexedDB de tu navegador.
- Después solo indexa lo nuevo o lo que ha cambiado, como mucho una vez al día. También hay un botón «Actualizar».
- Indexa los archivos de tipo Recurso y los PDF de las carpetas, subcarpetas incluidas. Se salta los PDF de más de 25 MB y los escaneados (sin texto).
- Con «Incluir asignaturas pasadas en el buscador de apuntes» indexa también las asignaturas que ya terminaron.
- No se ejecuta en las páginas de cuestionarios.
- El buscador en apuntes viene desactivado. Lee el [aviso](#aviso).

### Temas y modo oscuro

Hay 17 temas predeterminados. Entre ellos están «Family guy claro (default)», «Family guy oscuro» (el modo oscuro), «Moodle Base», que deja el aspecto original de Moodle, y «frutiger aero», con cristal esmerilado, botones de gel, burbujas y cielo azul al estilo de Windows Vista/7, y sus dos versiones oscuras: «dark aero», con cristal ahumado, gel negro y auroras, y «evil aero», con lava, fuego, rayos y burbujas rojas. Con «Personalizado» eliges tú cada imagen, el color de la barra y la fuente.

La opción «Turbo swag eXXXtreme XL» aplica un tema aleatorio cada vez que recargas la página.

### Barra superior legible

El color del texto de la barra superior se elige solo según el color de fondo, para que se lea bien con cualquier tema o color. Si la barra lleva una imagen de fondo, cada enlace recibe un fondo oscuro propio y el texto va en blanco.

### oneko

Un gato que sigue al cursor. Se activa con «Habilitar gato (oneko)» y su velocidad se ajusta con «Velocidad de oneko» (de 2 a 40, por defecto 10).

### Otras opciones

En la página de opciones:

- Imágenes: fondo, fondo de la barra de navegación, fondo del calendario, imagen de las tarjetas, imagen de los iconos PDF, logo y foto de perfil.
- Color de fondo de la navbar.
- Fuente personalizada.
- En «Configuración avanzada»:
  - Textos a ocultar y URLs a ocultar en la barra de navegación.
  - Imágenes de fondo en las clases.
  - Reemplazo de imágenes (logo y fotos de perfil).
  - Ocultación de elementos de la navbar.
  - Intro en la página principal.
- Exportar, importar y restaurar la configuración.

---

## Aviso

«Detectar PDF resubidos» y «Buscador en apuntes» vienen desactivadas. Al activarlas se muestra este aviso:

> Aviso: para funcionar, esta opción abre cada archivo de tus asignaturas en Moodle. Moodle lo registra como una visita tuya (el profesorado puede verlo) y puede marcar como completadas las actividades que se completan al verlas.

En concreto:

- Cada recurso se abre una vez, la primera vez que la opción lo ve. Cada opción guarda lo suyo: con las dos activadas, se abre una vez por cada una. Después, para saber si ha cambiado, solo pide las cabeceras del archivo, y eso no cuenta como visita ni marca nada como completado. Si el archivo cambia de nombre, el recurso se vuelve a abrir. Si el recurso no lleva a ningún archivo, no se vuelve a abrir.
- El buscador en apuntes abre la página de cada carpeta en cada actualización (como mucho una vez al día) para ver qué PDF tiene.
- Pedir un archivo actualiza tu último acceso a esa asignatura.

Esto pasa porque el Moodle de Unizar no ofrece otra forma de saber qué archivo hay detrás de un recurso ni si ha cambiado.

Novedades sin «Detectar PDF resubidos» y el buscador de asignaturas y actividades no hacen nada de esto: solo usan llamadas de la API de Moodle que Moodle no registra.

---

## Privacidad

- Todo se queda en tu navegador. La configuración se guarda en el almacenamiento de la extensión (`storage.sync`, que tu navegador puede sincronizar con tu cuenta si tienes la sincronización activada) o de Tampermonkey. Las instantáneas de Novedades y la lista de asignaturas y actividades del buscador van en `storage.local`, y el texto de los PDF en IndexedDB.
- Novedades y el buscador solo hacen peticiones a `moodle.unizar.es`, con tu propia sesión.
- No hay servidor propio ni seguimiento de ningún tipo.
- Las imágenes de los temas se cargan desde las URL configuradas en cada tema, y la página de opciones carga la fuente Inter de Google Fonts.

---

## Instalación

### Firefox

1. Ve a [Releases](https://github.com/carmoran0/MOOdleUnizarCSS/releases).
   <img src="https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/assets/comof1.png" alt="releases" style="width:33%;height:auto;" />

2. Descarga el archivo `.xpi`. Está firmado por Mozilla.
   <img src="https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/assets/comof2.png" alt="instalacion" style="width:33%;height:auto;" />

3. Acepta la instalación. Las actualizaciones llegan solas.
   <img src="https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/assets/comof3.png" alt="finalizar" style="width:50%;height:auto;" />

### Chrome y Edge

No está en la Chrome Web Store.

1. En [Releases](https://github.com/carmoran0/MOOdleUnizarCSS/releases), descarga `moodle-unizar-chrome-<versión>.zip` y descomprímelo en una carpeta que no vayas a borrar.
2. Abre `chrome://extensions` (en Edge, `edge://extensions`) y activa el modo desarrollador.
3. Pulsa «Cargar descomprimida» (o la opción equivalente en Edge) y elige esa carpeta.

Esta versión no se actualiza sola. Para actualizar, descarga el zip nuevo, sustituye el contenido de la carpeta y pulsa el botón de recargar de la extensión.

### Tampermonkey

1. Instala Tampermonkey:
   - [Chrome/Edge](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)
   - [Firefox](https://addons.mozilla.org/es-ES/firefox/addon/tampermonkey/)
   - [Safari](https://apps.apple.com/us/app/tampermonkey/id1482490089)
   - [Opera](https://addons.opera.com/es/extensions/details/tampermonkey-beta/)
2. Instala el userscript: [MOOdle-Unizar-Personalizado.user.js](https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/MOOdle-Unizar-Personalizado.user.js)
3. Recarga Moodle.

En Tampermonkey el script sigue llamándose «MOOdle Unizar Personalizado», para que las instalaciones existentes se sigan actualizando.

---

## Uso

### Extensión

1. Pulsa el icono de la extensión en la barra del navegador.
2. Elige un tema y cambia las opciones que quieras.
3. Pulsa «Guardar configuración». Algunos cambios necesitan recargar la página de Moodle.

Los botones de iconos junto a «Guardar configuración» sirven para exportar, importar y restaurar la configuración.

### Userscript

Desde el icono de Tampermonkey, en «MOOdle Unizar Personalizado»:

- Seleccionar Tema
- Activar/Desactivar Tema Aleatorio
- Restaurar Configuración
- Activar/Desactivar Oneko
- Velocidad de oneko
- Activar/Desactivar Novedades por asignatura
- Activar/Desactivar Detectar PDF resubidos
- Activar/Desactivar Buscador de asignaturas y actividades
- Activar/Desactivar Buscador en apuntes
- Activar/Desactivar Asignaturas pasadas en el buscador

Al activar «Detectar PDF resubidos» o el buscador en apuntes se pide confirmación con el [aviso](#aviso).

---

## Desarrollo

```bash
npm install
npx playwright install chromium   # la primera vez
npm run build
npm test
```

Los tests usan Playwright.

### Estructura

```
src/
├── defaults.js     # configuración por defecto y texto del aviso
├── themes.js       # temas predeterminados
├── skins.js        # CSS extra de algunos temas (p. ej. frutiger-aero, dark-aero, evil-aero)
├── platform/       # extension.js (chrome.*) y userscript.js (GM_*)
├── core/           # estilos, imágenes, ocultar enlaces, contraste de la barra, oneko
├── moodle/         # sesión, llamadas a la API de Moodle y páginas de carpeta
├── changes/        # Novedades por asignatura y resumen del Área personal
├── search/         # buscador: asignaturas y actividades, indexado de PDF, extracción de texto e IndexedDB
└── entries/        # content, background, options, userscript
fextension/         # estáticos de la extensión: manifest.json, options.html/css, oneko, assets/
tests/              # tests Playwright
build.mjs           # build con esbuild
```

### Build

Todo el código está en `src/` y se empaqueta con esbuild para la extensión y para el userscript. `npm run build` genera:

- `dist/extension/`: Firefox. Es lo que se firma.
- `dist/chrome/`: Chrome y Edge.
- `MOOdle-Unizar-Personalizado.user.js`: el userscript, en la raíz.

Los dos manifests se derivan en `build.mjs` de `fextension/manifest.json`, que es la base común. Firefox usa `background.scripts` y `data_collection_permissions`. Chrome usa `background.service_worker` y no lleva `page_action` ni `browser_specific_settings`.

Commitea también el userscript generado. Tampermonkey lo descarga del repo y el CI falla si no está al día. No lo edites a mano.

Para probar la extensión en el navegador:

- Firefox: `about:debugging` → Este Firefox → Cargar complemento temporal → `dist/extension/manifest.json`.
- Chrome/Edge: `chrome://extensions` → modo desarrollador → Cargar descomprimida → carpeta `dist/chrome`.

### Añadir un tema

Añade una entrada a `PREDEFINED_THEMES` en `src/themes.js` y pon sus imágenes en `fextension/assets/<tema>/`:

```javascript
'mi-tema': {
    name: 'Mi tema',
    images: {
        background: asset('mi-tema/fondo.png'),
        navbarBg: asset('mi-tema/navbar.png'),
        calendarBg: asset('mi-tema/calendario.png'),
        tarjeta: asset('mi-tema/tarjeta.png'),
        iconoPDF: asset('mi-tema/pdf.png'),
        logo: asset('mooodle.png'),
        userProfile: 'https://...',
        screamer1: ''
    },
    fontFamily: 'Arial',          // '' = la de Moodle
    navbarColor: '#FF5733',
    features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
    }
}
```

`asset('ruta')` se resuelve a `fextension/assets/ruta` en la extensión y a jsDelivr en el userscript. Los temas solo traen los interruptores visuales: no tocan Novedades ni el buscador. Si el tema necesita CSS propio (como `frutiger-aero`), añádelo en `src/skins.js` con la misma clave. Después ejecuta `npm run build`.

### Fixtures

Los tests usan páginas y respuestas reales de Moodle guardadas en `tests/fixtures/moodle`. Están anonimizadas: sin nombres, correos ni `sesskey` reales (ver `tests/fixtures/moodle/RECON.md`). `tests/fixtures-privacy.spec.js` comprueba que no haya correos `@unizar.es` ni `sesskey` reales. Cualquier fixture nueva tiene que estar anonimizada igual.

### Publicar una versión

Sube `version` en `fextension/manifest.json` antes de ejecutar el workflow de release (`.github/workflows/deploy.yml`). El workflow firma `dist/extension` en AMO, sube el `.xpi` y el zip de Chrome a Releases y actualiza `updates.json`.

El `@version` del userscript se genera como `2027.<versión del manifest>`. El prefijo hace que supere a la versión `2026-12-08` ya publicada. No debe bajar nunca.

### Contribuir

Los fallos y las ideas van en [GitHub Issues](https://github.com/carmoran0/MOOdleUnizarCSS/issues). Los pull requests son bienvenidos.

---

## Solución de problemas

| Problema | Solución |
|----------|----------|
| Un cambio de opciones no se ve | Recarga la página de Moodle. |
| Al guardar sale «Recarga Moodle para ver los cambios» | Alguna pestaña de Moodle no recibió la configuración nueva. Recárgala. |
| La pestaña Novedades o la caja de búsqueda no aparecen | Actívalas en las opciones o en el menú de Tampermonkey. La caja no se muestra en pantallas de menos de 768 px de ancho. |
| Novedades no avisa de un PDF que se ha vuelto a subir | Activa «Detectar PDF resubidos» (lee el [aviso](#aviso)). |
| Novedades o el buscador dicen «Sesión caducada, recarga Moodle» | Recarga Moodle y vuelve a iniciar sesión si te lo pide. |
| Un PDF no sale en el buscador | Puede que sea escaneado o que pese más de 25 MB. Si es de una asignatura que ya terminó, activa «Incluir asignaturas pasadas en el buscador de apuntes». |
| El userscript no hace nada | Comprueba que Tampermonkey y el script están activados y recarga con Ctrl+F5. |
| Tras editar `src/` no cambia nada | Ejecuta `npm run build` y recarga la extensión. |

---

## Licencia

Mozilla Public License 2.0 (ver [LICENSE](LICENSE)).

Algunos recursos visuales (logos, iconos) pueden ser de terceros. Consulta [NOTICE](NOTICE) y [assets/THIRD-PARTY-NOTICE.txt](assets/THIRD-PARTY-NOTICE.txt).
