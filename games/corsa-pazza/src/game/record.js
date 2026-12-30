// Record personale per percorso, con il «fantasma» del giro migliore.
export const GAP = 100; // ms tra un campione e l'altro

const key = (course) => `corsa-record-${course}`;

export function loadRecord(course, storage) {
  try {
    const r = JSON.parse(storage.getItem(key(course)));
    return r && Number.isFinite(r.time) && Array.isArray(r.path) ? r : null;
  } catch { return null; }
}

/** Salva solo se è il tempo migliore. */
export function saveRecord(course, time, path, storage) {
  const old = loadRecord(course, storage);
  if (old && old.time <= time) return false;
  try { storage.setItem(key(course), JSON.stringify({ time: Math.round(time), path })); } catch { return false; }
  return true;
}

export function sample(path, elapsed, p) {
  const round = (v) => Math.round(v * 100) / 100;
  while (path.length * GAP <= elapsed && path.length < 4000) path.push([round(p.x), round(p.y), round(p.z), round(p.yaw)]);
}

export function ghostAt(path, elapsed) {
  if (!path.length) return null;
  const i = Math.min(path.length - 1, Math.max(0, Math.floor(elapsed / GAP)));
  const a = path[i], b = path[i + 1] ?? a;
  const k = Math.max(0, Math.min(1, elapsed / GAP - i));
  if (Math.abs(b[2] - a[2]) > 8) return { x: b[0], y: b[1], z: b[2], yaw: b[3] };
  return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k, yaw: b[3] };
}
