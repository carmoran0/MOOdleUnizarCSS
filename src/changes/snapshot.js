// Instantáneas por asignatura y diff para detectar novedades (sin UI).
import { storage } from '#platform';
import { fetchCourseItems, resolveResourceRevision, MoodleSessionError } from '../moodle/api.js';

const THROTTLE_MS = 10 * 60 * 1000;
const CONCURRENCY = 4;
const key = (courseId) => `mup:changes:${courseId}`;
const emptyChanges = () => ({ added: [], removed: [], renamed: [], updated: [] });

const toItem = (cmid, it) => ({ cmid: Number(cmid), ...it });

export function diffSnapshots(base, current) {
  const changes = emptyChanges();
  for (const [cmid, cur] of Object.entries(current.items)) {
    const old = base.items[cmid];
    if (!old) { changes.added.push(toItem(cmid, cur)); continue; }
    if (old.name !== cur.name) changes.renamed.push({ item: toItem(cmid, cur), oldName: old.name });
    if (old.revision != null && cur.revision != null && old.revision !== cur.revision) {
      changes.updated.push({ item: toItem(cmid, cur), oldRevision: old.revision });
    }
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

// `prior`: ultima instantanea conocida (current ?? baseline); de ella salen revisiones y huecos de listas parciales.
async function takeSnapshot(courseId, prior, now) {
  const { items, complete } = await fetchCourseItems(courseId);
  const snap = { takenAt: now, items: {} };
  for (const it of items) {
    const { cmid, ...rest } = it;
    const prev = prior?.items[cmid]?.revision;
    snap.items[cmid] = prev != null ? { ...rest, revision: prev } : rest;
  }
  const resources = items.filter((i) => i.modname === 'resource');
  await mapLimit(resources, CONCURRENCY, async ({ cmid }) => {
    try {
      const res = await resolveResourceRevision(cmid);
      if (res && res.revision != null) snap.items[cmid].revision = res.revision;
    } catch (err) {
      if (err instanceof MoodleSessionError) throw err;
    }
  });
  // Lista parcial: lo no visto conserva la línea base (ni eliminado ni "añadido" más tarde).
  if (!complete && prior) {
    for (const [cmid, old] of Object.entries(prior.items)) snap.items[cmid] ??= old;
  }
  return { snap, complete };
}

export async function checkCourse(courseId, now = Date.now()) {
  const stored = await storage.get(key(courseId));
  if (stored && now - stored.lastCheckedAt < THROTTLE_MS) {
    return { changes: stored.lastResult, firstVisit: !stored.baseline };
  }
  const baseline = stored?.baseline ?? null;
  const { snap, complete } = await takeSnapshot(courseId, stored?.current ?? baseline, now);

  if (!baseline) {
    if (!complete) {
      await storage.set(key(courseId), { baseline: null, lastCheckedAt: now, lastResult: emptyChanges() });
    } else {
      await storage.set(key(courseId), { baseline: snap, current: snap, lastCheckedAt: now, lastResult: emptyChanges() });
    }
    return { changes: emptyChanges(), firstVisit: true };
  }

  const changes = diffSnapshots(baseline, snap);
  if (!complete) changes.removed = [];
  await storage.set(key(courseId), { baseline, current: snap, lastCheckedAt: now, lastResult: changes });
  return { changes, firstVisit: false };
}

export async function markSeen(courseId) {
  const stored = await storage.get(key(courseId));
  if (!stored?.current) return;
  await storage.set(key(courseId), { ...stored, baseline: stored.current, lastResult: emptyChanges() });
}
