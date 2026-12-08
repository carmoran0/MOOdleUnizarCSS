# ***MOOdle 2: Premium edition***:cool::cool:

![GitHub release (latest by date)](https://img.shields.io/github/v/release/carmoran0/MOOdleUnizarCSS)
![GitHub last commit](https://img.shields.io/github/last-commit/carmoran0/MOOdleUnizarCSS)
![GitHub issues](https://img.shields.io/github/issues/carmoran0/MOOdleUnizarCSS)
[![listed on awesome-aragon](https://img.shields.io/badge/listed%20on-awesome--aragon-FFD700?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNCAxNCI+PGcgZmlsbD0iI0ZGRDcwMCI+PHJlY3QgeD0iMiIgeT0iMCIgd2lkdGg9IjEwIiBoZWlnaHQ9IjIiLz48cmVjdCB4PSIyIiB5PSI0IiB3aWR0aD0iMTAiIGhlaWdodD0iMiIvPjxyZWN0IHg9IjIiIHk9IjgiIHdpZHRoPSIxMCIgaGVpZ2h0PSIyIi8+PHJlY3QgeD0iMiIgeT0iMTIiIHdpZHRoPSIxMCIgaGVpZ2h0PSIyIi8+PHJlY3QgeD0iMCIgeT0iMCIgd2lkdGg9IjIiIGhlaWdodD0iMTQiLz48L2c+PC9zdmc+&labelColor=D40000)](https://github.com/GeiserX/awesome-aragon#readme)

**Una extensión para personalizar la interfaz de Moodle Unizar.** El aspecto se cambia solo en tu navegador. Las dos funciones opcionales (Novedades y Buscador, desactivadas por defecto) abren los archivos de tus asignaturas, y Moodle registra esas aperturas como visitas tuyas.

> [!NOTE]  
> Esta extensión solo funciona para el moodle de Unizar, pero es bien de facil adaptarla co! Seguramente haya cosas que no funcionen, puedes hacerlo cambiando el @match en el manifest de /fextension/manifest.json 

![](/assets/preview.png)
<p align="center"><em>Vista previa de la extensión en acción - 14 temas disponibles</em></p>

---

## Tabla de Contenidos

- [Instalación](#-instalación)
  - [Firefox (Extensión)](#firefox-extensión-fácil-)
  - [Tampermonkey (Chrome, Edge, Safari, Opera)](#tampermonkey-chrome-edge-safari-opera-)
- [Características](#-características)
- [Uso](#-uso)
  - [Configuración Extensión](#configuración-extensión)
  - [Configuración Userscript](#configuración-userscript)
- [Estructura del Proyecto](#️-estructura-del-proyecto)
- [Desarrollo](#-desarrollo)
  - [Flujo de Trabajo](#flujo-de-trabajo)
- [Contribuir](#-contribuir)
- [Solución de Problemas](#-solución-de-problemas)
- [Licencia](#-licencia)

---

## Instalación

### Firefox (fácil)

1. **Ve a [Releases](https://github.com/carmoran0/MOOdleUnizarCSS/releases)**  
   <img src="https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/assets/comof1.png" alt="releases" style="width:33%;height:auto;" />

2. **Descarga el archivo `.xpi`**  
   <img src="https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/assets/comof2.png" alt="instalacion" style="width:33%;height:auto;" />

3. **Instala y disfruta** (actualizaciones automáticas)  
   <img src="https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/assets/comof3.png" alt="finalizar" style="width:50%;height:auto;" />

---

### Tampermonkey (Chrome, Edge, Safari, Opera)

**¡NUEVO!** Ahora disponible como userscript completo con todos los temas.

#### Instalación Rápida:

1. **Instala Tampermonkey:**
   - [Chrome/Edge](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)
   - [Firefox](https://addons.mozilla.org/es-ES/firefox/addon/tampermonkey/)
   - [Safari](https://apps.apple.com/us/app/tampermonkey/id1482490089)
   - [Opera](https://addons.opera.com/es/extensions/details/tampermonkey-beta/)

2. **Instala el userscript:**  
   → [**MOOdle-Unizar-Personalizado.user.js**](https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/MOOdle-Unizar-Personalizado.user.js)

3. **¡Listo!** Recarga Moodle y disfruta 🎉

---

## Características

- **14 temas predefinidos** (Dark, Breaking Bad, Miku, Vaca, Atrio, y más)
- **Tema aleatorio** en cada recarga
- **Fondos personalizados** para navbar, calendario y tarjetas
- **Fuentes personalizables**
- **Foto de perfil unificada**
- **Oneko** - Gato animado que sigue el cursor
- **Exportar/Importar** configuraciones
- **Actualizaciones automáticas**
- **Novedades por asignatura** (desactivada por defecto): una pestaña nueva en cada asignatura que te dice qué recursos son nuevos, se han actualizado, se han renombrado o han desaparecido desde la última vez que los marcaste como vistos. Comprueba la asignatura al visitarla (como mucho cada 10 min), guarda una instantánea en el almacenamiento de la extensión / Tampermonkey y tiene un botón «Marcar como visto». No se ejecuta dentro de cuestionarios. Nada sale de tu navegador.
- **Buscador en apuntes** (desactivado por defecto): una caja de búsqueda en la barra superior que busca dentro del texto de los PDF de tus asignaturas en curso. La primera vez hay que pulsar «Indexar mis asignaturas»; indexa los PDF de tipo Recurso en el IndexedDB de tu propio navegador y después solo actualiza lo nuevo, una vez al día. Se saltan los PDF de más de 25 MB o escaneados (sin texto) y los que están dentro de carpetas. Nada sale de tu navegador.
- Ambas funciones vienen desactivadas: actívalas en la página de opciones o en el menú de Tampermonkey («Novedades por asignatura», «Buscador en apuntes»).
  > **Aviso:** para funcionar abren cada archivo de tus asignaturas en Moodle. Moodle lo registra como una visita tuya (el profesorado puede verlo) y puede marcar como completadas las actividades que se completan al verlas.
- **Componentes opcionales** activables/desactivables
- **Multiplataforma**: Extensión (Firefox/Chrome) y Userscript (Tampermonkey)

---

## Uso

### Configuración Extensión

1. Haz clic en el **icono de la extensión** que saldrá en la barra de navegación cuando estés en Moodle
2. Selecciona tu tema favorito o activa **Tema Aleatorio**
3. Personaliza colores, fuentes e imágenes
4. Activa/desactiva componentes opcionales (Oneko, fondos, etc.)
5. **Exporta** tu configuración para compartirla o guardarla

### Configuración Userscript

1. Haz clic en el **icono de Tampermonkey**
2. Selecciona **MOOdle Unizar Personalizado**
3. Opciones disponibles:
   - **Seleccionar Tema**: Elige entre los 14 temas (`dark`, `miku`, `breaking-bad`, etc.)
   - **Tema Aleatorio**: Activa/desactiva
   - **Oneko**: Activa/desactiva el gato
   - **Novedades por asignatura** / **Buscador en apuntes**: Activa/desactiva (al activarlas se pide confirmación con el aviso de arriba)
   - **Restaurar**: Volver a valores por defecto

---

##  Estructura del Proyecto

```
├── src/                                  # Código fuente (único para extensión y userscript)
│   ├── themes.js                         # PREDEFINED_THEMES
│   ├── defaults.js                       # Configuración por defecto
│   ├── platform/                         # extension.js (chrome.*) / userscript.js (GM_*)
│   ├── core/                             # Estilos, imágenes, ocultar enlaces, observer, oneko
│   └── entries/                          # content, background, options, userscript
├── fextension/                           # Estáticos de la extensión
│   ├── manifest.json                     # Manifest V3
│   ├── options.html/css                  # Panel de configuración
│   ├── acorn-tokens.css                  # Design system Acorn
│   ├── oneko.js                          # Gato animado
│   └── assets/                           # Recursos de temas (imágenes)
├── build.mjs                             # Build con esbuild → dist/extension/ + userscript
├── MOOdle-Unizar-Personalizado.user.js   # Userscript Tampermonkey (generado)
├── tests/                                # Tests Playwright
├── assets/                               # Recursos generales
├── updates.json                          # Control de versiones
└── README.md                             # Este archivo
```

---

##  Desarrollo

### Flujo de Trabajo

Todo el código está en `src/` y se empaqueta con esbuild tanto para la extensión como para el userscript:

1. **Edita `src/`** (los temas están en `src/themes.js`; las imágenes van en `fextension/assets/`)
   ```javascript
   export const PREDEFINED_THEMES = {
       'mi-tema': {
           name: 'Mi Tema',
           images: {
               background: asset('mi-tema/fondo.png'),
               navbarBg: asset('mi-tema/navbar.png'),
               // ... más imágenes
           },
           fontFamily: 'Arial',
           navbarColor: '#FF5733',
           features: { enableBackgroundImages: true, /* ... */ }
       }
   };
   ```
   `asset('ruta')` se resuelve a `fextension/assets/ruta` en la extensión y a jsDelivr en el userscript.

2. **Ejecuta el build**
   ```bash
   npm ci          # la primera vez
   npm run build
   ```
   Genera `dist/extension/` (Firefox: es lo que se firma), `dist/chrome/` (Chrome/Edge) y `MOOdle-Unizar-Personalizado.user.js`. Los dos manifests se derivan en `build.mjs` de `fextension/manifest.json` (base común): Firefox usa `background.scripts` y `data_collection_permissions`; Chrome usa `background.service_worker` y no lleva `page_action` ni `browser_specific_settings`.

3. **Commitea también el userscript generado** (`MOOdle-Unizar-Personalizado.user.js`): Tampermonkey lo descarga del repo y el CI falla si no está al día. No lo edites a mano.

4. **Prueba**
   ```bash
   npx playwright install chromium   # la primera vez
   npm test
   ```
   y carga la extensión en el navegador:
   - Firefox: `about:debugging` → Este Firefox → Cargar complemento temporal → `dist/extension/manifest.json`.
   - Chrome/Edge: `chrome://extensions` → activa el modo desarrollador → Cargar descomprimida → carpeta `dist/chrome`.

### Publicar una versión

Sube `version` en `fextension/manifest.json` antes de ejecutar el workflow de release. El `@version` del userscript se genera como `2027.<version del manifest>` (el prefijo hace que supere a la versión `2026-12-08` ya publicada; no debe bajar nunca).

### Estructura de un Tema

```javascript
'nombre-tema': {
    name: 'Nombre Mostrado',       // Opcional
    images: {
        background: 'URL',          // Fondo principal
        navbarBg: 'URL',           // Fondo navbar
        calendarBg: 'URL',         // Fondo calendario
        tarjeta: 'URL',            // Imagen tarjetas
        iconoPDF: 'URL',           // Icono PDFs
        logo: 'URL',               // Logo personalizado
        userProfile: 'URL',        // Foto perfil
        screamer1: 'URL'           // Easter egg
    },
    fontFamily: 'Fuente',          // '' = default
    navbarColor: '#HEXCOLOR',
    features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true,
        enableChangeDetector: false, // Novedades por asignatura (opcional, ver aviso)
        enableSearch: false          // Buscador en apuntes (opcional, ver aviso)
    }
}
```

---

## Contribuir

¿Tienes ideas, bugs o mejoras? ¡Contribuye camarada!

1. **Reporta issues:** [GitHub Issues](https://github.com/carmoran0/MOOdleUnizarCSS/issues)
2. **Pull requests:** Siempre bienvenidos
3. **Nuevos temas:** Sigue el flujo de trabajo de desarrollo

---

## 🐛 Solución de Problemas

### Extensión

| Problema | Solución |
|----------|----------|
| El tema no se aplica | Recarga la extensión en `chrome://extensions` |
| Auto-tema no funciona | Ejecuta `npm run build` y recarga `dist/extension/` (Firefox) o `dist/chrome/` (Chrome) |
| Nuevo tema no aparece | Ejecuta `npm run build` y recarga la extensión |

### Userscript

| Problema | Solución |
|----------|----------|
| No se activa | Verifica que Tampermonkey esté habilitado |
| Cambios no se aplican | Recarga con Ctrl+F5 |
| Oneko no aparece | Actívalo desde el menú de Tampermonkey |
| Temas desactualizados | Ejecuta `npm run build` y commitea el userscript |

---

## Licencia

Este proyecto está bajo la licencia **Mozilla Public License 2.0** (ver [LICENSE](LICENSE)).

**Activos de terceros:** Algunos recursos visuales (logos, iconos) pueden ser propiedad de terceros. Consulta:
- [NOTICE](NOTICE)
- [assets/THIRD-PARTY-NOTICE.txt](assets/THIRD-PARTY-NOTICE.txt)

---

<p align="center">
  <strong>Hecho con amor desde la EUPLA</strong><br>
  <a href="https://github.com/carmoran0/MOOdleUnizarCSS/releases">Descargar última versión</a> • 
</p>

