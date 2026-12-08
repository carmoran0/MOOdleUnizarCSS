// Background de la extensión: tema aleatorio para el auto-tema (no toca storage)
import { randomTheme } from '../themes.js';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'getRandomTheme') {
        sendResponse(randomTheme());
    }
});
