// Cliente de la API AJAX interna de Moodle (misma sesión del usuario, mismo origen).
import { getSession } from './session.js';

export class MoodleSessionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MoodleSessionError';
  }
}

const SESSION_ERRORCODES = ['servicerequireslogin', 'invalidsesskey', 'requireloginerror'];

/** `true` si `url` es del mismo origen que la página. */
export function isSameOrigin(url) {
  try {
    return new URL(url).origin === location.origin;
  } catch {
    return false;
  }
}

// wwwroot sale del HTML de la página: si no es de este origen no se le manda nada (ni el sesskey).
function moodleRoot(what) {
  const session = getSession();
  if (!isSameOrigin(session.wwwroot)) throw new Error(`${what}: wwwroot de otro origen (${session.wwwroot || 'vacío'})`);
  return session;
}

export async function ajax(method, args = {}) {
  const { wwwroot, sesskey } = moodleRoot(method);
  const url = `${wwwroot}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey ?? '')}&info=${encodeURIComponent(method)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{ index: 0, methodname: method, args }]),
  });
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);
    throw new MoodleSessionError(`${method}: respuesta no JSON (sesión caducada?)`);
  }
  const first = Array.isArray(payload) ? payload[0] : payload;
  if (first?.error) {
    const code = first.exception?.errorcode;
    const message = `${method}: ${code || first.exception?.message || 'error'}`;
    throw SESSION_ERRORCODES.includes(code) ? new MoodleSessionError(message) : new Error(message);
  }
  if (!response.ok || !first) throw new Error(`${method}: HTTP ${response.status}`);
  return first.data;
}

function itemsFromState(state) {
  const sections = new Map(state.section.map((s) => [String(s.id), s.title]));
  return state.cm.map((cm) => ({
    cmid: Number(cm.id),
    name: cm.name,
    modname: cm.module,
    url: cm.url || null,
    section: sections.get(String(cm.sectionid)) ?? String(cm.sectionnumber),
    uservisible: cm.uservisible !== false, // false: restringido (se ve en la lista, pero aún no se puede abrir)
  }));
}

function itemsFromHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return [...doc.querySelectorAll('li.activity[data-id]')].map((li) => {
    const nameEl = li.querySelector('.instancename')?.cloneNode(true);
    nameEl?.querySelectorAll('.accesshide').forEach((e) => e.remove());
    const type = [...li.classList].find((c) => c.startsWith('modtype_'));
    return {
      cmid: Number(li.dataset.id),
      name: (nameEl?.textContent || '').trim(),
      modname: type ? type.slice('modtype_'.length) : '',
      url: li.querySelector('a.aalink[href], .activityname a[href]')?.href || null,
      section: li.closest('[data-sectionname]')?.dataset.sectionname || '',
      uservisible: true,
    };
  });
}

/**
 * Por defecto, si get_state falla se relanza el error. `htmlFallback: true` cae a course/view.php, que Moodle
 * registra como una visita a la asignatura (ningún llamador lo pide); complete=false: viene del HTML servido, que
 * en Moodle 4.5 trae solo parte de las actividades.
 */
export async function fetchCourseItems(courseId, { htmlFallback = false } = {}) {
  try {
    const data = await ajax('core_courseformat_get_state', { courseid: courseId });
    return { items: itemsFromState(typeof data === 'string' ? JSON.parse(data) : data), complete: true };
  } catch (err) {
    if (err instanceof MoodleSessionError || !htmlFallback) throw err;
  }
  const { wwwroot } = moodleRoot('course/view.php');
  const response = await fetch(`${wwwroot}/course/view.php?id=${courseId}`);
  if (!response.ok) throw new Error(`course/view.php: HTTP ${response.status}`);
  return { items: itemsFromHtml(await response.text()), complete: false };
}

/** `true` si `url` es una página de login de este mismo Moodle (adonde redirige una sesión caducada). */
export function isLoginUrl(url) {
  return isSameOrigin(url) && new URL(url).pathname.includes('/login/');
}

/**
 * Huella del contenido de un archivo servido por pluginfile.php: el Etag (Moodle envía el hash del contenido) o,
 * sin él, Last-Modified + tamaño. null si las cabeceras no bastan para saber si el archivo ha cambiado.
 */
export function fileFingerprint(headers) {
  const etag = headers.get('etag');
  if (etag) return `etag:${etag.replace(/^W\//, '').replaceAll('"', '')}`;
  const lastModified = headers.get('last-modified');
  const length = headers.get('content-length');
  return lastModified && length ? `lm:${lastModified}|${length}` : null;
}

// HEAD a un archivo o página de este Moodle. Sesión caducada en Unizar: Moodle -> login/index.php -> SSO en
// otro host, y CORS corta esa redirección con un TypeError (sin red también acaba aquí: se trata igual, sin
// borrar nada); si la redirección se queda en el login de Moodle, también es sesión caducada.
async function head(url, what) {
  let response;
  try {
    response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
  } catch (err) {
    if (err instanceof TypeError) throw new MoodleSessionError(`${what}: ${err.message} (sesión caducada?)`);
    throw err;
  }
  if (isLoginUrl(response.url)) throw new MoodleSessionError(`${what}: redirige al login (sesión caducada)`);
  return response;
}

const sizeOf = (response) => {
  const length = response.headers.get('content-length');
  return length ? Number(length) : null;
};
const mimeOf = (response) => response.headers.get('content-type')?.split(';')[0] || null;

/**
 * Abre el recurso (Moodle lo registra como visita y puede marcarlo como completado) para saber a qué archivo
 * de pluginfile.php redirige. null si no redirige a un archivo. Una respuesta de error (500...) lanza un Error
 * (no de sesión): es transitoria, y quien llama no debe darlo por un recurso sin archivo.
 */
export async function resolveResourceRevision(cmid) {
  const { wwwroot } = moodleRoot('mod/resource/view.php');
  const response = await head(`${wwwroot}/mod/resource/view.php?id=${cmid}&redirect=1`, 'mod/resource/view.php');
  if (!response.ok) throw new Error(`mod/resource/view.php: HTTP ${response.status}`);
  const match = response.url.match(/mod_resource\/content\/(\d+)\/(.+)$/);
  if (!match) return null;
  return {
    url: response.url,
    fileName: decodeURIComponent(match[2].split('?')[0]),
    revision: Number(match[1]),
    size: sizeOf(response),
    mime: mimeOf(response),
    fingerprint: fileFingerprint(response.headers),
  };
}

/**
 * HEAD a un archivo de pluginfile.php de este Moodle: no cuenta como visita ni marca nada como completado
 * (solo actualiza el último acceso a la asignatura). { ok: false, status } si ya no existe.
 */
export async function probeFile(url) {
  if (!isSameOrigin(url)) throw new Error(`probeFile: URL de otro origen (${url})`);
  const response = await head(url, 'pluginfile.php');
  if (!response.ok) return { ok: false, status: response.status };
  return { ok: true, size: sizeOf(response), mime: mimeOf(response), fingerprint: fileFingerprint(response.headers) };
}

/** Asignaturas del usuario según la clasificación de Moodle: 'inprogress' (en curso) o 'past' (pasadas). */
export async function fetchCourses(classification) {
  const data = await ajax('core_course_get_enrolled_courses_by_timeline_classification', {
    classification,
    limit: 0,
    offset: 0,
    sort: 'fullname',
  });
  return data.courses.map(({ id, fullname, shortname }) => ({ id, fullname, shortname }));
}

export const fetchInProgressCourses = () => fetchCourses('inprogress');

export const isQuizPage = (loc = location) => loc.pathname.includes('/mod/quiz/');
