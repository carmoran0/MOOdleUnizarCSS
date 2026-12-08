// Sesión de Moodle de la página actual: wwwroot, sesskey y id de asignatura.
const unescapeJson = (s) => s.replaceAll('\\/', '/');

export function getSession(doc = document) {
  let wwwroot = null;
  let sesskey = null;
  for (const script of doc.querySelectorAll('script:not([src])')) {
    const text = script.textContent;
    if (!text.includes('M.cfg')) continue;
    wwwroot = wwwroot || text.match(/"wwwroot":"([^"]+)"/)?.[1] || null;
    sesskey = sesskey || text.match(/"sesskey":"([^"]+)"/)?.[1] || null;
  }
  if (wwwroot) wwwroot = unescapeJson(wwwroot);

  if (!sesskey || !wwwroot) {
    const logout = doc.querySelector('a[href*="/login/logout.php"]');
    if (logout) {
      const href = logout.href || logout.getAttribute('href');
      sesskey = sesskey || href.match(/[?&]sesskey=([^&#]+)/)?.[1] || null;
      wwwroot = wwwroot || href.split('/login/logout.php')[0];
    }
  }

  const courseClass = [...(doc.body?.classList || [])].find((c) => /^course-\d+$/.test(c));
  return { wwwroot: wwwroot || '', sesskey, courseId: courseClass ? Number(courseClass.slice(7)) : null };
}
