// Background de la extensión: tema aleatorio para el auto-tema (no toca storage) y puente del agente de IA
import { randomTheme } from '../themes.js';
import { startAgent } from '../agent/bridge.js';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'getRandomTheme') {
        sendResponse(randomTheme());
    }
});

startAgent();
