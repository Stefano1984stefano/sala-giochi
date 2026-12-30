// Record della modalità Infinita: ondate respinte, separato per numero di giocatori.
const KEY = 'torta-record-infinita';

/** Ondate respinte per intero, ricavate da quello che arriva a schermo. */
export const cleared = (v) => Math.max(0, !v.over && v.pause > 0 ? v.wave : v.wave - 1);

export function loadRecords(storage) {
  try {
    const r = JSON.parse(storage.getItem(KEY));
    return r && typeof r === 'object' ? r : {};
  } catch { return {}; }
}

/** Salva solo se è meglio di prima. */
export function saveRecord(players, waves, storage) {
  const all = loadRecords(storage);
  if (!(waves > (all[players] ?? 0))) return false;
  all[players] = waves;
  try { storage.setItem(KEY, JSON.stringify(all)); } catch { return false; }
  return true;
}

export function recordText(storage) {
  return Object.entries(loadRecords(storage))
    .map(([n, waves]) => `${n === '1' ? 'da solo' : `in ${n}`} ${waves} ondate`).join(' · ');
}
