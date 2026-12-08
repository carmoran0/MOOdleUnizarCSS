// Página de opciones de la extensión
import { PREDEFINED_THEMES } from '../themes.js';
import { DEFAULT_CONFIG as FULL_DEFAULT_CONFIG, onekoSpeed } from '../defaults.js';
import { loadConfig, saveConfig as storeConfig } from '#platform';

globalThis.browser ??= chrome;

// Las opciones nunca han guardado `selectors` (el content script los toma de
// DEFAULT_CONFIG): al restaurar o importar se siguen guardando sin ellos.
const { selectors, ...DEFAULT_CONFIG } = FULL_DEFAULT_CONFIG;

// Guardar configuración
async function saveConfig(config) {
    try {
        await storeConfig(config);
        return true;
    } catch (error) {
        console.error('Error saving config:', error);
        return false;
    }
}

// Mostrar estado
// Mostrar estado (popup superior)
let _statusTimeout = null;
function showStatus(message, type = 'info', duration = 3000) {
    const statusDiv = document.getElementById('status');
    if (!statusDiv) return;

    // Limpiar timeout previo
    if (_statusTimeout) {
        clearTimeout(_statusTimeout);
        _statusTimeout = null;
    }

    // Mapear iconos por tipo
    const icons = {
        success: 'assets/checkmark-16.svg',
        error: 'assets/error-16.svg',
        info: 'assets/information-16.svg'
    };

    // Insertar imagen y texto
    statusDiv.innerHTML = '';
    const img = document.createElement('img');
    img.src = icons[type] || icons.info;
    img.alt = type;
    img.style.width = '16px';
    img.style.height = '16px';
    img.style.marginRight = '8px';
    img.style.verticalAlign = 'middle';

    const span = document.createElement('span');
    span.textContent = message;

    statusDiv.appendChild(img);
    statusDiv.appendChild(span);
    // Reset clases y añadir la clase visible
    statusDiv.className = `status ${type} visible`;

    // Ocultar después de duration ms
    _statusTimeout = setTimeout(() => {
        statusDiv.classList.remove('visible');
        // Después de la transición, limpiar texto
        setTimeout(() => {
            statusDiv.innerHTML = '';
            statusDiv.className = 'status';
        }, 300);
        _statusTimeout = null;
    }, duration);
}

// Llenar formulario con configuración
function fillForm(config) {
    // Tema predeterminado
    const themeSelect = document.getElementById('selectedTheme');
    if (themeSelect && config.selectedTheme) {
        themeSelect.value = config.selectedTheme;
    }
    
    // Auto-theme
    const enableAutoThemeCheckbox = document.getElementById('enableAutoTheme');
    if (enableAutoThemeCheckbox) {
        enableAutoThemeCheckbox.checked = config.enableAutoTheme || false;
    }
    
    // Imágenes
    Object.keys(config.images).forEach(key => {
        const input = document.getElementById(key);
        if (input) input.value = config.images[key] || '';
    });
    
    // Fuente personalizada habilitada/deshabilitada
    const enableCustomFontCheckbox = document.getElementById('enableCustomFont');
    const fontSection = document.getElementById('fontSection');
    if (enableCustomFontCheckbox) {
        enableCustomFontCheckbox.checked = config.features.enableCustomFont !== false;
        if (fontSection) {
            fontSection.style.opacity = enableCustomFontCheckbox.checked ? '1' : '0.5';
            fontSection.style.pointerEvents = enableCustomFontCheckbox.checked ? 'auto' : 'none';
        }
    }
    
    // Fuente
    const fontSelect = document.getElementById('fontFamily');
    const customFontInput = document.getElementById('customFont');
    
    if (config.features.enableCustomFont !== false) {
        if (Object.values(fontSelect.options).some(opt => opt.value === config.fontFamily)) {
            fontSelect.value = config.fontFamily;
            customFontInput.style.display = 'none';
        } else {
            fontSelect.value = 'custom';
            customFontInput.value = config.fontFamily;
            customFontInput.style.display = 'block';
        }
    }
    
    // Color de navbar
    const navbarColorInput = document.getElementById('navbarColor');
    const navbarColorPreview = document.getElementById('navbarColorPreview');
    if (navbarColorInput && config.navbarColor) {
        navbarColorInput.value = config.navbarColor;
        if (navbarColorPreview) {
            navbarColorPreview.style.backgroundColor = config.navbarColor;
        }
    }
    
    // Textos y URLs a ocultar
    document.getElementById('textsToHide').value = config.textsToHide.join(', ');
    document.getElementById('urlsToHide').value = config.urlsToHide.join(', ');
    
    // Features
    Object.keys(config.features).forEach(key => {
        const checkbox = document.getElementById(key);
        if (checkbox) checkbox.checked = config.features[key];
    });
    // Abren archivos en Moodle (registra visitas): solo activadas si la clave es true; sin clave (configuraciones
    // anteriores a 2.0, temas) cuentan como desactivadas
    const changeDetector = document.getElementById('enableChangeDetector');
    if (changeDetector) changeDetector.checked = config.features.enableChangeDetector === true;
    const search = document.getElementById('enableSearch');
    if (search) search.checked = config.features.enableSearch === true;

    // Velocidad de oneko (sin clave -> la de siempre)
    document.getElementById('onekoSpeed').value = onekoSpeed(config);
    updateOnekoSpeedControl();
}

// Valor visible del slider de oneko; deshabilitado si el gato está desactivado
function updateOnekoSpeedControl() {
    const slider = document.getElementById('onekoSpeed');
    document.getElementById('onekoSpeedValue').textContent = slider.value;
    slider.disabled = !document.getElementById('enableOneko').checked;
}

// Obtener configuración del formulario
function getFormConfig() {
    const config = {
        images: {},
        features: {}
    };
    
    // Tema seleccionado
    const themeSelect = document.getElementById('selectedTheme');
    config.selectedTheme = themeSelect ? themeSelect.value : 'default';
    
    // Auto-theme
    const enableAutoThemeCheckbox = document.getElementById('enableAutoTheme');
    config.enableAutoTheme = enableAutoThemeCheckbox ? enableAutoThemeCheckbox.checked : false;
    
    // Imágenes (campos vacíos = sin personalización)
    Object.keys(DEFAULT_CONFIG.images).forEach(key => {
        const input = document.getElementById(key);
        if (input) {
            config.images[key] = input.value.trim(); // Permitir campos vacíos
        }
    });
    
    // Fuente
    const fontSelect = document.getElementById('fontFamily');
    const customFontInput = document.getElementById('customFont');
    const enableCustomFontCheckbox = document.getElementById('enableCustomFont');
    
    if (enableCustomFontCheckbox && !enableCustomFontCheckbox.checked) {
        // Si la fuente personalizada está deshabilitada, usar fuente por defecto de Moodle
        config.fontFamily = '';
    } else if (fontSelect.value === 'custom') {
        config.fontFamily = customFontInput.value.trim() || '';
    } else {
        config.fontFamily = fontSelect.value;
    }
    
    // Color de navbar
    const navbarColorInput = document.getElementById('navbarColor');
    let navbarColor = navbarColorInput ? navbarColorInput.value.trim() : '#213C70';
    // Validar que sea un color hexadecimal válido
    if (!/^#[0-9A-Fa-f]{6}$/.test(navbarColor)) {
        navbarColor = '#213C70'; // Color por defecto si no es válido
    }
    config.navbarColor = navbarColor;
    
    // Textos y URLs a ocultar
    const textsValue = document.getElementById('textsToHide').value.trim();
    config.textsToHide = textsValue ? textsValue.split(',').map(text => text.trim()).filter(text => text) : [];
        
    const urlsValue = document.getElementById('urlsToHide').value.trim();
    config.urlsToHide = urlsValue ? urlsValue.split(',').map(url => url.trim()).filter(url => url) : [];
    
    // Features
    Object.keys(DEFAULT_CONFIG.features).forEach(key => {
        const checkbox = document.getElementById(key);
        if (checkbox) config.features[key] = checkbox.checked;
    });

    config.onekoSpeed = onekoSpeed({ onekoSpeed: document.getElementById('onekoSpeed').value });
    
    return config;
}

// Vista previa de imagen
function showImagePreview(url) {
    const modal = document.getElementById('previewModal');
    const previewImg = document.getElementById('previewImage');
    const previewError = document.getElementById('previewError');
    
    previewError.style.display = 'none';
    previewImg.style.display = 'block';

    // Sanitize the URL before using it
    let safeUrl = '';
    const trimmed = (url || '').trim();

    // Normalize and allow a set of safe protocols: http(s), data, blob, file and known extension schemes
    try {
        let urlToParse = trimmed;

        // Handle protocol-relative URLs (//example.com) -> assume https
        if (urlToParse.startsWith('//')) {
            urlToParse = 'https:' + urlToParse;
        }

        // Handle schemeless URLs like 'www.example.com/path' -> assume https
        // Only do this when it looks like a hostname (contains a dot and no spaces)
        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(urlToParse) && /\./.test(urlToParse) && !/\s/.test(urlToParse)) {
            urlToParse = 'https://' + urlToParse;
        }

        const parsedUrl = new URL(urlToParse, window.location.origin);

        // Allow listed safe protocols
        const safeProtocols = new Set(['http:', 'https:', 'data:', 'blob:', 'file:', 'chrome-extension:', 'moz-extension:', 'ms-browser-extension:']);

        if (safeProtocols.has(parsedUrl.protocol)) {
            // For file: URLs, keep the original input if the browser permits it; otherwise parsedUrl.href may be useful
            safeUrl = parsedUrl.href;
        } else {
            safeUrl = '';
        }
    } catch (e) {
        // Invalid URL -> leave safeUrl empty
        safeUrl = '';
    }

    // If the URL is not safe, show error
    if (!safeUrl) {
        previewImg.style.display = 'none';
        previewError.style.display = 'block';
        previewError.textContent = 'Error: URL inválida o no permitida. Solo se permiten imágenes de http(s), data:, blob:, file: o URIs de extensión conocidos.';
        modal.style.display = 'block';
        return;
    }
    
    previewImg.onload = () => {
        modal.style.display = 'block';
    };
    
    previewImg.onerror = () => {
        previewImg.style.display = 'none';
        previewError.style.display = 'block';
        previewError.textContent = 'Error: No se pudo cargar la imagen. Verifica la URL.';
        modal.style.display = 'block';
    };
    
    previewImg.src = safeUrl;
}

// Exportar configuración
function exportConfig(config) {
    const dataStr = JSON.stringify(config, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = 'moodle-config.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
}

// Importar configuración
function importConfig(file) {
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const config = JSON.parse(e.target.result);
            
            // Validar estructura básica
            if (!config.images || !config.features) {
                throw new Error('Archivo de configuración inválido');
            }
            
            // Fusionar con configuración por defecto para campos faltantes
            const mergedConfig = {
                ...DEFAULT_CONFIG,
                ...config,
                images: { ...DEFAULT_CONFIG.images, ...config.images },
                features: { ...DEFAULT_CONFIG.features, ...config.features }
            };
            
            fillForm(mergedConfig);
            await saveConfig(mergedConfig);
            showStatus('✅ Configuración importada exitosamente', 'success');
            
        } catch (error) {
            showStatus('❌ Error al importar configuración: ' + error.message, 'error');
        }
    };
    reader.readAsText(file);
}

// Inicialización cuando se carga la página
document.addEventListener('DOMContentLoaded', async () => {
    // Cargar configuración actual
    const config = await loadConfig();
    const customOption = document.querySelector('#selectedTheme option[value="custom"]');
    for (const [key, theme] of Object.entries(PREDEFINED_THEMES)) {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = theme.name;
        customOption.before(option);
    }
    fillForm(config);
    
    // Event listeners
    
    // Guardar configuración
    document.getElementById('saveConfig').addEventListener('click', async () => {
        const config = getFormConfig();
        const success = await saveConfig(config);
        
        if (success) {
            showStatus('Configuración guardada correctamente', 'success');
            // Notificar a content script para actualizar. Chrome no inyecta el content script en las
            // pestañas que ya estaban abiertas al instalar o recargar la extensión: ahí el mensaje falla
            // («Receiving end does not exist») y el cambio solo se ve al recargar la página.
            let unreached = 0;
            try {
                const tabs = await browser.tabs.query({ url: "https://moodle.unizar.es/*" });
                for (const tab of tabs) {
                    try {
                        await browser.tabs.sendMessage(tab.id, { action: 'updateConfig', config });
                    } catch (msgError) {
                        unreached++;
                        console.log(`No se pudo enviar mensaje a la pestaña ${tab.id}:`, msgError);
                        // Continuar con otras pestañas si hay error en una
                    }
                }
            } catch (error) {
                console.log('Error al buscar tabs de Moodle:', error);
                // No afecta a la funcionalidad principal, solo es una notificación
            }
            if (unreached > 0) {
                showStatus('Configuración guardada. Recarga Moodle para ver los cambios', 'info', 6000);
            }
        } else {
            showStatus('❌ Error al guardar la configuración', 'error');
        }
    });
    
    // Restaurar valores por defecto
    document.getElementById('resetConfig').addEventListener('click', async () => {
        if (confirm('¿Estás seguro de que quieres restaurar la configuración por defecto?')) {
            fillForm(DEFAULT_CONFIG);
            await saveConfig(DEFAULT_CONFIG);
            showStatus('Configuración restaurada a valores por defecto', 'info');
        }
    });
    
    // Exportar configuración
    document.getElementById('exportConfig').addEventListener('click', () => {
        const config = getFormConfig();
        exportConfig(config);
        showStatus('📤 Configuración exportada', 'success');
    });
    
    // Importar configuración
    document.getElementById('importConfig').addEventListener('click', () => {
        document.getElementById('importFile').click();
    });
    
    document.getElementById('importFile').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            importConfig(file);
        }
    });
    
    // Manejar selector de temas predeterminados
    document.getElementById('selectedTheme').addEventListener('change', (e) => {
        const selectedTheme = e.target.value;
        if (selectedTheme !== 'custom' && PREDEFINED_THEMES[selectedTheme]) {
            const theme = PREDEFINED_THEMES[selectedTheme];
            
            // Aplicar imágenes del tema
            Object.keys(theme.images).forEach(key => {
                const input = document.getElementById(key);
                if (input) input.value = theme.images[key];
            });
            
            // Aplicar fuente del tema
            const fontSelect = document.getElementById('fontFamily');
            const customFontInput = document.getElementById('customFont');
            fontSelect.value = theme.fontFamily;
            customFontInput.style.display = 'none';
            
            // Aplicar color de navbar del tema
            const navbarColorInput = document.getElementById('navbarColor');
            const navbarColorPreview = document.getElementById('navbarColorPreview');
            if (navbarColorInput && theme.navbarColor) {
                navbarColorInput.value = theme.navbarColor;
                if (navbarColorPreview) {
                    navbarColorPreview.style.backgroundColor = theme.navbarColor;
                }
            }
            
            // Aplicar features del tema
            if (theme.features) {
                Object.keys(theme.features).forEach(featureKey => {
                    const checkbox = document.getElementById(featureKey);
                    if (checkbox) {
                        checkbox.checked = theme.features[featureKey];
                        
                        // Manejar casos especiales
                        if (featureKey === 'enableOneko') updateOnekoSpeedControl();
                        if (featureKey === 'enableCustomFont') {
                            const fontSection = document.getElementById('fontSection');
                            if (fontSection) {
                                fontSection.style.opacity = checkbox.checked ? '1' : '0.5';
                                fontSection.style.pointerEvents = checkbox.checked ? 'auto' : 'none';
                            }
                        }
                    }
                });
            }
        }
    });

    // Manejar checkbox de fuente personalizada
    document.getElementById('enableCustomFont').addEventListener('change', (e) => {
        const fontSection = document.getElementById('fontSection');
        const isEnabled = e.target.checked;
        
        if (fontSection) {
            fontSection.style.opacity = isEnabled ? '1' : '0.5';
            fontSection.style.pointerEvents = isEnabled ? 'auto' : 'none';
        }
    });

    // Slider de velocidad de oneko
    document.getElementById('onekoSpeed').addEventListener('input', updateOnekoSpeedControl);
    document.getElementById('enableOneko').addEventListener('change', updateOnekoSpeedControl);

    // Manejar fuente personalizada
    document.getElementById('fontFamily').addEventListener('change', (e) => {
        const customFontInput = document.getElementById('customFont');
        if (e.target.value === 'custom') {
            customFontInput.style.display = 'block';
            customFontInput.focus();
        } else {
            customFontInput.style.display = 'none';
        }
    });

    // Manejar checkbox de auto-tema
    document.getElementById('enableAutoTheme').addEventListener('change', (e) => {
        const isEnabled = e.target.checked;
        const themeSelect = document.getElementById('selectedTheme');
        
        if (isEnabled) {
            showStatus('Tema aleatorio activado. Los cambios se aplicarán al refrescar Moodle.', 'info', 4000);
            // Deshabilitar selector de tema cuando auto-tema está activo
            if (themeSelect) {
                themeSelect.disabled = true;
                themeSelect.style.opacity = '0.5';
            }
        } else {
            // Habilitar selector de tema cuando auto-tema está inactivo
            if (themeSelect) {
                themeSelect.disabled = false;
                themeSelect.style.opacity = '1';
            }
        }
    });

    // Manejar menú colapsable de configuración avanzada
    document.getElementById('advancedConfigHeader').addEventListener('click', () => {
        const content = document.getElementById('advancedConfigContent');
        const toggleIcon = document.querySelector('#advancedConfigHeader .toggle-icon');
        
        if (content.style.display === 'none' || content.style.display === '') {
            content.style.display = 'block';
            toggleIcon.textContent = '▲';
            toggleIcon.style.transform = 'rotate(180deg)';
        } else {
            content.style.display = 'none';
            toggleIcon.textContent = '▼';
            toggleIcon.style.transform = 'rotate(0deg)';
        }
    });
    
    // Botones de vista previa
    document.querySelectorAll('.preview-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = e.target.dataset.target;
            const input = document.getElementById(target);
            const url = input.value.trim();
            
            if (url) {
                showImagePreview(url);
            } else {
                showStatus('⚠️ Ingresa una URL válida primero', 'error', 2000);
            }
        });
    });
    
    // Modal de vista previa
    const modal = document.getElementById('previewModal');
    const closeBtn = document.querySelector('.close');
    
    closeBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });
    
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
    
    // Manejar vista previa del color de navbar
    const navbarColorInput = document.getElementById('navbarColor');
    const navbarColorPreview = document.getElementById('navbarColorPreview');
    if (navbarColorInput && navbarColorPreview) {
        navbarColorInput.addEventListener('input', (e) => {
            const color = e.target.value.trim();
            if (/^#[0-9A-Fa-f]{6}$/.test(color)) {
                navbarColorPreview.style.backgroundColor = color;
                e.target.style.borderColor = '#ccc';
                // La imagen de la barra (en mosaico) tapa el color: si se elige un color a mano, se quita.
                // Elegir un tema la vuelve a poner.
                const navbarBgInput = document.getElementById('navbarBg');
                if (navbarBgInput) navbarBgInput.value = '';
            } else {
                e.target.style.borderColor = '#ff0000';
            }
        });
    }

    // Atajos de teclado
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.key === 's') {
            e.preventDefault();
            document.getElementById('saveConfig').click();
        }
        if (e.key === 'Escape') {
            modal.style.display = 'none';
        }
    });

    // Inicializar menú de configuración avanzada como colapsado
    const advancedContent = document.getElementById('advancedConfigContent');
    const toggleIcon = document.querySelector('#advancedConfigHeader .toggle-icon');
    if (advancedContent && toggleIcon) {
        advancedContent.style.display = 'none';
        toggleIcon.textContent = '▼';
        toggleIcon.style.transform = 'rotate(0deg)';
    }
    
    // Aplicar estado inicial del selector de tema basado en auto-tema
    const themeSelect = document.getElementById('selectedTheme');
    const enableAutoThemeCheckbox = document.getElementById('enableAutoTheme');
    if (themeSelect && enableAutoThemeCheckbox && enableAutoThemeCheckbox.checked) {
        themeSelect.disabled = true;
        themeSelect.style.opacity = '0.5';
    }
    
    showStatus('Configuración cargada', 'info', 2000);
});