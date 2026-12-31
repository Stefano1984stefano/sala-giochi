export const MAX_PLAYERS = 5;

// Le auto sono tante righe con gli stessi campi: in rete i nomi dei campi si scrivono una volta sola.
export function packView(v) {
  if (!v.cars?.length) return v;
  const keys = Object.keys(v.cars[0]);
  return { ...v, cars: { keys, rows: v.cars.map((c) => keys.map((k) => c[k])) } };
}
export function unpackView(v) {
  if (!v?.cars?.rows) return v;
  const { keys, rows } = v.cars;
  return { ...v, cars: rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]]))) };
}
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const COLORS = ['#ff5a5f', '#2ec4ff', '#ffd23f', '#5fe08a', '#a970ff'];
export const makeCode = (random = Math.random) =>
  Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)]).join('');
export const normalizeCode = (s) =>
  String(s ?? '').toUpperCase().split('').filter((c) => CODE_LETTERS.includes(c)).join('').slice(0, 4);
export const cleanName = (s) =>
  String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) || 'Giocatore';
