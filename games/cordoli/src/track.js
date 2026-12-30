// Le piste: ognuna è un anello descritto dai suoi angoli (con il raggio della curva).
export const KERB = 20;
export const STEP = 16;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Ogni angolo: [x, y, raggio, fondo del tratto che segue]. 't' = terra, altrimenti asfalto.
export const TRACKS = {
  autodromo: {
    name: 'Autodromo', note: 'Tutto asfalto, curve larghe e veloci.', width: 180, run: 110, start: [1400, 2560], world: { w: 4300, h: 3050 },
    smooth: [
      [1400, 2560], [2200, 2575], [3000, 2560], [3550, 2450], [3850, 2120], [3830, 1650],
      [3660, 1250], [3850, 850], [3680, 500], [3200, 420], [2790, 620], [2660, 1150],
      [2380, 1420], [2040, 1330], [1920, 980], [1880, 620], [1540, 420], [1060, 430],
      [820, 660], [520, 690], [390, 960], [560, 1330], [740, 1640], [540, 1950], [430, 2250], [700, 2500],
    ],
  },
  sterrato: {
    name: 'Sterrato', note: 'Tutta terra, tornanti stretti: si derapa.', width: 165, run: 80, start: [1400, 2500], world: { w: 4100, h: 2900 }, theme: 'terra',
    corners: [
      [3700, 2500, 210], [3700, 300, 170], [3100, 300, 150], [3100, 1550, 130], [2650, 1550, 130], [2650, 300, 140],
      [2150, 300, 140], [2150, 1550, 130], [1650, 1550, 130], [1650, 300, 140], [1100, 300, 140], [1100, 900, 120],
      [400, 900, 130], [400, 1500, 130], [850, 1500, 120], [850, 1950, 120], [400, 1950, 130], [400, 2500, 180],
    ].map((c) => [...c, 't']),
  },
  ponte: {
    name: 'Il Ponte', note: 'Metà asfalto e metà terra, con il cavalcavia.', width: 165, run: 80, start: [1400, 2500], world: { w: 4100, h: 2900 },
    corners: [
      [3500, 2500, 190], [3500, 2000, 120], [3000, 2000, 120], [3000, 1550, 120], [3600, 1550, 130], [3600, 1000, 170, 't'],
      [700, 1000, 150, 't'], [700, 300, 150, 't'], [1100, 300, 100, 't'], [1100, 650, 100, 't'], [1550, 650, 100, 't'], [1550, 300, 100, 't'],
      [2000, 300, 140, 't'], [2000, 1700, 140, 't'], [600, 1700, 150], [600, 2500, 170],
    ],
    // Il cavalcavia: passa sopra il tratto che incrocia.
    bridge: { x: 2000, y: 1000, half: 270 },
  },
  // Due circuiti famosi, ridisegnati in modo semplice. Qui il traguardo si passa verso sinistra (west).
  monaco: {
    name: 'Monaco', note: 'Tra il mare e i palazzi, senza vie di fuga: vietato sbagliare.', flag: 'mc', width: 150, run: 8, city: true,
    west: true, start: [2500, 3000], world: { w: 4100, h: 3400 },
    smooth: [
      [2500, 3000], [1700, 3000], [1150, 3000], [850, 2950], [700, 2750], [700, 2350], [790, 1900], [720, 1450], [560, 1150], [580, 880],
      [800, 700], [1100, 660], [1450, 580], [1850, 580], [2130, 700], [2200, 950], [2180, 1180], [2320, 1330], [2540, 1300], [2610, 1100],
      [2560, 860], [2680, 660], [2950, 620], [3300, 640], [3550, 780], [3700, 1100], [3760, 1550], [3660, 1950], [3430, 2130], [3430, 2320],
      [3270, 2450], [3310, 2620], [3560, 2650], [3750, 2800], [3660, 2990], [3300, 3000],
    ],
    tunnel: { x: 3720, y: 1420, half: 420 },
    water: [[1150, 1550, 1950, 1000], [3900, -700, 1500, 4800]], // il porto e il mare aperto
  },
  suzuka: {
    name: 'Suzuka', note: 'La pista a otto: le esse, il ponte, il tornante e la chicane.', flag: 'jp', width: 160, run: 70,
    west: true, start: [2500, 3000], world: { w: 4200, h: 3400 },
    smooth: [
      [2500, 3000], [1700, 3000], [1150, 3000], [720, 2900], [560, 2620], [700, 2360], [960, 2180], [720, 1940], [640, 1720],
      [900, 1540], [760, 1300], [700, 1050], [790, 800], [1050, 700], [1330, 760], [1480, 980], [1700, 1140], [2050, 1160], [2600, 1160],
      [2980, 1150], [3270, 1100], [3420, 920], [3290, 760], [3060, 770], [2870, 670], [2870, 450], [2760, 260], [2520, 230], [2340, 370],
      [2300, 650], [2300, 1150], [2300, 1650], [2340, 1980], [2500, 2180], [2780, 2250], [2980, 2220], [3090, 2350], [3300, 2390],
      [3600, 2420], [3760, 2600], [3740, 2870], [3520, 3000], [3100, 3000],
    ],
    bridge: { x: 2300, y: 1160, half: 270 },
  },
};

function spline(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3));
}

/** Linea fitta di punti: [x, y, terra]. */
function outline(def) {
  const out = [];
  if (def.smooth) {
    const P = def.smooth, n = P.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < 100; j++) out.push([...spline(P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n], j / 100), false]);
    return out;
  }
  const C = def.corners, n = C.length;
  const arcs = C.map(([x, y, r], i) => {
    const a = C[(i + n - 1) % n], b = C[(i + 1) % n];
    const inx = x - a[0], iny = y - a[1], li = Math.hypot(inx, iny);
    const ox = b[0] - x, oy = b[1] - y, lo = Math.hypot(ox, oy);
    const turn = Math.atan2(inx * oy - iny * ox, inx * ox + iny * oy);
    const cut = r * Math.tan(Math.abs(turn) / 2);
    const from = [x - (inx / li) * cut, y - (iny / li) * cut];
    const side = Math.sign(turn);
    const cx = from[0] - (iny / li) * r * side, cy = from[1] + (inx / li) * r * side;
    return { from, to: [x + (ox / lo) * cut, y + (oy / lo) * cut], cx, cy, r, turn, a0: Math.atan2(from[1] - cy, from[0] - cx) };
  });
  arcs.forEach((c, i) => {
    const before = !!C[(i + n - 1) % n][3], after = !!C[i][3];
    const steps = Math.max(4, Math.ceil(Math.abs(c.turn) * c.r / 3));
    for (let k = 0; k <= steps; k++) {
      const a = c.a0 + (c.turn * k) / steps;
      out.push([c.cx + Math.cos(a) * c.r, c.cy + Math.sin(a) * c.r, k < steps / 2 ? before : after]);
    }
    const next = arcs[(i + 1) % n];
    const len = Math.hypot(next.from[0] - c.to[0], next.from[1] - c.to[1]);
    for (let d = 3; d < len - 2; d += 3) out.push([c.to[0] + ((next.from[0] - c.to[0]) * d) / len, c.to[1] + ((next.from[1] - c.to[1]) * d) / len, after]);
  });
  return out;
}

function build(id) {
  const def = TRACKS[id];
  const fine = outline(def);
  const lengths = [0];
  for (let i = 1; i <= fine.length; i++) {
    const a = fine[i - 1], b = fine[i % fine.length];
    lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  // Il traguardo è il punto della linea più vicino a def.start.
  let first = 0, best = Infinity;
  fine.forEach((p, i) => { const d = Math.hypot(p[0] - def.start[0], p[1] - def.start[1]); if (d < best) { best = d; first = i; } });
  const total = lengths[fine.length];
  const count = Math.round(total / STEP);
  const track = [];
  let k = first;
  for (let i = 0; i < count; i++) {
    let d = lengths[first] + (i * total) / count;
    if (d >= total) { d -= total; if (k >= first) k = 0; }
    while (lengths[k + 1] < d) k++;
    const a = fine[k], b = fine[(k + 1) % fine.length];
    const f = (d - lengths[k]) / (lengths[k + 1] - lengths[k] || 1);
    track.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dirt: a[2], z: 0 });
  }
  const M = track.length;
  track.forEach((p, i) => {
    const a = track[(i + M - 1) % M], b = track[(i + 1) % M];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    p.tx = (b.x - a.x) / len; p.ty = (b.y - a.y) / len;
    p.nx = -p.ty; p.ny = p.tx; // a destra di chi guida
    p.a = Math.atan2(p.ty, p.tx);
  });
  track.forEach((p, i) => {
    p.k = wrapAngle(track[(i + 3) % M].a - track[(i + M - 3) % M].a) / (6 * STEP); // positiva = curva a destra
    p.curve = Math.abs(p.k) > 1 / 1100;
    const tu = def.tunnel;
    if (tu && Math.abs(p.x - tu.x) < 260 && Math.abs(p.y - tu.y) < tu.half) p.tunnel = true;
    const br = def.bridge;
    if (br && Math.abs(p.tx) < 0.3 && Math.abs(p.x - br.x) < 30 && Math.abs(p.y - br.y) < br.half) p.z = 1;
  });
  return track;
}

const cache = new Map();
export let ID, TRACK, N, WIDTH, WALL, WORLD, INFO, PIT;

/** Cambia pista (tutti i moduli vedono subito quella nuova). */
export function setTrack(id) {
  if (id === ID || !TRACKS[id]) return;
  if (!cache.has(id)) cache.set(id, build(id));
  ID = id; INFO = TRACKS[id]; TRACK = cache.get(id); N = TRACK.length;
  WIDTH = INFO.width; WALL = WIDTH / 2 + INFO.run; WORLD = INFO.world;
  // La corsia dei box, lungo il rettilineo di partenza (lato interno).
  PIT = { from: -30, to: 55, near: WIDTH / 2 + 14, far: WIDTH / 2 + 74, stop: 12, limit: 230, time: 3,
    lead: INFO.city ? 0 : 40 }; // quanto prima il computer si sposta verso i box (in città la barriera è chiusa)
}
setTrack('autodromo');

export const at = (i) => TRACK[((Math.round(i) % N) + N) % N];
/** Posizione lungo il rettilineo dei box: negativa prima del traguardo. */
export const along = (i) => (i > N / 2 ? i - N : i);
export const inPit = (i) => along(i) >= PIT.from && along(i) <= PIT.to;

/** Campione più vicino, cercato attorno a quello di prima (così non si taglia la pista). */
export function nearest(x, y, from, range = 14) {
  let best = from, bd = Infinity;
  for (let o = -range; o <= range; o++) {
    const i = (from + o + N) % N;
    const d = (TRACK[i].x - x) ** 2 + (TRACK[i].y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** Scostamento dalla linea di mezzo (positivo a destra). */
export const offset = (x, y, i) => (x - TRACK[i].x) * TRACK[i].nx + (y - TRACK[i].y) * TRACK[i].ny;

export function surfaceAt(i, d) {
  const a = Math.abs(d), p = TRACK[i];
  if (a <= WIDTH / 2) return p.dirt ? 'terra' : 'asfalto';
  if (d < 0 && inPit(i) && a <= PIT.far + 8) return 'asfalto';
  if (!p.dirt && p.curve && a <= WIDTH / 2 + KERB) return 'cordolo';
  if (p.curve && Math.sign(d) === -Math.sign(p.k)) return 'ghiaia';
  return 'erba';
}

/** Posto in griglia (0 = primo), dietro la linea del traguardo; `gap` campioni tra uno e l'altro. */
export function gridSlot(k, gap = 4) {
  const i = (N - 5 - k * gap + N) % N;
  const p = TRACK[i], side = k % 2 ? 40 : -40;
  return { x: p.x + p.nx * side, y: p.y + p.ny * side, a: p.a, i, prog: i - N };
}
