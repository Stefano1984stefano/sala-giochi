// Percorsi: dati puri. Si corre verso z crescente. Gli ostacoli mobili dipendono
// solo dal tempo di gara, così tutti i giocatori li vedono nello stesso punto.
import { makeTrack } from './track.js';

const LISTS = ['platforms', 'movers', 'sweepers', 'hammers', 'pushers', 'items', 'lanes'];

function builder(name, theme, info, shape) {
  const c = {
    name, theme, info, platforms: [], movers: [], sweepers: [], hammers: [], pushers: [],
    checkpoints: [{ z: -6, y: 0, spawnZ: 2 }], items: [], lanes: [], finishZ: 0, finishY: 1.35, laps: 1,
  };
  let z = -6;
  const floor = (len, w, color = 'floor', extra = {}) => {
    c.platforms.push({ x: 0, z: z + len / 2, w, d: len, top: 0, color, ...extra });
    z += len;
  };
  const side = (x, from, len, w, color = 'floor', extra = {}) =>
    c.platforms.push({ x, z: from + len / 2, w, d: len, top: 0, color, ...extra });
  const boxes = (at) => c.items.push({ x: -2.6, z: at, y: 0 }, { x: 2.6, z: at, y: 0 });
  const api = {
    start() { floor(28, 12, 'start'); return api; },
    jumps(list) { // [buco, lunghezza, larghezza]
      for (const [gap, len, w] of list) { z += gap; floor(len, w); }
      z += 3;
      return api;
    },
    gap(n) { z += n; return api; },
    road(len, w = 12) { floor(len, w); return api; },
    check(len = 14) {
      c.checkpoints.push({ z: z + 1, y: 0, spawnZ: z + 5 });
      boxes(z + len - 4);
      floor(len, 12, 'check');
      return api;
    },
    sweepers(speeds) {
      const from = z;
      floor(speeds.length * 16 + 2, 14);
      speeds.forEach((speed, i) => c.sweepers.push({ x: 0, z: from + 9 + i * 16, length: 6, speed, phase: i * 1.5 }));
      return api;
    },
    rafts(n, speed, amp = 3) {
      for (let i = 0; i < n; i++) {
        c.movers.push({ x: 0, z: z + 3.5 + i * 8, w: 6, d: 6, top: 0, amp, speed, phase: i * 2.1 });
      }
      z += n * 8;
      return api;
    },
    hammers(speeds, w = 6) {
      const from = z;
      floor(speeds.length * 12 + 4, w);
      speeds.forEach((speed, i) => c.hammers.push({ x: 0, z: from + 8 + i * 12, len: 6, pivotY: 7.2, amp: 1.15, speed, phase: i * 1.8 }));
      return api;
    },
    pushers(speeds) {
      const from = z;
      floor(speeds.length * 8 + 4, 9);
      speeds.forEach((speed, i) => c.pushers.push({ z: from + 7 + i * 8, amp: 4.5, speed, phase: i * 2, w: 3.5, d: 1.6, h: 1.8 }));
      return api;
    },
    ice(len, w) { floor(len, w, 'ice', { ice: true }); return api; },
    /** Ponte stretto. */
    bridge(len, w = 3.2) { floor(len, w, 'bridge'); return api; },
    /** Striscia turbo: chi ci corre sopra accelera. */
    turbo(len, w = 8) { floor(len, w, 'turbo', { turbo: true }); return api; },
    /** Trampolino che fa volare oltre il vuoto. */
    spring() { floor(3, 8, 'spring', { bounce: true }); z += 3.5; return api; },
    /** Bivio: a sinistra la scorciatoia (ponte stretto col turbo), a destra la strada larga con gli ostacoli. */
    split(len, speed = 1.7) {
      floor(4, 14);
      side(-5, z, len, 2.6, 'turbo', { turbo: true });
      side(3.5, z, len, 9);
      for (let at = 9; at < len - 6; at += 12) c.sweepers.push({ x: 2.5, z: z + at, length: 2.6, speed: at % 24 > 12 ? -speed : speed, phase: at });
      // A destra, oltre le barre, resta un passaggio libero.
      c.lanes.push({ from: z - 6, to: z + len, x: -5, easy: 6.5 });
      z += len;
      floor(5, 14);
      return api;
    },
    finish() {
      for (const top of [0.45, 0.9]) { floor(4, 9, 'alt'); c.platforms.at(-1).top = top; }
      c.finishZ = z + 5;
      floor(14, 12, 'finish');
      c.platforms.at(-1).top = 1.35;
      c.track = makeTrack(shape ?? [[z + 6, 0]]);
      return c;
    },
    /** Chiude l'anello (il giro finisce dove è cominciato) e lo ripete. */
    laps(n) {
      const track = makeTrack(shape, true);
      const rest = track.length - 6 - z;
      if (rest < 0) throw new Error(`${name}: giro troppo lungo di ${-rest}`);
      if (rest > 0) floor(rest, 12);
      const L = track.length;
      const one = Object.fromEntries(LISTS.map((k) => [k, c[k]]));
      const marks = c.checkpoints.slice(1);
      for (const k of LISTS) c[k] = [];
      c.checkpoints = c.checkpoints.slice(0, 1);
      for (let lap = 0; lap < n; lap++) {
        const off = lap * L;
        for (const k of LISTS) {
          c[k].push(...one[k].map((o) => (k === 'lanes' ? { ...o, from: o.from + off, to: o.to + off } : { ...o, z: o.z + off, lap })));
        }
        if (lap) c.checkpoints.push({ z: off + 1, y: 0, spawnZ: off + 4 });
        c.checkpoints.push(...marks.map((m) => ({ ...m, z: m.z + off, spawnZ: m.spawnZ + off })));
      }
      // Un tratto in più dopo il traguardo, per fermarsi.
      c.platforms.push({ x: 0, z: n * L + 8, w: 12, d: 28, top: 0, color: 'start', lap: n });
      c.finishZ = n * L + 4;
      c.finishY = 0;
      c.laps = n;
      c.track = track;
      return c;
    },
  };
  return api;
}

export const COURSES = [
  builder('Cielo', { sky: '#7cc6fe', floor: '#8f7cf7', base: '#3b3470', danger: '#ef476f' }, 'Zattere, martelli e respingenti tra le nuvole.')
    .start().jumps([[2.5, 9.5, 10], [3, 9, 8]]).check(21)
    .sweepers([1.6, -2.0]).check(10)
    .rafts(3, 1.1).check(12)
    .hammers([1.7, 1.9, 2.1]).check(10)
    .pushers([1.8, 2.1, 2.4]).finish(),
  builder('Vulcano', { sky: '#4a1d2f', floor: '#8a5a52', base: '#3a2226', danger: '#ff5714' }, 'Salti tra le rocce e zattere sulla lava.')
    .start().pushers([1.7, 2.0]).check()
    .jumps([[3, 7, 7], [3, 7, 7], [3.2, 7, 7]]).check()
    .hammers([1.9, 2.2], 7).check()
    .rafts(4, 1.2, 2.8).check()
    .sweepers([2.1, -2.3]).finish(),
  builder('Ghiacciaio', { sky: '#cfeeff', floor: '#5aa9d6', base: '#2b5d80', danger: '#d1495b' }, 'Si scivola sul ghiaccio!')
    .start().ice(30, 9).check()
    .sweepers([-1.7]).jumps([[3, 8, 8], [2.8, 8, 8]]).check()
    .ice(26, 8).pushers([1.6, 1.9]).check()
    .rafts(3, 1.3).check()
    .hammers([1.8, 2.0], 7).finish(),
  builder('Giostra', { sky: '#ffd6e8', floor: '#ff8fb1', base: '#8a3b63', danger: '#7b2cbf' },
    'Anello rotondo, 3 giri: trampolino, strisce turbo e barre che girano.', [[188.5, 360]])
    .start().turbo(14).sweepers([1.7, -1.9]).check(12)
    .road(8).spring().road(14).check(12)
    .turbo(10, 6).sweepers([2.0]).laps(3),
  builder('Stadio', { sky: '#bde8b0', floor: '#6fbf73', base: '#2f5d3a', danger: '#e85d04' },
    'Anello lungo, 2 giri: curve sul ghiaccio e una scorciatoia sul ponte.', [[60, 0], [56.5, 180], [60, 0], [56.5, 180]])
    .start().split(36).road(6)
    .ice(44, 11).check(14)
    .pushers([1.7, 2.0, 2.3]).road(6).check(12)
    .ice(36, 10).turbo(10).laps(2),
  builder('Serpentone', { sky: '#22304a', floor: '#7b8cde', base: '#2a3161', danger: '#ffb703' },
    'Percorso lungo pieno di curve strette e ponti sottili.',
    [[30, 0], [30, 120], [20, 0], [52, -200], [24, 0], [52, 200], [20, 0], [38, -150], [30, 0], [40, 130], [120, 0]])
    .start().bridge(16, 4).road(8).sweepers([1.8]).check()
    .bridge(20).road(6).pushers([1.8, 2.1]).check()
    .hammers([1.8, 2.0, 2.2], 6).check()
    .jumps([[2.8, 8, 7], [3, 8, 7]]).bridge(18).check()
    .split(34).turbo(12).check()
    .ice(28, 9).sweepers([-1.8]).check()
    .rafts(3, 1.2, 2.8).check()
    .bridge(14).finish(),
  builder('Grande Traversata', { sky: '#ffb26b', floor: '#c9864f', base: '#5b3a29', danger: '#9d0208' },
    'La più lunga: un po’ di tutto, con due trampolini e due bivi.',
    [[60, 0], [35, 60], [70, 0], [70, -120], [80, 0], [35, 60], [200, 0]])
    .start().split(34).check()
    .spring().road(16).rafts(3, 1.2).check()
    .ice(28, 9).hammers([1.8, 2.1], 7).check()
    .bridge(18).road(6).spring().road(14).check()
    .split(34, 2).turbo(12).check()
    .jumps([[3, 8, 7], [3, 8, 7]]).pushers([1.9, 2.2]).check()
    .sweepers([1.8, -2.0]).road(8).check()
    .bridge(22).turbo(16).finish(),
];

export const moverX = (m, t) => m.x + Math.sin(t * m.speed + m.phase) * m.amp;
export const sweeperAngle = (s, t) => t * s.speed + s.phase;
export const pusherX = (p, t) => Math.sin(t * p.speed + p.phase) * p.amp;
export function hammerHead(h, t) {
  const a = Math.sin(t * h.speed + h.phase) * h.amp;
  return {
    angle: a,
    x: h.x + Math.sin(a) * h.len,
    y: h.pivotY - Math.cos(a) * h.len,
    z: h.z,
    dir: Math.sign(Math.cos(t * h.speed + h.phase)) || 1,
  };
}
