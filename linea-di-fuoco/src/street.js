import * as THREE from "three";
import { GFX, mapById } from "./config.js";
import { createBatch, createGlow, createMapLight, createPaintedGround, surfaceMaterial, tileNoise } from "./visuals.js";

// "La via di notte": una strada con auto parcheggiate, villette e, in fondo, una casa in cui si entra.
// Misure in metri. La casa sta a sud (z alta), la strada va verso nord (z bassa).

const TAU = Math.PI * 2;

// Centro della strada: dritta davanti alla casa, poi curva piano verso sinistra.
const roadCenter = (z) => (z > 18 ? 0 : -6 * ((18 - z) / 54) ** 2);
const ROAD = 4.6;
const WALL = 5.8;

export function buildStreet(scene, { mobile = false } = {}) {
  const group = new THREE.Group();
  scene.add(group);
  const look = { ...GFX, ...mapById("via").look };
  const move = [];
  const bullets = [];
  const waypoints = [];
  const covers = [];
  const lamps = [];
  // Nell'ordine in cui si disegnano: prima gli oggetti piccoli, poi i muri.
  const styles = ["paint", "crate", "leaf", "planks", "brick", "roof", "stucco"];
  const batches = Object.fromEntries(styles.map((s) => [s, createBatch()]));

  const plaster = (hex) => ({ style: "stucco", hex, tile: GFX.plasterTile, surface: "wall" });
  const paint = (hex, more) => ({ style: "paint", hex, tile: null, surface: "metal", ...more });
  const cream = plaster(0xe6d3b0);
  const inner = plaster(0xe9dfcf);
  const yellow = plaster(0xe0c878);
  const white = plaster(0xe4e0d8);
  const stone = plaster(0x9a8f80);
  const brick = { style: "brick", hex: 0xb8694a, tile: [1.6, 1.3], surface: "wall" };
  const tiles = { style: "roof", hex: 0xa5603f, tile: [1.8, 1.6], surface: "wall" };
  const wood = { style: "crate", hex: 0x9a7040, tile: null, surface: "wood" };
  const floorWood = { style: "planks", hex: 0xb48a5c, tile: [3, 1.6], surface: "wood" };
  const floorTile = paint(0xa9b4b8);
  const leaf = { style: "leaf", hex: 0x4f7a3a, tile: [1.6, 1.6], surface: "wood" };
  const iron = paint(0x2c2a2b);

  const show = (x0, y0, z0, x1, y1, z1, mat) => batches[mat.style].box(x0, y0, z0, x1, y1, z1, { ...mat, grounded: false });
  function collider(minx, miny, minz, maxx, maxy, maxz, { surface = "wall", thin = false, walk = true, shots = true } = {}) {
    const b = { minx, miny, minz, maxx, maxy, maxz, thin, surface };
    if (shots) bullets.push(b);
    if (walk) move.push(b);
  }
  function solid(x0, y0, z0, x1, y1, z1, mat, options = {}) {
    batches[mat.style].box(x0, y0, z0, x1, y1, z1, { ...mat, grounded: y0 < 0.01 });
    collider(x0, y0, z0, x1, y1, z1, { surface: mat.surface, ...options });
  }
  const spot = (x, z) => waypoints.push({ x, z });
  const cover = (x, z) => covers.push({ x, z });

  // Muro lungo x o z con aperture { a, b, y0, y1 }: porte (y0 = 0) e finestre.
  function wall(axis, from, to, at, h, mat, gaps = [], thick = 0.24) {
    const piece = (a, b, y0, y1) => {
      if (b - a < 0.02 || y1 - y0 < 0.02) return;
      if (axis === "x") solid(a, y0, at - thick / 2, b, y1, at + thick / 2, mat);
      else solid(at - thick / 2, y0, a, at + thick / 2, y1, b, mat);
    };
    let cursor = from;
    for (const g of [...gaps].sort((p, q) => p.a - q.a)) {
      piece(cursor, g.a, 0, h);
      piece(g.a, g.b, 0, g.y0);
      piece(g.a, g.b, g.y1, h);
      cursor = g.b;
    }
    piece(cursor, to, 0, h);
  }
  const door = (a, b) => ({ a, b, y0: 0, y1: 2.3 });
  const window = (a, b) => ({ a, b, y0: 1.05, y1: 2.15 });

  // Lampada: luce più il globo acceso che si vede.
  function lamp(kind, x, y, z, size = 0.12) {
    lamps.push({ x, y, z, ...look[kind] });
    show(x - size, y + 0.05, z - size, x + size, y + 0.05 + size, z + size, paint(0xfff0cf, { bright: true }));
  }
  function streetLamp(x, z, dir) {
    solid(x - 0.07, 0, z - 0.07, x + 0.07, 5.7, z + 0.07, iron);
    show(Math.min(x, x + dir * 1.7), 5.6, z - 0.04, Math.max(x, x + dir * 1.7), 5.68, z + 0.04, iron);
    lamp("streetLamp", x + dir * 1.6, 5.4, z, 0.16);
  }

  // --- Casa in fondo alla strada: sette stanze attorno a un corridoio ---

  const H = 3;
  // Confini delle stanze, dalla piantina.
  const X = { west: -10.16, bed: -9.21, hall: -2.6, small: 0.39, bathL: 1.09, bathR: 4.48, living: 6.02, east: 17.58 };
  const Z = { bath: 19.75, bed: 21.18, front: 23.06, hall: 26.05, beds: 26.98, big: 28.57, back: 33.5 };

  // Facciata: la porta d'ingresso è nel corridoio, subito a sinistra del bagno piccolo.
  wall("x", X.hall, X.east, Z.front, H, cream, [door(-1.6, 0.1), door(2.1, 3.5), window(8.4, 10), window(13.4, 15)]);
  wall("x", X.bathL, X.bathR, Z.bath, H, cream, [{ a: 2.4, b: 3.2, y0: 1.45, y1: 2.15 }]);
  wall("z", Z.bath, Z.front, X.bathL, H, cream);
  wall("z", Z.bath, Z.front, X.bathR, H, cream);
  wall("x", X.west, X.hall, Z.bed, H, cream, [window(-9.5, -8.1), window(-4.8, -3.4)]);
  wall("z", Z.bed, Z.beds, X.west, H, cream, [window(24.9, 26.2)]);
  wall("z", Z.beds, Z.back, X.bed, H, cream, [window(29.4, 30.8)]);
  // Dietro: finestre e la portafinestra del soggiorno.
  wall("x", X.bed, X.east, Z.back, H, cream, [window(-6.8, -5.4), window(-1.5, -0.7), window(2.2, 3.6), door(10.4, 12.4)]);
  wall("z", Z.front, Z.back, X.east, H, cream, [window(27, 28.6)]);
  // Muri interni.
  wall("z", Z.bed, Z.back, X.hall, H, inner, [door(24.6, 26), door(27.15, 28.45)]);
  wall("x", X.west, X.hall, Z.beds, H, inner);
  wall("x", X.hall, X.small, Z.big, H, inner, [door(-2.3, -0.9)]);
  wall("z", Z.hall, Z.back, X.small, H, inner);
  wall("x", X.small, X.living, Z.hall, H, inner, [door(3.2, 4.6)]);
  wall("z", Z.hall, Z.back, X.living, H, inner);

  const floors = [];
  const floor = (x0, z0, x1, z1, mat) => {
    show(x0, 0, z0, x1, 0.04, z1, mat);
    floors.push({ x0, z0, x1, z1, sound: mat === floorTile ? "hard" : "wood" });
  };
  floor(X.hall, Z.front, X.living, Z.big, floorWood);
  floor(X.west, Z.bed, X.hall, Z.beds, floorWood);
  floor(X.bed, Z.beds, X.hall, Z.back, floorWood);
  floor(X.hall, Z.big, X.small, Z.back, floorTile);
  floor(X.small, Z.big, X.living, Z.back, floorWood);
  floor(X.living, Z.front, X.east, Z.back, floorWood);
  floor(X.bathL, Z.bath, X.bathR, Z.front, floorTile);

  const ceiling = plaster(0xd8cdbd);
  const slab = (x0, z0, x1, z1) => solid(x0, H, z0, x1, H + 0.2, z1, ceiling, { walk: false });
  slab(X.west - 0.12, Z.bed - 0.12, X.hall, Z.beds);
  slab(X.bed - 0.12, Z.beds, X.hall, Z.back + 0.12);
  slab(X.hall, Z.front - 0.12, X.east + 0.12, Z.back + 0.12);
  slab(X.bathL - 0.12, Z.bath - 0.12, X.bathR + 0.12, Z.front - 0.12);
  const roof = (x0, y0, z0, x1, y1, z1, along, side) =>
    batches.roof.gable(x0, y0, z0, x1, y1, z1, { hex: tiles.hex, side, tile: tiles.tile, along });
  roof(X.hall - 0.4, H + 0.2, Z.front - 0.5, X.east + 0.4, H + 2.4, Z.back + 0.4, "x", 0xcdb48c);
  roof(X.west - 0.4, H + 0.2, Z.bed - 0.5, X.hall + 0.3, H + 1.9, Z.back + 0.4, "z", 0xcdb48c);
  // Tettoia e gradino davanti alla porta.
  show(-2.1, 2.45, Z.front - 1.3, 0.6, 2.57, Z.front - 0.1, tiles);
  show(-1.9, 0, Z.front - 1.1, 0.4, 0.06, Z.front - 0.12, stone);
  lamp("porchLamp", -2.3, 2.2, Z.front - 0.45, 0.08);
  for (const [x, z] of [[-6.4, 24], [-6, 30.2], [-1.1, 25.2], [-1.1, 31], [3.2, 29.8], [2.8, 21.4], [9, 27.5], [14.8, 29.5]]) lamp("roomLamp", x, 2.72, z);

  // Arredi: bassi dove si deve poter sparare sopra.
  const cloth = (hex) => paint(hex, { surface: "wood" });
  const dark = { style: "planks", hex: 0x74502f, tile: [1.6, 1.2], surface: "wood" };
  solid(-7.6, 0, 21.4, -5.2, 0.6, 24.2, cloth(0xc9c4bb), { thin: true });
  solid(-7.7, 0, 21.3, -5.1, 1.15, 21.42, dark, { thin: true });
  solid(-10, 0, 22.2, -9.4, 2.2, 24.4, dark, { thin: true });
  solid(-4.5, 0, 30.6, -2.75, 0.6, 33.3, cloth(0x7fa6a0), { thin: true });
  solid(-9.05, 0, 31.6, -8.2, 0.78, 33.3, wood, { thin: true });
  solid(-2.45, 0, 32.1, 0.2, 0.62, 33.3, paint(0xd8dde0));
  solid(-0.4, 0, 29.2, 0.24, 0.85, 30.4, paint(0xd8dde0));
  solid(0.55, 0, 27.6, 1.3, 2.1, 29.6, dark, { thin: true });
  solid(4.2, 0, 30.4, 5.88, 0.6, 33.3, cloth(0x8c9fbd), { thin: true });
  solid(1.25, 0, 19.95, 2, 0.85, 20.9, paint(0xd8dde0));
  solid(8.6, 0, 27.4, 12.6, 0.8, 28.5, cloth(0xa8a49c), { thin: true });
  solid(8.6, 0, 28.38, 12.6, 1.05, 28.6, cloth(0x98948c), { thin: true });
  solid(11.9, 0, 24.7, 13.1, 0.85, 25.9, cloth(0xb0aaa0), { thin: true });
  solid(10.3, 0, 23.25, 12.6, 0.7, 23.75, dark, { thin: true });
  solid(16.9, 0, 23.4, 17.42, 2, 25.4, dark, { thin: true });
  solid(14.2, 0, 30, 16.2, 0.78, 31.2, wood, { thin: true });
  show(-7.45, 0.6, 21.55, -6.5, 0.72, 22.1, cloth(0xf0ede6));
  show(-6.3, 0.6, 21.55, -5.35, 0.72, 22.1, cloth(0xf0ede6));
  show(-7.62, 0.3, 22.5, -5.18, 0.62, 24.22, cloth(0x9c4a42));
  for (const x of [8.55, 12.4]) show(x, 0, 27.38, x + 0.25, 0.98, 28.6, cloth(0x8b877f));
  // Porta d'ingresso aperta, con la cornice.
  const oak = { ...dark, hex: 0x8a5a34 };
  show(-1.72, 0, Z.front - 0.16, -1.6, 2.4, Z.front + 0.16, oak);
  show(0.1, 0, Z.front - 0.16, 0.22, 2.4, Z.front + 0.16, oak);
  show(-1.72, 2.3, Z.front - 0.16, 0.22, 2.42, Z.front + 0.16, oak);
  show(0.24, 0.05, Z.front + 0.13, 1.88, 2.28, Z.front + 0.19, oak);
  show(1.64, 1, Z.front + 0.19, 1.76, 1.08, Z.front + 0.25, paint(0xc8a24a));
  for (const [x, z] of [[-3.6, 23.4], [-7.4, 28.6], [-1.2, 24.6], [-1.2, 30.6], [2.4, 28], [2.9, 22], [8, 24.6], [15, 26.8], [9, 31.6], [-4, 25.4], [5, 24.6]]) spot(x, z);
  for (const [x, z] of [[-8.8, 25.6], [1.6, 31.8], [7.2, 29.6], [16.6, 32.4], [0.2 - 1, 27.4], [13.6, 27.6]]) cover(x, z);

  // --- Veicoli. Coordinate proprie: w in avanti, u di lato ---

  function vehicle(x, z, along) {
    const at = (u, y, w) => (along === "z" ? [x + u, y, z + w] : [x + w, y, z + u]);
    return {
      loft: (hex, corner, rings) =>
        batches.paint.loft(rings.map(([w, y, a, b]) => [at(0, y, w), a, b]), { hex, corner, segments: mobile ? 12 : 16 }),
      box(u0, y0, w0, u1, y1, w1, mat) {
        const p = at(u0, y0, w0);
        const q = at(u1, y1, w1);
        show(p[0], p[1], p[2], q[0], q[1], q[2], mat);
      },
      hit(u0, y0, w0, u1, y1, w1, options) {
        const p = at(u0, y0, w0);
        const q = at(u1, y1, w1);
        collider(p[0], p[1], p[2], q[0], q[1], q[2], { surface: "metal", ...options });
      },
      wheels(track, axles, r) {
        for (const w of axles) {
          for (const u of [-track, track]) {
            const ends = [at(u - 0.11, r, w), at(u + 0.11, r, w)];
            batches.paint.loft(ends.map((c) => [c, r, r]), { hex: 0x1b1b1d, segments: 12 });
            const hub = [at(u - 0.125, r, w), at(u + 0.125, r, w)];
            batches.paint.loft(hub.map((c) => [c, r * 0.55, r * 0.55]), { hex: 0x8b8d90, segments: 8 });
          }
        }
      },
    };
  }

  // face: 1 o -1, da che parte guarda il muso.
  function car(x, z, hex, { face = 1, along = "z" } = {}) {
    const v = vehicle(x, z, along);
    const f = (rings) => (face === 1 ? rings : rings.map(([w, ...r]) => [-w, ...r]).reverse());
    v.loft(hex, 5, f([[-2.1, 0.62, 0.66, 0.24], [-1.98, 0.62, 0.82, 0.33], [-1.3, 0.62, 0.88, 0.36], [0.9, 0.61, 0.88, 0.35], [1.75, 0.56, 0.84, 0.29], [2.1, 0.5, 0.64, 0.2]]));
    v.loft(0x15181d, 5, f([[-1.8, 0.93, 0.74, 0.05], [-1.35, 1.16, 0.71, 0.26], [0.2, 1.16, 0.7, 0.26], [1.05, 0.92, 0.74, 0.04]]));
    v.loft(hex, 5, f([[-1.45, 1.4, 0.6, 0.03], [-1.2, 1.42, 0.66, 0.035], [0.05, 1.42, 0.66, 0.035], [0.25, 1.39, 0.6, 0.03]]));
    v.wheels(0.79, [-1.3, 1.28], 0.32);
    for (const u of [-0.56, 0.56]) {
      const [a, b] = face === 1 ? [1.95, 2.1] : [-2.1, -1.95];
      const [c, d] = face === 1 ? [-2.12, -2] : [2, 2.12];
      v.box(u - 0.17, 0.6, a, u + 0.13, 0.73, b, paint(0xf2f4ee));
      v.box(u - 0.14, 0.66, c, u + 0.14, 0.82, d, paint(0x8c2420));
    }
    const [g0, g1] = face === 1 ? [2.02, 2.13] : [-2.13, -2.02];
    v.box(-0.5, 0.36, g0, 0.5, 0.52, g1, paint(0x1d1f22));
    const [w0, w1] = face === 1 ? [-1.55, 0.6] : [-0.6, 1.55];
    v.hit(-0.88, 0, -2.1, 0.88, 0.93, 2.1);
    v.hit(-0.7, 0, w0, 0.7, 1.44, w1, { thin: true });
    beside(x, z, along, 0.88, 2.1);
  }

  function van(x, z, hex, { along = "z", face = 1 } = {}) {
    const v = vehicle(x, z, along);
    const f = (rings) => (face === 1 ? rings : rings.map(([w, ...r]) => [-w, ...r]).reverse());
    v.loft(hex, 8, f([[-2.7, 1.38, 0.96, 1.06], [-2.62, 1.38, 1, 1.12], [1.2, 1.38, 1, 1.12], [2.02, 0.98, 0.98, 0.7], [2.55, 0.76, 0.96, 0.46], [2.7, 0.66, 0.86, 0.32]]));
    v.loft(0x15181d, 8, f([[1.27, 1.95, 0.88, 0.5], [2.06, 1.42, 0.88, 0.3]]));
    v.wheels(0.92, [-1.7, 1.85], 0.36);
    const [a, b] = face === 1 ? [-2.7, 1.6] : [-1.6, 2.7];
    v.hit(-1, 0, -2.7, 1, 1.2, 2.7);
    v.hit(-1, 0, a, 1, 2.5, b);
    beside(x, z, along, 1, 2.7);
  }

  function truck(x, z, hex) {
    const v = vehicle(x, z, "x");
    v.box(-1.15, 0.75, -3.5, 1.15, 3.1, 1.5, paint(0xb9bcc0));
    v.box(-0.9, 0.45, -3.4, 0.9, 0.75, 3.2, paint(0x26272a));
    v.loft(hex, 7, [[1.6, 1.45, 1.06, 1], [1.7, 1.45, 1.08, 1.02], [3.1, 1.45, 1.08, 1.02], [3.4, 1.38, 1.02, 0.9]]);
    v.box(-0.92, 1.45, 3.2, 0.92, 2.15, 3.42, paint(0x15181d));
    for (const u of [-0.8, 0.5]) v.box(u, 0.8, 3.25, u + 0.3, 0.98, 3.43, paint(0xf2f4ee));
    v.wheels(1, [-2.3, 2.5], 0.45);
    v.hit(-1.15, 0, -3.5, 1.15, 3.1, 1.5);
    v.hit(-1.08, 0, 1.5, 1.08, 2.45, 3.4);
    beside(x, z, "x", 1.15, 3.5);
  }

  function beside(x, z, along, side, front) {
    if (along === "z") {
      cover(x + side + 0.7, z);
      cover(x - side - 0.7, z);
      spot(x, z + front + 0.8);
    } else {
      cover(x, z + side + 0.7);
      cover(x, z - side - 0.7);
      spot(x + front + 0.8, z);
    }
  }

  // Auto ai due lati della via, di colori comuni e senza marchi né targhe.
  const parked = (side, z, hex, face) => car(roadCenter(z) + side * 3.45, z, hex, { face });
  parked(1, 11, 0xd9dbdc, 1);
  parked(1, 5.6, 0xb59a72, 1);
  parked(1, -4.6, 0x23262c, -1);
  parked(1, -14.4, 0xcfd2d4, 1);
  parked(1, -19.8, 0x3a4653, -1);
  parked(-1, 13.6, 0x5a6066, -1);
  parked(-1, 1.4, 0xe2e2de, 1);
  parked(-1, -9.6, 0x7c2f2a, 1);
  parked(-1, -21, 0xc4c8cb, -1);
  van(roadCenter(-3.4) - 3.3, -4.4, 0xd5d8da, { face: 1 });
  van(9.4, 8.2, 0xdadcdd, { face: -1 });
  // In mezzo alla via: spezza la linea di tiro da un capo all'altro.
  truck(-4.4, -26.6, 0x3f6a86);
  car(23.5, 21.6, 0x2f4a3c, { along: "x" });
  car(-19.5, -23.4, 0x8f9499, { face: -1 });
  car(32.4, -9, 0x6d2f35, { face: 1 });

  // --- Lato destro: muro giallo con le tegole, cancelli, cortile e villette ---

  // Il muro segue la curva a piccoli tratti.
  function alongRoad(side, from, to, h, mat, { cap = null, thick = 0.4, offset = WALL, thin = false } = {}) {
    const n = Math.ceil((from - to) / 3);
    for (let i = 0; i < n; i++) {
      const z1 = from - ((from - to) * i) / n;
      const z0 = from - ((from - to) * (i + 1)) / n;
      const x = roadCenter((z0 + z1) / 2) + side * offset;
      solid(x - thick / 2, 0, z0, x + thick / 2, h, z1, mat, { thin });
      if (cap) show(x - thick / 2 - 0.12, h, z0, x + thick / 2 + 0.12, h + 0.12, z1, cap);
    }
  }
  function pillar(side, z, mat = brick) {
    const x = roadCenter(z) + side * WALL;
    solid(x - 0.3, 0, z - 0.3, x + 0.3, 2.35, z + 0.3, mat);
    show(x - 0.38, 2.35, z - 0.38, x + 0.38, 2.47, z + 0.38, tiles);
  }
  function fence(side, from, to) {
    const x = roadCenter((from + to) / 2) + side * WALL;
    solid(x - 0.15, 0, to, x + 0.15, 0.5, from, stone);
    for (let z = to + 0.1; z < from; z += 0.24) show(x - 0.02, 0.5, z - 0.02, x + 0.02, 1.85, z + 0.02, iron);
    show(x - 0.03, 1.6, to, x + 0.03, 1.66, from, iron);
    // Si vede e si spara tra le sbarre, ma non si passa.
    collider(x - 0.1, 0.5, to, x + 0.1, 1.9, from, { shots: false });
  }
  alongRoad(1, 13, 4.2, 2, yellow, { cap: tiles });
  pillar(1, 13);
  pillar(1, 3.9);
  pillar(1, 0.6);
  alongRoad(1, 0.3, -8.4, 2, yellow, { cap: tiles });
  pillar(1, -8.7);
  pillar(1, -12.1);
  fence(1, -12.4, -18.4);
  pillar(1, -18.7);
  alongRoad(1, -22, -27, 1.1, brick);

  // Villetta bianca: ci si passa attraverso.
  wall("z", -6, 6, 14, 3.2, white, [door(-1, 0.7), window(-4.6, -3.2), window(3, 4.4)], 0.3);
  wall("z", -6, 6, 26, 3.2, white, [door(-1, 0.7), window(-4.6, -3.2), window(3, 4.4)], 0.3);
  wall("x", 14, 26, -6, 3.2, white, [window(16, 17.4), window(22.6, 24)], 0.3);
  wall("x", 14, 26, 6, 3.2, white, [window(16, 17.4), window(22.6, 24)], 0.3);
  wall("z", -6, 6, 20, 3.2, inner, [door(2.2, 3.9), door(-4.4, -2.7)]);
  floor(14, -6, 26, 6, floorWood);
  solid(13.8, 3.2, -6.2, 26.2, 3.4, 6.2, ceiling, { walk: false });
  roof(12.6, 3.4, -6.9, 26.6, 5.8, 6.9, "x", 0xd8d3c8);
  solid(12.8, 0, -3.1, 13.1, 3.4, -2.8, brick);
  solid(12.8, 0, 2.6, 13.1, 3.4, 2.9, brick);
  lamp("porchLamp", 13.2, 2.5, 1.6, 0.09);
  lamp("roomLamp", 17, 2.85, 0);
  lamp("roomLamp", 23, 2.85, 0);
  solid(16.2, 0, -1.6, 17.9, 0.78, 0.6, wood, { thin: true });
  solid(21.2, 0, 4.6, 24.4, 0.85, 5.7, cloth(0x9c5a4c), { thin: true });
  solid(24.6, 0, -5.7, 25.7, 2, -3.6 - 1.2, dark, { thin: true });
  for (const [x, z] of [[17, 3.4], [23, -1.6], [10.4, 0], [28, 0], [10.6, -4.8], [11.4, 4]]) spot(x, z);
  cover(15, 5);
  cover(25, -2.8);

  // Palazzina in mattoni con la veranda illuminata.
  solid(12.5, 0, -25.5, 25, 6.4, -14, brick);
  solid(12.2, 6.4, -25.8, 25.3, 6.7, -13.7, white, { walk: false });
  solid(8.6, 2.8, -24, 12.5, 2.96, -16.4, tiles, { walk: false });
  for (const z of [-23.8, -20.2, -16.6]) solid(8.7, 0, z - 0.12, 8.94, 2.8, z + 0.12, white);
  floor(8.6, -24, 12.5, -16.4, floorTile);
  solid(10.2, 0, -21.6, 11.4, 0.76, -18.8, wood, { thin: true });
  lamp("porchLamp", 10.4, 2.55, -20.2, 0.1);
  for (let z = -23.4; z < -16.6; z += 0.9) show(8.55, 2.68, z, 8.61, 2.74, z + 0.06, paint(0xffd58a, { bright: true }));
  spot(9.6, -17.4);
  spot(10.6, -12.6);
  cover(10.8, -23);
  // Finestre accese e spente, solo da vedere.
  const pane = (x0, y0, z0, x1, y1, z1, on) => show(x0, y0, z0, x1, y1, z1, paint(on ? 0xffcf86 : 0x1c2430, { bright: on }));
  for (const [z, on] of [[-23.4, false], [-20, true], [-16.6, false]]) pane(12.46, 4, z - 0.6, 12.5, 5.3, z + 0.6, on);
  for (const [x, on] of [[14.6, true], [18.8, false], [22.6, true]]) {
    pane(x - 0.6, 4, -14, x + 0.6, 5.3, -13.96, on);
    pane(x - 0.6, 1.2, -14, x + 0.6, 2.4, -13.96, !on);
  }

  // Cortili e passaggio a est.
  solid(27.6, 0, -24, 28, 1.9, -13, yellow);
  solid(29.6, 0, 4, 30, 1.8, 13, leaf, { thin: true });
  solid(17, 0, 10.4, 17.4, 1.8, 17.4, leaf, { thin: true });
  solid(21.5, 0, 10.6, 26.6, 2.7, 14.8, plaster(0xb79f7c));
  roof(21.1, 2.7, 10.2, 27, 3.7, 15.2, "x", 0xb79f7c);
  solid(12, 0, 15, 14.2, 1.1, 15.6, stone);
  crates(32.6, 0.8);
  crates(33.6, 17.4);
  crates(24.6, 29.4);
  crates(20.8, -10.2);
  solid(20.2, 0, 25.4, 20.6, 1.8, 31, leaf, { thin: true });
  solid(27.6, 0, 24, 33, 1.1, 24.5, stone);
  solid(30, 0, -20, 31.2, 1.25, -18.2, paint(0x3e6b46));

  function crates(x, z) {
    solid(x - 0.65, 0, z - 0.65, x + 0.65, 1.3, z + 0.65, wood, { thin: true });
    solid(x + 0.7, 0, z - 0.4, x + 1.5, 0.8, z + 0.4, wood, { thin: true });
    cover(x - 1.4, z);
    cover(x + 0.4, z - 1.4);
  }

  // --- Lato sinistro: muretto, siepi, alberi spogli, casa di legno, tettoia ---

  alongRoad(-1, 16.4, 7.6, 1.1, stone);
  alongRoad(-1, 4.6, -2.4, 1.1, stone);
  alongRoad(-1, -5.6, -14.4, 1.85, leaf, { thick: 0.9, thin: true });
  pillar(-1, -14.9, stone);
  pillar(-1, -18.3, stone);
  alongRoad(-1, -18.6, -24.4, 1.85, leaf, { thick: 0.9, thin: true });

  solid(-26, 0, -7, -15, 3.3, 5, { ...floorWood, hex: 0x7a5236 });
  roof(-27, 3.3, -8, -13.6, 6, 6, "z", 0x7a5236);
  for (const z of [-6.6, -1, 4.6]) solid(-13.9, 0, z - 0.1, -13.7, 3.4, z + 0.1, dark);
  lamp("porchLamp", -14.3, 2.6, -2.8, 0.09);
  for (const z of [-4.6, 2.4]) pane(-15, 1.1, z - 0.6, -14.96, 2.2, z + 0.6, z < 0);
  pane(-26.04, 1.1, -2, -26, 2.2, -0.8, true);
  spot(-12.6, -1);
  spot(-28, -1);

  for (const x of [-25, -14.5]) for (const z of [-27.4, -19]) solid(x - 0.12, 0, z - 0.12, x + 0.12, 2.8, z + 0.12, dark);
  solid(-25.4, 2.8, -27.8, -14.1, 2.95, -18.6, tiles, { walk: false });
  solid(-25.2, 0, -27.8, -16, 2.8, -27.6, plaster(0x9d9484));
  lamp("roomLamp", -20, 2.6, -21, 0.1);
  crates(-16.6, -25);
  spot(-22.8, -21);

  solid(-24, 0, 12.6, -13, 1.8, 13.4, leaf, { thin: true });
  solid(-31, 0, 8, -30.6, 1.1, 18, stone);
  solid(-22, 0, 19.6, -16, 1.1, 20, stone);
  solid(-15.4, 0, 24, -14.6, 1.8, 30, leaf, { thin: true });
  solid(-31.6, 0, -14, -30.4, 1.25, -12.2, paint(0x3e6b46));
  crates(-19.6, 8.8);
  crates(-32.4, 2.4);
  crates(-26.6, 24.6);
  crates(-10.6, 17.8);

  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Alberi spogli come quello davanti alla finestra.
  function tree(x, z, size) {
    collider(x - 0.17, 0, z - 0.17, x + 0.17, 2.2 * size, z + 0.17, { surface: "wood", thin: true });
    const bark = { hex: 0x9a8b78, segments: 5 };
    const fork = [x + 0.1, 1.5 * size, z];
    batches.paint.loft([[[x, 0, z], 0.19 * size, 0.19 * size], [fork, 0.12 * size, 0.12 * size]], bark);
    const limbs = mobile ? 5 : 7;
    for (let i = 0; i < limbs; i++) {
      const angle = (i / limbs) * TAU + random() * 0.6;
      const reach = (0.9 + random() * 0.7) * size;
      const tip = [fork[0] + Math.cos(angle) * reach, fork[1] + (1.3 + random() * 1.1) * size, fork[2] + Math.sin(angle) * reach];
      batches.paint.loft([[fork, 0.07 * size, 0.07 * size], [tip, 0.03, 0.03]], { ...bark, segments: 4 });
      for (let k = 0; k < (mobile ? 2 : 4); k++) {
        const t = 0.35 + random() * 0.6;
        const from = fork.map((v, q) => v + (tip[q] - v) * t);
        const bend = angle + (random() - 0.5) * 2.4;
        const len = (0.5 + random() * 0.7) * size;
        const end = [from[0] + Math.cos(bend) * len, from[1] + len * (0.5 + random()), from[2] + Math.sin(bend) * len];
        batches.paint.loft([[from, 0.03, 0.03], [end, 0.008, 0.008]], { ...bark, segments: 3 });
      }
    }
    cover(x + 0.8, z);
  }
  tree(-8.8, 10.4, 1.25);
  tree(-10.8, 2.2, 1.1);
  tree(-12.6, -11.6, 1.2);
  tree(-28.6, 13, 1.3);
  tree(-20, 28.6, 1.15);
  tree(22, 18.2, 1.1);
  tree(30.6, 29, 1.25);
  tree(14, 11.6, 1);

  // --- Capo nord: dove parte la squadra rossa ---

  solid(-19, 0, -31, -11.6, 1.9, -30.2, leaf, { thin: true });
  solid(1.4, 0, -31, 12.6, 1.9, -30.2, leaf, { thin: true });
  solid(16, 0, -31.4, 24, 1.9, -30.9, yellow);

  // Lampioni, alternati ai due lati.
  streetLamp(roadCenter(9) - 5.1, 9, 1);
  streetLamp(roadCenter(-1) + 5.15, -1.2, -1);
  streetLamp(roadCenter(-16) - 5.1, -16.6, 1);
  streetLamp(roadCenter(-29) + 5.1, -29, -1);
  streetLamp(-29.4, 6.6, -1);
  streetLamp(28.6, 8.4, 1);
  streetLamp(-28.8, -17, -1);
  streetLamp(29, -15.6, 1);
  streetLamp(-13, 21.6, -1);
  streetLamp(21.8, 24.2, 1);
  streetLamp(4.4, 36.6, -1);

  // Muri di confine.
  const border = plaster(0xa89878);
  solid(-38, 0, -38, 38, 3.2, -37.2, border);
  solid(-38, 0, 37.2, 38, 3.2, 38, border);
  solid(-38, 0, -38, -37.2, 3.2, 38, border);
  solid(37.2, 0, -38, 38, 3.2, 38, border);

  // --- Luce, terreno e oggetti finiti ---

  const light = createMapLight(bullets, look, lamps);
  const glow = mobile ? null : createGlow();
  for (const style of styles) group.add(new THREE.Mesh(batches[style].build(light), surfaceMaterial(style, mobile, glow)));
  group.add(createPaintedGround(90, { kind: "asphalt", light, tint: groundTint, boxes: move, max: 1.6, mobile, glow }));
  group.children.forEach((mesh, i) => {
    mesh.renderOrder = i * 0.1;
    mesh.matrixAutoUpdate = false;
  });

  // Mete dei bot su tutta la mappa, tranne dentro gli ostacoli.
  for (let x = -30; x <= 30; x += 6) {
    for (let z = -30; z <= 30; z += 6) {
      const busy = move.some((c) => c.maxy > 0.4 && c.miny < 1.7 && x > c.minx - 0.6 && x < c.maxx + 0.6 && z > c.minz - 0.6 && z < c.maxz + 0.6);
      if (!busy) spot(x, z);
    }
  }

  // Mini-mappa e mappa dell'attacco aereo: strada ed edifici.
  const road = [];
  for (let z = -36; z < 18; z += 6) road.push([roadCenter(z + 3), z + 3, ROAD * 2, 6]);
  const homes = [
    [(X.west + X.hall) / 2, (Z.bed + Z.back) / 2, X.hall - X.west, Z.back - Z.bed],
    [(X.hall + X.east) / 2, (Z.front + Z.back) / 2, X.east - X.hall, Z.back - Z.front],
    [(X.bathL + X.bathR) / 2, (Z.bath + Z.front) / 2, X.bathR - X.bathL, Z.front - Z.bath],
    [20, 0, 12, 12], [18.75, -19.75, 12.5, 11.5], [-20.5, -1, 11, 12], [24, 12.7, 5.1, 4.2],
  ];
  const plan = {
    ground: "#3f4a35",
    strike: [...road.map((b) => [...b, "#5b5c62"]), ...homes.map((b) => [...b, "#b08968"])],
    radar: [...road.map((b) => [...b, "rgba(120,122,130,0.45)"]), ...homes.map((b) => [...b, "rgba(176,137,104,0.8)"])],
  };

  return {
    group,
    plan,
    // Su cosa si cammina: decide il suono dei passi.
    floorAt(x, z) {
      const inside = floors.find((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1);
      return inside ? inside.sound : isPaved(x, z) ? "hard" : "grass";
    },
    glow,
    move,
    bullets,
    waypoints,
    covers,
    blueSpawns: [-21, -16.5, -12, 20.5, 24.5, 28.5].map((x) => ({ x, z: 34.4 })),
    redSpawns: [-26, -21.5, -17, 13, 17.5, 22].map((x) => ({ x, z: -34.6 })),
    bounds: { minx: -36.4, maxx: 36.4, minz: -36.4, maxz: 36.4 },
  };
}

// Colore del terreno in un punto.
const ASPHALT = [0.3, 0.3, 0.32];
const CURB = [0.52, 0.5, 0.47];
const GRAVEL = [0.42, 0.37, 0.3];

const onSlabs = (x, z) =>
  (x > 5 && x < 14 && z > -12 && z < 13) || (x > -2.2 && x < 0.7 && z > 18 && z < 23.2) || (z > 33.4 && x > -10 && x < 22);
const onGravel = (x, z) => x > 28.6 || x < -29.6 || z < -31.6;
const isPaved = (x, z) =>
  (z < 18.8 && (Math.abs(x - roadCenter(z)) < WALL || (z > 14 && x > -11 && x < 20))) || onSlabs(x, z) || onGravel(x, z);

export function groundTint(x, z) {
  const side = Math.abs(x - roadCenter(z));
  if (z < 18.8) {
    if (side < ROAD) return ASPHALT;
    if (side < ROAD + 0.15) return [0.66, 0.64, 0.6];
    if (side < WALL) return CURB;
  }
  // Slargo davanti alla casa.
  if (z > 14 && z < 18.8 && x > -11 && x < 20) return ASPHALT;
  if (onSlabs(x, z)) return paving(x, z);
  if (onGravel(x, z)) return GRAVEL;
  const n = tileNoise(x * 0.35 + 40, z * 0.35 + 40, 64, 91) * 0.6 + tileNoise(x * 1.7 + 80, z * 1.7 + 80, 256, 92) * 0.4;
  const dirt = Math.max(0, Math.min(1, (n - 0.52) * 5));
  return [0.2 + dirt * 0.18, 0.3 + dirt * 0.02, 0.12 + dirt * 0.1].map((c) => c * (0.8 + n * 0.4));
}

// Lastre irregolari di pietra con le fughe scure.
function paving(x, z) {
  const row = Math.floor(z / 0.7);
  const bx = x / 0.95 + (row % 2) * 0.5 + tileNoise(row * 0.9 + 60, 3, 256, 93) * 0.6;
  const u = bx - Math.floor(bx);
  const v = z / 0.7 - row;
  const joint = Math.min(u, 1 - u) < 0.05 || Math.min(v, 1 - v) < 0.07;
  const tone = 0.85 + tileNoise(Math.floor(bx) * 3.7 + 90, row * 2.3 + 90, 1024, 94) * 0.35;
  return joint ? [0.26, 0.22, 0.18] : [0.56 * tone, 0.47 * tone, 0.37 * tone];
}
