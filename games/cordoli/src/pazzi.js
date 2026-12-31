// Kart Pazzi: casse a sorpresa sulla pista, e dentro razzo, peperoncino, scudo o macchia d'olio.
// Tutto questo lo decide l'arbitro; gli altri telefoni disegnano quello che ricevono.
import { N, STEP, WIDTH, at, offset } from './track.js';

export const ITEMS = { razzo: '🚀', peperoncino: '🌶️', scudo: '🛡️', olio: '🛢️' };
const WHERE = [0.13, 0.31, 0.5, 0.68, 0.86]; // a che punto del giro stanno le file di casse
const BACK = 4; // secondi prima che una cassa torni
export const ROCKET = 1100;
const SHIELD = 8, OIL = 25, SPIN = 1.1, CHILI = 1.6;

/** Le casse, uguali per tutti perché dipendono solo dalla pista. */
export function boxSpots() {
  const lane = WIDTH / 4;
  return WHERE.flatMap((f) => {
    const p = at(Math.round(N * f));
    return [-lane, 0, lane].map((d) => ({ x: p.x - Math.sin(p.a) * d, y: p.y + Math.cos(p.a) * d, z: p.z }));
  });
}

export const newPazzi = () => ({ back: Array(WHERE.length * 3).fill(0), shots: [], oils: [] });

/** Testacoda, a meno che lo scudo non pari il colpo. */
export function spin(c) {
  if (c.shield > 0) { c.shield = 0; return false; }
  if (c.crash > 0) return false;
  Object.assign(c, { crash: SPIN, rolled: false, w: c.st < 0 ? -10 : 10, turbo: 0, drift: 0 });
  return true;
}

/** Cosa esce dalla cassa: a chi sta dietro capita più spesso qualcosa per rimontare. */
export function draw(rank, field, random = Math.random) {
  const behind = field > 1 ? rank / (field - 1) : 0;
  const weights = [['razzo', 0.5 + behind * 2], ['peperoncino', 0.7 + behind * 1.5], ['scudo', 1], ['olio', 2 - behind * 1.6]];
  let k = random() * weights.reduce((n, [, w]) => n + w, 0);
  return weights.find(([, w]) => (k -= w) <= 0)?.[0] ?? 'scudo';
}

export function use(game, i) {
  const c = game.cars[i], item = c.item;
  if (!item || c.crash > 0 || c.done || c.out) return;
  c.item = '';
  if (item === 'peperoncino') c.turbo = Math.max(c.turbo, CHILI);
  else if (item === 'scudo') c.shield = SHIELD;
  else if (item === 'olio') game.pazzi.oils.push({ x: c.x - Math.cos(c.a) * 34, y: c.y - Math.sin(c.a) * 34, z: c.z, t: 0, by: i });
  else game.pazzi.shots.push({ s: c.i + 2, lane: offset(c.x, c.y, c.i), x: c.x, y: c.y, a: c.a, z: c.z, t: 0, by: i });
  if (game.pazzi.oils.length > 12) game.pazzi.oils.shift();
}

export function stepPazzi(game, dt) {
  const P = game.pazzi, order = game.ranking(), spots = boxSpots();
  for (let k = 0; k < spots.length; k++) P.back[k] = Math.max(0, P.back[k] - dt);
  for (const [i, c] of game.cars.entries()) {
    if (c.out) continue;
    c.shield = Math.max(0, c.shield - dt);
    spots.forEach((b, k) => {
      if (P.back[k] || c.done || b.z !== c.z || Math.hypot(b.x - c.x, b.y - c.y) > 28) return;
      P.back[k] = BACK;
      if (!c.item) { c.item = draw(order.indexOf(i), order.length); c.wait = 0.7 + Math.random() * 2.5; }
    });
    // I comandi: i giocatori premono il tasto, i robot aspettano un po' e poi lanciano.
    if (game.human(i)) {
      const uses = c.input.u || 0;
      if (uses > c.used) use(game, i);
      c.used = uses;
    } else if (c.item && (c.wait -= dt) <= 0 && !(c.item === 'razzo' && order[0] === i)) use(game, i);
  }
  P.shots = P.shots.filter((s) => {
    s.t += dt;
    s.s += (ROCKET * dt) / STEP;
    // Il razzo segue la pista e si sposta verso chi ha davanti.
    let near = null, gap = 40;
    for (const [i, c] of game.cars.entries()) {
      if (i === s.by || c.out || c.done) continue;
      const ahead = (((c.i - s.s) % N) + N) % N;
      if (ahead < gap) { gap = ahead; near = c; }
    }
    if (near) s.lane += Math.max(-260 * dt, Math.min(260 * dt, offset(near.x, near.y, near.i) - s.lane));
    const p = at(s.s);
    s.x = p.x - Math.sin(p.a) * s.lane; s.y = p.y + Math.cos(p.a) * s.lane; s.a = p.a; s.z = p.z;
    const hit = game.cars.find((c, i) => i !== s.by && !c.out && !c.done && c.z === s.z && Math.hypot(c.x - s.x, c.y - s.y) < 34);
    if (hit) spin(hit);
    return !hit && s.t < 3.5;
  });
  P.oils = P.oils.filter((o) => {
    o.t += dt;
    const hit = game.cars.find((c, i) => !c.out && !c.done && c.z === o.z && (i !== o.by || o.t > 1) && c.crash <= 0 && Math.hypot(c.x - o.x, c.y - o.y) < 26);
    if (hit) spin(hit);
    return !hit && o.t < OIL;
  });
}

export function viewPazzi(P) {
  return {
    taken: P.back.reduce((bits, t, k) => (t > 0 ? bits | (1 << k) : bits), 0),
    shots: P.shots.map((s) => [Math.round(s.x), Math.round(s.y), Math.round(s.a * 100) / 100, s.z]),
    oils: P.oils.map((o) => [Math.round(o.x), Math.round(o.y), o.z]),
  };
}
