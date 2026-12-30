// Salvataggi nel telefono di chi crea il negozio: automatico, 5 slot e la copia di sicurezza.
import { LEVELS } from './data.js';

export const AUTO = 'negozio-salvataggio'; // stesso nome di prima: i negozi già salvati restano
export const BEFORE = 'negozio-prima-del-caricamento';
export const SLOTS = [1, 2, 3, 4, 5].map((n) => `negozio-slot-${n}`);

const valid = (s) => s?.v === 1 && Array.isArray(s.shelves) && Array.isArray(s.showcase) && !!s.storage && !!s.cards;

export function read(key, store = globalThis.localStorage) {
  try {
    const x = JSON.parse(store.getItem(key));
    // L'automatico è salvato "nudo", come nelle versioni precedenti; gli altri hanno data e ora.
    const entry = key === AUTO ? { at: Number(store.getItem(`${AUTO}-ora`)) || 0, state: x } : x;
    return valid(entry?.state) ? entry : null;
  } catch { return null; }
}

export function write(key, state, store = globalThis.localStorage, now = Date.now()) {
  try {
    if (key === AUTO) { store.setItem(AUTO, JSON.stringify(state)); store.setItem(`${AUTO}-ora`, String(now)); }
    else store.setItem(key, JSON.stringify({ at: now, state }));
    return true;
  } catch { return false; }
}

/** Il salvataggio scelto diventa quello in corso; quello di prima resta recuperabile. */
export function restore(key, current, store = globalThis.localStorage) {
  const entry = read(key, store);
  if (!entry) return false;
  const old = current ?? read(AUTO, store)?.state;
  if (old && !write(BEFORE, old, store)) return false;
  return write(AUTO, entry.state, store);
}

export const describe = ({ state }) => `Giorno ${state.day} · € ${state.money} · livello ${LEVELS.filter((x) => state.xp >= x).length}`;
export const when = ({ at }) => (at
  ? new Date(at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : 'data non registrata');
