// Instantáneas por asignatura y diff para detectar novedades (sin UI).
import { storage } from '#platform';
import { fetchCourseItems, fetchCourseUpdates } from '../moodle/api.js';

const THROTTLE_MS = 10 * 60 * 1000;
const key = (courseId) => `mup:changes:${courseId}`;
export const emptyChanges = () => ({ added: [], removed: [], renamed: [], updated: [], graded: [], forums: [] });

const toItem = (cmid, it) => ({ cmid: Number(cmid), ...it });

export function diffSnapshots(base, current) {
  const changes = emptyChanges();
  for (const [cmid, cur] of Object.entries(current.items)) {
    const old = base.items[cmid];
    // Nuevo, o restringido que ya se puede abrir
    if (!old || (old.uservisible === false && cur.uservisible !== false)) { changes.added.push(toItem(cmid, cur)); continue; }
    if (old.name !== cur.name) changes.renamed.push({ item: toItem(cmid, cur), oldName: old.name });
  }
  for (const [cmid, old] of Object.entries(base.items)) {
    if (!current.items[cmid]) changes.removed.push(toItem(cmid, old));
  }
  return changes;
}

// Lo que Moodle dice que ha cambiado desde la línea base (ver fetchCourseUpdates). Lo nuevo ya sale en «Nuevos».
// En tareas, `grades` es tu calificación y `submissions` tu entrega: gradeitems con solo tu entrega no es una nota.
function addUpdates(changes, updates, snap) {
  const added = new Set(changes.added.map((i) => i.cmid));
  for (const [cmid, u] of Object.entries(updates)) {
    const cur = snap.items[cmid];
    if (!cur || added.has(Number(cmid))) continue;
    const item = toItem(cmid, cur);
    if (u.contentfiles) changes.updated.push({ item });
    if (u.grades || (u.gradeitems && !u.submissions)) changes.graded.push(item);
    // discussions: hilos con algún mensaje nuevo (Moodle mira forum_discussions.timemodified), no solo hilos nuevos
    if (u.discussions?.length) changes.forums.push({ item, count: u.discussions.length });
  }
}

export const countChanges = (c) => Object.values(c).reduce((n, list) => n + list.length, 0);

/**
 * Solo AJAX de lectura (get_state y get_updates_since): ni visitas ni último acceso. Como mucho una comprobación
 * cada 10 min por asignatura. La hora de la instantánea es la de Moodle (cabecera Date), y es el `since` de la
 * siguiente consulta de cambios: un reloj local desajustado no hace perder ni repetir cambios.
 */
export async function checkCourse(courseId, now = Date.now()) {
  const stored = await storage.get(key(courseId));
  if (stored && now - stored.lastCheckedAt < THROTTLE_MS) {
    // lastResult de la 2.1.x no trae graded ni forums
    return { changes: { ...emptyChanges(), ...stored.lastResult }, firstVisit: !stored.baseline };
  }
  const baseline = stored?.baseline ?? null;
  const { items, serverTime } = await fetchCourseItems(courseId);
  const snap = { takenAt: serverTime ?? now, items: Object.fromEntries(items.map(({ cmid, ...rest }) => [cmid, rest])) };

  // Sin línea base (primera vez, o `baseline: null` guardado por una versión con listas parciales)
  if (!baseline) {
    await storage.set(key(courseId), { baseline: snap, current: snap, lastCheckedAt: now, lastResult: emptyChanges() });
    return { changes: emptyChanges(), firstVisit: true };
  }

  const changes = diffSnapshots(baseline, snap);
  addUpdates(changes, await fetchCourseUpdates(courseId, Math.floor(baseline.takenAt / 1000)), snap);
  await storage.set(key(courseId), { baseline, current: snap, lastCheckedAt: now, lastResult: changes });
  return { changes, firstVisit: false };
}

export async function markSeen(courseId) {
  const stored = await storage.get(key(courseId));
  if (!stored?.current) return;
  await storage.set(key(courseId), { ...stored, baseline: stored.current, lastResult: emptyChanges() });
}
