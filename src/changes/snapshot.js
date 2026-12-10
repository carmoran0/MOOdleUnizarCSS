// Instantáneas por asignatura y diff para detectar novedades (sin UI).
import { storage } from '#platform';
import { fetchCourseItems, resolveResourceRevision, probeFile, MoodleSessionError } from '../moodle/api.js';

const THROTTLE_MS = 10 * 60 * 1000;
const CONCURRENCY = 4;
const key = (courseId) => `mup:changes:${courseId}`;
const emptyChanges = () => ({ added: [], removed: [], renamed: [], updated: [] });

const toItem = (cmid, it) => ({ cmid: Number(cmid), ...it });

// El archivo de un recurso ha cambiado si cambia su huella (el Etag es el hash del contenido); si falta en alguna
// de las dos instantáneas, si cambia la revisión de su URL.
const fileChanged = (b, c) => (b.fingerprint && c.fingerprint
  ? b.fingerprint !== c.fingerprint
  : b.revision != null && c.revision != null && b.revision !== c.revision);

export function diffSnapshots(base, current) {
  const changes = emptyChanges();
  for (const [cmid, cur] of Object.entries(current.items)) {
    const old = base.items[cmid];
    // Nuevo, o restringido que ya se puede abrir
    if (!old || (old.uservisible === false && cur.uservisible !== false)) { changes.added.push(toItem(cmid, cur)); continue; }
    if (old.name !== cur.name) changes.renamed.push({ item: toItem(cmid, cur), oldName: old.name });
    if (fileChanged(old, cur)) changes.updated.push({ item: toItem(cmid, cur), oldRevision: old.revision });
  }
  for (const [cmid, old] of Object.entries(base.items)) {
    if (!current.items[cmid]) changes.removed.push(toItem(cmid, old));
  }
  return changes;
}

export const countChanges = (c) => c.added.length + c.removed.length + c.renamed.length + c.updated.length;

async function mapLimit(list, limit, fn) {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < list.length) {
      try { await fn(list[next++]); } catch (err) { failed = true; throw err; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
}

// Lo que se sabe del archivo de un recurso. Solo lo actualiza una comprobación con resubidos; las demás lo conservan.
// fileUrl false: el recurso no lleva a un archivo, y no se vuelve a abrir.
const FILE_KEYS = ['revision', 'fileUrl', 'fingerprint'];

// Resubidos: si ya se conoce el archivo, HEAD a pluginfile.php, que no cuenta como visita (solo actualiza el último
// acceso a la asignatura) y sirve el archivo actual sea cual sea la revisión de la URL. Si no se conoce, ya no está o
// no da huella, se abre el recurso (mod/resource/view.php: Moodle lo registra como visita) para saber cuál es. Si
// no lleva a un archivo, fileUrl queda en false y no se vuelve a abrir.
async function checkFile(cmid, item) {
  if (item.fileUrl === false) return;
  if (item.fileUrl && item.fingerprint) {
    const probe = await probeFile(item.fileUrl);
    if (probe.ok && probe.fingerprint != null) {
      item.fingerprint = probe.fingerprint;
      return;
    }
  }
  const res = await resolveResourceRevision(cmid);
  if (!res) {
    item.fileUrl = false;
    return;
  }
  item.fileUrl = res.url;
  item.revision = res.revision;
  item.fingerprint = res.fingerprint;
}

// Línea base sin huella (guardada por la 2.0.0 o tomada sin resubidos): una comprobación con resubidos la completa
// con el archivo actual si sigue en la misma revisión. Si no, un archivo resubido que solo delata su Etag (misma URL
// y revisión) no saldría como actualizado hasta «Marcar como visto».
function fillBaselineFiles(baseline, snap) {
  for (const [cmid, b] of Object.entries(baseline.items)) {
    const c = snap.items[cmid];
    if (!c || b.fingerprint || c.fingerprint == null) continue;
    if (b.revision != null && b.revision !== c.revision) continue;
    for (const k of FILE_KEYS) b[k] = c[k];
  }
}

// `prior`: ultima instantanea conocida (current ?? baseline); de ella salen los archivos y los huecos de listas parciales.
async function takeSnapshot(courseId, prior, now, { revisions, htmlFallback }) {
  const { items, complete } = await fetchCourseItems(courseId, { htmlFallback });
  const snap = { takenAt: now, items: {} };
  for (const { cmid, ...rest } of items) {
    const prev = prior?.items[cmid];
    snap.items[cmid] = rest;
    for (const k of FILE_KEYS) if (prev?.[k] != null) rest[k] = prev[k];
  }
  if (revisions) {
    // Restringidos, ningún HEAD: Moodle responde a view.php y a pluginfile.php redirigiendo a course/view.php, que
    // registra una visita a la asignatura. Conservan lo anterior hasta que se puedan abrir.
    const resources = items.filter((i) => i.modname === 'resource' && i.uservisible !== false);
    await mapLimit(resources, CONCURRENCY, async ({ cmid }) => {
      try {
        await checkFile(cmid, snap.items[cmid]);
      } catch (err) {
        if (err instanceof MoodleSessionError) throw err;
      }
    });
  }
  // Lista parcial: lo no visto conserva la línea base (ni eliminado ni "añadido" más tarde).
  if (!complete && prior) {
    for (const [cmid, old] of Object.entries(prior.items)) snap.items[cmid] ??= old;
  }
  return { snap, complete };
}

/**
 * Sin `revisions`, solo get_state: ni visitas ni último acceso, y la línea base no se toca. Con `revisions`
 * («Detectar PDF resubidos»), además un HEAD por recurso (ver checkFile) y se completa la línea base sin huella (ver
 * fillBaselineFiles). Cada modo tiene su throttle de 10 min: lastCheckedAt (cualquier comprobación) y
 * lastRevisionCheckAt (las que miran los archivos). `htmlFallback`: ver fetchCourseItems.
 */
export async function checkCourse(courseId, now = Date.now(), { revisions = false, htmlFallback = false } = {}) {
  const stored = await storage.get(key(courseId));
  if (stored && now - stored.lastCheckedAt < THROTTLE_MS && (!revisions || now - stored.lastRevisionCheckAt < THROTTLE_MS)) {
    return { changes: stored.lastResult, firstVisit: !stored.baseline };
  }
  const baseline = stored?.baseline ?? null;
  const { snap, complete } = await takeSnapshot(courseId, stored?.current ?? baseline, now, { revisions, htmlFallback });
  const checkedAt = { lastCheckedAt: now, lastRevisionCheckAt: revisions ? now : stored?.lastRevisionCheckAt };

  if (!baseline) {
    if (!complete) {
      await storage.set(key(courseId), { baseline: null, ...checkedAt, lastResult: emptyChanges() });
    } else {
      await storage.set(key(courseId), { baseline: snap, current: snap, ...checkedAt, lastResult: emptyChanges() });
    }
    return { changes: emptyChanges(), firstVisit: true };
  }

  if (revisions) fillBaselineFiles(baseline, snap);
  const changes = diffSnapshots(baseline, snap);
  if (!complete) changes.removed = [];
  await storage.set(key(courseId), { baseline, current: snap, ...checkedAt, lastResult: changes });
  return { changes, firstVisit: false };
}

export async function markSeen(courseId) {
  const stored = await storage.get(key(courseId));
  if (!stored?.current) return;
  await storage.set(key(courseId), { ...stored, baseline: stored.current, lastResult: emptyChanges() });
}
