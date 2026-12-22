<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner/banner-oscuro.png">
  <img src="assets/banner/banner-claro.png" alt="Moodle Unizar 2: mejoras para el Moodle" width="100%">
</picture>

# Moodle Unizar 2: mejoras para el Moodle

![GitHub release (latest by date)](https://img.shields.io/github/v/release/carmoran0/MOOdleUnizarCSS)
![GitHub last commit](https://img.shields.io/github/last-commit/carmoran0/MOOdleUnizarCSS)
![GitHub issues](https://img.shields.io/github/issues/carmoran0/MOOdleUnizarCSS)
[![listed on awesome-aragon](https://img.shields.io/badge/listed%20on-awesome--aragon-FFD700?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNCAxNCI+PGcgZmlsbD0iI0ZGRDcwMCI+PHJlY3QgeD0iMiIgeT0iMCIgd2lkdGg9IjEwIiBoZWlnaHQ9IjIiLz48cmVjdCB4PSIyIiB5PSI0IiB3aWR0aD0iMTAiIGhlaWdodD0iMiIvPjxyZWN0IHg9IjIiIHk9IjgiIHdpZHRoPSIxMCIgaGVpZ2h0PSIyIi8+PHJlY3QgeD0iMiIgeT0iMTIiIHdpZHRoPSIxMCIgaGVpZ2h0PSIyIi8+PHJlY3QgeD0iMCIgeT0iMCIgd2lkdGg9IjIiIGhlaWdodD0iMTQiLz48L2c+PC9zdmc+&labelColor=D40000)](https://github.com/GeiserX/awesome-aragon#readme)

Extensión para Firefox y Chrome, y userscript para Tampermonkey, que añade temas, modo oscuro, novedades por asignatura y un buscador al Moodle de la Universidad de Zaragoza (ADD Unizar, `moodle.unizar.es`). Solo funciona en ese Moodle.

![Moodle con el tema por defecto y el panel de opciones abierto](assets/preview.png)

---

## Instalación

| Navegador | Qué instalas | Se actualiza sola |
|-----------|--------------|-------------------|
| [Firefox](#firefox) | Extensión firmada por Mozilla (`.xpi`) | Sí |
| [Chrome, Edge y otros Chromium](#chrome-edge-y-otros-chromium) | Extensión sin empaquetar (`.zip`) | No |
| [Cualquiera con Tampermonkey](#tampermonkey) | Userscript | Sí |

### Firefox

1. En la [última versión](https://github.com/carmoran0/MOOdleUnizarCSS/releases/latest), pulsa el archivo `.xpi`.

   <img src="assets/instalacion/firefox-1-release.png" alt="Página de la última versión con el archivo .xpi en la lista de Assets" width="640">

2. Firefox pregunta si permites que github.com instale un complemento. Pulsa «Seguir con la instalación».

   <img src="assets/instalacion/firefox-2-permitir.png" alt="Aviso de Firefox: ¿Permitir que github.com instale un complemento?" width="360">

3. Pulsa «Añadir». La extensión solo pide acceso a `moodle.unizar.es` y no recopila datos.

   <img src="assets/instalacion/firefox-3-anadir.png" alt="Aviso de Firefox: Añadir Moodle Unizar 2, con los permisos que pide" width="380">

Las versiones nuevas se instalan solas.

### Chrome, Edge y otros Chromium

No está en la Chrome Web Store, así que se carga a mano y no se actualiza sola.

1. En la [última versión](https://github.com/carmoran0/MOOdleUnizarCSS/releases/latest), descarga `moodle-unizar-chrome-<versión>.zip` y descomprímelo en una carpeta que no vayas a borrar.
2. Abre `chrome://extensions` (en Edge, `edge://extensions`) y activa el modo de desarrollador.
3. Pulsa «Cargar descomprimida» (en Edge, la opción equivalente) y elige la carpeta que contiene `manifest.json`.

Para actualizar, sustituye el contenido de esa carpeta por el del zip nuevo y pulsa el botón de recargar de la extensión.

### Tampermonkey

1. Instala Tampermonkey: [Chrome](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) · [Edge](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd) · [Firefox](https://addons.mozilla.org/es-ES/firefox/addon/tampermonkey/) · [Safari](https://apps.apple.com/us/app/tampermonkey/id1482490089) · [Opera](https://addons.opera.com/es/extensions/details/tampermonkey-beta/)
2. Abre el [userscript](https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/MOOdle-Unizar-Personalizado.user.js). Tampermonkey muestra su página de instalación: pulsa «Instalar».

   <img src="assets/instalacion/tampermonkey-instalar.png" alt="Página de instalación de Tampermonkey para MOOdle Unizar Personalizado" width="520">

3. Recarga Moodle.

En Tampermonkey el script se llama «MOOdle Unizar Personalizado», su nombre antiguo, para que las instalaciones existentes se sigan actualizando.

---

## Qué hace

### Temas

17 temas. Entre ellos están el modo oscuro («Family guy oscuro»), «Moodle Base», que deja el aspecto original, y tres al estilo de Windows Vista/7: «frutiger aero», «dark aero» y «evil aero». Con «Personalizado» eliges cada imagen, el color de la barra y la fuente. «Turbo swag eXXXtreme XL» pone un tema al azar cada vez que recargas.

El color del texto de la barra superior se ajusta solo para que se lea con cualquier fondo.

### Novedades por asignatura

Una pestaña «Novedades» en cada asignatura muestra, desde la última vez que pulsaste «Marcar como visto»:

- lo nuevo, lo renombrado, lo eliminado y lo que ya no está restringido;
- los archivos que se han vuelto a subir (recursos y carpetas);
- las actividades con nota o entrega nueva. En las tareas, tu propia entrega no cuenta; en otras actividades, como los cuestionarios, Moodle no distingue tu intento de la nota;
- los foros con mensajes nuevos (hilos nuevos o respuestas, también las tuyas), con cuántos hilos.

La primera visita a una asignatura sirve de punto de partida.

En el Área personal, la tarjeta «Novedades en tus asignaturas» dice cuántas novedades tiene cada asignatura en curso y lleva a ella con el panel abierto. Cada asignatura se comprueba como mucho una vez cada 10 minutos.

### Buscador

Una caja en la barra superior (pulsa `/` para ir a ella) que encuentra tus asignaturas en curso y sus actividades por el nombre.

Con «Buscador en apuntes» busca también dentro de los PDF. Cada resultado da el archivo, la asignatura, la página y un fragmento, y abre el PDF en esa página. En el visor de PDF de Firefox, la palabra buscada sale resaltada. Viene desactivado: lee [qué ve Moodle](#qué-ve-moodle).

- La primera vez pulsa «Indexar mis asignaturas». Después solo indexa lo nuevo o lo que ha cambiado, como mucho una vez al día, o cuando pulsas «Actualizar».
- Indexa los archivos de tipo Recurso y los PDF de las carpetas, subcarpetas incluidas. Se salta los PDF de más de 25 MB y los escaneados (sin texto).
- «Incluir asignaturas pasadas en el buscador de apuntes» añade las asignaturas que ya terminaron.

Novedades y el buscador no se ejecutan en las páginas de cuestionarios.

### oneko

Un gato que persigue el cursor. Viene activado; se quita con «Habilitar gato (oneko)» y su velocidad va de 2 a 40 (10 por defecto).

### Agente de IA (MCP)

Solo en la extensión, y desactivado por defecto. Deja que un agente de IA compatible con MCP (Claude Code, por ejemplo) use Moodle con tu cuenta: asignaturas, contenido y archivos, entregas pendientes, tareas, notas, novedades, foros, notificaciones y cuestionarios (solo consultar y revisar intentos terminados, nunca responder). También puede guardar el borrador de una entrega y enviarla a calificar; esto último solo si se lo confirmas en el chat.

1. Clona este repositorio y, dentro de su carpeta, instala el puente: `npm install --prefix mcp`.
2. En las opciones de la extensión, en «Avanzado», activa «Conectar con agentes de IA» y copia el comando. Firefox te pedirá permiso para los datos que recibe el agente.
3. Pégalo en un terminal abierto en esa misma carpeta y reinicia Claude Code. Queda disponible en todos tus proyectos. Si mueves la carpeta, repítelo.

Si el terminal dice que no encuentra `mcp/install.mjs`, está abierto en otra carpeta o el clon es anterior a la 2.4.2 (actualízalo con `git pull`).

El navegador tiene que estar abierto y con la sesión de Moodle iniciada. La mensajería privada no está disponible: Unizar la tiene desactivada.

---

## Configuración

**Extensión.** Pulsa su icono en la barra del navegador, cambia lo que quieras y pulsa «Guardar configuración». Algunos cambios necesitan recargar Moodle. Los botones de debajo exportan, importan y restauran la configuración.

Además del tema puedes cambiar cada imagen (fondo, barra de navegación, calendario, tarjetas, iconos PDF, logo y foto de perfil), el color de la barra y la fuente. En «Configuración avanzada» están los textos y URL que ocultar en la barra y los interruptores de cada función.

**Userscript.** Desde el icono de Tampermonkey, en «MOOdle Unizar Personalizado», puedes elegir el tema, activar el tema aleatorio, restaurar la configuración, activar o desactivar oneko y cambiar su velocidad, y activar o desactivar cada función (Novedades, buscador, buscador en apuntes y asignaturas pasadas).

---

## Privacidad

- Todo se queda en tu navegador. La configuración se guarda en el almacenamiento de la extensión (`storage.sync`, que tu navegador puede sincronizar con tu cuenta) o de Tampermonkey. Las instantáneas de Novedades y la lista del buscador van en `storage.local`, y el texto de los PDF en IndexedDB.
- No hay servidor propio ni seguimiento. Novedades y el buscador solo piden datos a `moodle.unizar.es`, con tu propia sesión.
- Las imágenes de los temas se cargan desde las URL de cada tema, y la página de opciones carga la fuente Inter de Google Fonts.
- Con el agente de IA activado, la extensión pide a Moodle el token de la app móvil (el mismo que usa la app oficial) y lo guarda solo en memoria (`storage.session`). Con él tiene acceso completo a tu cuenta. El token no sale del navegador: el agente se comunica con la extensión a través del puente local `mcp/server.mjs` (WebSocket en `127.0.0.1`), que solo acepta conexiones de extensiones o de otro puente con la misma clave (uno por sesión del agente), y la extensión solo le obedece si el puente conoce la clave de las opciones. Lo que el agente lee sí llega a su proveedor de IA. Cada llamada queda registrada en Moodle como uso del web service (`webservice_function_called`), visible para la administración. Desactivarlo borra la clave y el token de la memoria; «Cerrar sesión» en el bloque «App para dispositivos móviles» de tu perfil revoca el token.

### Qué ve Moodle

Novedades y el buscador de asignaturas y actividades solo usan llamadas de la API de Moodle que no cuentan como visita ni como último acceso.

«Buscador en apuntes» sí deja rastro, y por eso viene desactivado. Al activarlo sale este aviso:

> Aviso: para funcionar, esta opción abre cada archivo de tus asignaturas en Moodle. Moodle lo registra como una visita tuya (el profesorado puede verlo) y puede marcar como completadas las actividades que se completan al verlas.

- Cada recurso se abre una vez, la primera vez que el buscador lo ve. Después solo se piden las cabeceras del archivo, que no cuentan como visita ni completan nada. Si el archivo cambia de nombre, el recurso se vuelve a abrir; si no lleva a ningún archivo, no.
- El buscador en apuntes abre la página de cada carpeta en cada actualización, como mucho una vez al día.
- Pedir un archivo actualiza tu último acceso a esa asignatura.

Es así porque la API del Moodle de Unizar que usa la extensión no da la dirección del archivo que hay detrás de un recurso, y el buscador necesita descargarlo.

---

## Solución de problemas

| Problema | Solución |
|----------|----------|
| Un cambio de opciones no se ve | Recarga la página de Moodle. |
| Al guardar sale «Recarga Moodle para ver los cambios» | Alguna pestaña de Moodle no recibió la configuración nueva. Recárgala. |
| No aparecen la pestaña Novedades o la caja de búsqueda | Actívalas en «Configuración avanzada» o en el menú de Tampermonkey. La caja no se muestra en pantallas de menos de 768 px de ancho. |
| Novedades no avisa de un archivo, una nota o un hilo | Solo ve las actividades que puedes abrir, y lo que ha cambiado desde tu último «Marcar como visto». Cada asignatura se comprueba como mucho una vez cada 10 minutos. |
| Novedades o el buscador dicen «Sesión caducada, recarga Moodle» | Recarga Moodle e inicia sesión si te lo pide. |
| Un PDF no sale en el buscador | Puede que sea escaneado o pese más de 25 MB. Si es de una asignatura terminada, activa «Incluir asignaturas pasadas en el buscador de apuntes». |
| El userscript no hace nada | Comprueba que Tampermonkey y el script están activados y recarga con Ctrl+F5. En Chrome y Edge, Tampermonkey puede necesitar que actives «Permitir scripts de usuario» en los detalles de la extensión (o el modo de desarrollador). |

Los fallos y las ideas van en [GitHub Issues](https://github.com/carmoran0/MOOdleUnizarCSS/issues).

---

## Desarrollo

```bash
npm install
npx playwright install chromium firefox   # la primera vez
npm run build
npm test
```

El código está en `src/` y esbuild lo empaqueta para la extensión y para el userscript. `npm run build` genera:

- `dist/extension/`: Firefox. Es lo que se firma.
- `dist/chrome/`: Chrome y Edge.
- `MOOdle-Unizar-Personalizado.user.js`: el userscript, en la raíz. Commitéalo también: Tampermonkey lo descarga del repo y el CI falla si no está al día. No lo edites a mano.

Los dos manifests salen de `fextension/manifest.json` en `build.mjs`. Firefox usa `background.scripts` y `data_collection_permissions`; Chrome usa `background.service_worker` y no lleva `page_action` ni `browser_specific_settings`.

Para probar tus cambios, ejecuta `npm run build` y carga la extensión:

- Firefox: `about:debugging` → Este Firefox → Cargar complemento temporal → `dist/extension/manifest.json`.
- Chrome/Edge: `chrome://extensions` → modo de desarrollador → Cargar descomprimida → `dist/chrome`.

Para usarla en otro Moodle hay que cambiar las URL `https://moodle.unizar.es/*` de `fextension/manifest.json` y el `@match` de `build.mjs`, y aun así puede que algo no funcione.

### Estructura

```
src/
├── defaults.js     # configuración por defecto y texto del aviso
├── themes.js       # temas predeterminados
├── skins.js        # CSS extra de algunos temas (frutiger-aero, dark-aero, evil-aero…)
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

`asset('ruta')` apunta a `fextension/assets/ruta` en la extensión y a jsDelivr en el userscript. Los temas solo traen los interruptores visuales: no tocan Novedades ni el buscador. Si el tema necesita CSS propio, añádelo en `src/skins.js` con la misma clave.

### Fixtures

Los tests usan páginas y respuestas reales de Moodle guardadas en `tests/fixtures/moodle`, anonimizadas: sin nombres, correos ni `sesskey` reales (ver `tests/fixtures/moodle/RECON.md`). `tests/fixtures-privacy.spec.js` lo comprueba. Cualquier fixture nueva tiene que estar anonimizada igual.

### Publicar una versión

Sube `version` en `fextension/manifest.json` y ejecuta el workflow de release (`.github/workflows/deploy.yml`). Firma `dist/extension` en AMO, sube el `.xpi` y el zip de Chrome a Releases y actualiza `updates.json`.

El `@version` del userscript se genera como `2027.<versión del manifest>`. El prefijo hace que supere a la versión `2026-12-08` ya publicada. No debe bajar nunca.

Los pull requests son bienvenidos.

---

## Licencia

Mozilla Public License 2.0 (ver [LICENSE](LICENSE)).

Algunos recursos visuales (logos, iconos) pueden ser de terceros. Consulta [NOTICE](NOTICE) y [assets/THIRD-PARTY-NOTICE.txt](assets/THIRD-PARTY-NOTICE.txt).
