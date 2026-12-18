#!/usr/bin/env node
// Puente MCP (stdio) entre un agente de IA y la extensión Moodle Unizar 2. No habla con Moodle: anuncia
// las herramientas de src/agent/tools.js y reenvía cada llamada a la extensión, que la ejecuta con la
// sesión del navegador, por un WebSocket en 127.0.0.1. Solo lee o escribe archivos locales para
// guardar_borrador (subir) y descargar_archivo (guardar).
//
// Uso: MOODLE_MCP_KEY=<clave de las opciones de la extensión> node mcp/server.mjs
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { WebSocketServer } from 'ws';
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

let extension = null; // WebSocket de la extensión que respondió con la clave
let waiting = [];
const pending = new Map();
let nextId = 1;

// Solo páginas de extensión: una web no puede falsificar el Origin y conectarse para recibir llamadas
const wss = new WebSocketServer({
    host: '127.0.0.1',
    port: PORT,
    maxPayload: 200 * 2 ** 20,
    verifyClient: ({ origin }) => {
        const ok = /^(chrome|moz)-extension:\/\//.test(origin ?? '');
        if (!ok) console.error(`Conexión rechazada (Origin ${origin ?? 'ninguno'})`);
        return ok;
    },
});
wss.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Puerto ${PORT} ocupado: ¿hay otro servidor MCP de Moodle en marcha?` : e);
    process.exit(1);
});
wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'hello', key: KEY }));
    ws.on('message', (data) => {
        let msg;
        try {
            msg = JSON.parse(data);
        } catch {
            return ws.close();
        }
        if (msg.type === 'ready') {
            if (extension && extension !== ws) extension.close();
            extension = ws;
            console.error(`Extensión conectada (${msg.browser})`);
            waiting.splice(0).forEach((resolve) => resolve());
        } else if (msg.type === 'result' && ws === extension && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            msg.error ? reject(new Error(msg.error)) : resolve(msg.result);
        }
    });
    ws.on('close', () => {
        if (ws !== extension) return;
        extension = null;
        for (const { reject } of pending.values()) reject(new Error('Se cerró la conexión con la extensión'));
        pending.clear();
    });
});
setInterval(() => extension?.send('{"type":"ping"}'), 20_000).unref();

async function connectedExtension() {
    if (extension) return extension;
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            waiting = waiting.filter((r) => r !== done);
            reject(new Error('La extensión no está conectada: abre Chrome o Firefox con Moodle Unizar 2 y activa «Agente de IA» en sus opciones (Avanzado).'));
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
await server.connect(new StdioServerTransport());
