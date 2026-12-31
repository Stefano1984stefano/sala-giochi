// La guida: ogni mezzo ha una direzione e una velocità separate, gomme con una presa massima
// e, se ce l'ha, un rimorchio che segue il gancio e sbanda se si esagera.
import { TRACK, N, STEP, WALL, WIDTH, PIT, along, inPit, nearest, offset, surfaceAt, wrapAngle, at } from './track.js';

// Ogni gara è di un solo mezzo. `dirt` = quanta presa resta sulla terra.
const TURISMO = { vmax: 540, acc: 270, brake: 600, grip: 920, turn: 2.95, heavy: 800, mass: 1, len: 50, wid: 27, dirt: 0.6 };
export const CARS = [
  { id: 'f2', name: 'F2', open: true, note: 'Velocissima, ma più facile da tenere della F1. Sulla terra pattina.', vmax: 780, acc: 450, brake: 950, grip: 1550, turn: 3.6, heavy: 1400, mass: 0.82, len: 52, wid: 28, dirt: 0.45, stars: [3, 3, 3], pitch: 1.55 },
  { ...TURISMO, id: 'turismo', name: 'Turismo', note: 'La più docile: facile da guidare.', stars: [1, 2, 2], pitch: 1.05 },
  { id: 'stock', name: 'Stock car', note: 'Forte sul dritto, frena lunga e derapa.', vmax: 660, acc: 260, brake: 450, grip: 660, turn: 2.6, heavy: 900, mass: 1.4, len: 56, wid: 29, dirt: 0.62, stars: [2, 1, 1], pitch: 0.75 },
  { id: 'rally', name: 'Rally', note: 'Fatta per lo sterrato: scatta e tiene sulla terra.', vmax: 590, acc: 390, brake: 750, grip: 1000, turn: 3.3, heavy: 900, mass: 1, len: 46, wid: 28, dirt: 0.95, stars: [2, 2, 3], pitch: 1.25 },
  { ...TURISMO, id: 'roulotte', name: 'Con roulotte', note: 'La turismo con la roulotte: se esageri sbanda.', vmax: 470, acc: 200, brake: 470, turn: 2.3, heavy: 1300, stars: [1, 1, 1], pitch: 0.95,
    trailer: { kind: 'roulotte', len: 54, wid: 31, axle: 46, hitch: 30, grip: 490, sway: 2.4, mass: 0.7 } },
  { id: 'trattore', name: 'Trattore', note: 'La motrice del camion, senza rimorchio.', vmax: 520, acc: 240, brake: 520, grip: 850, turn: 2.4, heavy: 800, mass: 2.2, len: 52, wid: 33, dirt: 0.65, stars: [1, 1, 2], pitch: 0.55 },
  { id: 'bilico', name: 'Bilico', note: 'Il camion completo: in curva allarga, o il rimorchio taglia!', vmax: 460, acc: 165, brake: 390, grip: 800, turn: 1.75, heavy: 1500, mass: 2.4, len: 52, wid: 33, dirt: 0.65, stars: [1, 1, 1], pitch: 0.45,
    trailer: { kind: 'semi', len: 108, wid: 34, axle: 86, hitch: 9, grip: 400, sway: 1.8, mass: 1.6 } },
  // In fondo all'elenco, così i record salvati (per numero di mezzo) restano validi; nel menu è la prima.
  { id: 'f1', name: 'F1', open: true, note: 'La più veloce di tutte: scatto, freni e curve da brivido. Sulla terra pattina.', vmax: 930, acc: 600, brake: 1250, grip: 2050, turn: 3.8, heavy: 1700, mass: 0.82, len: 56, wid: 29, dirt: 0.28, gears: 8, stars: [4, 4, 4], pitch: 1.8 },
  { id: 'kart', name: 'Kart', open: true, note: 'Piccolo e a marcia unica: scatta subito, gira stretto e non va fortissimo.', vmax: 520, acc: 430, brake: 700, grip: 1350, turn: 3.7, heavy: 1200, mass: 0.5, len: 34, wid: 27, dirt: 0.55, gears: 1, stars: [1, 3, 2], pitch: 2.1 },
];
/** L'ordine nel menu: prima la F1. */
const F1 = CARS.findIndex((c) => c.id === 'f1');
export const MENU = [F1, ...[...CARS.keys()].filter((i) => i !== F1)];

/** Quante marce ha il mezzo (il kart una sola). */
export const gearsOf = (kind) => CARS[kind].gears ?? 6;
/** Fin dove arriva una marcia. */
export const gearTop = (kind, g) => CARS[kind].vmax * (g / gearsOf(kind)) ** 0.6;
/** La marcia che metterebbe il cambio automatico a questa velocità. */
export function autoGear(kind, v) {
  let g = 1;
  while (g < gearsOf(kind) && v > gearTop(kind, g) * 0.96) g++;
  return g;
}
export const SPIN = 0.9; // secondi di ruote che pattinano se si parte troppo presto
export const BOOST = 1; // secondi di spinta con la partenza lampo

export const SURFACES = {
  asfalto: { grip: 1, top: 1, drag: 0.03, hold: 9 },
  cordolo: { grip: 0.9, top: 1, drag: 0.06, hold: 9 },
  terra: { grip: 1, top: 0.92, drag: 0.07, hold: 5 }, // presa per il fattore `dirt` del mezzo
  ghiaccio: { grip: 0.42, top: 1, drag: 0.02, hold: 5 },
  erba: { grip: 0.52, top: 0.55, drag: 0.5, hold: 6 },
  ghiaia: { grip: 0.45, top: 0.36, drag: 1.3, hold: 6 },
};
// Sul bagnato: quanta presa resta su ogni fondo.
const WET = { asfalto: 0.72, cordolo: 0.6, terra: 0.85, ghiaccio: 0.9, erba: 0.85, ghiaia: 0.9 };
export const BANK = 1.3; // quanta presa in più danno le curve sopraelevate
// Le gomme come in F1, quando ci sono le soste. `grip`: presa su strada asciutta, umida e allagata.
export const TYRES = [null,
  { id: 'soft', name: 'Soft', mark: 'S', color: '#ff3b4d', grip: [1.07, 0.82, 0.62], life: [0.6, 0.6] },
  { id: 'medie', name: 'Medie', mark: 'M', color: '#ffd23f', grip: [1, 0.78, 0.6], life: [1, 1] },
  { id: 'hard', name: 'Hard', mark: 'H', color: '#f4f4f8', grip: [0.95, 0.75, 0.58], life: [1.7, 1.7] },
  { id: 'inter', name: 'Intermedie', mark: 'I', color: '#3ed37a', grip: [0.9, 0.9, 0.74], life: [0.5, 1] },
  { id: 'wet', name: 'Full wet', mark: 'W', color: '#2e8bff', grip: [0.82, 0.84, 0.86], life: [0.4, 1] },
];
/** Le gomme adatte a quanta acqua c'è (0 asciutto, 1 allagato). */
export const bestTyre = (water) => (water > 0.75 ? 5 : water > 0.3 ? 4 : 2);
const tyreGrip = (tyre, water) => {
  const [dry, damp, soaked] = TYRES[tyre].grip;
  return water < 0.5 ? dry + (damp - dry) * water * 2 : damp + (soaked - damp) * (water * 2 - 1);
};
const tyreLife = (c) => (c.tyre ? TYRES[c.tyre].life[c.wet > 0.2 ? 1 : 0] : 1);
function gripOn(T, surf, i, wet, tyre = 0) {
  const water = Number(wet) || 0, paved = surf === 'asfalto' || surf === 'cordolo';
  const rain = tyre && paved ? tyreGrip(tyre, water) * (surf === 'cordolo' ? 1 - 0.17 * water : 1) : 1 - (1 - WET[surf]) * water;
  return rain * SURFACES[surf].grip * (surf === 'terra' ? T.dirt : 1) * (surf === 'asfalto' && at(i).bank ? BANK : 1);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const FIFTH = 7; // quanto il semirimorchio sporge davanti alla ralla
// Con le soste attive: quanto dura un pieno e un treno di gomme (in giri, andando forte).
export const FUEL_LAPS = 4.3;
export const TYRE_LAPS = 6;

/** Lunghezza complessiva, rimorchio compreso. */
export const totalLength = (kind) => { const T = CARS[kind], R = T.trailer; return R ? T.len / 2 + R.hitch + R.len + (R.kind === 'semi' ? -FIFTH : 6) : T.len; };

export function makeCar(kind, slot) {
  return { kind, x: slot.x, y: slot.y, a: slot.a, vx: 0, vy: 0, w: 0, st: 0, i: slot.i, prog: slot.prog, slip: 0, surf: 'asfalto', hit: 0, z: 0,
    ta: slot.a, tw: 0, stress: 0, crash: 0, rolled: false, boost: 1, engine: 1,
    bang: 0, dmg: false, hurt: 0, cap: 0, wet: false, out: 0, solo: false, aero: false, draft: 0, turbo: 0, charge: 0, gear: 1, stall: 0, drs: false, pits: false, fuel: 1, wear: 0, service: 0, served: false, lane: false, tyre: 0, next: 0, mad: false, drift: 0, shield: 0, item: '', used: 0 };
}

/** Il punto del gancio e il centro del rimorchio. */
export function trailerAt(c) {
  const T = CARS[c.kind], R = T.trailer;
  if (!R) return null;
  const hx = c.x - Math.cos(c.a) * R.hitch, hy = c.y - Math.sin(c.a) * R.hitch; // gancio dietro il centro
  const mid = R.kind === 'semi' ? R.len * 0.42 : R.len * 0.62;
  return { hx, hy, x: hx - Math.cos(c.ta) * mid, y: hy - Math.sin(c.ta) * mid, ax: hx - Math.cos(c.ta) * R.axle, ay: hy - Math.sin(c.ta) * R.axle };
}

export const TURBO = 1.6; // secondi di turbo, una volta a giro
const DRAFT = 0.07; // quanto si va più forte in scia piena
export const DRS = 0.07; // e quanto col DRS, a meno di un secondo da chi sta davanti

/** La scia: dietro a un'altra auto, vicini e allineati, si va più forte. */
export function slipstream(cars, dt) {
  for (const c of cars) {
    let best = 0;
    if (c.aero && !c.solo && !c.out && Math.hypot(c.vx, c.vy) > 200) {
      const fx = Math.cos(c.a), fy = Math.sin(c.a);
      for (const o of cars) {
        if (o === c || o.out || o.z !== c.z) continue;
        const dx = o.x - c.x, dy = o.y - c.y, front = dx * fx + dy * fy;
        if (front < 40 || front > 360 || Math.abs(dy * fx - dx * fy) > 32 || Math.hypot(o.vx, o.vy) < 150) continue;
        best = Math.max(best, Math.min(1, (360 - front) / 220));
      }
    }
    c.draft += (best - c.draft) * Math.min(1, dt * 4);
  }
}

/** Danni: i primi colpi non si sentono, poi l'auto perde fino a un terzo della velocità. */
export const limp = (c) => (c.dmg ? Math.max(0, c.hurt - 0.3) * 0.48 : 0);

export function stepCar(c, input, dt) {
  if (c.out) return; // eliminata: non è più in pista
  const T = CARS[c.kind], S = SURFACES[c.surf];
  // Ferma ai box: meccanici al lavoro.
  if (c.service > 0) {
    c.vx = c.vy = c.w = c.st = c.slip = 0;
    c.service = Math.max(0, c.service - dt);
    if (!c.service) { c.fuel = 1; c.wear = 0; c.hurt = 0; if (c.pits) c.tyre = c.next || c.tyre; }
    return;
  }
  // Testacoda o ribaltamento: si striscia fino a fermarsi, poi si riparte dritti.
  if (c.crash > 0) {
    c.crash = Math.max(0, c.crash - dt);
    const k = Math.exp(-dt * 2.4);
    c.vx *= k; c.vy *= k; c.w *= Math.exp(-dt * 1.6); c.slip = 1; c.st = 0;
    if (!c.rolled) c.a = wrapAngle(c.a + c.w * dt);
    c.x += c.vx * dt; c.y += c.vy * dt;
    place(c);
    if (!c.crash) {
      c.a = TRACK[c.i].a; c.ta = c.a; c.w = c.tw = c.stress = 0; c.vx = c.vy = 0; c.rolled = false;
    }
    return;
  }
  if (input.t && c.charge) { c.charge = 0; c.turbo = TURBO; }
  c.turbo = Math.max(0, c.turbo - dt);
  c.stall = Math.max(0, c.stall - dt);
  if (c.pits) c.next = input.k || bestTyre(Number(c.wet)); // le gomme che si monteranno al prossimo pit stop
  const push = 1 - limp(c) + DRAFT * c.draft + (c.drs ? DRS : 0) + (c.turbo > 0 ? 0.14 : 0); // scia, DRS e turbo: solo motore, non tenuta
  const want = clamp(input.s || 0, -1, 1);
  const rate = Math.abs(want) < Math.abs(c.st) || want * c.st < 0 ? 11 : 6.5;
  c.st += clamp(want - c.st, -rate * dt, rate * dt);
  if (c.mad) drifting(c, input, dt);

  let fx = Math.cos(c.a), fy = Math.sin(c.a);
  const speed = Math.abs(c.vx * fx + c.vy * fy);
  // Da fermi non si gira; più si va forte meno si sterza.
  const authority = Math.min(1, speed / 120) / (1 + Math.max(0, speed - 260) / T.heavy);
  const spin = c.st * T.turn * authority * Math.sign(c.vx * fx + c.vy * fy || 1);
  c.w += (spin - c.w) * Math.min(1, dt * (c.surf === 'terra' ? 7 : 10));
  c.a = wrapAngle(c.a + c.w * dt);

  fx = Math.cos(c.a); fy = Math.sin(c.a);
  const rx = -fy, ry = fx;
  let vf = c.vx * fx + c.vy * fy;
  let vl = c.vx * rx + c.vy * ry;

  // Le gomme raddrizzano la velocità, ma solo fino alla loro presa massima.
  const G = gripOn(T, c.surf, c.i, c.wet, c.tyre);
  const grip = T.grip * G * c.boost * (1 - 0.32 * c.wear) * (input.b && vf > 60 ? 0.85 : 1);
  const need = vl * S.hold;
  vl -= clamp(need, -grip, grip) * dt;
  c.slip = clamp((Math.abs(need) - grip * 0.8) / grip, 0, 1);
  if (c.surf === 'terra' && Math.abs(vl) > 45) c.slip = Math.max(c.slip, 0.3); // di traverso nella polvere
  vf -= Math.sign(vf) * Math.min(Math.abs(vf), Math.abs(vl) * 0.35 * dt);

  let top = T.vmax * (c.surf === 'terra' ? S.top * Math.min(1, 0.55 + T.dirt / 2) : S.top) * c.engine * push;
  if (c.lane) top = Math.min(top, PIT.limit);
  if (c.cap) top = Math.min(top, c.cap); // dietro alla safety car
  if (c.pits && c.fuel <= 0) top = Math.min(top, 190); // a secco: si arriva piano ai box
  // Il cambio. Automatico: la marcia è solo da guardare. A mano: ogni marcia ha il suo limite;
  // quella giusta spinge un po' di più, una troppo alta fa fatica a ripartire.
  const gears = gearsOf(c.kind), manual = gears > 1 && input.m > 0;
  c.gear = manual ? clamp(Math.round(input.m), 1, gears) : autoGear(c.kind, Math.abs(vf));
  let pull = c.stall > 0 ? 0.35 : 1;
  if (manual) {
    top = Math.min(top, gearTop(c.kind, c.gear) * c.engine * push);
    const low = c.gear > 1 ? gearTop(c.kind, c.gear - 1) * 0.6 : 0;
    pull *= vf < low ? 0.4 + 0.6 * Math.max(0, vf) / low : 1.12;
  }
  if (input.b) {
    if (vf > 4) vf = Math.max(0, vf - T.brake * c.boost * Math.max(0.55, G) * dt);
    else vf = Math.max(-140, vf - 190 * dt); // retromarcia
  } else if (input.g && vf < top) {
    vf += T.acc * pull * (c.turbo > 0 ? 1.7 : 1) * c.engine * (0.45 + 0.55 * G) * Math.max(0, 1 - (vf / (T.vmax * c.engine * push)) ** 2) * dt;
  } else {
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), 60 * dt);
  }
  vf -= vf * S.drag * dt;
  if (vf > top) vf -= (vf - top) * 2.2 * dt;

  c.vx = fx * vf + rx * vl; c.vy = fy * vf + ry * vl;
  c.x += c.vx * dt; c.y += c.vy * dt;
  if (T.trailer) tow(c, T, vf, dt);
  place(c);
  // Contro le barriere il mezzo si raddrizza da solo verso il senso di marcia: nessuno resta incastrato.
  if (c.wall && (input.g || input.b) && vf < 160) c.a = wrapAngle(c.a + clamp(wrapAngle(TRACK[c.i].a - c.a), -1.8 * dt, 1.8 * dt));
  if (c.pits) wear(c, input, Math.abs(vf), dt);
  if (c.pits || c.dmg) pitStop(c);
}

/** Kart Pazzi, turbo in derapata: più si tiene la curva, più forte è la spinta quando si raddrizza. */
export const DRIFT = [[1.6, 1.4], [1, 0.9], [0.55, 0.5]]; // [secondi di curva, secondi di turbo]
export const driftLevel = (d) => { const k = DRIFT.findIndex(([need]) => Math.abs(d) >= need); return k < 0 ? 0 : DRIFT.length - k; };
function drifting(c, input, dt) {
  const fast = Math.hypot(c.vx, c.vy) > 200;
  if (fast && !input.b && Math.abs(c.st) > 0.6 && c.drift * c.st >= 0) { c.drift += Math.sign(c.st) * dt; return; }
  if (!fast || input.b) { c.drift = 0; return; }
  if (Math.abs(c.st) > 0.25 && c.drift * c.st > 0) return; // ancora in curva
  const level = driftLevel(c.drift);
  if (level) c.turbo = Math.max(c.turbo, DRIFT[DRIFT.length - level][1]);
  c.drift = 0;
}

/** Il rimorchio: segue il gancio; troppa forza in curva e la coda parte per conto suo. */
function tow(c, T, vf, dt) {
  const R = T.trailer;
  const hvx = c.vx + c.w * R.hitch * Math.sin(c.a), hvy = c.vy - c.w * R.hitch * Math.cos(c.a);
  const follow = (Math.cos(c.ta) * hvy - Math.sin(c.ta) * hvx) / R.axle;
  const speed = Math.abs(vf);
  const limit = R.grip * gripOn(T, c.surf, c.i, c.wet, c.tyre) * c.boost;
  const excess = Math.max(0, Math.abs(c.w) * speed - limit) / limit;
  const want = follow - Math.sign(c.w) * excess * R.sway;
  c.tw += (want - c.tw) * Math.min(1, dt * (excess ? 6 : 30));
  c.ta = wrapAngle(c.ta + c.tw * dt);
  if (excess > 0) c.slip = Math.max(c.slip, Math.min(1, excess));
  // Troppo veloce e troppo sterzato sull'asfalto: il rimorchio si alza su un fianco e va giù.
  const tipping = excess > 0.1 && speed > 240 && c.surf !== 'terra';
  c.stress = clamp(c.stress + (tipping ? (0.35 + excess) * 1.4 : -1.1) * dt, 0, 1);
  const bend = wrapAngle(c.a - c.ta);
  if (c.stress >= 1) Object.assign(c, { crash: 3, rolled: true, stress: 0, hit: 1 });
  else if (Math.abs(bend) > 1.3 && speed > 170 && vf > 0 && excess > 0) Object.assign(c, { crash: 2.2, rolled: false, stress: 0, hit: 1, w: Math.sign(bend) * 4.5 });
  else if (Math.abs(bend) > 1.4) c.ta = wrapAngle(c.a - Math.sign(bend) * 1.4);
}

function wear(c, input, speed, dt) {
  const laps = (speed * dt) / (N * STEP);
  c.wear = Math.min(1, c.wear + (laps / (TYRE_LAPS * tyreLife(c))) * (1 + c.slip * (c.surf === 'terra' ? 0.5 : 2)));
  c.fuel = Math.max(0, c.fuel - (laps / FUEL_LAPS) * (input.g ? 1.08 : 0.45));
}
function pitStop(c) {
  if (!c.lane) { c.served = false; return; }
  const j = along(c.i);
  if (!c.served && j >= PIT.stop + 5 && j <= PIT.stop + 19 && (c.fuel < 0.93 || c.wear > 0.07 || c.hurt > 0.05 || (c.pits && c.tyre !== c.next))) { c.service = PIT.time; c.served = true; }
}

/** Dove sta il mezzo: avanzamento, superficie e barriere. */
export function place(c) {
  const i = nearest(c.x, c.y, c.i);
  let delta = i - c.i;
  if (delta > N / 2) delta -= N;
  if (delta < -N / 2) delta += N;
  c.prog += delta; c.i = i;
  const p = TRACK[i], d = offset(c.x, c.y, i);
  c.z = p.z;
  // Sul cavalcavia ci sono i parapetti.
  let edge = p.z ? WIDTH / 2 + 6 : WALL;
  // Dove le barriere sono vicine (Monaco) si aprono solo per la corsia dei box.
  if (d < 0 && inPit(i)) {
    const j = along(i), open = clamp(Math.min(j - PIT.from, PIT.to - j) / 10, 0, 1);
    edge = Math.max(edge, edge + (PIT.far + 12 - edge) * open);
  }
  const limit = edge - CARS[c.kind].wid / 2;
  c.wall = Math.abs(d) > limit - 1;
  if (Math.abs(d) > limit) {
    const side = Math.sign(d);
    c.x -= p.nx * (d - side * limit); c.y -= p.ny * (d - side * limit);
    const vn = (c.vx * p.nx + c.vy * p.ny) * side;
    if (vn > 0) {
      c.vx -= p.nx * side * vn * 1.3; c.vy -= p.ny * side * vn * 1.3;
      c.vx *= 0.92; c.vy *= 0.92;
      if (vn > 90) c.hit = 1;
      c.bang = Math.max(c.bang || 0, vn);
    }
  }
  c.surf = surfaceAt(i, d);
  c.lane = d < -PIT.near && inPit(i);
}

/** Cerchi che coprono il mezzo: [x, y, raggio]. */
function shape(c) {
  const T = CARS[c.kind], fx = Math.cos(c.a), fy = Math.sin(c.a);
  const out = [-1, 1].map((s) => [c.x + fx * s * T.len * 0.24, c.y + fy * s * T.len * 0.24, T.wid / 2]);
  const R = T.trailer;
  if (R) {
    const t = trailerAt(c);
    for (const s of R.kind === 'semi' ? [-1, 0, 1] : [-0.6, 0.6]) out.push([t.x + Math.cos(c.ta) * s * R.len * 0.33, t.y + Math.sin(c.ta) * s * R.len * 0.33, R.wid / 2]);
  }
  return out;
}
const massOf = (T) => T.mass + (T.trailer?.mass ?? 0);

/** Contatti: spinte e piccoli rimbalzi. Sopra e sotto il ponte non ci si tocca. */
export function collide(cars) {
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) {
      const p = cars[a], q = cars[b];
      if (p.out || q.out || p.solo || q.solo) continue;
      const gap = Math.abs(p.i - q.i);
      if (p.z !== q.z && Math.min(gap, N - gap) > 40) continue;
      const reach = 40 + totalLength(p.kind) + totalLength(q.kind);
      if (Math.abs(p.x - q.x) > reach || Math.abs(p.y - q.y) > reach) continue;
      const P = massOf(CARS[p.kind]), Q = massOf(CARS[q.kind]);
      for (const [ax, ay, ar] of shape(p)) {
        for (const [bx, by, br] of shape(q)) {
          const dx = bx - ax, dy = by - ay;
          const dist = Math.hypot(dx, dy), min = ar + br;
          if (dist >= min || dist === 0) continue;
          const nx = dx / dist, ny = dy / dist, over = (min - dist) * 0.7;
          const wp = Q / (P + Q), wq = 1 - wp;
          p.x -= nx * over * wp; p.y -= ny * over * wp; q.x += nx * over * wq; q.y += ny * over * wq;
          if (p.service > 0 || q.service > 0) continue;
          const closing = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
          if (closing <= 0) continue;
          const j = closing * 1.25;
          p.vx -= nx * j * wp; p.vy -= ny * j * wp; q.vx += nx * j * wq; q.vy += ny * j * wq;
          if (closing > 60) p.hit = q.hit = 1;
          p.bang = Math.max(p.bang || 0, closing); q.bang = Math.max(q.bang || 0, closing);
        }
      }
    }
  }
}

export const LEVELS = [
  { name: 'Facile', corner: 0.62, top: 0.82 },
  { name: 'Normale', corner: 0.78, top: 0.93 },
  { name: 'Difficile', corner: 1.08, top: 1, brake: 0.72, line: true, boost: 1.34, engine: 1.08 }, // tanta tenuta in curva, motore un po' meno spinto, traiettoria stretta
];

/** Pilota automatico: segue la sua corsia e frena prima delle curve. */
/** Gomme proprio sbagliate per il tempo che fa: conviene fermarsi. */
export function badTyre(c) {
  const water = Number(c.wet) || 0;
  if (!c.tyre) return false;
  if (c.tyre <= 3) return water > 0.45;
  return c.tyre === 4 ? water < 0.15 || water > 0.85 : water < 0.45;
}

export function drive(c, others, level, dt) {
  const T = CARS[c.kind], L = LEVELS[level], R = T.trailer;
  const fx = Math.cos(c.a), fy = Math.sin(c.a);
  const v = c.vx * fx + c.vy * fy;
  c.bot ??= { lane: 0, stuck: 0, back: 0 };
  const m = c.bot;
  if (c.service > 0 || c.crash > 0) return { s: 0, g: 1, b: 0 };
  // Il robot decide prima del rettilineo se fermarsi.
  const j = along(c.i);
  if ((c.pits || c.dmg) && !c.lastLap && j > PIT.from - 45 && j < PIT.from && (c.fuel < 0.34 || c.wear > 0.62 || c.hurt > 0.55 || (c.pits && badTyre(c)))) m.pit = true;
  if (m.pit && (c.served || (j > PIT.stop + 19 && j < PIT.to + 20))) m.pit = false;
  let base = m.base ?? 0;
  if (L.line && !R) {
    // Si stringe verso l'interno della curva che sta arrivando.
    const bend = at(c.i + 10).k;
    if (Math.abs(bend) > 1 / 1100) base = Math.sign(bend) * (WIDTH / 2 - 42) + base * 0.4;
  }
  let lane = m.pit && j > PIT.from - PIT.lead && j < PIT.to ? -(PIT.near + PIT.far) / 2 : base;
  for (const o of others) {
    if (o === c || o.out || c.solo || m.pit || o.z !== c.z) continue;
    const dx = o.x - c.x, dy = o.y - c.y;
    const ahead = dx * fx + dy * fy, side = -dx * fy + dy * fx;
    if (ahead > 0 && ahead < 90 + totalLength(c.kind) && Math.abs(side) < 40) lane = offset(o.x, o.y, o.i) > 0 ? -50 : 50;
  }
  const rate = m.pit || Math.abs(m.lane) > 80 ? 190 : 90;
  m.lane += clamp(lane - m.lane, -rate * dt, rate * dt);

  const look = at(c.i + (70 + Math.max(0, v) * 0.26) / STEP);
  const aim = wrapAngle(Math.atan2(look.y + look.ny * m.lane - c.y, look.x + look.nx * m.lane - c.x) - c.a);

  const flat = T.vmax * L.top * c.engine * (1 - limp(c)) * (c.turbo > 0 ? 1.12 : 1 + DRAFT * c.draft + (c.drs ? DRS : 0));
  let target = c.cap ? Math.min(flat, c.cap + 15) : flat;
  if (m.pit && j > PIT.from - 25 && j < PIT.to) target = Math.min(target, PIT.limit);
  for (let k = 0; k < 56; k++) {
    const p = at(c.i + k), bend = Math.abs(p.k);
    if (bend < 1 / 4000) continue;
    const G = gripOn(T, p.ice ? 'ghiaccio' : p.dirt ? 'terra' : 'asfalto', c.i + k, c.wet, c.tyre);
    const side = Math.min(T.grip, R ? R.grip * 0.92 : Infinity) * G * c.boost * (1 - 0.32 * c.wear);
    const corner = Math.sqrt((side * L.corner) / bend);
    target = Math.min(target, Math.sqrt(corner ** 2 + 2 * T.brake * c.boost * Math.max(0.55, G) * (L.brake ?? 0.55) * Math.max(0, k * STEP - 50)));
  }

  // Incastrato contro qualcosa: un po' di retromarcia.
  m.stuck = Math.abs(v) < 30 ? m.stuck + dt : 0;
  if (m.stuck > 1.2) { m.back = 0.9; m.stuck = 0; }
  if (m.back > 0) {
    m.back -= dt;
    return { s: clamp(-aim * 2, -1, 1), g: 0, b: 1 };
  }
  // Con il rimorchio si sterza solo quanto la coda può reggere.
  let max = 1;
  if (R && v > 190) {
    const authority = 1 / (1 + Math.max(0, v - 260) / T.heavy);
    max = Math.min(1, (R.grip * gripOn(T, c.surf, c.i, c.wet, c.tyre) * c.boost * 1.05) / (v * T.turn * authority));
  }
  return { s: clamp(aim * 2.8, -max, max), g: v < target ? 1 : 0, b: v > target + 25 ? 1 : 0,
    t: c.charge && level && target === flat && Math.abs(aim) < 0.06 && v > T.vmax * 0.55 ? 1 : 0 };
}
