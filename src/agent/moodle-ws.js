// Cliente del web service de Moodle (REST) con el token de la app móvil. Solo lo usa el background de
// la extensión: el token no sale del navegador ni va a storage persistente (storage.session, memoria).
export const WWWROOT = 'https://moodle.unizar.es/add';

const ext = () => globalThis.browser ?? globalThis.chrome;

export class NoSessionError extends Error {
    constructor() {
        super('Sin sesión de Moodle en este navegador: inicia sesión en moodle.unizar.es y vuelve a intentarlo.');
        this.name = 'NoSessionError';
    }
}

// launch.php con confirmed=1 pinta un enlace <urlscheme>://token=<base64 de md5(wwwroot+passport):::token[:::privado]>
export function extractToken(html) {
    const match = html.match(/[a-z][\w+.-]*:\/\/token=([A-Za-z0-9+/=]+)/i);
    if (!match) return null;
    const token = atob(match[1]).split(':::')[1];
    return /^[0-9a-f]{32}$/.test(token ?? '') ? token : null;
}

// Parámetros de Moodle REST: arrays y objetos con la sintaxis de PHP (courseids[0]=5, plugindata[x][text]=…).
export function flattenArgs(value, prefix = '', out = new URLSearchParams()) {
    for (const [key, v] of Object.entries(value ?? {})) {
        const name = prefix ? `${prefix}[${key}]` : key;
        if (v === undefined || v === null) continue;
        if (typeof v === 'object') flattenArgs(v, name, out);
        else out.append(name, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
    }
    return out;
}

async function fetchToken() {
    const url = `${WWWROOT}/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport=${crypto.randomUUID()}&urlscheme=moodlemobile&confirmed=1`;
    let response;
    try {
        response = await fetch(url, { credentials: 'include', cache: 'no-store' });
    } catch {
        throw new NoSessionError(); // redirección al SSO de otro host: CORS la corta
    }
    const token = response.ok ? extractToken(await response.text()) : null;
    if (!token) {
        if (response.url.includes('/login/')) throw new NoSessionError();
        throw new Error(`launch.php no devolvió un token (HTTP ${response.status})`);
    }
    return token;
}

async function getToken() {
    const { agentToken } = await ext().storage.session.get('agentToken');
    if (agentToken) return agentToken;
    const token = await fetchToken();
    await ext().storage.session.set({ agentToken: token });
    return token;
}

export async function forgetToken() {
    await ext().storage.session.remove('agentToken');
}

/** Llama a una función del web service. Token caducado o revocado: pide otro una vez. */
export async function call(wsfunction, args = {}, retry = true) {
    const token = await getToken();
    const body = flattenArgs(args);
    body.set('wstoken', token);
    body.set('wsfunction', wsfunction);
    body.set('moodlewsrestformat', 'json');
    const response = await fetch(`${WWWROOT}/webservice/rest/server.php`, { method: 'POST', body, credentials: 'omit' });
    if (!response.ok) throw new Error(`${wsfunction}: HTTP ${response.status}`);
    const data = await response.json();
    if (data?.exception) {
        if (retry && data.errorcode === 'invalidtoken') {
            await forgetToken();
            return call(wsfunction, args, false);
        }
        throw new Error(`${wsfunction}: ${data.errorcode}: ${data.message}`);
    }
    return data;
}

/** Sube archivos ({ name, base64 }) a un área de borrador nueva y devuelve su itemid. */
export async function uploadDraft(files) {
    const form = new FormData();
    form.set('token', await getToken());
    form.set('filearea', 'draft');
    form.set('itemid', '0');
    files.forEach((f, i) => {
        const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
        form.set(`file_${i + 1}`, new Blob([bytes]), f.name);
    });
    const response = await fetch(`${WWWROOT}/webservice/upload.php`, { method: 'POST', body: form, credentials: 'omit' });
    const data = await response.json();
    if (!Array.isArray(data) || !data[0]?.itemid) throw new Error(`upload.php: ${data?.error || data?.message || JSON.stringify(data)}`);
    return data[0].itemid;
}

const MAX_DOWNLOAD = 50 * 2 ** 20;

/** Descarga un archivo de pluginfile.php de este Moodle con el token: { name, mime, size, base64 }. */
export async function download(fileurl) {
    const url = new URL(fileurl);
    if (url.origin !== new URL(WWWROOT).origin || !/\/(webservice\/)?pluginfile\.php\//.test(url.pathname)) {
        throw new Error('descargar_archivo: solo URLs de pluginfile.php de moodle.unizar.es');
    }
    url.pathname = url.pathname.replace(/\/(webservice\/)?pluginfile\.php\//, '/webservice/pluginfile.php/');
    url.searchParams.set('token', await getToken());
    url.searchParams.delete('forcedownload');
    const response = await fetch(url, { credentials: 'omit' });
    if (!response.ok) throw new Error(`descargar_archivo: HTTP ${response.status}`);
    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.length > MAX_DOWNLOAD) throw new Error('descargar_archivo: más de 50 MB');
    let binary = '';
    for (let i = 0; i < buffer.length; i += 0x8000) binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
    return {
        name: decodeURIComponent(url.pathname.split('/').pop()),
        mime: response.headers.get('content-type')?.split(';')[0] || null,
        size: buffer.length,
        base64: btoa(binary),
    };
}
