// Función optimizada para añadir párrafo personalizado
export function addCustomParagraph(config) {
    if (!config.features.enableCustomParagraph) return;

    const bannerElement = document.querySelector(config.selectors.banner);
    if (!bannerElement || bannerElement.querySelector('.custom-info-paragraph')) return;

    const customParagraph = document.createElement('div');
    customParagraph.className = 'custom-info-paragraph';
    customParagraph.innerHTML = `
            <div>"Moodle Unizar 2: mejoras para el Moodle" HECHO con amor</div>
            <br>
            <a href="https://github.com/carmoran0/MOOdleUnizarCSS/issues" target="_blank" class="custom-suggestions-link">
                Sugerencias y reportes
            </a>
        `;

    bannerElement.insertBefore(customParagraph, bannerElement.firstChild);
}
