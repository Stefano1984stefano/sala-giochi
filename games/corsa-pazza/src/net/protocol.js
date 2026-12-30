export const MAX_PLAYERS = 4;
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // senza I e O
export const PEER_PREFIX = 'salagiochi-corsapazza-v2-';
export const COLORS = ['#ff5a5f', '#2ec4ff', '#ffd23f', '#5fe08a'];

export function makeCode(random = Math.random) {
  return Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)]).join('');
}
export const normalizeCode = (s) =>
  String(s ?? '').toUpperCase().split('').filter((c) => CODE_LETTERS.includes(c)).join('').slice(0, 4);
export const cleanName = (s) =>
  String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) || 'Giocatore';

const num = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;

export function validState(s) {
  return !!s && num(s.x, -100, 100) && num(s.y, -100, 100) && num(s.z, -100, 2000) && num(s.yaw, -10, 10) &&
    (s.vx === undefined || num(s.vx, -60, 60)) && (s.vz === undefined || num(s.vz, -60, 60)) &&
    (s.fx === undefined || num(s.fx, 0, 15));
}
