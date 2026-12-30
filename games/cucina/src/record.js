// Stelle migliori per cucina, salvate sul dispositivo.
const KEY = 'cucina-stelle';
export function loadStars(storage) {
  try { const v = JSON.parse(storage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveStars(level, stars, storage) {
  const all = loadStars(storage);
  if (!(stars > (all[level] ?? 0))) return false;
  all[level] = stars;
  try { storage.setItem(KEY, JSON.stringify(all)); } catch { return false; }
  return true;
}
export const starText = (n = 0) => '★'.repeat(n) + '☆'.repeat(3 - n);
