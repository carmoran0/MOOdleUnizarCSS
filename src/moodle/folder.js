// Archivos de una carpeta (mod_folder), subcarpetas incluidas. Solo los da su página: ni
// mod_folder_get_folders_by_courses ni core_course_get_contents se pueden llamar por AJAX. Moodle registra cada
// apertura de la página como una visita a la carpeta (y la marca como vista para el completado).
import { getSession } from './session.js';
import { isLoginUrl, isSameOrigin, MoodleSessionError } from './api.js';

// …/pluginfile.php/<contexto>/mod_folder/content/<n>/<ruta>: Moodle pone 0 en <n> e ignora lo que lleve.
const CONTENT = /\/mod_folder\/content\/\d+\/(.+)$/;

// { path, url } del enlace a un archivo de carpeta de este Moodle; null si no lo es o está mal formado
// (p. ej. un enlace escrito a mano en la descripción).
function folderFile(href, base) {
  try {
    const url = new URL(href, base);
    const match = url.pathname.match(CONTENT);
    if (!match || !isSameOrigin(url.href)) return null;
    url.searchParams.delete('forcedownload');
    url.hash = '';
    return { path: decodeURIComponent(match[1]), url: url.href };
  } catch {
    return null;
  }
}

/**
 * Archivos que enlaza la página de la carpeta, en su orden y sin repetir: `path` es la ruta dentro de la carpeta,
 * legible («Prácticas/P1.pdf»), y `url` la de pluginfile.php sin `forcedownload`. Sesión caducada (acaba en el
 * login, o la redirección al SSO de otro host falla con TypeError) → MoodleSessionError; otra respuesta no OK → Error.
 */
export async function fetchFolderFiles(cmid) {
  const { wwwroot } = getSession();
  if (!isSameOrigin(wwwroot)) throw new Error(`mod/folder/view.php: wwwroot de otro origen (${wwwroot || 'vacío'})`);
  const pageUrl = `${wwwroot}/mod/folder/view.php?id=${cmid}`;
  let response;
  try {
    response = await fetch(pageUrl);
  } catch (err) {
    if (err instanceof TypeError) throw new MoodleSessionError(`mod/folder/view.php: ${err.message} (sesión caducada?)`);
    throw err;
  }
  if (isLoginUrl(response.url)) throw new MoodleSessionError('mod/folder/view.php: redirige al login (sesión caducada)');
  if (!response.ok) throw new Error(`mod/folder/view.php: HTTP ${response.status}`);

  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const files = new Map(); // url -> { path, url }
  for (const a of doc.querySelectorAll('a[href*="/mod_folder/content/"]')) {
    const file = folderFile(a.getAttribute('href'), response.url || pageUrl);
    if (file && !files.has(file.url)) files.set(file.url, file);
  }
  return [...files.values()];
}
