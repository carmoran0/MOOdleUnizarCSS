// CSS extra de algunos temas predeterminados (lo que no cabe en imágenes, fuente y color de barra).
// Se elige por la clave del tema (config.selectedTheme) en una tabla fija: nada de la configuración
// guardada o importada se pega aquí. Cada piel recibe lo que necesita ya saneado por styles.js.

// Gel: mitad superior clara, corte nítido al 50 % y mitad inferior más saturada
const gel = (top, mid, low, bottom) =>
    `linear-gradient(to bottom, ${top} 0%, ${mid} 49%, ${low} 50%, ${bottom} 100%)`;

// Frutiger Aero (2004–2013): vidrio esmerilado, gel brillante con corte a media altura, cielo,
// agua y hierba. Referencias: Windows Vista/7 Aero, iconos y fondos «Web 2.0».
function frutigerAero({ navbarBgUrl }) {
    const glass = `
            background-color: rgba(255, 255, 255, 0.62) !important;
            backdrop-filter: blur(14px) saturate(160%);
            -webkit-backdrop-filter: blur(14px) saturate(160%);
            border: 1px solid rgba(255, 255, 255, 0.85) !important;
            box-shadow: 0 10px 30px rgba(0, 62, 128, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.95) !important;`;

    return `
        html {
            scrollbar-color: #4fb6ee rgba(255, 255, 255, 0.45);
        }
        ::selection {
            background: #8fdcff;
            color: #06345e;
        }
        body {
            background-color: #8fd6fb;
            background-size: cover !important;
            background-position: center bottom !important;
            background-repeat: no-repeat !important;
            background-attachment: fixed !important;
            color: #12324f;
        }
        a {
            color: #0a63b8;
        }
        a:hover {
            color: #0a85d8;
        }

        /* Barra superior: cristal azul con brillo en la mitad de arriba */
        nav.navbar.fixed-top.navbar-dark.bg-primary, .bg-primary {
            ${navbarBgUrl ? '' : `background-image:
                linear-gradient(to bottom, rgba(255,255,255,0.6) 0%, rgba(255,255,255,0.18) 49%, rgba(255,255,255,0) 50%, rgba(255,255,255,0.14) 100%),
                linear-gradient(to bottom, #45b6f2 0%, #0d66bb 100%) !important;`}
            border-bottom: 1px solid rgba(255, 255, 255, 0.7) !important;
            box-shadow: 0 4px 18px rgba(0, 70, 140, 0.35), inset 0 -1px 0 rgba(0, 40, 90, 0.35) !important;
        }
        /* Sin el desenfoque propio de los enlaces: sobre el corte de brillo dejaría manchas */
        .navbar .nav-link, .navbar #user-menu-toggle {
            border-radius: 999px !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
        }
        .navbar .nav-link:hover, .navbar .nav-link.active, .navbar .nav-link[aria-current="page"] {
            background-image: linear-gradient(to bottom, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.12) 50%, rgba(255,255,255,0) 51%, rgba(255,255,255,0.15) 100%) !important;
            border: 1px solid rgba(255, 255, 255, 0.55) !important;
            box-shadow: 0 0 12px rgba(160, 235, 255, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.6) !important;
        }

        /* «Buscar en apuntes» en la barra: hueco de cristal oscuro con texto blanco (no el campo blanco general) */
        .navbar [data-mup="search"] input[type=search] {
            background-color: rgba(0, 40, 95, 0.38) !important;
            background-image: linear-gradient(to bottom, rgba(0, 30, 70, 0.25), rgba(255, 255, 255, 0.08)) !important;
            border: 1px solid rgba(255, 255, 255, 0.7) !important;
            border-radius: 999px !important;
            color: #ffffff !important;
            box-shadow: inset 0 2px 4px rgba(0, 25, 60, 0.45), 0 1px 0 rgba(255, 255, 255, 0.35) !important;
        }
        .navbar [data-mup="search"] input[type=search]::placeholder {
            color: rgba(255, 255, 255, 0.9) !important;
        }
        .navbar [data-mup="search"] input[type=search]:focus {
            background-color: rgba(0, 40, 95, 0.5) !important;
            border-color: #bff0ff !important;
            box-shadow: inset 0 2px 4px rgba(0, 25, 60, 0.45), 0 0 12px rgba(150, 230, 255, 0.85) !important;
        }

        /* Superficies de cristal */
        #page.drawers .main-inner, .drawer, .dropdown-menu, .popover, .modal-content {
            ${glass}
            border-radius: 16px !important;
        }
        #region-main {
            background-color: transparent !important;
        }
        .drawer {
            border-radius: 0 16px 16px 0 !important;
        }
        .drawer.drawer-right {
            border-radius: 16px 0 0 16px !important;
        }
        .card, .list-group-item, .activity-item, .course-section .section-item {
            background-color: rgba(255, 255, 255, 0.55) !important;
            background-image: linear-gradient(to bottom, rgba(255,255,255,0.75), rgba(255,255,255,0.2)) !important;
            border: 1px solid rgba(255, 255, 255, 0.9) !important;
            border-radius: 12px !important;
            box-shadow: 0 4px 14px rgba(0, 70, 140, 0.12), inset 0 1px 0 #ffffff !important;
        }
        .card .card, .card .list-group-item {
            box-shadow: none !important;
        }
        /* Con fondo propio, cada actividad necesita relleno: las etiquetas de texto no traen y el texto tocaba el borde */
        .activity-item, .format-topcoll .ctopics .activity-item:not(.activityinline) {
            padding: 0.75rem 1rem !important;
        }

        /* Pestañas del curso (Curso, Participantes…): sin la franja blanca de lado a lado, pestañas de gel */
        .secondary-navigation .navigation {
            background: transparent !important;
            border-bottom: 1px solid rgba(255, 255, 255, 0.75) !important;
            box-shadow: 0 1px 0 rgba(0, 70, 140, 0.12);
            margin: 0 !important;
            padding: 0 0 6px !important;
        }
        .secondary-navigation .navigation .nav-tabs, .secondary-navigation .moremenu, .secondary-navigation .nav-tabs .nav-item {
            background: transparent !important;
        }
        .secondary-navigation .navigation .nav-tabs {
            gap: 4px;
        }
        /* Moodle les da 60 px de alto: como pastilla queda una bola, mejor una pastilla baja centrada */
        .secondary-navigation .nav-tabs .nav-link {
            height: 38px !important;
            margin: 10px 0 !important;
            background-color: transparent !important;
            border: 1px solid transparent !important;
            border-radius: 999px !important;
            color: #0a4f8f !important;
            padding: 0 16px !important;
        }
        .secondary-navigation .nav-tabs .nav-link:hover {
            background-image: ${gel('#ffffff', '#eaf7ff', '#d3eefe', '#eef9ff')} !important;
            border-color: rgba(120, 190, 240, 0.8) !important;
        }
        .secondary-navigation .nav-tabs .nav-link.active, .secondary-navigation .nav-tabs .nav-link[aria-current="true"] {
            background-image: ${gel('#a6e5ff', '#4cbaf5', '#1a8be0', '#4ec3ff')} !important;
            border-color: #1468b3 !important;
            color: #ffffff !important;
            text-shadow: 0 1px 1px rgba(0, 50, 110, 0.6);
            box-shadow: 0 2px 6px rgba(0, 80, 160, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.8) !important;
        }
        .secondary-navigation .nav-tabs .nav-link.active::after {
            display: none !important;
        }

        /* Índice del curso: elemento actual en gel azul en vez del azul marino plano */
        .courseindex .courseindex-item.pageitem,
        .courseindex .courseindex-item:hover.pageitem, .courseindex .courseindex-item:focus.pageitem {
            background-color: #1a8be0 !important;
            background-image: ${gel('#a6e5ff', '#4cbaf5', '#1a8be0', '#4ec3ff')} !important;
            border: 1px solid #1468b3;
            border-radius: 10px;
            color: #ffffff !important;
            text-shadow: 0 1px 1px rgba(0, 50, 110, 0.6);
            box-shadow: 0 2px 6px rgba(0, 80, 160, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.8);
        }
        .courseindex .courseindex-item.pageitem a, .courseindex .courseindex-item.pageitem .courseindex-chevron {
            color: #ffffff !important;
        }
        .courseindex .courseindex-item:not(.pageitem):hover {
            background-image: ${gel('#ffffff', '#eaf7ff', '#d3eefe', '#eef9ff')};
            border-radius: 10px;
        }
        .card-img-top, .dashboard-card-img {
            border-radius: 12px 12px 0 0 !important;
        }
        .dropdown-item:hover, .dropdown-item:focus {
            background-image: ${gel('#e6f8ff', '#bfeaff', '#9ad9fb', '#c9efff')} !important;
            color: #06345e !important;
            border-radius: 6px;
        }

        /* El icono PDF del tema ya tiene sus colores: sin el giro de tono general de los iconos */
        .activityiconcontainer img[data-mup-role="pdf"] {
            filter: none !important;
        }

        /* Títulos con resplandor blanco */
        h1, h2, h3, .h1, .h2, .h3, .page-header-headings h1 {
            color: #0a4f8f;
            text-shadow: 0 1px 0 #ffffff, 0 0 14px rgba(255, 255, 255, 0.9);
        }

        /* Botones de gel */
        .btn {
            border-radius: 999px !important;
            transition: box-shadow 0.18s ease, filter 0.18s ease !important;
        }
        .btn-primary {
            background-image: ${gel('#a6e5ff', '#4cbaf5', '#1a8be0', '#4ec3ff')} !important;
            border: 1px solid #1468b3 !important;
            color: #ffffff !important;
            text-shadow: 0 1px 1px rgba(0, 50, 110, 0.6);
            box-shadow: 0 2px 6px rgba(0, 80, 160, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.8) !important;
        }
        .btn-secondary, .btn-outline-secondary, .btn-light {
            background-image: ${gel('#ffffff', '#f1f7fc', '#dce9f4', '#f4f9fd')} !important;
            border: 1px solid #9db9d3 !important;
            color: #15406b !important;
            box-shadow: 0 2px 5px rgba(0, 60, 120, 0.15), inset 0 1px 0 #ffffff !important;
        }
        .btn-success {
            background-image: ${gel('#d6ff9a', '#86dc3c', '#4fb41c', '#8be04a')} !important;
            border: 1px solid #3a8a16 !important;
            color: #ffffff !important;
            text-shadow: 0 1px 1px rgba(20, 70, 0, 0.6);
        }
        .btn:hover {
            filter: brightness(1.06) saturate(1.1);
            box-shadow: 0 0 14px rgba(80, 200, 255, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.9) !important;
        }

        /* Campos */
        .form-control, .custom-select, .form-select {
            border-radius: 10px !important;
            border: 1px solid #9cc3e4 !important;
            background-color: rgba(255, 255, 255, 0.9) !important;
            box-shadow: inset 0 2px 4px rgba(0, 60, 120, 0.12) !important;
        }
        .form-control:focus, .custom-select:focus, .form-select:focus {
            border-color: #3aaef0 !important;
            box-shadow: inset 0 2px 4px rgba(0, 60, 120, 0.12), 0 0 0 3px rgba(80, 195, 250, 0.4) !important;
        }

        /* Barra de progreso verde de Windows 7, con destello */
        .progress {
            border-radius: 999px !important;
            background-image: linear-gradient(to bottom, #e9eef2, #ffffff) !important;
            border: 1px solid #a8b8c6;
            box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.15);
        }
        .progress-bar {
            background-color: #3fb51c !important;
            background-image: ${gel('#c8f7a6', '#62d23a', '#2fa514', '#5fd23a')} !important;
            border-radius: 999px;
            position: relative;
            overflow: hidden;
        }
        .progress-bar::after {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65), transparent);
            transform: translateX(-100%);
            animation: mup-aero-shine 2.4s ease-in-out infinite;
        }
        @keyframes mup-aero-shine {
            to { transform: translateX(100%); }
        }
        @media (prefers-reduced-motion: reduce) {
            .progress-bar::after { animation: none; display: none; }
        }

        /* Insignias como pastillas de gel */
        .badge {
            border-radius: 999px !important;
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6);
        }
        .badge.bg-primary, .badge-primary, .badge.bg-info {
            background-image: ${gel('#a6e5ff', '#4cbaf5', '#1a8be0', '#4ec3ff')} !important;
            color: #ffffff !important;
        }

        /* Calendario y párrafo propio en cristal */
        .maincalendar .calendarmonth {
            ${glass}
            border-radius: 14px;
        }
        .custom-info-paragraph {
            color: #0a4f8f !important;
            background-color: rgba(255, 255, 255, 0.55) !important;
            background-image: linear-gradient(to bottom, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.35) 50%, rgba(255,255,255,0.15) 51%, rgba(255,255,255,0.45) 100%) !important;
            border: 1px solid rgba(255, 255, 255, 0.9) !important;
            border-radius: 18px !important;
            box-shadow: 0 8px 24px rgba(0, 70, 140, 0.2), inset 0 1px 0 #ffffff !important;
            text-shadow: 0 1px 0 #ffffff, 0 0 12px rgba(120, 220, 255, 0.9);
        }

        /* Pie oscuro de cristal tintado */
        #page-footer {
            background-image: linear-gradient(to bottom, rgba(10, 70, 130, 0.85), rgba(4, 40, 80, 0.95)) !important;
            border-top: 1px solid rgba(255, 255, 255, 0.5);
        }
    `;
}

// Aero de noche: cristal ahumado, gel negro y un color de luz que brilla. Lo comparten «dark aero»
// (cian, la aurora de Vista) y «evil aero» (fuego y lava). Los colores rgb van como «r, g, b» para
// usarlos con distinta opacidad.
function nightAero(p) {
    const glass = `
            background-color: rgba(${p.glass}, 0.62) !important;
            backdrop-filter: blur(16px) saturate(150%);
            -webkit-backdrop-filter: blur(16px) saturate(150%);
            border: 1px solid rgba(${p.line}, 0.28) !important;
            box-shadow: 0 12px 34px rgba(0, 0, 0, 0.55), 0 0 22px rgba(${p.glow}, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.14) !important;`;
    const shine = `mup-${p.key}-shine`;

    return ({ navbarBgUrl }) => `
        html {
            scrollbar-color: ${p.scrollbar} rgba(${p.input}, 0.7);
            color-scheme: dark;
        }
        ::selection {
            background: ${p.selection};
            color: #ffffff;
        }
        body {
            background-color: ${p.bodyBg};
            background-size: cover !important;
            background-position: center bottom !important;
            background-repeat: no-repeat !important;
            background-attachment: fixed !important;
            color: ${p.text};
        }
        a {
            color: ${p.link};
        }
        a:hover {
            color: ${p.linkHover};
        }

        /* Barra superior: cristal negro de la barra de tareas, brillo arriba y filo de luz abajo */
        nav.navbar.fixed-top.navbar-dark.bg-primary, .bg-primary {
            ${navbarBgUrl ? '' : `background-image:
                linear-gradient(to bottom, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.05) 49%, rgba(255,255,255,0) 50%, rgba(${p.line},0.08) 100%),
                linear-gradient(to bottom, ${p.navTop} 0%, ${p.navBottom} 100%) !important;`}
            border-bottom: 1px solid rgba(${p.line}, 0.55) !important;
            box-shadow: 0 4px 22px rgba(0, 0, 0, 0.6), 0 1px 14px rgba(${p.glow}, 0.35) !important;
        }
        .navbar .nav-link, .navbar #user-menu-toggle {
            border-radius: 999px !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
        }
        .navbar .nav-link:hover, .navbar .nav-link.active, .navbar .nav-link[aria-current="page"] {
            background-image: linear-gradient(to bottom, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 50%, rgba(255,255,255,0) 51%, rgba(${p.line},0.18) 100%) !important;
            border: 1px solid rgba(${p.line}, 0.5) !important;
            box-shadow: 0 0 14px rgba(${p.glow}, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
        }

        /* «Buscar en apuntes» en la barra: hueco negro con filo de luz */
        .navbar [data-mup="search"] input[type=search] {
            background-color: rgba(${p.input}, 0.6) !important;
            background-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.35), rgba(${p.line}, 0.06)) !important;
            border: 1px solid rgba(${p.line}, 0.55) !important;
            border-radius: 999px !important;
            color: #ffffff !important;
            box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.6), 0 1px 0 rgba(255, 255, 255, 0.12) !important;
        }
        .navbar [data-mup="search"] input[type=search]::placeholder {
            color: ${p.placeholder} !important;
        }
        .navbar [data-mup="search"] input[type=search]:focus {
            border-color: ${p.focus} !important;
            box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.6), 0 0 12px rgba(${p.glow}, 0.85) !important;
        }

        /* Superficies de cristal ahumado: el texto pasa a claro dentro de ellas */
        #page.drawers .main-inner, .drawer, .dropdown-menu, .popover, .modal-content {
            ${glass}
            border-radius: 16px !important;
            color: ${p.text} !important;
        }
        #region-main, .modal-header, .modal-footer, .popover-header, .popover-body {
            background-color: transparent !important;
            color: ${p.text} !important;
        }
        .drawer {
            border-radius: 0 16px 16px 0 !important;
        }
        .drawer.drawer-right {
            border-radius: 16px 0 0 16px !important;
        }
        .card, .list-group-item, .activity-item, .course-section .section-item {
            background-color: rgba(${p.card}, 0.55) !important;
            background-image: linear-gradient(to bottom, rgba(${p.line}, 0.1), rgba(0, 0, 0, 0.12)) !important;
            border: 1px solid rgba(${p.line}, 0.22) !important;
            border-radius: 12px !important;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.1) !important;
            color: ${p.text} !important;
        }
        .card .card, .card .list-group-item {
            box-shadow: none !important;
        }
        .card-header, .card-footer, .card-body, .list-group, .table, .table th, .table td, .breadcrumb {
            background-color: transparent !important;
            color: ${p.text} !important;
            border-color: rgba(${p.line}, 0.18) !important;
        }
        .text-muted, .text-secondary, .dimmed_text, .small.text-muted, .activity-dates, .activity-information, .description, .summary, .resourcelinkdetails {
            color: ${p.muted} !important;
        }
        .activity-afterlink, li.activity, .course-section {
            border-color: rgba(${p.line}, 0.18) !important;
        }
        /* Botón que abre el cajón derecho: gris claro de Moodle */
        .drawer-toggles .drawer-toggler .btn, .drawer .drawerheader .btn {
            background-color: rgba(${p.input}, 0.8) !important;
            border: 1px solid rgba(${p.line}, 0.4) !important;
            color: ${p.text} !important;
        }
        /* Los títulos de sección son enlaces con color oscuro propio */
        h1 a, h2 a, h3 a, h4 a, h5 a, .sectionname a {
            color: inherit !important;
        }
        .text-dark, .text-body, .activity-name, .instancename, .aalink, .coursename, .multiline {
            color: ${p.text} !important;
        }
        hr {
            border-color: rgba(${p.line}, 0.2);
        }
        .activity-item, .format-topcoll .ctopics .activity-item:not(.activityinline) {
            padding: 0.75rem 1rem !important;
        }

        /* Pestañas del curso: pastillas de gel negro, la activa en gel de luz */
        .secondary-navigation .navigation {
            background: transparent !important;
            border-bottom: 1px solid rgba(${p.line}, 0.35) !important;
            box-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
            margin: 0 !important;
            padding: 0 0 6px !important;
        }
        .secondary-navigation .navigation .nav-tabs, .secondary-navigation .moremenu, .secondary-navigation .nav-tabs .nav-item {
            background: transparent !important;
        }
        .secondary-navigation .navigation .nav-tabs {
            gap: 4px;
        }
        .secondary-navigation .nav-tabs .nav-link {
            height: 38px !important;
            margin: 10px 0 !important;
            background-color: transparent !important;
            border: 1px solid transparent !important;
            border-radius: 999px !important;
            color: ${p.soft} !important;
            padding: 0 16px !important;
        }
        .secondary-navigation .nav-tabs .nav-link:hover {
            background-image: ${p.blackGel} !important;
            border-color: rgba(${p.line}, 0.45) !important;
            color: #ffffff !important;
        }
        .secondary-navigation .nav-tabs .nav-link.active, .secondary-navigation .nav-tabs .nav-link[aria-current="true"] {
            background-image: ${p.accentGel} !important;
            border-color: ${p.accentBorder} !important;
            color: #ffffff !important;
            text-shadow: 0 1px 2px ${p.accentText};
            box-shadow: 0 0 14px rgba(${p.glow}, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.6) !important;
        }
        .secondary-navigation .nav-tabs .nav-link.active::after {
            display: none !important;
        }

        /* Índice del curso */
        .courseindex .courseindex-item a, .courseindex .courseindex-chevron {
            color: ${p.soft} !important;
        }
        .courseindex .courseindex-item.pageitem,
        .courseindex .courseindex-item:hover.pageitem, .courseindex .courseindex-item:focus.pageitem {
            background-color: ${p.accentFlat} !important;
            background-image: ${p.accentGel} !important;
            border: 1px solid ${p.accentBorder};
            border-radius: 10px;
            color: #ffffff !important;
            text-shadow: 0 1px 2px ${p.accentText};
            box-shadow: 0 0 12px rgba(${p.glow}, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.6);
        }
        .courseindex .courseindex-item.pageitem a, .courseindex .courseindex-item.pageitem .courseindex-chevron {
            color: #ffffff !important;
        }
        .courseindex .courseindex-item:not(.pageitem):hover {
            background-image: ${p.blackGel};
            border-radius: 10px;
        }
        .card-img-top, .dashboard-card-img {
            border-radius: 12px 12px 0 0 !important;
        }
        .dropdown-item {
            color: ${p.text} !important;
        }
        .dropdown-item:hover, .dropdown-item:focus {
            background-image: ${p.accentGel} !important;
            color: #ffffff !important;
            border-radius: 6px;
        }
        .dropdown-divider {
            border-color: rgba(${p.line}, 0.2) !important;
        }

        .activityiconcontainer img[data-mup-role="pdf"] {
            filter: none !important;
        }

        /* Títulos con resplandor */
        h1, h2, h3, h4, h5, .h1, .h2, .h3, .h4, .h5, .page-header-headings h1 {
            color: #ffffff;
            text-shadow: 0 0 12px rgba(${p.glow}, 0.65), 0 1px 2px rgba(0, 0, 0, 0.8);
        }

        /* Botones: gel de luz el principal, gel negro el resto */
        .btn {
            border-radius: 999px !important;
            transition: box-shadow 0.18s ease, filter 0.18s ease !important;
        }
        .btn-primary {
            background-image: ${p.accentGel} !important;
            border: 1px solid ${p.accentBorder} !important;
            color: #ffffff !important;
            text-shadow: 0 1px 2px ${p.accentText};
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.6) !important;
        }
        .btn-secondary, .btn-outline-secondary, .btn-light, .btn-link.btn-icon {
            background-image: ${p.blackGel} !important;
            border: 1px solid rgba(${p.line}, 0.4) !important;
            color: ${p.text} !important;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25) !important;
        }
        .btn-success {
            background-image: ${gel('#c8ff9a', '#5fd23a', '#2a9a12', '#52c93a')} !important;
            border: 1px solid #7dff5a !important;
            color: #ffffff !important;
            text-shadow: 0 1px 2px rgba(10, 50, 0, 0.8);
        }
        .btn:hover {
            filter: brightness(1.15) saturate(1.1);
            box-shadow: 0 0 16px rgba(${p.glow}, 0.75), inset 0 1px 0 rgba(255, 255, 255, 0.5) !important;
        }

        /* Campos: huecos negros con filo de luz */
        .form-control, .custom-select, .form-select {
            border-radius: 10px !important;
            border: 1px solid rgba(${p.line}, 0.45) !important;
            background-color: rgba(${p.input}, 0.6) !important;
            color: #ffffff !important;
            box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.5) !important;
        }
        .form-control::placeholder {
            color: ${p.placeholder} !important;
        }
        .form-control:focus, .custom-select:focus, .form-select:focus {
            border-color: ${p.focus} !important;
            box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.5), 0 0 0 3px rgba(${p.glow}, 0.35) !important;
        }

        /* Barra de progreso de Windows 7 sobre carril negro, con destello */
        .progress {
            border-radius: 999px !important;
            background-image: linear-gradient(to bottom, rgba(${p.input}, 1), rgba(${p.card}, 1)) !important;
            border: 1px solid rgba(${p.line}, 0.35);
            box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.6);
        }
        .progress-bar {
            background-color: ${p.progressFlat} !important;
            background-image: ${p.progressGel} !important;
            border-radius: 999px;
            position: relative;
            overflow: hidden;
            box-shadow: 0 0 10px rgba(${p.progressGlow}, 0.5);
        }
        .progress-bar::after {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.6), transparent);
            transform: translateX(-100%);
            animation: ${shine} 2.4s ease-in-out infinite;
        }
        @keyframes ${shine} {
            to { transform: translateX(100%); }
        }
        @media (prefers-reduced-motion: reduce) {
            .progress-bar::after { animation: none; display: none; }
        }

        .badge {
            border-radius: 999px !important;
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4);
        }
        .activitybadge {
            box-shadow: none;
        }
        .badge.bg-primary, .badge-primary, .badge.bg-info {
            background-image: ${p.accentGel} !important;
            color: #ffffff !important;
        }
        .badge.bg-light, .badge-light, .badge.bg-secondary {
            background-image: ${p.blackGel} !important;
            color: ${p.text} !important;
        }

        /* Calendario y párrafo propio */
        .maincalendar .calendarmonth {
            ${glass}
            border-radius: 14px;
            color: ${p.text} !important;
        }
        .maincalendar .calendarmonth td, .maincalendar .calendarmonth th {
            border-color: rgba(${p.line}, 0.18) !important;
        }
        .custom-info-paragraph {
            color: #ffffff !important;
            background-color: rgba(${p.glass}, 0.6) !important;
            background-image: linear-gradient(to bottom, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.04) 50%, rgba(255,255,255,0) 51%, rgba(${p.line},0.12) 100%) !important;
            border: 1px solid rgba(${p.line}, 0.5) !important;
            border-radius: 18px !important;
            box-shadow: 0 8px 26px rgba(0, 0, 0, 0.5), 0 0 18px rgba(${p.glow}, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.2) !important;
            text-shadow: 0 0 12px rgba(${p.glow}, 0.9);
        }

        #page-footer {
            background-image: linear-gradient(to bottom, rgba(${p.card}, 0.9), rgba(0, 0, 0, 0.97)) !important;
            border-top: 1px solid rgba(${p.line}, 0.4);
        }
    `;
}

// Windows 7, Media Player 11 y la aurora de Vista: luz cian
const darkAero = nightAero({
    key: 'dark-aero',
    text: '#dcecff', muted: '#9fb9d4', soft: '#bfe6ff', placeholder: 'rgba(210, 240, 255, 0.8)',
    link: '#6fd3ff', linkHover: '#a8ecff', selection: '#1fa8e0', scrollbar: '#2a9fd8', focus: '#8ff3ff',
    line: '120, 220, 255', glow: '40, 190, 255',
    glass: '6, 16, 32', card: '14, 30, 52', input: '0, 8, 20',
    bodyBg: '#030a16', navTop: '#1d2f47', navBottom: '#050c17',
    accentGel: gel('#8ff3ff', '#22b5e6', '#0a73b4', '#1fa8e0'), accentFlat: '#0a73b4',
    accentBorder: '#6fe3ff', accentText: 'rgba(0, 30, 60, 0.8)',
    blackGel: gel('#4a5b70', '#1d2a3b', '#0a121d', '#1b2a3c'),
    // Verde normal de Windows 7
    progressGel: gel('#c8f7a6', '#62d23a', '#2fa514', '#5fd23a'), progressFlat: '#3fb51c', progressGlow: '110, 255, 80',
});

// «Evil Frutiger Aero»: el mismo cristal y gel, pero en un infierno de lava, fuego y rayos
const evilAero = nightAero({
    key: 'evil-aero',
    text: '#ffe6dc', muted: '#d9a596', soft: '#ffc9b5', placeholder: 'rgba(255, 215, 200, 0.8)',
    link: '#ff9b6b', linkHover: '#ffd0a8', selection: '#e0301a', scrollbar: '#d43a1a', focus: '#ffb08a',
    line: '255, 120, 80', glow: '255, 70, 20',
    glass: '30, 4, 4', card: '52, 10, 8', input: '20, 0, 0',
    bodyBg: '#120000', navTop: '#4a0c08', navBottom: '#120202',
    accentGel: gel('#ffd08a', '#ff6a1f', '#c81400', '#ff4a12'), accentFlat: '#c81400',
    accentBorder: '#ff9a5a', accentText: 'rgba(70, 0, 0, 0.85)',
    blackGel: gel('#5a3030', '#2a0e0e', '#120404', '#2a0c0c'),
    // Rojo de error de Windows 7
    progressGel: gel('#ffb0a0', '#f04030', '#c00000', '#f04a3a'), progressFlat: '#d01a10', progressGlow: '255, 60, 40',
});

export const THEME_SKINS = {
    'frutiger-aero': frutigerAero,
    'dark-aero': darkAero,
    'evil-aero': evilAero,
};

// CSS de la piel del tema seleccionado ('' si no tiene)
export function themeSkin(config, safe) {
    const skin = Object.hasOwn(THEME_SKINS, config.selectedTheme) ? THEME_SKINS[config.selectedTheme] : null;
    return skin ? skin(safe) : '';
}
