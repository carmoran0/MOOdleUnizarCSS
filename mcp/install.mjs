// Añade el puente a Claude Code con su ruta real, sacada de este archivo y no de la carpeta del terminal.
// Desde otra carpeta, `node mcp/install.mjs` falla sin registrar nada.
//
// Uso (el comando lo da la extensión): node mcp/install.mjs <clave>
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fail = (message) => { console.error(message); process.exit(1); };

const key = process.argv[2];
if (!/^[0-9a-f]{48}$/.test(key ?? '')) fail('Clave no válida: copia el comando de las opciones de la extensión (Avanzado → Agente de IA).');
if (!existsSync(new URL('node_modules/ws', import.meta.url))) fail('Faltan las dependencias del puente: ejecuta antes npm install --prefix mcp');

const server = fileURLToPath(new URL('server.mjs', import.meta.url));
// Con shell: en Windows, claude puede ser un .cmd. Se quita la entrada anterior porque `mcp add` no la reemplaza
try {
    execSync('claude mcp remove moodle-unizar --scope user', { stdio: 'ignore' });
} catch { /* no existía */ }
try {
    execSync(`claude mcp add moodle-unizar --env MOODLE_MCP_KEY=${key} --scope user -- node "${server}"`, { stdio: 'inherit' });
} catch {
    fail(`No se ha podido añadir a Claude Code. En otro cliente MCP, configura el comando: node "${server}" con la variable de entorno MOODLE_MCP_KEY`);
}
console.log('Listo: reinicia Claude Code.');
