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
  // Due circuiti da Formula 1, anche questi semplificati e non in scala.
  zandvoort: {
    name: 'Zandvoort', note: 'Tra le dune: stretta e veloce, con due curve sopraelevate dove si tiene di più.', flag: 'nl', width: 160, run: 45, scene: 'dune',
    west: true, start: [1760, 3230], world: { w: 3800, h: 3400 },
    smooth: [
      [1760, 3230], [1510, 3230], [1150, 3230], [790, 3230], [500, 3220], [340, 3120], [310, 2970], [450, 2860], [650, 2840], [940, 2840],
      [1150, 2750], [1330, 2670], [1490, 2720], [1620, 2840], [1760, 2940], [1900, 2940], [1970, 2830], [1920, 2660], [1730, 2440], [1540, 2220],
      [1440, 2020], [1380, 1780], [1240, 1600], [1060, 1460], [910, 1340], [770, 1190], [690, 1010], [630, 810], [590, 630], [630, 450],
      [770, 310], [950, 260], [1190, 300], [1440, 350], [1690, 360], [1870, 430], [1960, 610], [1970, 810], [1930, 1010], [1840, 1160],
      [1690, 1120], [1560, 960], [1420, 760], [1280, 650], [1130, 680], [1070, 850], [1120, 1060], [1250, 1240], [1425, 1420], [1595, 1620],
      [1745, 1800], [1900, 1980], [2070, 2170], [2300, 2350], [2330, 2440], [2250, 2560], [2280, 2680], [2410, 2710], [2660, 2560], [2950, 2390],
      [3170, 2260], [3330, 2200], [3480, 2290], [3590, 2520], [3640, 2770], [3570, 3010], [3420, 3150], [3200, 3220], [2880, 3230], [2520, 3230],
      [2160, 3230],
    ],
    stands: [[2650, 2900, 480], [2230, 3400, 480]], // la marea arancione
    // Le sopraelevate: Hugenholtz e Arie Luyendyk.
    banks: [[1901, 2862, 230], [3528, 2916, 420]],
  },
  spa: {
    name: 'Spa', note: 'Lunghissima, nel bosco: il tornante, il Raidillon e il rettilineo dove si sorpassa.', flag: 'be', flagLeft: true, width: 170, run: 65, scene: 'bosco',
    west: true, start: [1240, 3180], world: { w: 5800, h: 3800 },
    smooth: [
      [1240, 3180], [920, 3180], [600, 3180], [380, 3170], [230, 3100], [210, 2960], [320, 2820], [500, 2640], [680, 2460], [860, 2290],
      [1020, 2130], [1140, 2000], [1230, 1860], [1330, 1730], [1480, 1650], [1670, 1590], [1840, 1500], [2080, 1310], [2320, 1140], [2590, 1020],
      [2960, 910], [3360, 760], [3760, 610], [4160, 450], [4360, 370], [4520, 340], [4630, 410], [4730, 500], [4870, 480], [5020, 390],
      [5160, 420], [5320, 580], [5520, 810], [5700, 1020], [5760, 1180], [5640, 1310], [5460, 1290], [5300, 1100], [5180, 970], [5050, 930],
      [4880, 990], [4600, 1100], [4240, 1200], [3980, 1270], [3810, 1380], [3750, 1560], [3770, 1780], [3870, 1950], [4080, 2060], [4400, 2150],
      [4720, 2240], [4940, 2320], [5030, 2460], [4980, 2640], [4990, 2820], [5160, 2960], [5400, 3070], [5570, 3190], [5610, 3340], [5510, 3500],
      [5360, 3670], [5160, 3720], [4880, 3650], [4620, 3510], [4320, 3240], [4120, 2980], [3940, 2710], [3760, 2530], [3480, 2390], [3200, 2320],
      [2980, 2310], [2760, 2450], [2560, 2700], [2400, 3000], [2260, 3260], [2120, 3360], [2000, 3290], [1900, 3200], [1740, 3180], [1520, 3180],
    ],
    pit: { to: 44, lead: 12 }, // il rettilineo dei box è corto: chicane prima, tornante dopo
  },
  monza: {
    name: 'Monza', note: 'Il tempio della velocità: rettilinei infiniti, staccate forti e la Parabolica.', flag: 'it', width: 170, run: 70, scene: 'bosco',
    west: true, start: [2720, 2720], world: { w: 5800, h: 3000 },
    smooth: [
      [2720, 2720], [2320, 2720], [1920, 2720], [1520, 2720], [1200, 2712], [980, 2640], [900, 2480], [760, 2360], [560, 2280], [392, 2080],
      [340, 1760], [408, 1460], [552, 1260], [576, 1060], [488, 880], [528, 640], [680, 420], [940, 320], [1220, 352], [1460, 472],
      [1608, 700], [1780, 968], [2040, 1232], [2360, 1432], [2620, 1488], [2820, 1408], [3020, 1408], [3200, 1528], [3420, 1600], [3760, 1616],
      [4240, 1616], [4720, 1616], [5160, 1616], [5500, 1680], [5712, 1880], [5740, 2160], [5580, 2440], [5280, 2640], [4880, 2712], [4400, 2720],
      [3920, 2720], [3520, 2720], [3120, 2720],
    ],
  },
  interlagos: {
    name: 'Interlagos', note: 'Al contrario delle altre, si gira verso sinistra: la S di Senna, i tornanti e la lunga salita.', flag: 'br', width: 160, run: 50,
    start: [3360, 3030], world: { w: 4830, h: 3240 },
    smooth: [
      [3360, 3030], [3616, 3030], [3904, 3030], [4192, 3021], [4464, 2934], [4624, 2726], [4630, 2454], [4512, 2198], [4390, 1965], [4416, 1734],
      [4506, 1542], [4541, 1350], [4480, 1126], [4320, 934], [4064, 790], [3664, 694], [3197, 586], [2730, 477], [2262, 362], [1888, 275],
      [1568, 211], [1392, 256], [1312, 406], [1267, 598], [1264, 790], [1328, 982], [1472, 1165], [1728, 1350], [2061, 1578], [2400, 1805],
      [2624, 1965], [2714, 2150], [2688, 2358], [2566, 2528], [2368, 2614], [2112, 2662], [1920, 2624], [1862, 2486], [1958, 2342], [2000, 2198],
      [1920, 2080], [1776, 2054], [1648, 2166], [1520, 2326], [1360, 2464], [1168, 2541], [960, 2592], [838, 2496], [912, 2358], [1088, 2182],
      [1232, 2029], [1296, 1862], [1264, 1670], [1136, 1510], [960, 1389], [723, 1258], [496, 1133], [352, 1142], [272, 1318], [214, 1504],
      [192, 1702], [230, 1926], [294, 2131], [390, 2358], [528, 2598], [736, 2790], [1024, 2912], [1344, 2976], [1696, 3014], [2080, 3034],
      [2464, 3037], [2784, 3034], [3072, 3030],
    ],
  },
  ovale: {
    name: 'Ovale', note: 'Solo curve a sinistra, tutte sopraelevate: gas a fondo e gioco di scia.', flag: 'us', width: 210, run: 60, start: [2600, 3400], world: { w: 6500, h: 4100 },
    corners: [[6000, 3400, 1050], [6000, 700, 1050], [500, 700, 1050], [500, 3400, 1050]],
    banks: [[4950, 2050, 1700], [1550, 2050, 1700]],
  },
  montagna: {
    name: 'Passo Gelato', note: 'Montagna innevata: tornanti uno dietro l\'altro e lastre di ghiaccio, azzurre. Piano sul ghiaccio!', width: 156, run: 46, start: [1700, 3150], world: { w: 4400, h: 3600 }, scene: 'neve',
    corners: [
      [3950, 3150, 230], [3950, 2640, 200], [1750, 2500, 170], [1750, 2020, 170], [3750, 1880, 170], [3750, 1400, 170],
      [1950, 1260, 170], [1950, 780, 170], [3700, 760, 160], [3700, 320, 160], [900, 320, 260], [480, 1000, 260],
      [1050, 1550, 220], [480, 2150, 260], [560, 3150, 280],
    ],
    ice: [[2900, 2575, 150], [1760, 2260, 130], [2700, 1950, 150], [2750, 1330, 150], [2500, 320, 170], [760, 1280, 150], [520, 2650, 150]],
  },
  citta: {
    name: 'Città di notte', note: 'Strade strette tra i grattacieli, luci al neon e fari: qui è sempre notte.', width: 150, run: 8, city: true, neon: true, night: true, start: [1500, 2900], world: { w: 4200, h: 3300 },
    corners: [
      [3700, 2900, 170], [3700, 2150, 140], [2850, 2150, 130], [2850, 1550, 130], [3750, 1550, 150], [3750, 480, 190],
      [2250, 480, 140], [2250, 1050, 125], [1500, 1050, 125], [1500, 420, 140], [450, 420, 180], [450, 1600, 140],
      [1450, 1600, 130], [1450, 2200, 130], [450, 2200, 140], [450, 2900, 180],
    ],
  },
  // La pista a sorpresa: la si inventa a ogni gara (vedi `surprise`).
  sorpresa: { name: 'A sorpresa', note: 'Una pista nuova ogni volta, inventata sul momento: nessuno la conosce!' },
};

/** Inventa una pista: un anello di punti attorno a un centro, con il rettilineo del via in basso. */
function invent(seed) {
  let s = (seed % 2147483646) + 1;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 5; k++) rnd();
  const w = 5200, h = 4000, base = 3550, n = 7 + Math.floor(rnd() * 5);
  const flip = rnd() < 0.5 ? 1 : 0;
  const smooth = [[1350, base], [1950, base], [2600, base], [3200, base], [3750, base]];
  for (let k = 0; k < n; k++) {
    // Da destra in basso, in su e poi a sinistra: gli angoli crescono sempre, così la pista non si incrocia.
    const a = 0.62 - ((k + 0.25 + rnd() * 0.5) / n) * (Math.PI + 1.24), r = ((k + flip) % 2 ? 0.5 : 0.76) + rnd() * 0.24; // un po' dentro e un po' fuori
    smooth.push([Math.round(w / 2 + Math.cos(a) * 2250 * r), Math.round(2050 + Math.sin(a) * 1750 * r)]);
  }
  const look = Math.floor(rnd() * 5);
  return { ...[{}, { scene: 'bosco' }, { scene: 'dune' }, { scene: 'neve' }, { theme: 'terra', dirt: true }][look],
    width: 155 + Math.round(rnd() * 25), run: 60, start: [1950, base], world: { w, h }, smooth };
}
/** La pista è buona se le curve non sono troppo strette e i tratti non si toccano. */
function sound(def) {
  const t = trace(def), M = t.length, wall = def.width + def.run * 2 + 20;
  if (M < 650 || t.some((p) => Math.abs(p.k) > 1 / 100 || p.x < 180 || p.y < 180 || p.x > def.world.w - 180 || p.y > def.world.h - 180)) return false;
  for (let i = 0; i < M; i += 4) for (let j = i + 50; j < M; j += 4) if (M - (j - i) >= 50 && Math.hypot(t[i].x - t[j].x, t[i].y - t[j].y) < wall) return false;
  return true;
}
let current = 0;
/** Mette in pista quella con questo numero: tutti i telefoni con lo stesso numero hanno la stessa. */
export function surprise(seed) {
  if (seed === current || !(seed > 0)) return;
  current = seed;
  const { name, note } = TRACKS.sorpresa;
  TRACKS.sorpresa = { name, note, ...invent(seed) };
  cache.delete('sorpresa');
  if (ID === 'sorpresa') { ID = null; setTrack('sorpresa'); }
}
/** Un numero nuovo, che dà una pista su cui si corre bene. */
export function newSurprise(random = Math.random) {
  for (let k = 0; k < 4000; k++) { const seed = 1 + Math.floor(random() * 2e9); if (sound(invent(seed))) return seed; }
  return 1;
}

function spline(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3));
}

/** Linea fitta di punti: [x, y, terra]. */
function outline(def) {
  const out = [];
  if (def.smooth) {
    const P = def.smooth, n = P.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < 100; j++) out.push([...spline(P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n], j / 100), !!def.dirt]);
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

const build = (id) => trace(TRACKS[id]);
function trace(def) {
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
    if (def.banks?.some(([x, y, r]) => Math.hypot(p.x - x, p.y - y) < r) && p.curve) p.bank = true;
    if (def.ice?.some(([x, y, r]) => Math.hypot(p.x - x, p.y - y) < r)) p.ice = true;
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
    lead: INFO.city ? 0 : 40, ...INFO.pit }; // quanto prima il computer si sposta verso i box (in città la barriera è chiusa)
}
surprise(1843820312);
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
  if (a <= WIDTH / 2) return p.ice ? 'ghiaccio' : p.dirt ? 'terra' : 'asfalto';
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
