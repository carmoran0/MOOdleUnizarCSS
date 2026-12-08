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
    const key = keys[Math.floor(Math.random() * keys.length)];
    return { key, theme: PREDEFINED_THEMES[key] };
  }
  function withTheme(config, key, theme) {
    return {
      ...config,
      selectedTheme: key,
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
    async get(key) {
      const raw = GM_getValue(key, null);
      return raw == null ? void 0 : JSON.parse(raw);
    },
    async set(key, value) {
      GM_setValue(key, JSON.stringify(value));
    },
    async remove(key) {
      GM_deleteValue(key);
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
      enableOneko: true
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
    let advancedNavbarStyles = (() => {
      function parseColor(str) {
        if (!str) return null;
        str = str.trim();
        const rgbMatch = str.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/i);
        if (rgbMatch) return { r: +rgbMatch[1], g: +rgbMatch[2], b: +rgbMatch[3] };
        const hexMatch = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (hexMatch) {
          let hex = hexMatch[1];
          if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
          return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16)
          };
        }
        return null;
      }
      function getNavbarBaseColor() {
        if (navbarColor) return navbarColor;
        const el = document.querySelector(".bg-primary") || document.querySelector(".navbar") || document.querySelector(".navbar.navbar-dark");
        if (!el) return null;
        return window.getComputedStyle(el).backgroundColor;
      }
      const base = getNavbarBaseColor();
      const rgb = parseColor(base);
      let textColor = "#fff";
      if (rgb) {
        const L = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
        textColor = L > 0.6 ? "#111" : "#fff";
      } else {
        textColor = "#fff";
      }
      const shadow = textColor === "#fff" ? "0 1px 2px rgba(0,0,0,0.65)" : "0 1px 0 rgba(255,255,255,0.6)";
      const hoverBg = textColor === "#fff" ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)";
      const activeBg = textColor === "#fff" ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.18)";
      return `
            .navbar .nav-link {
                color: ${textColor} !important;
                text-shadow: ${shadow} !important;
                border-radius: 6px !important;
                padding: 8px 12px !important;
                margin: 0 2px !important;
                transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease !important;
                /* Fondo semitransparente para asegurar contraste sobre imágenes */
                background-color: rgba(255,255,255,0.03) !important;
                backdrop-filter: blur(6px) saturate(120%) !important;
                -webkit-backdrop-filter: blur(6px) saturate(120%) !important;
            }
            .navbar .nav-link:hover {
                background-color: ${hoverBg} !important;
                box-shadow: 0 2px 8px rgba(0,0,0,0.08) !important;
                color: ${textColor} !important;
            }
            .navbar .nav-link.active, .navbar .nav-link[aria-current="page"] {
                background-color: ${activeBg} !important;
                backdrop-filter: blur(8px) !important;
                -webkit-backdrop-filter: blur(8px) !important;
                border: 1px solid rgba(0,0,0,0.06) !important;
                padding: 0.8rem 1.5rem !important;
            }`;
    })();
    style.textContent = `
        body {
            ${fontStyles}
            ${backgroundStyles}
        }
        .bg-primary {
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
            color: #000 !important;
        }
        .navbar.navbar-dark.bg-primary .nav-link .icon, .navbar.navbar-dark.bg-primary .nav-link a .icon, .navbar.navbar-dark.bg-primary .usermenu .dropdown-toggle {
            color: #3e3e3e !important;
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

  // src/core/index.js
  var features = [];
  function registerFeature({ id, apply, shouldRun = () => true }) {
    features.push({ id, apply, shouldRun });
  }
  registerFeature({ id: "images", apply: replaceImages });
  registerFeature({ id: "backgrounds", apply: applyCustomBackgrounds });
  registerFeature({ id: "hide", apply: hideNavbarElements });
  registerFeature({ id: "paragraph", apply: addCustomParagraph });
  registerFeature({ id: "oneko", apply: loadOnekoScript });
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
        "Temas disponibles:\n" + Object.entries(PREDEFINED_THEMES).map(([key, theme]) => `- ${key}: ${theme.name}`).join("\n") + "\n\nEscribe el nombre del tema:",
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
        const { key, theme } = await getRandomTheme();
        console.log("Auto-tema activado. Aplicando tema:", key);
        savedConfig = withTheme(savedConfig, key, theme);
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
