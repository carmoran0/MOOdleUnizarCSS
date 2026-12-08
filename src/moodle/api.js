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
    };
  });
}

/** complete=false: viene del HTML servido, que en Moodle 4.5 trae solo parte de las actividades. */
export async function fetchCourseItems(courseId) {
  try {
    const data = await ajax('core_courseformat_get_state', { courseid: courseId });
    return { items: itemsFromState(typeof data === 'string' ? JSON.parse(data) : data), complete: true };
  } catch (err) {
    if (err instanceof MoodleSessionError) throw err;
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

export async function resolveResourceRevision(cmid) {
  const { wwwroot } = moodleRoot('mod/resource/view.php');
  let response;
  try {
    response = await fetch(`${wwwroot}/mod/resource/view.php?id=${cmid}&redirect=1`, { method: 'HEAD' });
  } catch (err) {
    // Sesión caducada en Unizar: view.php -> login/index.php -> SSO en otro host, y CORS corta esa
    // redirección con un TypeError. (Sin red también acaba aquí: se trata igual, sin borrar nada.)
    if (err instanceof TypeError) throw new MoodleSessionError(`mod/resource/view.php: ${err.message} (sesión caducada?)`);
    throw err;
  }
  if (isLoginUrl(response.url)) throw new MoodleSessionError('mod/resource/view.php: redirige al login (sesión caducada)');
  if (!response.ok) return null;
  const match = response.url.match(/mod_resource\/content\/(\d+)\/(.+)$/);
  if (!match) return null;
  const length = response.headers.get('content-length');
  return {
    url: response.url,
    fileName: decodeURIComponent(match[2].split('?')[0]),
    revision: Number(match[1]),
    size: length ? Number(length) : null,
    mime: response.headers.get('content-type')?.split(';')[0] || null,
  };
}

export async function fetchInProgressCourses() {
  const data = await ajax('core_course_get_enrolled_courses_by_timeline_classification', {
    classification: 'inprogress',
    limit: 0,
    offset: 0,
    sort: 'fullname',
  });
  return data.courses.map(({ id, fullname, shortname }) => ({ id, fullname, shortname }));
}

export const isQuizPage = (loc = location) => loc.pathname.includes('/mod/quiz/');
