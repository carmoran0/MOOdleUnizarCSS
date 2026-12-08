#!/usr/bin/env node
/**
 * Script de sincronización de temas
 * Copia PREDEFINED_THEMES de options.js a background.js y al userscript
 * 
 * Uso: node sync-themes.js
 */

const fs = require('fs');
const path = require('path');

const FEXTENSION_DIR = path.join(__dirname, 'fextension');
const OPTIONS_JS = path.join(FEXTENSION_DIR, 'options.js');
const BACKGROUND_JS = path.join(FEXTENSION_DIR, 'background.js');
const USERSCRIPT_JS = path.join(__dirname, 'MOOdle-Unizar-Personalizado.user.js');
const CONTENT_JS = path.join(FEXTENSION_DIR, 'content.js');

console.log('Sincronizando temas desde options.js...\n');

try {
    // Leer todos los archivos
    const [optionsContent, backgroundContent, contentContent] = [
        fs.readFileSync(OPTIONS_JS, 'utf8'),
        fs.readFileSync(BACKGROUND_JS, 'utf8'),
        fs.readFileSync(CONTENT_JS, 'utf8')
    ];
    let userscriptContent = fs.readFileSync(USERSCRIPT_JS, 'utf8');
    
    // Extraer PREDEFINED_THEMES de options.js
    const themesMatch = optionsContent.match(/const PREDEFINED_THEMES = \{[\s\S]*?\n\};/);
    
    if (!themesMatch) {
        console.error('Error: No se pudo encontrar PREDEFINED_THEMES en options.js');
        process.exit(1);
    }
    
    console.log('✓ PREDEFINED_THEMES extraído de options.js');
    
    let hasChanges = false;
    
    // ============================================
    // 1. Sincronizar a background.js (sin cambios)
    // ============================================
    const backgroundMatch = backgroundContent.match(/const PREDEFINED_THEMES = \{[\s\S]*?\n\};/);
    
    if (!backgroundMatch) {
        console.error('Error: No se pudo encontrar PREDEFINED_THEMES en background.js');
        process.exit(1);
    }
    
    const updatedBackground = backgroundContent.replace(
        backgroundMatch[0],
        () => themesMatch[0]
    );
    
    if (updatedBackground !== backgroundContent) {
        fs.writeFileSync(BACKGROUND_JS, updatedBackground, 'utf8');
        console.log('✓ background.js actualizado');
        hasChanges = true;
    } else {
        console.log('○ background.js sin cambios');
    }
    
    // ============================================
    // 2. Sincronizar al userscript (transformando URLs)
    // ============================================
    const userscriptMatch = userscriptContent.match(/const PREDEFINED_THEMES = \{[\s\S]*?\n\};/);
    
    if (!userscriptMatch) {
        console.error('Error: No se pudo encontrar PREDEFINED_THEMES en el userscript');
        process.exit(1);
    }
    
    // Transformar chrome.runtime.getURL() a URLs de GitHub
    let userscriptThemes = themesMatch[0]
        .replace(/chrome\.runtime\.getURL\("assets\//g, '`${GITHUB_BASE}/assets/')
        .replace(/chrome\.runtime\.getURL\("([^"]+)"\)/g, '`${GITHUB_ASSETS}/$1`')
        .replace(/"\)/g, '`');
    
    let updatedUserscript = userscriptContent.replace(
        userscriptMatch[0],
        () => userscriptThemes
    );

    // ============================================
    // 3. Bloque compartido content.js → userscript (entre marcadores, tal cual)
    // ============================================
    const sharedRe = /^[ \t]*\/\/ ==SHARED-START==[^\r\n]*[\s\S]*?\/\/ ==SHARED-END==/m;
    const contentShared = contentContent.match(sharedRe);
    if (!contentShared) {
        console.error('Error: No se encontraron los marcadores SHARED-START/SHARED-END en content.js');
        process.exit(1);
    }
    if (!updatedUserscript.match(sharedRe)) {
        console.error('Error: No se encontraron los marcadores SHARED-START/SHARED-END en el userscript');
        process.exit(1);
    }
    // El bloque compartido no puede depender de APIs de extensión
    if (/\b(chrome|browser)\.|\bGM_/.test(contentShared[0])) {
        console.error('Error: el bloque compartido de content.js no puede usar chrome./browser./GM_');
        process.exit(1);
    }
    // Respetar los saltos de línea del userscript
    const eol = updatedUserscript.includes('\r\n') ? '\r\n' : '\n';
    const sharedBlock = contentShared[0].replace(/\r?\n/g, eol);
    updatedUserscript = updatedUserscript.replace(sharedRe, () => sharedBlock);
    console.log('✓ bloque compartido extraído de content.js');
    
    if (updatedUserscript !== userscriptContent) {
        fs.writeFileSync(USERSCRIPT_JS, updatedUserscript, 'utf8');
        console.log('✓ userscript actualizado (URLs transformadas a GitHub)');
        hasChanges = true;
    } else {
        console.log('○ userscript sin cambios');
    }
    
    // ============================================
    // Resumen final
    // ============================================
    if (hasChanges) {
        console.log('\n✓ Sincronización completada exitosamente!');
        console.log('\nArchivos sincronizados:');
        console.log('  - options.js (fuente) → background.js');
        console.log('  - options.js (fuente) → userscript (con URLs transformadas)');
        console.log('  - content.js (bloque SHARED) → userscript');
    } else {
        console.log('\n✓ Todos los temas ya están sincronizados (sin cambios).');
    }
    
    console.log('\nRecuerda: Siempre edita los temas en options.js y ejecuta este script.');
    
} catch (error) {
    console.error('Error durante la sincronización:', error.message);
    process.exit(1);
}
