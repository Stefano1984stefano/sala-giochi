export const MAX_PLAYERS = 4;
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const PEER_PREFIX = 'salagiochi-bombe-v1-';
export const COLORS = ['#ff5a5f', '#2ec4ff', '#ffd23f', '#5fe08a'];

export const makeCode = (random = Math.random) =>
  Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)]).join('');
export const normalizeCode = (s) =>
  String(s ?? '').toUpperCase().split('').filter((c) => CODE_LETTERS.includes(c)).join('').slice(0, 4);
export const cleanName = (s) =>
  String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) || 'Giocatore';
