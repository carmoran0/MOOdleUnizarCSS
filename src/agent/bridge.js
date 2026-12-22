// Conexión del background con el puente MCP local (mcp/server.mjs) por WebSocket en 127.0.0.1.
// Solo con el agente activado en las opciones (storage.local `agentKey`). El puente demuestra que lo
// configuró el usuario enviando esa clave; hasta entonces no se atiende ninguna llamada.
import { hasConsent } from './consent.js';
import { AGENT_PORT } from './tools.js';
import { HANDLERS } from './handlers.js';
import { forgetToken } from './moodle-ws.js';

const ext = () => globalThis.browser ?? globalThis.chrome;
const ALARM = 'agent-reconnect';

let socket = null;
let ready = false;

// null si el agente está desactivado o falta el permiso de datos (retirado en about:addons, o activado en la
// 2.4.0, que no lo pedía). La clave se conserva: al dar el permiso sigue valiendo el comando ya configurado.
async function agentKey() {
    const { agentKey: key } = await ext().storage.local.get('agentKey');
    return key && await hasConsent() ? key : null;
}

async function handle(ws, msg) {
    const handler = Object.hasOwn(HANDLERS, msg.name) ? HANDLERS[msg.name] : null;
    let reply;
    try {
        if (!handler) throw new Error(`herramienta desconocida: ${msg.name}`);
        reply = { type: 'result', id: msg.id, result: await handler(msg.args ?? {}) };
    } catch (e) {
        reply = { type: 'result', id: msg.id, error: e?.message || String(e) };
    }
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(reply));
}

async function connect() {
    const key = await agentKey();
    if (!key || socket) return;
    const ws = new WebSocket(`ws://127.0.0.1:${AGENT_PORT}`);
    socket = ws;
    ready = false;
    ws.onclose = () => {
        if (socket !== ws) return;
        socket = null;
        ready = false;
        setTimeout(connect, 5000); // mientras siga vivo el background; si no, la alarma
    };
    ws.onmessage = (event) => {
        let msg;
        try {
            msg = JSON.parse(event.data);
        } catch {
            return ws.close();
        }
        if (!ready) {
            if (msg.type !== 'hello' || msg.key !== key) return ws.close();
            ready = true;
            ws.send(JSON.stringify({ type: 'ready', browser: navigator.userAgent.includes('Firefox') ? 'firefox' : 'chrome' }));
        } else if (msg.type === 'ping') {
            ws.send('{"type":"pong"}'); // mensajes cada 20 s: Chrome no duerme el service worker
        } else if (msg.type === 'call') {
            handle(ws, msg);
        }
    };
}

async function sync() {
    socket?.close();
    socket = null;
    ready = false;
    if (await agentKey()) {
        ext().alarms.create(ALARM, { periodInMinutes: 0.5 });
        connect();
    } else {
        ext().alarms.clear(ALARM);
        forgetToken();
    }
}

export function startAgent() {
    ext().alarms.onAlarm.addListener((alarm) => {
        if (alarm.name === ALARM) connect();
    });
    ext().storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && 'agentKey' in changes) sync();
    });
    ext().permissions.onAdded.addListener(sync);
    ext().permissions.onRemoved.addListener(sync);
    ext().runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.action === 'agentStatus') sendResponse({ connected: ready });
    });
    sync();
}
