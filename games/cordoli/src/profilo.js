// La bacheca di ogni pilota: vittorie, coppe e record, salvati sul telefono sotto il suo nome.
import { PRIZES } from './garage.js';
const PREFIX = 'cordoli-pilota:';
const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const keyOf = (name) => PREFIX + String(name).trim().toLowerCase();
const blank = () => ({ gare: 0, vittorie: 0, podi: 0, coppe: 0, eliminazioni: 0, squadre: 0, record: {}, amici: {}, trofei: [], monete: 30, garage: { look: [0, 0, 0], miei: [] } });

/** I record di prima erano del telefono, senza nome: passano al primo pilota che si presenta. */
function oldRecords(s) {
  const out = {}, all = Array.from({ length: s.length }, (_, i) => s.key(i));
  if (all.some((k) => k?.startsWith(PREFIX))) return out;
  for (const k of all) {
    const m = /^cordoli-record-(.+)$/.exec(k ?? ''), t = m && Number(s.getItem(k));
    if (t > 0) out[m[1]] = t;
  }
  return out;
}

export function loadProfile(name, s = store()) {
  try {
    const saved = JSON.parse(s.getItem(keyOf(name)));
    // Chi correva già prima del garage trova le monete delle sue gare.
    if (saved && saved.monete === undefined) saved.monete = 30 + (saved.gare || 0) * 8 + (saved.vittorie || 0) * 5 + (saved.coppe || 0) * PRIZES.coppa;
    return saved ? { ...blank(), ...saved } : { ...blank(), record: oldRecords(s) };
  } catch { return blank(); }
}
export function saveProfile(name, p, s = store()) {
  try { s.setItem(keyOf(name), JSON.stringify(p)); } catch { /* memoria piena o non disponibile */ }
  return p;
}

/** Il giro di un pilota: vero se è il suo record. */
export function saveLap(name, track, kind, time, s = store()) {
  const p = loadProfile(name, s), key = `${track}-${kind}`;
  if (!(time > 0) || (p.record[key] && p.record[key] <= time)) return false;
  p.record[key] = time;
  saveProfile(name, p, s);
  return true;
}

// Il fantasma: dov'era l'auto ogni decimo di secondo nel giro record, [x, y, direzione × 100].
const ghostKey = (name, track, kind) => `cordoli-fantasma:${String(name).trim().toLowerCase()}:${track}-${kind}`;
export function saveGhost(name, track, kind, tape, s = store()) {
  try { s.setItem(ghostKey(name, track, kind), JSON.stringify(tape.flat())); } catch { /* memoria piena: si corre senza */ }
}
export function loadGhost(name, track, kind, s = store()) {
  try {
    const flat = JSON.parse(s.getItem(ghostKey(name, track, kind)));
    return Array.isArray(flat) && flat.length > 30 ? flat : null;
  } catch { return null; }
}
/** Posizione del fantasma a `t` secondi dall'inizio del giro; null quando ha finito. */
export function ghostAt(flat, t) {
  const k = Math.floor(t * 10), f = t * 10 - k;
  if (!flat || k < 0 || (k + 2) * 3 > flat.length) return null;
  const [x, y, a, X, Y, A] = flat.slice(k * 3, k * 3 + 6);
  const turn = Math.atan2(Math.sin((A - a) / 100), Math.cos((A - a) / 100));
  return { x: x + (X - x) * f, y: y + (Y - y) * f, a: a / 100 + turn * f };
}

/** Gara finita: `view` è quello che vede il pilota al posto `seat`. */
export function saveRace(view, seat, today = new Date(), s = store()) {
  const me = view.players[seat], place = view.results?.findIndex((r) => r.i === seat) ?? -1;
  if (!me || place < 0 || view.quali) return null;
  const p = loadProfile(me.name, s), rivals = view.results.length > 1;
  p.gare++;
  p.guadagno = PRIZES.gara + (rivals ? PRIZES.posti[place] ?? 0 : 0) + (view.laps >= 3 && rivals ? PRIZES.lunga : 0);
  if (rivals && place === 0) p.vittorie++;
  if (rivals && place < 3) p.podi++;
  if (view.knock && place === 0) { p.eliminazioni++; p.guadagno += PRIZES.eliminazione; }
  if (view.sides && view.sides[0].team === view.results[place].team) { p.squadre++; p.guadagno += PRIZES.squadra; }
  view.players.forEach((o, i) => {
    if (i === seat || !o.online || o.name === me.name) return;
    const other = view.results.findIndex((r) => r.i === i);
    if (other < 0) return;
    const f = (p.amici[o.name] = { v: 0, s: 0, ...p.amici[o.name] });
    if (place < other) f.v++; else f.s++;
  });
  const cup = view.cup;
  if (cup && !cup.next && cup.table?.[0].seat === seat && cup.table.length > 1) {
    p.coppe++;
    p.guadagno += PRIZES.coppa;
    p.trofei = [{ data: today.toISOString().slice(0, 10), gare: cup.races, punti: cup.table[0].points }, ...p.trofei].slice(0, 12);
  }
  p.monete += p.guadagno;
  return saveProfile(me.name, p, s);
}
