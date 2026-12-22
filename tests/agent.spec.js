import { test, expect } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isReadOnlyCall, TOOLS } from '../src/agent/tools.js';
import { extractToken, flattenArgs } from '../src/agent/moodle-ws.js';
import { text } from '../src/agent/handlers.js';
import { Client } from '../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';
import WebSocket from '../mcp/node_modules/ws/wrapper.mjs';

// Sin navegador: lógica pura y el puente mcp/server.mjs con una extensión simulada
test.skip(({ browserName }) => browserName !== 'chromium', 'no depende del navegador');

test('moodle_call solo deja funciones de lectura sin rastro, sin intentos de cuestionario ni tokens', () => {
  for (const ok of ['core_course_get_contents', 'core_calendar_get_calendar_monthly_view', 'mod_quiz_get_user_attempts',
    'mod_quiz_get_attempt_review', 'core_course_search_courses', 'core_course_check_updates']) {
    expect(isReadOnlyCall(ok), ok).toBe(true);
  }
  for (const bad of ['mod_assign_save_submission', 'core_message_send_instant_messages', 'mod_resource_view_resource',
    'mod_quiz_get_attempt_data', 'mod_quiz_get_attempt_summary', 'mod_quiz_start_attempt', 'mod_lesson_get_page_data',
    'tool_mobile_get_autologin_key', 'core_calendar_get_calendar_export_token', 'x; drop', undefined]) {
    expect(isReadOnlyCall(bad), String(bad)).toBe(false);
  }
});

test('flattenArgs usa la sintaxis de PHP de Moodle REST', () => {
  const params = flattenArgs({ courseids: [5, 7], plugindata: { onlinetext_editor: { text: 'a&b', format: 1 } }, newest: true, skip: null });
  expect([...params]).toEqual([
    ['courseids[0]', '5'], ['courseids[1]', '7'],
    ['plugindata[onlinetext_editor][text]', 'a&b'], ['plugindata[onlinetext_editor][format]', '1'],
    ['newest', '1'],
  ]);
});

test('extractToken lee el token del enlace de launch.php', () => {
  const token = 'a'.repeat(28) + '1360';
  const href = `moodlemobile://token=${btoa(`${'f'.repeat(32)}:::${token}`)}`;
  expect(extractToken(`<a href="${href}" id="launchapp">Click</a>`)).toBe(token);
  expect(extractToken(`<a href="moodlemobile://token=${btoa('x:::no-es-token')}">`)).toBeNull();
  expect(extractToken('<html>login</html>')).toBeNull();
});

test('text pasa HTML de Moodle a texto', () => {
  expect(text('<p>Hola&nbsp;<b>mundo</b></p><script>x()</script><p>a &amp; b</p>')).toBe('Hola mundo\na & b');
});

test('cada herramienta tiene esquema de objeto y anotaciones', () => {
  expect(TOOLS).toHaveLength(16);
  for (const t of TOOLS) {
    expect(t.inputSchema.type).toBe('object');
    expect(t.annotations.readOnlyHint, t.name).toBe(!['guardar_borrador', 'enviar_para_calificar'].includes(t.name));
  }
});

test.describe('puente mcp/server.mjs', () => {
  const KEY = 'ab'.repeat(24);
  const PORT = 47700 + Math.floor(Math.random() * 200);
  let client, dir;

  const serverEnv = (port) => ({ ...process.env, MOODLE_MCP_KEY: KEY, MOODLE_MCP_PORT: String(port) });
  async function startServer(port) {
    const c = new Client({ name: 'test', version: '1' });
    await c.connect(new StdioClientTransport({
      command: process.execPath, args: ['mcp/server.mjs'], env: serverEnv(port), stderr: 'ignore',
    }));
    return c;
  }

  test.beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'moodle-mcp-'));
    client = await startServer(PORT);
  });
  test.afterAll(async () => {
    await client?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  // Extensión simulada: comprueba la clave del hello y responde según `reply`
  function fakeExtension(reply, { port = PORT, ...options } = {}) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`, { origin: 'chrome-extension://abcdefghijklmnop', ...options });
    const hello = new Promise((resolve, reject) => {
      ws.on('error', reject);
      ws.on('unexpected-response', (_, res) => reject(new Error(`HTTP ${res.statusCode}`)));
      ws.on('message', async (data) => {
        const msg = JSON.parse(data);
        if (msg.type === 'hello') {
          ws.send(JSON.stringify({ type: 'ready', browser: 'test' }));
          resolve(msg);
        } else if (msg.type === 'call') {
          ws.send(JSON.stringify({ type: 'result', id: msg.id, ...await reply(msg) }));
        }
      });
    });
    return { ws, hello };
  }

  test('anuncia las herramientas, manda la clave y reenvía llamadas y errores', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(TOOLS.map((t) => t.name));

    const { ws, hello } = fakeExtension(async (msg) => msg.name === 'notas'
      ? { error: 'gradereport_overview_get_course_grades: nopermissions' }
      : { result: { recibido: msg.name, args: msg.args } });
    expect((await hello).key).toBe(KEY);
    try {
      const ok = await client.callTool({ name: 'mis_asignaturas', arguments: { clasificacion: 'past' } });
      expect(JSON.parse(ok.content[0].text)).toEqual({ recibido: 'mis_asignaturas', args: { clasificacion: 'past' } });
      const err = await client.callTool({ name: 'notas', arguments: {} });
      expect(err.isError).toBe(true);
      expect(err.content[0].text).toContain('nopermissions');
    } finally {
      ws.close();
    }
  });

  test('sube archivos locales en base64 y guarda las descargas en la carpeta pedida', async () => {
    const local = path.join(dir, 'práctica.pdf');
    writeFileSync(local, '%PDF-1.4 hola');
    let uploaded;
    const { ws, hello } = fakeExtension(async (msg) => {
      if (msg.name === 'guardar_borrador') {
        uploaded = msg.args.archivos;
        return { result: { estado: 'draft' } };
      }
      return { result: { name: 'apuntes.pdf', mime: 'application/pdf', size: 3, base64: Buffer.from('PDF').toString('base64') } };
    });
    await hello;
    try {
      await client.callTool({ name: 'guardar_borrador', arguments: { cmid: 1, archivos: [local] } });
      expect(uploaded).toEqual([{ name: 'práctica.pdf', base64: Buffer.from('%PDF-1.4 hola').toString('base64') }]);

      const res = await client.callTool({ name: 'descargar_archivo', arguments: { url: 'https://moodle.unizar.es/add/pluginfile.php/1/x.pdf', carpeta: dir } });
      const saved = JSON.parse(res.content[0].text);
      expect(saved.ruta).toBe(path.join(dir, 'apuntes.pdf'));
      expect(readFileSync(saved.ruta, 'utf8')).toBe('PDF');
    } finally {
      ws.close();
    }
  });

  test('rechaza conexiones que no vienen de una extensión', async () => {
    const authorization = `Bearer ${createHash('sha256').update(KEY).digest('hex')}`;
    for (const options of [
      { origin: 'https://evil.example' },
      { origin: 'https://evil.example', headers: { authorization } }, // una web no entra ni con la credencial
      { origin: undefined },
      { origin: undefined, headers: { authorization: `Bearer ${'0'.repeat(64)}` } },
    ]) {
      const { hello } = fakeExtension(async () => ({}), options);
      await expect(hello).rejects.toThrow(/HTTP 401/);
    }
  });

  test('dos servidores comparten la extensión y el segundo sigue si el primero se cierra', async () => {
    const port = PORT + 200;
    const clients = [];
    const sockets = [];
    const echo = async (msg) => msg.name === 'notas' ? { error: 'nopermissions' } : { result: msg.args };
    const call = async (c, n) => {
      const res = await c.callTool({ name: 'mis_asignaturas', arguments: { n } });
      return JSON.parse(res.content[0].text);
    };
    try {
      clients.push(await startServer(port));
      clients.push(await startServer(port));
      const first = fakeExtension(echo, { port });
      sockets.push(first.ws);
      await first.hello;
      expect(await Promise.all(clients.map(call))).toEqual([{ n: 0 }, { n: 1 }]);
      const err = await clients[1].callTool({ name: 'notas', arguments: {} });
      expect(err.isError).toBe(true);
      expect(err.content[0].text).toBe('nopermissions');

      await clients[0].close();
      await expect(async () => { // la extensión real también reintenta hasta que el puerto vuelve
        const next = fakeExtension(echo, { port });
        sockets.push(next.ws);
        await next.hello;
      }).toPass({ timeout: 10_000 });
      expect(await call(clients[1], 2)).toEqual({ n: 2 });
    } finally {
      sockets.forEach((ws) => ws.terminate());
      await Promise.all(clients.map((c) => c.close()));
    }
  });

  test('termina al cerrarse stdin', async () => {
    const child = spawn(process.execPath, ['mcp/server.mjs'], { env: serverEnv(PORT + 400), stdio: ['pipe', 'ignore', 'ignore'] });
    try {
      await expect(async () => { // con una extensión conectada: tampoco debe mantenerlo vivo
        await fakeExtension(async () => ({}), { port: PORT + 400 }).hello;
      }).toPass({ timeout: 10_000 });
      child.stdin.end();
      await expect.poll(() => child.exitCode, { timeout: 5000 }).toBe(0);
    } finally {
      child.kill();
    }
  });
});

test('install.mjs registra la ruta real del puente aunque se lance desde otra carpeta', () => {
  const KEY = 'ab'.repeat(24);
  const dir = mkdtempSync(path.join(tmpdir(), 'moodle-install-'));
  try {
    // claude simulado, el primero del PATH: apunta los argumentos de cada llamada
    writeFileSync(path.join(dir, 'claude.mjs'), "import { appendFileSync } from 'node:fs';\nappendFileSync(new URL('log', import.meta.url), JSON.stringify(process.argv.slice(2)) + '\\n');\n");
    writeFileSync(path.join(dir, 'claude.cmd'), '@node "%~dp0claude.mjs" %*\r\n');
    writeFileSync(path.join(dir, 'claude'), '#!/bin/sh\nexec node "$(dirname "$0")/claude.mjs" "$@"\n', { mode: 0o755 });
    const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH');
    const env = { ...process.env, [pathKey]: dir + path.delimiter + process.env[pathKey] };
    const install = (script, key) => spawnSync(process.execPath, [script, key], { cwd: dir, env, encoding: 'utf8' });

    // El comando de las opciones, pegado en otra carpeta: error y nada registrado
    expect(install('mcp/install.mjs', KEY).status).not.toBe(0);
    expect(install(path.resolve('mcp/install.mjs'), 'mala; echo').status).toBe(1);
    expect(existsSync(path.join(dir, 'log'))).toBe(false);

    expect(install(path.resolve('mcp/install.mjs'), KEY).status).toBe(0);
    const [remove, add] = readFileSync(path.join(dir, 'log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(remove).toEqual(['mcp', 'remove', 'moodle-unizar', '--scope', 'user']);
    expect(add).toEqual(['mcp', 'add', 'moodle-unizar', '--env', `MOODLE_MCP_KEY=${KEY}`, '--scope', 'user', '--', 'node', path.resolve('mcp/server.mjs')]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
