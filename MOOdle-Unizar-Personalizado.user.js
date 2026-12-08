// ==UserScript==
// @name         MOOdle Unizar Personalizado
// @namespace    http://tampermonkey.net/
// @version      2027.1.9.5
// @description  Personaliza el aspecto de Moodle Unizar con temas y opciones personalizables
// @author       Calo
// @match        https://moodle.unizar.es/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=unizar.es
// @updateURL    https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/MOOdle-Unizar-Personalizado.user.js
// @downloadURL  https://raw.githubusercontent.com/carmoran0/MOOdleUnizarCSS/refs/heads/main/MOOdle-Unizar-Personalizado.user.js
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @run-at       document-start
// ==/UserScript==

// GENERADO por build.mjs desde src/ — no editar a mano: edita src/ y ejecuta npm run build.

(() => {
  // src/themes.js
  var asset = (p) => assetUrl("assets/" + p);
  var PREDEFINED_THEMES = {
    default: {
      name: "Family guy claro (default)",
      images: {
        background: asset("default/peterIRL.png"),
        navbarBg: asset("default/giggity.png"),
        calendarBg: "https://raw.githubusercontent.com/carmoran0/carmoran0.github.io/refs/heads/main/images/gatos.gif",
        tarjeta: asset("default/peter.jpg"),
        iconoPDF: asset("default/PETERRRRR.png"),
        logo: asset("mooodle.png"),
        userProfile: "https://www.thispersondoesnotexist.com/",
        screamer1: "https://raw.githubusercontent.com/carmoran0/carmoran0.github.io/refs/heads/main/images/screamer1.jpeg"
      },
      fontFamily: "Comic Sans MS",
      navbarColor: "#213C70",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    dark: {
      name: "Family guy oscuro",
      images: {
        background: asset("dark/background.png"),
        navbarBg: asset("dark/clevnavb.jpeg"),
        calendarBg: asset("dark/calendar.png"),
        tarjeta: asset("dark/cocje.png"),
        iconoPDF: asset("dark/pdf.png"),
        logo: asset("mooodle.png"),
        userProfile: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&h=150&fit=crop&crop=face",
        screamer1: ""
      },
      fontFamily: "Comic Sans MS",
      navbarColor: "#2c3e50",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: false
      }
    },
    moodle: {
      name: "Moodle Base",
      images: {
        background: "",
        navbarBg: "",
        calendarBg: "",
        tarjeta: "",
        iconoPDF: "",
        logo: "",
        userProfile: "",
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "#213C70",
      features: {
        enableBackgroundImages: false,
        enableImageReplacements: false,
        enableHideElements: false,
        enableCustomParagraph: true,
        enableCustomFont: false,
        enableOneko: false
      }
    },
    "bar-atrio": {
      name: "bar atrio",
      images: {
        background: asset("atrio/cocteles.png"),
        navbarBg: "",
        calendarBg: "",
        tarjeta: "",
        iconoPDF: asset("atrio/chupitos.png"),
        logo: asset("atrio/logo.png"),
        userProfile: "",
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "#702121",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: false,
        enableOneko: true
      }
    },
    "vaca": {
      name: "vaca",
      images: {
        background: asset("vaca/vacapatin.jpeg"),
        navbarBg: asset("vaca/navbar.jpeg"),
        calendarBg: "",
        tarjeta: "",
        iconoPDF: "",
        logo: asset("vaca/logo.JPG"),
        userProfile: "",
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "#213C70",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "psoe": {
      name: "psoe",
      images: {
        background: asset("pesoe/background.png"),
        navbarBg: "",
        calendarBg: "",
        tarjeta: asset("pesoe/fondo.jpeg"),
        iconoPDF: "https://s1.qwant.com/thumbr/474x474/3/3/1a5ac4a6d12c5508b4d3b67e84487120de463b4ab4c1e5dd307a887c3556f6/OIP.k0deVH9kL4UdzKpGOPX3qwHaHa.jpg?u=https%3A%2F%2Ftse4.explicit.bing.net%2Fth%2Fid%2FOIP.k0deVH9kL4UdzKpGOPX3qwHaHa%3Fcb%3D12%26pid%3DApi&q=0&b=1&p=0&a=0",
        logo: asset("pesoe/aragon_horizontal-linea-blanco.png"),
        userProfile: "https://s1.qwant.com/thumbr/474x474/3/3/1a5ac4a6d12c5508b4d3b67e84487120de463b4ab4c1e5dd307a887c3556f6/OIP.k0deVH9kL4UdzKpGOPX3qwHaHa.jpg?u=https%3A%2F%2Ftse4.explicit.bing.net%2Fth%2Fid%2FOIP.k0deVH9kL4UdzKpGOPX3qwHaHa%3Fcb%3D12%26pid%3DApi&q=0&b=1&p=0&a=0",
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "#E20025",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "boykisser": {
      name: "boykisser",
      images: {
        background: asset("boykisser/navbar.gif"),
        navbarBg: asset("boykisser/navbar.jpeg"),
        calendarBg: "",
        tarjeta: "",
        iconoPDF: "",
        logo: asset("boykisser/logo.jpeg"),
        userProfile: "",
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "hatsune-miku": {
      name: "hatsune miku",
      images: {
        background: asset("miku/background.jpeg"),
        navbarBg: "",
        calendarBg: "",
        tarjeta: "",
        iconoPDF: "",
        logo: asset("miku/logo.svg"),
        userProfile: asset("miku/pfp.jpeg"),
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "#86CECB",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "doctor-house": {
      name: "doctor house",
      images: {
        background: asset("house/background.png"),
        navbarBg: asset("house/navbar.jpeg"),
        calendarBg: asset("house/calendar.jpeg"),
        tarjeta: "",
        iconoPDF: "",
        logo: asset("house/logo.jpeg"),
        userProfile: asset("house/pfp.jpeg"),
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "#213C70",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "breaking-bad": {
      name: "breaking bad",
      images: {
        background: asset("breakingbad/fondo.png"),
        navbarBg: asset("breakingbad/navbar.png"),
        calendarBg: "",
        tarjeta: asset("breakingbad/tarjeta.png"),
        iconoPDF: asset("breakingbad/pdf.png"),
        logo: asset("breakingbad/logo.svg"),
        userProfile: asset("breakingbad/pfp.png"),
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "#213C70",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "smiling-friends": {
      name: "smiling friends",
      images: {
        background: asset("smiling/fondo.gif"),
        navbarBg: asset("smiling/navbar.png"),
        calendarBg: "",
        tarjeta: asset("smiling/tarjeta.png"),
        iconoPDF: "",
        logo: asset("smiling/logo.png"),
        userProfile: "",
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "rick-morty-irl": {
      name: "rick y morty irl",
      images: {
        background: asset("rym/fondo.png"),
        navbarBg: asset("rym/navbar.png"),
        calendarBg: "",
        tarjeta: "",
        iconoPDF: "",
        logo: asset("rym/logo.png"),
        userProfile: asset("rym/rickkkk.png"),
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "pipotam": {
      name: "pipotam",
      images: {
        background: asset("pipotam/fondo.gif"),
        navbarBg: asset("pipotam/navbar.png"),
        calendarBg: asset("pipotam/fondo.gif"),
        tarjeta: asset("pipotam/fondo.gif"),
        iconoPDF: asset("pipotam/fondo.gif"),
        logo: asset("pipotam/logo.gif"),
        userProfile: asset("pipotam/fondo.gif"),
        screamer1: asset("pipotam/fondo.gif")
      },
      fontFamily: "",
      navbarColor: "",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    },
    "whatsapp": {
      name: "whatsapp",
      images: {
        background: "",
        navbarBg: "",
        calendarBg: "",
        tarjeta: "",
        iconoPDF: "",
        logo: asset("whatsapp/Digital_Inline_White.svg"),
        userProfile: "",
        screamer1: ""
      },
      fontFamily: "",
      navbarColor: "#25D366",
      features: {
        enableBackgroundImages: true,
        enableImageReplacements: true,
        enableHideElements: true,
        enableCustomParagraph: true,
        enableCustomFont: true,
        enableOneko: true
      }
    }
  };
  function randomTheme() {
    const keys = Object.keys(PREDEFINED_THEMES).filter((k) => k !== "moodle");
    const key2 = keys[Math.floor(Math.random() * keys.length)];
    return { key: key2, theme: PREDEFINED_THEMES[key2] };
  }
  function withTheme(config, key2, theme) {
    return {
      ...config,
      selectedTheme: key2,
      images: { ...theme.images },
      fontFamily: theme.fontFamily,
      navbarColor: theme.navbarColor,
      features: { ...theme.features }
    };
  }

  // src/platform/userscript.js
  function assetUrl(path) {
    return `https://cdn.jsdelivr.net/gh/carmoran0/MOOdleUnizarCSS@main/fextension/${path}`;
  }
  var storage = {
    async get(key2) {
      const raw = GM_getValue(key2, null);
      return raw == null ? void 0 : JSON.parse(raw);
    },
    async set(key2, value) {
      GM_setValue(key2, JSON.stringify(value));
    },
    async remove(key2) {
      GM_deleteValue(key2);
    }
  };
  async function loadConfig() {
    try {
      const saved = await storage.get("moodleConfig");
      return saved || DEFAULT_CONFIG;
    } catch (error) {
      console.error("Error loading config:", error);
      return DEFAULT_CONFIG;
    }
  }
  async function saveConfig(config) {
    await storage.set("moodleConfig", config);
  }
  async function getRandomTheme() {
    return randomTheme();
  }

  // src/defaults.js
  var DEFAULT_CONFIG = {
    selectedTheme: "default",
    images: {
      background: assetUrl("assets/default/peterIRL.png"),
      navbarBg: assetUrl("assets/default/giggity.png"),
      calendarBg: "https://raw.githubusercontent.com/carmoran0/carmoran0.github.io/refs/heads/main/images/gatos.gif",
      tarjeta: assetUrl("assets/default/peter.jpg"),
      iconoPDF: assetUrl("assets/default/PETERRRRR.png"),
      logo: assetUrl("assets/mooodle.png"),
      userProfile: "https://www.thispersondoesnotexist.com/",
      screamer1: "https://raw.githubusercontent.com/carmoran0/carmoran0.github.io/refs/heads/main/images/screamer1.jpeg"
    },
    fontFamily: "Comic Sans MS",
    navbarColor: "#213C70",
    textsToHide: ["Recursos y manuales", "ADD", "Política de privacidad"],
    urlsToHide: ["add.unizar.es", "privacidad", "recursos", "manuales"],
    features: {
      enableBackgroundImages: true,
      enableImageReplacements: true,
      enableHideElements: true,
      enableCustomParagraph: true,
      enableCustomFont: true,
      enableOneko: true,
      enableChangeDetector: true
    },
    enableAutoTheme: false,
    selectors: {
      navbar: ".navbar .nav-link, .navbar .dropdown-toggle, .navbar a",
      dropdowns: ".dropdown-menu .dropdown-item, .nav-item",
      backgroundElements: [".rounded.list-image.mw-100", ".summary-image.rounded.mw-100", ".card-img-top"],
      pdfIcons: 'img[src*="theme/image.php/boost_union/core"][src*="/f/pdf"]',
      userPictures: "img.userpicture",
      logo: "img.logo",
      banner: "#themeboostunioninfobanner1"
    }
  };

  // src/core/sanitize.js
  function safeColor(value) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : "";
  }
  function safeFont(value) {
    return typeof value === "string" && /^(?:[\w ,-]|'[\w -]*'|"[\w -]*")*$/.test(value) ? value.trim() : "";
  }
  function safeUrl(value) {
    if (typeof value !== "string") return "";
    const url = value.trim();
    if (!/^(https?:|moz-extension:|chrome-extension:|data:image\/)/i.test(url)) return "";
    return url.replace(/["'()\\\s]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
  }

  // src/core/styles.js
  var styleElement = null;
  function applyCustomStyles(config) {
    if (styleElement) {
      styleElement.remove();
    }
    const style = document.createElement("style");
    style.id = "moodle-custom-styles";
    let fontStyles = "";
    const fontFamily = safeFont(config.fontFamily);
    if (config.features.enableCustomFont && fontFamily) {
      fontStyles = `font-family: ${fontFamily};`;
    }
    let backgroundStyles = "";
    const backgroundUrl = safeUrl(config.images.background);
    if (backgroundUrl) {
      backgroundStyles = `
            background-image: url("${backgroundUrl}");
            background-repeat: repeat;`;
    }
    let navbarColorStyles = "";
    const navbarColor = safeColor(config.navbarColor);
    if (navbarColor) {
      navbarColorStyles = `background-color: ${navbarColor} !important;`;
    }
    const navbarBgUrl = safeUrl(config.images.navbarBg);
    const calendarBgUrl = safeUrl(config.images.calendarBg);
    const screamerUrl = safeUrl(config.images.screamer1);
    const linkBg = navbarBgUrl ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.03)";
    const advancedNavbarStyles = `
        /* Scopear las reglas a .navbar para no romper otros elementos que compartan la clase .nav-link */
        .navbar .nav-link, .navbar #user-menu-toggle {
            color: var(--mup-nav-text, #ffffff) !important;
            text-shadow: var(--mup-nav-shadow, 0 1px 2px rgba(0,0,0,0.65)) !important;
            border-radius: 6px !important;
            transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease !important;
            background-color: ${linkBg} !important;
            backdrop-filter: blur(6px) saturate(120%) !important;
            -webkit-backdrop-filter: blur(6px) saturate(120%) !important;
        }
        .navbar .nav-link {
            padding: 8px 12px !important;
            margin: 0 2px !important;
        }
        .navbar .nav-link:hover {
            background-color: ${navbarBgUrl ? "rgba(0,0,0,0.7)" : "var(--mup-nav-hover, rgba(0,0,0,0.12))"} !important;
            box-shadow: 0 2px 8px rgba(0,0,0,0.08) !important;
            color: var(--mup-nav-text, #ffffff) !important;
        }
        .navbar .nav-link.active, .navbar .nav-link[aria-current="page"] {
            background-color: ${navbarBgUrl ? "rgba(0,0,0,0.7)" : "var(--mup-nav-active, rgba(0,0,0,0.18))"} !important;
            backdrop-filter: blur(8px) !important;
            -webkit-backdrop-filter: blur(8px) !important;
            border: 1px solid rgba(0,0,0,0.06) !important;
            padding: 0.8rem 1.5rem !important;
        }`;
    style.textContent = `
        body {
            ${fontStyles}
            ${backgroundStyles}
        }
        /* El tema de Moodle fija .navbar.bg-primary con !important: hace falta más especificidad */
        .bg-primary, nav.navbar.fixed-top.navbar-dark.bg-primary {
            ${navbarColorStyles}
            ${navbarBgUrl ? `
            background-image: url("${navbarBgUrl}") !important;
            background-repeat: repeat !important;
            background-size: 10% !important;` : ""}
        }
        ${advancedNavbarStyles}
        #themeboostunioninfobanner2 {
            display: none !important;
        }
        .navbar.fixed-top {
            height: 71px;
        }
        .pagelayout-standard #page.drawers .main-inner, body.limitedwidth #page.drawers .main-inner {
            max-width: 1000px !important;
        }
        .navbar.navbar-dark.bg-dark .editmode-switch-form, .navbar.navbar-dark.bg-dark .editmode-switch-form label, .navbar.navbar-dark.bg-primary .editmode-switch-form, .navbar.navbar-dark.bg-primary .editmode-switch-form label {
            color: var(--mup-nav-text, #ffffff) !important;
        }
        .navbar.navbar-dark.bg-primary .nav-link .icon, .navbar.navbar-dark.bg-primary .nav-link a .icon, .navbar.navbar-dark.bg-primary .usermenu .dropdown-toggle {
            color: var(--mup-nav-text, #ffffff) !important;
        }
        .activityiconcontainer.content:not(.isbranded) .activityicon:not(.nofilter), .activityiconcontainer.content:not(.isbranded) .icon:not(.nofilter) {
            filter: hue-rotate(1.5turn);
        }
        .btn-footer-popover {
            display: none !important;
        }
        .maincalendar .calendarmonth {
            background-color: rgba(255, 255, 255, 0.75);
            ${calendarBgUrl ? `
            background-image: url("${calendarBgUrl}");
            background-blend-mode: color-burn;` : ""}
        }
        .custom-info-paragraph {
            font-weight: bold !important;
            color: #2c3e50 !important;
            font-size: 32px !important;
            margin: 10px 0 !important;
            padding: 8px !important;
            background-color: rgba(255, 255, 255, 0.8) !important;
            border-radius: 5px !important;
            text-align: center !important;
            background-size: contain;
            background-color: rgba(255, 255, 255, 0.75);
            ${screamerUrl ? `
            background-image: url("${screamerUrl}");
            background-blend-mode: color-burn;` : ""}
        }
    `;
    (document.head || document.documentElement).appendChild(style);
    styleElement = style;
  }

  // src/core/processed.js
  var processedElements = /* @__PURE__ */ new WeakSet();

  // src/core/images.js
  function replaceImages(config) {
    if (!config.features.enableImageReplacements) return;
    const replacements = [
      {
        selector: `${config.selectors.pdfIcons}, img[data-mup-role="pdf"]`,
        newSrc: config.images.iconoPDF,
        role: "pdf",
        condition: null
      },
      {
        selector: `${config.selectors.userPictures}, img[data-mup-role="user"]`,
        newSrc: config.images.userProfile,
        role: "user",
        condition: (img) => img.dataset.mupRole === "user" || img.src.includes("moodle.unizar.es/add/pluginfile.php")
      },
      {
        selector: `${config.selectors.logo}, img[data-mup-role="logo"]`,
        newSrc: config.images.logo,
        role: "logo",
        condition: null
      }
    ];
    replacements.forEach(({ selector, newSrc, role, condition }) => {
      if (!newSrc || !newSrc.trim()) return;
      const elements = document.querySelectorAll(selector);
      for (const img of elements) {
        if (processedElements.has(img)) continue;
        if (!condition || condition(img)) {
          img.src = newSrc;
          img.dataset.mupRole = role;
          processedElements.add(img);
        }
      }
    });
  }
  function applyCustomBackgrounds(config) {
    if (!config.features.enableBackgroundImages) return;
    const tarjetaUrl = safeUrl(config.images.tarjeta);
    if (!tarjetaUrl) return;
    const combinedSelector = config.selectors.backgroundElements.join(", ");
    const elements = document.querySelectorAll(combinedSelector);
    const bgImage = `url("${tarjetaUrl}")`;
    elements.forEach((element) => {
      if (processedElements.has(element)) return;
      const style = element.style;
      style.backgroundImage = bgImage;
      style.backgroundSize = "cover";
      style.backgroundPosition = "center";
      style.backgroundRepeat = "no-repeat";
      processedElements.add(element);
    });
  }

  // src/core/hide.js
  function hideNavbarElements(config) {
    if (!config.features.enableHideElements) return;
    const allElements = document.querySelectorAll(`${config.selectors.navbar}, ${config.selectors.dropdowns}`);
    const textsToHide = config.textsToHide;
    const urlsToHide = config.urlsToHide;
    allElements.forEach((element) => {
      if (processedElements.has(element)) return;
      const text = element.textContent.trim();
      const href = element.getAttribute("href") || "";
      let shouldHide = false;
      for (let i = 0; i < textsToHide.length && !shouldHide; i++) {
        if (text.includes(textsToHide[i])) shouldHide = true;
      }
      if (!shouldHide) {
        for (let i = 0; i < urlsToHide.length && !shouldHide; i++) {
          if (href.includes(urlsToHide[i])) shouldHide = true;
        }
      }
      if (shouldHide) {
        element.style.display = "none";
        processedElements.add(element);
      }
    });
  }

  // src/core/paragraph.js
  function addCustomParagraph(config) {
    if (!config.features.enableCustomParagraph) return;
    const bannerElement = document.querySelector(config.selectors.banner);
    if (!bannerElement || bannerElement.querySelector(".custom-info-paragraph")) return;
    const customParagraph = document.createElement("div");
    customParagraph.className = "custom-info-paragraph";
    customParagraph.innerHTML = `
            <div>"MOODLE 2: Premium edition" HECHO con amor</div>
            <br>
            <a href="https://github.com/carmoran0/MOOdleUnizarCSS/issues" target="_blank" class="custom-suggestions-link">
                Sugerencias y reportes
            </a>
        `;
    bannerElement.insertBefore(customParagraph, bannerElement.firstChild);
  }

  // src/core/oneko.js
  function loadOnekoScript(config) {
    const existingOneko = document.getElementById("oneko");
    const existingScript = document.getElementById("oneko-script");
    if (!config.features.enableOneko) {
      if (existingOneko) existingOneko.remove();
      if (existingScript) existingScript.remove();
      return;
    }
    if (existingScript) {
      if (existingOneko) return;
      existingScript.remove();
    }
    const script = document.createElement("script");
    script.id = "oneko-script";
    script.dataset.cat = assetUrl("oneko.gif");
    script.src = assetUrl("oneko.js");
    document.head.appendChild(script);
  }

  // src/core/observer.js
  function observeRelevantMutations(onChange) {
    let isObserving = false;
    let pendingChanges = false;
    const observer = new MutationObserver((mutations) => {
      if (isObserving) {
        pendingChanges = true;
        return;
      }
      const hasRelevantChanges = mutations.some((mutation) => {
        if (mutation.type !== "childList" || mutation.addedNodes.length === 0) return false;
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.matches?.("img, .nav-link, .navbar, .card-img-top")) return true;
          if (node.querySelector?.("img, .nav-link, .navbar, .card-img-top")) return true;
        }
        return false;
      });
      if (hasRelevantChanges) {
        isObserving = true;
        pendingChanges = false;
        requestAnimationFrame(() => {
          onChange();
          isObserving = false;
          if (pendingChanges) {
            pendingChanges = false;
            requestAnimationFrame(() => onChange());
          }
        });
      }
    });
    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true
    });
    return observer;
  }

  // src/core/contrast.js
  function parseColor(css) {
    if (typeof css !== "string") return null;
    const s = css.trim();
    const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
      const h = hex[1].length === 3 ? hex[1].replace(/./g, (c) => c + c) : hex[1];
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
    }
    const rgb = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
    if (rgb) {
      const out = { r: +rgb[1], g: +rgb[2], b: +rgb[3] };
      if (rgb[4] !== void 0) out.a = rgb[4].endsWith("%") ? parseFloat(rgb[4]) / 100 : +rgb[4];
      return out;
    }
    return null;
  }
  function luminance({ r, g, b }) {
    const lin = (v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }
  function contrastRatio(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }
  function composite(top, bottom) {
    const a = top.a ?? 1;
    return {
      r: top.r * a + bottom.r * (1 - a),
      g: top.g * a + bottom.g * (1 - a),
      b: top.b * a + bottom.b * (1 - a)
    };
  }
  function pickTextColor(bg) {
    return contrastRatio({ r: 255, g: 255, b: 255 }, bg) >= contrastRatio({ r: 17, g: 17, b: 17 }, bg) ? "#ffffff" : "#111111";
  }

  // src/core/navbar-contrast.js
  function renderedBackground(el2) {
    const layers = [];
    for (let node = el2; node; node = node.parentElement) {
      const c = parseColor(getComputedStyle(node).backgroundColor);
      if (c && (c.a ?? 1) > 0) layers.push(c);
      if (c && (c.a ?? 1) === 1) break;
    }
    let base = layers.length && (layers[layers.length - 1].a ?? 1) === 1 ? layers.pop() : { r: 255, g: 255, b: 255 };
    while (layers.length) base = composite(layers.pop(), base);
    return base;
  }
  function applyNavbarContrast(config) {
    const root = document.documentElement;
    let text = "#ffffff";
    const bar = document.querySelector("nav.navbar");
    if (!safeUrl(config.images.navbarBg) && bar) text = pickTextColor(renderedBackground(bar));
    const light = text === "#ffffff";
    root.style.setProperty("--mup-nav-text", text);
    root.style.setProperty("--mup-nav-shadow", light ? "0 1px 2px rgba(0,0,0,0.65)" : "0 1px 0 rgba(255,255,255,0.6)");
    root.style.setProperty("--mup-nav-hover", light ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.12)");
    root.style.setProperty("--mup-nav-active", light ? "rgba(0,0,0,0.18)" : "rgba(255,255,255,0.18)");
  }

  // src/moodle/session.js
  var unescapeJson = (s) => s.replaceAll("\\/", "/");
  function getSession(doc = document) {
    let wwwroot = null;
    let sesskey = null;
    for (const script of doc.querySelectorAll("script:not([src])")) {
      const text = script.textContent;
      if (!text.includes("M.cfg")) continue;
      wwwroot = wwwroot || text.match(/"wwwroot":"([^"]+)"/)?.[1] || null;
      sesskey = sesskey || text.match(/"sesskey":"([^"]+)"/)?.[1] || null;
    }
    if (wwwroot) wwwroot = unescapeJson(wwwroot);
    if (!sesskey || !wwwroot) {
      const logout = doc.querySelector('a[href*="/login/logout.php"]');
      if (logout) {
        const href = logout.href || logout.getAttribute("href");
        sesskey = sesskey || href.match(/[?&]sesskey=([^&#]+)/)?.[1] || null;
        wwwroot = wwwroot || href.split("/login/logout.php")[0];
      }
    }
    const courseClass = [...doc.body?.classList || []].find((c) => /^course-\d+$/.test(c));
    return { wwwroot: wwwroot || "", sesskey, courseId: courseClass ? Number(courseClass.slice(7)) : null };
  }

  // src/moodle/api.js
  var MoodleSessionError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "MoodleSessionError";
    }
  };
  var SESSION_ERRORCODES = ["servicerequireslogin", "invalidsesskey", "requireloginerror"];
  async function ajax(method, args = {}) {
    const { wwwroot, sesskey } = getSession();
    const url = `${wwwroot}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey ?? "")}&info=${encodeURIComponent(method)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([{ index: 0, methodname: method, args }])
    });
    const text = await response.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);
      throw new MoodleSessionError(`${method}: respuesta no JSON (sesión caducada?)`);
    }
    const first = Array.isArray(payload) ? payload[0] : payload;
    if (first?.error) {
      const code = first.exception?.errorcode;
      const message = `${method}: ${code || first.exception?.message || "error"}`;
      throw SESSION_ERRORCODES.includes(code) ? new MoodleSessionError(message) : new Error(message);
    }
    if (!response.ok || !first) throw new Error(`${method}: HTTP ${response.status}`);
    return first.data;
  }
  function itemsFromState(state) {
    const sections = new Map(state.section.map((s) => [String(s.id), s.title]));
    return state.cm.map((cm) => ({
      cmid: Number(cm.id),
      name: cm.name,
      modname: cm.module,
      url: cm.url || null,
      section: sections.get(String(cm.sectionid)) ?? String(cm.sectionnumber)
    }));
  }
  function itemsFromHtml(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return [...doc.querySelectorAll("li.activity[data-id]")].map((li) => {
      const nameEl = li.querySelector(".instancename")?.cloneNode(true);
      nameEl?.querySelectorAll(".accesshide").forEach((e) => e.remove());
      const type = [...li.classList].find((c) => c.startsWith("modtype_"));
      return {
        cmid: Number(li.dataset.id),
        name: (nameEl?.textContent || "").trim(),
        modname: type ? type.slice("modtype_".length) : "",
        url: li.querySelector("a.aalink[href], .activityname a[href]")?.href || null,
        section: li.closest("[data-sectionname]")?.dataset.sectionname || ""
      };
    });
  }
  async function fetchCourseItems(courseId) {
    try {
      const data = await ajax("core_courseformat_get_state", { courseid: courseId });
      return { items: itemsFromState(typeof data === "string" ? JSON.parse(data) : data), complete: true };
    } catch (err) {
      if (err instanceof MoodleSessionError) throw err;
    }
    const { wwwroot } = getSession();
    const response = await fetch(`${wwwroot}/course/view.php?id=${courseId}`);
    if (!response.ok) throw new Error(`course/view.php: HTTP ${response.status}`);
    return { items: itemsFromHtml(await response.text()), complete: false };
  }
  async function resolveResourceRevision(cmid) {
    const { wwwroot } = getSession();
    const response = await fetch(`${wwwroot}/mod/resource/view.php?id=${cmid}&redirect=1`, { method: "HEAD" });
    const match = response.url.match(/mod_resource\/content\/(\d+)\/(.+)$/);
    if (!match) return null;
    const length = response.headers.get("content-length");
    return {
      url: response.url,
      fileName: decodeURIComponent(match[2].split("?")[0]),
      revision: Number(match[1]),
      size: length ? Number(length) : null,
      mime: response.headers.get("content-type")?.split(";")[0] || null
    };
  }
  var isQuizPage = (loc = location) => loc.pathname.includes("/mod/quiz/");

  // src/changes/snapshot.js
  var THROTTLE_MS = 10 * 60 * 1e3;
  var CONCURRENCY = 4;
  var key = (courseId) => `mup:changes:${courseId}`;
  var emptyChanges = () => ({ added: [], removed: [], renamed: [], updated: [] });
  var toItem = (cmid, it) => ({ cmid: Number(cmid), ...it });
  function diffSnapshots(base, current) {
    const changes = emptyChanges();
    for (const [cmid, cur] of Object.entries(current.items)) {
      const old = base.items[cmid];
      if (!old) {
        changes.added.push(toItem(cmid, cur));
        continue;
      }
      if (old.name !== cur.name) changes.renamed.push({ item: toItem(cmid, cur), oldName: old.name });
      if (old.revision != null && cur.revision != null && old.revision !== cur.revision) {
        changes.updated.push({ item: toItem(cmid, cur), oldRevision: old.revision });
      }
    }
    for (const [cmid, old] of Object.entries(base.items)) {
      if (!current.items[cmid]) changes.removed.push(toItem(cmid, old));
    }
    return changes;
  }
  var countChanges = (c) => c.added.length + c.removed.length + c.renamed.length + c.updated.length;
  async function mapLimit(list, limit, fn) {
    let next = 0;
    let failed = false;
    const worker = async () => {
      while (!failed && next < list.length) {
        try {
          await fn(list[next++]);
        } catch (err) {
          failed = true;
          throw err;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  }
  async function takeSnapshot(courseId, prior, now) {
    const { items, complete } = await fetchCourseItems(courseId);
    const snap = { takenAt: now, items: {} };
    for (const it of items) {
      const { cmid, ...rest } = it;
      const prev = prior?.items[cmid]?.revision;
      snap.items[cmid] = prev != null ? { ...rest, revision: prev } : rest;
    }
    const resources = items.filter((i) => i.modname === "resource");
    await mapLimit(resources, CONCURRENCY, async ({ cmid }) => {
      try {
        const res = await resolveResourceRevision(cmid);
        if (res && res.revision != null) snap.items[cmid].revision = res.revision;
      } catch (err) {
        if (err instanceof MoodleSessionError) throw err;
      }
    });
    if (!complete && prior) {
      for (const [cmid, old] of Object.entries(prior.items)) snap.items[cmid] ??= old;
    }
    return { snap, complete };
  }
  async function checkCourse(courseId, now = Date.now()) {
    const stored = await storage.get(key(courseId));
    if (stored && now - stored.lastCheckedAt < THROTTLE_MS) {
      return { changes: stored.lastResult, firstVisit: !stored.baseline };
    }
    const baseline = stored?.baseline ?? null;
    const { snap, complete } = await takeSnapshot(courseId, stored?.current ?? baseline, now);
    if (!baseline) {
      if (!complete) {
        await storage.set(key(courseId), { baseline: null, lastCheckedAt: now, lastResult: emptyChanges() });
      } else {
        await storage.set(key(courseId), { baseline: snap, current: snap, lastCheckedAt: now, lastResult: emptyChanges() });
      }
      return { changes: emptyChanges(), firstVisit: true };
    }
    const changes = diffSnapshots(baseline, snap);
    if (!complete) changes.removed = [];
    await storage.set(key(courseId), { baseline, current: snap, lastCheckedAt: now, lastResult: changes });
    return { changes, firstVisit: false };
  }
  async function markSeen(courseId) {
    const stored = await storage.get(key(courseId));
    if (!stored?.current) return;
    await storage.set(key(courseId), { ...stored, baseline: stored.current, lastResult: emptyChanges() });
  }

  // src/changes/ui.js
  var SECTIONS = [
    ["added", "Nuevos"],
    ["updated", "Actualizados"],
    ["renamed", "Renombrados"],
    ["removed", "Eliminados"]
  ];
  var NAV = ".secondary-navigation ul.nav-tabs[role=menubar]";
  var TAB = 'li[data-mup="changes-tab"]';
  var PANEL = 'dialog[data-mup="changes-panel"]';
  var states = /* @__PURE__ */ new Map();
  var shouldRunChanges = (loc) => !isQuizPage(loc) && getSession().courseId != null && getSession().courseId !== 1;
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
  }
  var RETRY_MS = 60 * 1e3;
  function startCheck(courseId) {
    let state = states.get(courseId);
    if (state && !(state.failedAt != null && Date.now() - state.failedAt >= RETRY_MS)) return state;
    state = { changes: null, sessionError: false, failedAt: null };
    state.promise = checkCourse(courseId).then(({ changes }) => {
      state.changes = changes;
    }).catch((err) => {
      if (err instanceof MoodleSessionError) state.sessionError = true;
      else state.failedAt = Date.now();
    }).then(() => refresh(courseId));
    states.set(courseId, state);
    return state;
  }
  function renderBadge(courseId) {
    const link = document.querySelector(`${TAB} > a`);
    if (!link) return;
    const state = states.get(courseId);
    const n = state?.changes ? countChanges(state.changes) : 0;
    let badge = link.querySelector(".badge");
    if (n > 0) {
      if (!badge) {
        badge = el("span", { class: "badge bg-secondary ms-1" });
        link.append(badge);
      }
      if (badge.textContent !== String(n)) badge.textContent = String(n);
    } else if (badge) {
      badge.remove();
    }
  }
  function renderPanel(courseId, dialog) {
    const state = states.get(courseId);
    dialog.replaceChildren();
    dialog.append(el("h2", { class: "h4" }, "Novedades"));
    if (state.sessionError) {
      dialog.append(el("p", { class: "text-danger" }, "Sesión caducada, recarga Moodle"));
    } else if (state.failedAt != null) {
      dialog.append(el("p", { class: "text-danger" }, "No se pudo comprobar las novedades"));
    } else if (!state.changes) {
      dialog.append(el("p", {}, "Comprobando…"));
    } else if (countChanges(state.changes) === 0) {
      dialog.append(el("p", {}, "Sin novedades."));
    }
    if (state.changes) {
      for (const [kind, title] of SECTIONS) {
        const entries = state.changes[kind];
        if (!entries.length) continue;
        const list = el("ul", { class: "list-unstyled" });
        for (const entry of entries) {
          const item = kind === "renamed" || kind === "updated" ? entry.item : entry;
          const label = kind === "renamed" ? `${item.name} (antes: ${entry.oldName})` : item.name;
          const li = el("li", {});
          if (kind !== "removed" && item.url) li.append(el("a", { href: item.url }, label));
          else li.append(label);
          list.append(li);
        }
        dialog.append(el("h3", { class: "h5 mt-3" }, title), list);
      }
    }
    const markBtn = el("button", { type: "button", class: "btn btn-primary me-2" }, "Marcar como visto");
    markBtn.addEventListener("click", async () => {
      await markSeen(courseId);
      state.changes = { added: [], removed: [], renamed: [], updated: [] };
      renderBadge(courseId);
      dialog.close();
    });
    const closeBtn = el("button", { type: "button", class: "btn btn-secondary" }, "Cerrar");
    closeBtn.addEventListener("click", () => dialog.close());
    dialog.append(el("div", { class: "mt-3" }, markBtn, closeBtn));
  }
  function openPanel(courseId) {
    let dialog = document.querySelector(PANEL);
    if (!dialog) {
      dialog = el("dialog", { "data-mup": "changes-panel" });
      document.body.append(dialog);
    }
    renderPanel(courseId, dialog);
    if (!dialog.open) dialog.showModal();
  }
  function refresh(courseId) {
    renderBadge(courseId);
    const dialog = document.querySelector(PANEL);
    if (dialog?.open) renderPanel(courseId, dialog);
  }
  function ensureTab(courseId) {
    if (document.querySelector(TAB)) return;
    const nav = document.querySelector(NAV);
    if (!nav) return;
    const link = el("a", { class: "nav-link", role: "menuitem", href: "#", tabindex: "0" }, "Novedades");
    link.addEventListener("click", (e) => {
      e.preventDefault();
      openPanel(courseId);
    });
    const tab = el("li", { class: "nav-item", role: "none", "data-mup": "changes-tab" }, link);
    const more = nav.querySelector(':scope > li[data-region="morebutton"]');
    if (more) more.before(tab);
    else nav.append(tab);
  }
  function applyChanges(config) {
    if (config?.features?.enableChangeDetector === false) {
      document.querySelector(TAB)?.remove();
      document.querySelector(PANEL)?.remove();
      return;
    }
    const { courseId } = getSession();
    if (courseId == null || courseId === 1) return;
    startCheck(courseId);
    ensureTab(courseId);
    renderBadge(courseId);
  }

  // src/core/index.js
  var features = [];
  function registerFeature({ id, apply, shouldRun = () => true }) {
    features.push({ id, apply, shouldRun });
  }
  registerFeature({ id: "navbar-contrast", apply: applyNavbarContrast });
  registerFeature({ id: "images", apply: replaceImages });
  registerFeature({ id: "backgrounds", apply: applyCustomBackgrounds });
  registerFeature({ id: "hide", apply: hideNavbarElements });
  registerFeature({ id: "paragraph", apply: addCustomParagraph });
  registerFeature({ id: "oneko", apply: loadOnekoScript });
  registerFeature({ id: "changes", apply: applyChanges, shouldRun: shouldRunChanges });
  function applyAllModifications(config) {
    requestAnimationFrame(() => {
      for (const feature of features) {
        if (!feature.shouldRun(location)) continue;
        try {
          feature.apply(config);
        } catch (error) {
          console.error(`MOOdle Personalizado: error en "${feature.id}":`, error);
        }
      }
    });
  }
  function setupDOMObserver(getConfig) {
    return observeRelevantMutations(() => applyAllModifications(getConfig()));
  }
  function start(getConfig) {
    applyCustomStyles(getConfig());
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => applyAllModifications(getConfig()), { once: true });
    } else {
      applyAllModifications(getConfig());
    }
    setTimeout(() => {
      setupDOMObserver(getConfig);
    }, 500);
  }

  // src/entries/userscript.js
  var currentConfig = { ...DEFAULT_CONFIG };
  var savedUserConfig = null;
  function setupConfigMenu() {
    GM_registerMenuCommand("⚙️ Seleccionar Tema", async () => {
      const themeName = prompt(
        "Temas disponibles:\n" + Object.entries(PREDEFINED_THEMES).map(([key2, theme]) => `- ${key2}: ${theme.name}`).join("\n") + "\n\nEscribe el nombre del tema:",
        currentConfig.selectedTheme
      );
      if (themeName && PREDEFINED_THEMES[themeName]) {
        currentConfig = withTheme(currentConfig, themeName, PREDEFINED_THEMES[themeName]);
        await saveConfig(currentConfig);
        location.reload();
      }
    });
    GM_registerMenuCommand("🎲 Activar/Desactivar Tema Aleatorio", async () => {
      const saved = savedUserConfig || currentConfig;
      saved.enableAutoTheme = !saved.enableAutoTheme;
      currentConfig.enableAutoTheme = saved.enableAutoTheme;
      await saveConfig(saved);
      alert(`Tema aleatorio ${saved.enableAutoTheme ? "activado" : "desactivado"}. Recarga la página para aplicar cambios.`);
    });
    GM_registerMenuCommand("🔄 Restaurar Configuración", async () => {
      if (confirm("¿Estás seguro de que quieres restaurar la configuración por defecto?")) {
        currentConfig = { ...DEFAULT_CONFIG };
        await saveConfig(currentConfig);
        location.reload();
      }
    });
    GM_registerMenuCommand("🐱 Activar/Desactivar Oneko", async () => {
      const saved = savedUserConfig || currentConfig;
      saved.features.enableOneko = !saved.features.enableOneko;
      currentConfig.features.enableOneko = saved.features.enableOneko;
      await saveConfig(saved);
      alert(`Oneko ${saved.features.enableOneko ? "activado" : "desactivado"}. Recarga la página para aplicar cambios.`);
    });
  }
  async function init() {
    console.log("Inicializando MOOdle Unizar Personalizado...");
    try {
      let savedConfig = await loadConfig();
      savedUserConfig = { ...DEFAULT_CONFIG, ...savedConfig };
      savedUserConfig.features = { ...savedUserConfig.features };
      if (savedConfig.enableAutoTheme) {
        const { key: key2, theme } = await getRandomTheme();
        console.log("Auto-tema activado. Aplicando tema:", key2);
        savedConfig = withTheme(savedConfig, key2, theme);
      }
      currentConfig = { ...DEFAULT_CONFIG, ...savedConfig };
      console.log("Configuración cargada:", currentConfig);
    } catch (error) {
      console.error("Error al cargar configuración:", error);
      currentConfig = DEFAULT_CONFIG;
    }
    setupConfigMenu();
    start(() => currentConfig);
    console.log("MOOdle Unizar Personalizado inicializado correctamente");
  }
  init();
})();
