#!/usr/bin/env node
// Puente MCP (stdio) entre un agente de IA y la extensión Moodle Unizar 2. No habla con Moodle: anuncia
// las herramientas de src/agent/tools.js y reenvía cada llamada a la extensión, que la ejecuta con la
// sesión del navegador, por un WebSocket en 127.0.0.1. Solo lee o escribe archivos locales para
// guardar_borrador (subir) y descargar_archivo (guardar).
//
// Cada sesión del agente lanza su puente, pero la extensión solo se conecta a un puerto: el primero lo ocupa
// y los demás le pasan sus llamadas; si se cierra, otro ocupa el puerto y la extensión se reconecta a él.
//
// Uso: MOODLE_MCP_KEY=<clave de las opciones de la extensión> node mcp/server.mjs
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { WebSocket, WebSocketServer } from 'ws';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AGENT_PORT, TOOLS } from '../src/agent/tools.js';

const KEY = process.env.MOODLE_MCP_KEY;
if (!/^[0-9a-f]{48}$/.test(KEY ?? '')) {
    console.error('Falta MOODLE_MCP_KEY: actívala en las opciones de la extensión (Avanzado → Agente de IA) y copia el comando.');
    process.exit(1);
}
const PORT = Number(process.env.MOODLE_MCP_PORT) || AGENT_PORT; // otro puerto: solo para los tests
const WAIT_EXTENSION = 70_000; // el background de Firefox puede tardar hasta una alarma (30-60 s) en volver
const CALL_TIMEOUT = 5 * 60_000;
const MAX_UPLOAD = 100 * 2 ** 20;
const MAX_PAYLOAD = 200 * 2 ** 20;
// Con esto se identifica otro puente. Va el hash y no la clave: aún no se sabe quién ocupa el puerto
const PEER_AUTH = `Bearer ${createHash('sha256').update(KEY).digest('hex')}`;
// Un navegador siempre manda Origin en un WebSocket: una web no puede pasar por puente
const isPeer = (req) => req.headers.origin === undefined && req.headers.authorization === PEER_AUTH;

let extension = null; // WebSocket de la extensión que respondió con la clave, o del puente que ocupa el puerto
let waiting = [];
const pending = new Map();
let nextId = 1;

function useExtension(ws) {
    if (extension && extension !== ws) extension.close();
    extension = ws;
    waiting.splice(0).forEach((resolve) => resolve());
}

function onResult(ws, msg) {
    if (ws !== extension || !pending.has(msg.id)) return;
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error)) : resolve(msg.result);
}

function onClose(ws) {
    if (ws !== extension) return;
    extension = null;
    for (const { reject } of pending.values()) reject(new Error('Se cerró la conexión con la extensión'));
    pending.clear();
}

function listen() {
    const wss = new WebSocketServer({
        host: '127.0.0.1',
        port: PORT,
        maxPayload: MAX_PAYLOAD,
        // Solo páginas de extensión (una web no puede falsificar el Origin y conectarse para recibir llamadas) u otro puente
        verifyClient: ({ origin, req }) => {
            const ok = /^(chrome|moz)-extension:\/\//.test(origin ?? '') || isPeer(req);
            if (!ok) console.error(`Conexión rechazada (Origin ${origin ?? 'ninguno'})`);
            return ok;
        },
    });
    wss.on('error', (e) => {
        if (e.code === 'EADDRINUSE') return joinPeer();
        console.error(e);
        process.exit(1);
    });
    wss.on('connection', (ws, req) => {
        const peer = isPeer(req);
        ws.on('error', () => {}); // siempre le sigue 'close'
        ws.send(JSON.stringify({ type: 'hello', key: KEY }));
        ws.on('message', async (data) => {
            let msg;
            try {
                msg = JSON.parse(data);
            } catch {
                return ws.close();
            }
            if (peer) {
                if (msg.type !== 'call') return;
                const reply = await callExtension(msg.name, msg.args).then((result) => ({ result }), (e) => ({ error: e.message }));
                ws.send(JSON.stringify({ type: 'result', id: msg.id, ...reply }), () => {}); // puede haberse cerrado
            } else if (msg.type === 'ready') {
                console.error(`Extensión conectada (${msg.browser})`);
                useExtension(ws);
            } else if (msg.type === 'result') {
                onResult(ws, msg);
            }
        });
        ws.on('close', () => onClose(ws));
    });
}

// El puerto está ocupado: si es otro puente con la misma clave, hace de extensión para este
function joinPeer() {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}`, {
        headers: { authorization: PEER_AUTH }, maxPayload: MAX_PAYLOAD, handshakeTimeout: 5000,
    });
    ws.on('error', (e) => console.error(`Puerto ${PORT} ocupado: ${e.message}`)); // siempre le sigue 'close'
    ws.on('message', (data) => {
        let msg;
        try {
            msg = JSON.parse(data);
        } catch {
            return ws.close();
        }
        if (msg.type === 'hello') msg.key === KEY ? useExtension(ws) : ws.close();
        else if (msg.type === 'result') onResult(ws, msg);
    });
    ws.on('close', () => {
        onClose(ws);
        setTimeout(listen, 500);
    });
}

listen();
setInterval(() => extension?.send('{"type":"ping"}'), 20_000).unref();

async function connectedExtension() {
    if (extension) return extension;
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            waiting = waiting.filter((r) => r !== done);
            reject(new Error(`La extensión no está conectada: abre Chrome o Firefox con Moodle Unizar 2 y activa «Agente de IA» en sus opciones (Avanzado). Si ya lo está, otro programa o un puente con otra clave ocupa el puerto ${PORT}.`));
        }, WAIT_EXTENSION);
        const done = () => { clearTimeout(timer); resolve(); };
        waiting.push(done);
    });
    return extension;
}

async function callExtension(name, args) {
    const ws = await connectedExtension();
    const id = nextId++;
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${name}: sin respuesta de la extensión`)); }, CALL_TIMEOUT);
        pending.set(id, {
            resolve: (v) => { clearTimeout(timer); resolve(v); },
            reject: (e) => { clearTimeout(timer); reject(e); },
        });
        ws.send(JSON.stringify({ type: 'call', id, name, args }));
    });
}

// Los archivos locales los lee y escribe el puente: la extensión no tiene acceso al disco
function readUploads(paths = []) {
    return paths.map((p) => {
        const data = readFileSync(p);
        if (data.length > MAX_UPLOAD) throw new Error(`${p}: más de 100 MB`);
        return { name: path.basename(p), base64: data.toString('base64') };
    });
}

function saveDownload(file, folder) {
    const dir = folder || path.join(tmpdir(), 'moodle-unizar');
    mkdirSync(dir, { recursive: true });
    const target = path.join(dir, path.basename(file.name) || 'archivo');
    writeFileSync(target, Buffer.from(file.base64, 'base64'));
    return { ruta: target, nombre: file.name, mime: file.mime, tamaño: file.size };
}

async function run(name, args) {
    if (name === 'guardar_borrador') return callExtension(name, { ...args, archivos: readUploads(args.archivos) });
    if (name === 'descargar_archivo') return saveDownload(await callExtension(name, { url: args.url }), args.carpeta);
    return callExtension(name, args);
}

const server = new Server({ name: 'moodle-unizar', version: '1.0.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    if (!TOOLS.some((t) => t.name === params.name)) {
        return { isError: true, content: [{ type: 'text', text: `Herramienta desconocida: ${params.name}` }] };
    }
    try {
        const result = await run(params.name, params.arguments ?? {});
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 1) }] };
    } catch (e) {
        return { isError: true, content: [{ type: 'text', text: e.message }] };
    }
});
// El agente se fue: sin esto el WebSocket mantiene vivo el proceso y el puerto ocupado
for (const event of ['end', 'close']) process.stdin.on(event, () => process.exit(0));
await server.connect(new StdioServerTransport());
