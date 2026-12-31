// La pista e gli effetti.
import { ID, TRACK, N, WIDTH, KERB, WALL, PIT, WORLD, INFO, at, inPit, setTrack } from './track.js';
import { CARS, trailerAt } from './physics.js';
import { MAX_CARS } from './game.js';
import { drawCar, flag, PAINT } from './art.js';
import { boxSpots, ROCKET } from './pazzi.js';
import { driftLevel } from './physics.js';

const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function loop(off = 0, from = 0, to = N) {
  const p = new Path2D();
  for (let i = from; i <= to; i++) {
    const s = at(i);
    const x = s.x + s.nx * off, y = s.y + s.ny * off;
    if (i === from) p.moveTo(x, y); else p.lineTo(x, y);
  }
  return p;
}
/** Tratti consecutivi di campioni che soddisfano una condizione. */
function runs(test) {
  const out = [];
  const start = TRACK.findIndex((_, i) => !test(i));
  let from = null;
  for (let k = 1; k <= N; k++) {
    const i = start + k, on = test(i % N);
    if (on && from === null) from = i;
    if (!on && from !== null) { out.push([from - 1, i]); from = null; }
  }
  return out;
}
const distToTrack = (x, y) => { let d = Infinity; for (let i = 0; i < N; i += 3) d = Math.min(d, Math.hypot(TRACK[i].x - x, TRACK[i].y - y)); return d; };

const arts = new WeakMap();
let art = null;
function build() {
  const random = rnd(20261228);
  const HALF = WIDTH / 2, sy = INFO.start[1], earth = INFO.theme === 'terra';
  const curves = runs((i) => at(i).curve && !at(i).dirt);
  const kerbs = curves.flatMap(([a, b]) => [loop(HALF + KERB / 2, a, b), loop(-HALF - KERB / 2, a, b)]);
  const gravel = (INFO.city ? [] : curves).filter(([a, b]) => b - a > 5).map(([a, b]) => loop(-Math.sign(at((a + b) >> 1).k) * (HALF + 45), a + 2, b - 2));
  // Sulla terra: il fondo stradale e i bordi di terra smossa.
  const allDirt = TRACK.every((p) => p.dirt);
  const dirtRuns = allDirt ? [[0, N]] : runs((i) => at(i).dirt);
  const dirt = dirtRuns.map(([a, b]) => loop(0, a, b));
  const banks = dirtRuns.flatMap(([a, b]) => [loop(HALF, a, b), loop(-HALF, a, b)]);
  const ruts = dirtRuns.flatMap(([a, b]) => [loop(24, a, b), loop(-24, a, b)]);
  const paved = TRACK.some((p) => p.dirt) ? (allDirt ? [] : runs((i) => !at(i).dirt)) : [[0, N]];
  const lines = paved.flatMap(([a, b]) => [loop(HALF - 6, a, b), loop(-HALF + 6, a, b)]);
  // In città: guard-rail a filo strada (aperto dove ci sono i box).
  const rails = [];
  if (INFO.city) {
    rails.push(loop(WALL + 6), loop(-WALL - 6, PIT.to, N + PIT.from), loop(-PIT.far - 14, PIT.from + 8, PIT.to - 8));
  }
  // Pile di gomme lungo le barriere (non dove passano vicine ad altri tratti, né sul ponte).
  const tyres = [];
  for (const side of INFO.city ? [] : [-1, 1]) {
    for (let i = 0; i < N; i += 2) {
      const s = at(i), out = (side < 0 && inPit(i) ? Math.max(WALL, PIT.far + 12) : WALL) + 9; // mai sulla corsia dei box
      const x = s.x + s.nx * out * side, y = s.y + s.ny * out * side;
      if (!s.z && distToTrack(x, y) > WALL - 6) tyres.push({ x, y, c: ['#22242e', '#22242e', earth ? '#c9822f' : '#e8344a', '#f4f4f8'][(i >> 2) % 4] });
    }
  }
  const wet = (x, y, m) => (INFO.water ?? []).some(([wx, wy, w, h]) => x > wx - m && x < wx + w + m && y > wy - m && y < wy + h + m);
  const dir = INFO.west ? -1 : 1; // da che parte si passa il traguardo
  const mirror = (x, w) => (dir > 0 ? x : 2 * INFO.start[0] - x - w);
  const paddock = (x, y, r) => (INFO.stands ?? []).some(([sx, sy2, w]) => x > sx - r && x < sx + w + r && y > sy2 - r - 20 && y < sy2 + 108 + r)
    || (x > mirror(1300, 1900) - r && x < mirror(1300, 1900) + 1900 + r && Math.abs(y - sy) < 390 + r);
  const trees = [];
  const forest = INFO.scene === 'bosco', dunes = INFO.scene === 'dune', snow = INFO.scene === 'neve';
  const greens = snow ? ['#2f6b57', '#28604e', '#3a7a64', '#215244'] : forest ? ['#1f6b42', '#2a7a4a', '#185a38', '#3b8a4f'] : dunes ? ['#7f9a4a', '#93a955', '#6d8a42', '#a5b064'] : earth ? ['#7d8f3c', '#94a04a', '#6c7f34', '#a98b4f'] : ['#2f8f4e', '#3da45a', '#277a45', '#56b35c'];
  for (let k = 0; k < (forest ? 3000 : 900) && trees.length < (INFO.city ? 0 : forest ? 620 : 190); k++) {
    const x = random() * (WORLD.w + 600) - 300, y = random() * (WORLD.h + 600) - 300, r = (earth || dunes ? 13 : 22) + random() * 26;
    const pit = x > mirror(1300, 1900) && x < mirror(1300, 1900) + 1900 && Math.abs(y - sy) > 120 && Math.abs(y - sy) < 390;
    if (distToTrack(x, y) > WALL + r + 40 && !pit && !wet(x, y, r) && !(dunes && paddock(x, y, r))) trees.push({ x, y, r, c: greens[k % 4] });
  }
  // Le dune: macchie di sabbia chiara nell'erba, lontano dalla pista.
  const sands = [];
  for (let k = 0; dunes && k < 500 && sands.length < 90; k++) {
    const x = random() * (WORLD.w + 600) - 300, y = random() * (WORLD.h + 600) - 300, r = 50 + random() * 90;
    if (distToTrack(x, y) > WALL + r + 25 && !paddock(x, y, r)) sands.push({ x, y, r, s: 0.45 + random() * 0.3, a: random() * 3 });
  }
  const sloped = TRACK.some((p) => p.bank) ? runs((i) => at(i).bank).map(([a, b]) => { const s = Math.sign(at((a + b) >> 1).k); return [-0.36, -0.12, 0.12, 0.36].map((f) => loop(f * WIDTH * s, a, b)); }) : [];
  const crowd = [];
  // Tribune e box: solo dove non coprono la pista.
  const free = (x, y, w, h) => [0, 0.25, 0.5, 0.75, 1].every((f) => [y, y + h].every((yy) => distToTrack(x + w * f, yy) > WIDTH / 2 + 30));
  const stands = INFO.stands ?? [[1450, 230, 520], [2150, 240, 520], [2850, 225, 320]]
    .map(([x, off, w]) => [mirror(x, w), dir > 0 ? sy + off : sy - off - 108, w])
    .filter(([x, y, w]) => free(x, y, w, 108));
  const boxes = Array.from({ length: 8 }, (_, k) => [mirror(1430 + k * 180, 160), dir > 0 ? sy - 330 : sy + 240, k])
    .filter(([x, y]) => free(x, y, 160, 90));
  for (const [x, y, w] of stands) {
    for (let r = 0; r < 4; r++) for (let c = 8; c < w - 8; c += 13) if (random() < 0.82) crowd.push({ x: x + c, y: y + 14 + r * 17, c: dunes && random() < 0.75 ? '#ff8a1f' : PAINT[Math.floor(random() * 6)], f: random() * 7 });
  }
  // I palazzi di Monaco: tetti uno accanto all'altro, fino al guard-rail.
  const blocks = [];
  if (INFO.city) {
    const roofs = INFO.neon ? ['#2b3157', '#23284a', '#343a66', '#2a2446', '#1f2d4d'] : ['#f2d7a6', '#e8a98c', '#f6efe0', '#d9775a', '#f0c9c9', '#c9d8e8', '#e9c46a'];
    const taken = [...stands.map(([x, y, w]) => [x - 20, y - 45, w + 40, 170]), ...boxes.map(([x, y]) => [x - 10, y - 10, 180, 115])];
    for (let gy = -500; gy < WORLD.h + 500; gy += 165) {
      for (let gx = -500; gx < WORLD.w + 300; gx += 165) {
        const w = 90 + random() * 55, h = 90 + random() * 55, x = gx + random() * 20, y = gy + random() * 20;
        const pts = [0, 0.5, 1].flatMap((u) => [0, 0.5, 1].map((v) => [x + u * (w + 18), y + v * (h + 22)]));
        if (pts.some(([px, py]) => distToTrack(px, py) < WALL + 24 || wet(px, py, 30))) continue;
        if (taken.some(([tx, ty, tw, th]) => x < tx + tw && x + w > tx && y < ty + th && y + h > ty)) continue;
        blocks.push({ x, y, w, h, c: roofs[Math.floor(random() * roofs.length)], garden: random() < 0.12, lit: random() * 1000 | 0 });
      }
    }
  }
  let bridge = null;
  const up = TRACK.map((p, i) => (p.z ? i : -1)).filter((i) => i >= 0);
  if (up.length) {
    const a = up[0], b = up[up.length - 1];
    bridge = {
      deck: loop(0, a - 1, b + 1), rails: [loop(HALF + 9, a, b), loop(-HALF - 9, a, b)],
      shade: loop(0, a + 4, b - 4), dirt: at((a + b) >> 1).dirt, planks: [],
    };
    for (let i = a; i <= b; i += 3) bridge.planks.push(at(i));
  }
  return {
    earth, sands, sloped, rails, blocks, kerbs, gravel, dirt, banks, ruts, lines, tyres: tyres.filter((t) => !wet(t.x, t.y, 0)), trees, crowd, stands, boxes, bridge,
    tunnel: TRACK.some((p) => p.tunnel) ? loop(0, TRACK.findIndex((p) => p.tunnel), TRACK.findLastIndex((p) => p.tunnel)) : null,
    ice: runs((i) => at(i).ice).filter(() => INFO.ice).map(([a, b]) => loop(0, a, b)),
    street: INFO.neon ? TRACK.map((p, i) => [p, i]).filter(([, i]) => i % 14 === 0).map(([p, i]) => { const s = i % 28 ? 1 : -1, o = (s < 0 && inPit(i) ? PIT.far + 30 : WALL + 22) * s; return { x: p.x + p.nx * o, y: p.y + p.ny * o }; }) : [],
    lamps: TRACK.filter((p, i) => p.tunnel && i % 5 === 0),
    road: loop(),
    pit: loop(-(PIT.near + PIT.far) / 2, PIT.from, PIT.to), pitLine: loop(-PIT.near, PIT.from, PIT.to),
  };
}
const load = () => {
  if (!arts.has(TRACK)) arts.set(TRACK, build());
  art = arts.get(TRACK);
};

/** Il disegnino di una pista, per scegliere. */
export function trackThumb(canvas, id) {
  const before = ID;
  setTrack(id);
  const g = canvas.getContext('2d');
  const s = Math.min(canvas.width / (WORLD.w + 200), canvas.height / (WORLD.h + 200));
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (id === 'sorpresa') {
    g.fillStyle = '#ffd23f'; g.font = `900 ${canvas.height * 0.72}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('?', canvas.width / 2, canvas.height / 2);
    return setTrack(before);
  }
  g.save(); g.scale(s, s); g.translate(100, 100);
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 170;
  for (let i = 0; i < N; i += 2) {
    const a = at(i), b = at(i + 2);
    g.strokeStyle = a.ice ? '#6fd0ff' : a.dirt ? '#d99a55' : '#e8eaf5';
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }
  if (INFO.bridge) {
    g.strokeStyle = '#ff4d5e'; g.lineWidth = 210; g.lineCap = 'butt'; g.beginPath();
    TRACK.filter((p) => p.z).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.stroke();
  }
  g.restore();
  if (INFO.flag) flag(g, INFO.flag, INFO.flagLeft ? 4 : canvas.width - 40, 4, 36);
  setTrack(before);
}

function tile(base, dots, seed, size = 128, count = 260) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d'), random = rnd(seed);
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    x.fillStyle = dots[i % dots.length];
    x.fillRect(random() * size, random() * size, 2 + random() * 2.5, 2 + random() * 2.5);
  }
  return c;
}

// Lo sfondo fermo si disegna una volta sola, a quadrotti: a ogni fotogramma si copiano e basta.
const SIDE = 512;
const KEEP = 48;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.marks = []; this.puffs = []; this.confetti = []; this.last = [];
    this.textures = {
      grass: tile('#5cbb55', ['#62c15a', '#56b350'], 3),
      sand: tile('#e5c98d', ['#dbbd7e', '#eed59f'], 5),
      asphalt: tile('#565a68', ['#5a5e6c', '#525664'], 7),
      earth: tile('#c99a5e', ['#c08f54', '#d4a86c'], 11),
      snow: tile('#e8eff7', ['#f3f8fd', '#dbe5f0'], 17),
      drift: tile('#cfdeec', ['#dce8f3', '#c2d4e6'], 19),
      mud: tile('#96673c', ['#a17246', '#8a5c34'], 13),
    };
    this.track = null;
    this.tiles = new Map();
    this.res = 0;
    this.base = null;
  }
  /** Prepara la pista scelta. */
  use() {
    if (this.track === TRACK) return;
    this.track = TRACK; load(); this.tiles.clear(); this.base = null; this.clear();
  }
  clear() { this.marks = []; this.puffs = []; this.confetti = []; this.last = []; }
  party(x, y) {
    for (let i = 0; i < 90; i++) this.confetti.push({ x, y, vx: (Math.random() - 0.5) * 420, vy: (Math.random() - 0.5) * 420, t: 1.8 + Math.random(), c: PAINT[i % 6] });
  }

  /** Segni delle gomme, fumo e polvere. */
  effects(cars, dt) {
    cars.forEach((c, k) => {
      if (c.out) {
        if (this.last[k] !== 'out') for (let n = 0; n < 14; n++) this.puffs.push({ x: c.x + (Math.random() - 0.5) * 50, y: c.y + (Math.random() - 0.5) * 50, t: 0.6, c: '235,238,245' });
        this.last[k] = 'out';
        return;
      }
      const T = CARS[c.kind];
      const x = c.x + c.ox, y = c.y + c.oy, a = c.a + c.oa;
      const speed = Math.hypot(c.vx, c.vy);
      const T2 = T.trailer && trailerAt({ ...c, x, y });
      const skid = (c.surf === 'asfalto' || c.surf === 'ghiaccio' || c.surf === 'terra') && (c.slip > 0.12 || (c.input.b && speed > 200));
      const rear = [-1, 1].map((s) => [x - Math.cos(a) * T.len * 0.3 - Math.sin(a) * s * (T.wid / 2 - 3), y - Math.sin(a) * T.len * 0.3 + Math.cos(a) * s * (T.wid / 2 - 3)]);
      const prev = this.last[k];
      if (skid && prev && Math.hypot(prev[0][0] - rear[0][0], prev[0][1] - rear[0][1]) < 60) {
        rear.forEach((p, i) => this.marks.push([prev[i][0], prev[i][1], p[0], p[1], c.z, c.surf === 'terra']));
      }
      if (T2 && skid) rear.push([T2.ax, T2.ay]);
      this.last[k] = skid ? rear : null;
      if (c.crash > 0 && Math.random() < dt * 25) this.puffs.push({ x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 60, t: 0.6, c: '90,92,105' });
      if (c.dmg && c.hurt > 0.45 && Math.random() < dt * 14 * c.hurt) this.puffs.push({ x: x + Math.cos(a) * T.len * 0.3, y: y + Math.sin(a) * T.len * 0.3, t: 0.5, c: '70,72,84' }); // fumo dal cofano
      const dust = ((c.surf === 'erba' || c.surf === 'ghiaia') && speed > 80) || (c.surf === 'terra' && speed > 170);
      // Sul bagnato ogni auto alza una scia d'acqua.
      if (c.wet && speed > 200 && Math.random() < dt * speed * 0.07) this.puffs.push({ x: rear[0][0] * 0.5 + rear[1][0] * 0.5 + (Math.random() - 0.5) * 22, y: rear[0][1] * 0.5 + rear[1][1] * 0.5 + (Math.random() - 0.5) * 22, t: 0.5, c: '205,222,240' });
      else if ((dust || c.slip > 0.45) && Math.random() < dt * 34) {
        const p = rear[Math.random() < 0.5 ? 0 : 1];
        this.puffs.push({ x: p[0], y: p[1], t: 0.6, c: dust ? (INFO.scene === 'neve' ? '255,255,255' : c.surf === 'erba' && !art.earth ? '150,130,80' : '226,194,130') : '235,238,245' });
      }
    });
    if (this.marks.length > 1400) this.marks.splice(0, this.marks.length - 1400);
    this.puffs = this.puffs.filter((p) => (p.t -= dt) > 0);
    this.confetti = this.confetti.filter((p) => {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
      return (p.t -= dt) > 0;
    });
  }

  /** Un quadrotto di sfondo (dal magazzino, o disegnato adesso). */
  tile(tx, ty) {
    const key = `${tx},${ty}`;
    let c = this.tiles.get(key);
    if (c) { this.tiles.delete(key); this.tiles.set(key, c); return c; }
    if (this.tiles.size >= this.keep) {
      const oldest = this.tiles.keys().next().value;
      c = this.tiles.get(oldest); this.tiles.delete(oldest);
    } else c = document.createElement('canvas');
    c.width = c.height = Math.ceil((SIDE + 2) * this.res);
    const g = c.getContext('2d', { alpha: false });
    g.setTransform(this.res, 0, 0, this.res, -tx * SIDE * this.res, -ty * SIDE * this.res);
    this.scenery(g, tx * SIDE, ty * SIDE, SIDE + 4);
    this.tiles.set(key, c);
    return c;
  }

  /** Tutto quello che non si muove, in un riquadro del mondo. */
  scenery(g, x0, y0, size) {
    const seen = (x, y, m = 80) => x > x0 - m && x < x0 + size + m && y > y0 - m && y < y0 + size + m;
    const snow = INFO.scene === 'neve';
    const grass = g.createPattern(snow ? this.textures.snow : this.textures.grass, 'repeat');
    const sand = g.createPattern(snow ? this.textures.drift : this.textures.sand, 'repeat');
    const asphalt = g.createPattern(this.textures.asphalt, 'repeat');
    const mud = g.createPattern(this.textures.mud, 'repeat');
    // Prato a fasce, come appena tagliato (o terra battuta).
    g.fillStyle = art.earth ? g.createPattern(this.textures.earth, 'repeat') : grass; g.fillRect(x0, y0, size, size);
    g.fillStyle = 'rgba(255,255,255,.055)';
    if (INFO.city) { g.fillStyle = INFO.neon ? '#3a3f58' : '#bdb6a8'; g.fillRect(x0, y0, size, size); }
    g.fillStyle = 'rgba(255,255,255,.055)';
    if (!art.earth && !INFO.city) for (let x = Math.floor(x0 / 240) * 240; x < x0 + size; x += 240) g.fillRect(x, y0, 120, size);

    for (const d of art.sands) {
      if (!seen(d.x, d.y, 150)) continue;
      g.fillStyle = 'rgba(90,80,40,.2)'; g.beginPath(); g.ellipse(d.x + 8, d.y + 12, d.r, d.r * d.s, d.a, 0, 7); g.fill();
      g.fillStyle = sand; g.beginPath(); g.ellipse(d.x, d.y, d.r, d.r * d.s, d.a, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.ellipse(d.x - d.r * 0.15, d.y - d.r * 0.12, d.r * 0.6, d.r * d.s * 0.5, d.a, 0, 7); g.fill();
    }
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = sand; g.lineWidth = 92; for (const p of art.gravel) g.stroke(p);
    // Corsia dei box.
    g.lineCap = 'butt';
    g.strokeStyle = asphalt; g.lineWidth = PIT.far - PIT.near + 14; g.stroke(art.pit);
    g.strokeStyle = '#ffd23f'; g.lineWidth = 5; g.stroke(art.pitLine);
    // Cordoli bianchi e rossi, poi l'asfalto.
    for (const p of art.kerbs) {
      g.strokeStyle = '#f7f7fb'; g.lineWidth = KERB; g.stroke(p);
      g.setLineDash([26, 26]); g.strokeStyle = '#e8344a'; g.stroke(p); g.setLineDash([]);
    }
    g.strokeStyle = 'rgba(40,45,55,.35)'; g.lineWidth = WIDTH + 8; g.stroke(art.road);
    g.strokeStyle = asphalt; g.lineWidth = WIDTH; g.stroke(art.road);
    g.strokeStyle = 'rgba(20,22,30,.12)'; g.lineWidth = 70; g.stroke(art.road); // gomma sulla traiettoria
    // Sopraelevate: più chiare all'esterno (in alto), più scure all'interno.
    for (const bands of art.sloped) bands.forEach((p, k) => { g.strokeStyle = ['rgba(255,255,255,.2)', 'rgba(255,255,255,.09)', 'rgba(0,0,0,.08)', 'rgba(0,0,0,.2)'][k]; g.lineWidth = WIDTH * 0.24; g.stroke(p); });
    for (const p of art.ice) {
      g.strokeStyle = 'rgba(150,214,250,.85)'; g.lineWidth = WIDTH - 14; g.stroke(p);
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 7; g.setLineDash([60, 46, 22, 70]); g.stroke(p); g.setLineDash([]);
    }
    for (const p of art.dirt) { g.strokeStyle = mud; g.lineWidth = WIDTH + 2; g.stroke(p); }
    for (const p of art.banks) { g.strokeStyle = '#6f4a28'; g.lineWidth = 9; g.stroke(p); g.setLineDash([14, 20]); g.strokeStyle = '#e0b87c'; g.lineWidth = 5; g.stroke(p); g.setLineDash([]); }
    for (const p of art.ruts) { g.strokeStyle = 'rgba(70,42,18,.22)'; g.lineWidth = 13; g.stroke(p); }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; for (const p of art.lines) g.stroke(p);
    this.start(g);
    for (const [wx, wy, w, h] of INFO.water ?? []) this.harbour(g, wx, wy, w, h);
    this.pitMarks(g);
    for (const p of art.rails) {
      g.strokeStyle = '#4a4f63'; g.lineWidth = 15; g.stroke(p);
      g.strokeStyle = '#e8ebf2'; g.lineWidth = 9; g.stroke(p);
      g.setLineDash([46, 46]); g.strokeStyle = '#d7263d'; g.stroke(p); g.setLineDash([]);
    }
    for (const t of art.tyres) {
      if (!seen(t.x, t.y)) continue;
      g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.arc(t.x + 3, t.y + 5, 13, 0, 7); g.fill();
      g.fillStyle = t.c; g.beginPath(); g.arc(t.x, t.y, 13, 0, 7); g.fill();
      g.fillStyle = '#0d0e13'; g.beginPath(); g.arc(t.x, t.y, 5, 0, 7); g.fill();
    }
    this.buildings(g, seen);
    for (const t of art.trees) {
      if (!seen(t.x, t.y, 110)) continue;
      g.fillStyle = 'rgba(10,30,15,.25)'; g.beginPath(); g.arc(t.x + 12, t.y + 16, t.r, 0, 7); g.fill();
      g.fillStyle = t.c; g.beginPath(); g.arc(t.x, t.y, t.r, 0, 7); g.fill();
      g.fillStyle = snow ? 'rgba(248,252,255,.88)' : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(t.x - t.r * 0.25, t.y - t.r * 0.28, t.r * 0.55, 0, 7); g.fill();
    }
  }

  draw(cam, cars, { time = 0, lights = 0, me = -1, base = 1, rain = false, ghost = null, night = false, pace = null, pazzi = null } = {}) {
    const g = this.g, { width, height } = this.canvas;
    // La risoluzione dello sfondo segue la dimensione dello schermo, non lo zoom del momento.
    const res = Math.round(Math.max(0.15, base * 0.95) * 100) / 100;
    if (res !== this.res) {
      this.res = res; this.tiles.clear();
      this.keep = Math.max(KEEP, Math.ceil((Math.hypot(width, height) / res / SIDE + 2) ** 2));
    }
    const cos = Math.cos(cam.rot), sin = Math.sin(cam.rot), px = width / 2, py = height * cam.cy;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.translate(px, py); g.scale(cam.scale, cam.scale); g.rotate(cam.rot); g.translate(-cam.x, -cam.y);
    // Riquadro del mondo visibile (i quattro angoli dello schermo).
    const xs = [], ys = [];
    for (const [sx, sy] of [[0, 0], [width, 0], [0, height], [width, height]]) {
      const dx = (sx - px) / cam.scale, dy = (sy - py) / cam.scale;
      xs.push(cam.x + dx * cos + dy * sin); ys.push(cam.y - dx * sin + dy * cos);
    }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const seen = (x, y, m = 80) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;
    for (let ty = Math.floor(y0 / SIDE); ty <= Math.floor(y1 / SIDE); ty++) {
      for (let tx = Math.floor(x0 / SIDE), tileSize = Math.ceil((SIDE + 2) * this.res) / this.res; tx <= Math.floor(x1 / SIDE); tx++) g.drawImage(this.tile(tx, ty), tx * SIDE, ty * SIDE, tileSize, tileSize);
    }
    // Un quadrotto in anticipo per fotogramma, così non si aspetta quando serve.
    ring: for (let ty = Math.floor(y0 / SIDE) - 1; ty <= Math.floor(y1 / SIDE) + 1; ty++) {
      for (let tx = Math.floor(x0 / SIDE) - 1; tx <= Math.floor(x1 / SIDE) + 1; tx++) if (!this.tiles.has(`${tx},${ty}`)) { this.tile(tx, ty); break ring; }
    }

    const skids = (z) => {
      for (const earth of [false, true]) {
        g.strokeStyle = earth ? 'rgba(66,38,16,.42)' : 'rgba(18,18,24,.38)'; g.lineWidth = 5; g.lineCap = 'round';
        g.beginPath();
        for (const [a1, b1, a2, b2, mz, me2] of this.marks) if (mz === z && me2 === earth && seen(a1, b1)) { g.moveTo(a1, b1); g.lineTo(a2, b2); }
        g.stroke();
      }
    };
    const vehicles = (z) => cars.forEach((c, k) => {
      if (c.z !== z || c.out) return;
      const d = { ...c, x: c.x + c.ox, y: c.y + c.oy, a: c.a + c.oa, ta: c.ta + c.oa };
      if (!seen(d.x, d.y, 200)) return;
      g.globalAlpha = c.solo && k !== me ? 0.35 : 1; // in qualifica gli altri sono trasparenti
      if (c.draft > 0.45) this.wind(g, d, time);
      drawCar(g, d, k + 1, { braking: !!c.input.b && (c.vx || c.vy) !== 0, time });
      g.globalAlpha = 1;
      if (c.mad) this.madness(g, d, time);
      if (c.service > 0) this.crew(g, d.x, d.y, d.a, time);
    });
    skids(0);
    if (pazzi) this.litter(g, pazzi, 0, time, seen);
    for (const p of art.crowd) {
      if (!seen(p.x, p.y)) continue;
      const hop = Math.max(0, Math.sin(time * 5 + p.f)) * 3;
      g.fillStyle = p.c; g.fillRect(p.x - 4, p.y - hop, 8, 8);
      g.fillStyle = '#ffd9b5'; g.fillRect(p.x - 3, p.y - 6 - hop, 6, 6);
    }
    for (const p of this.puffs) {
      g.fillStyle = `rgba(${p.c},${p.t})`; g.beginPath(); g.arc(p.x, p.y, 6 + (0.6 - p.t) * 34, 0, 7); g.fill();
    }
    if (ghost && seen(ghost.x, ghost.y)) { g.save(); g.globalAlpha = 0.38; drawCar(g, { ...ghost, ta: ghost.a, crash: 0, st: 0 }, '★'); g.restore(); }
    if (pace) this.safetyCar(g, pace.p, time, 0);
    vehicles(0);
    if (art.bridge) { this.drawBridge(g); skids(1); if (pazzi) this.litter(g, pazzi, 1, time, seen); }
    if (pace) this.safetyCar(g, pace.p, time, 1);
    vehicles(1);
    if (art.tunnel) this.drawTunnel(g, seen);
    this.gantry(g, lights);
    if (night || INFO.night) { this.dark(cars, seen, pace, cam); if (INFO.neon) this.neon(g, seen); }
    if (rain) { g.save(); this.drops(time); g.restore(); }
    else if (INFO.scene === 'neve') { g.save(); this.flakes(time); g.restore(); }
    for (const p of this.confetti) { g.fillStyle = p.c; g.fillRect(p.x, p.y, 8, 8); }
    // Nomi sopra le auto (dritti anche se la visuale gira).
    cars.forEach((c, k) => {
      const x = c.x + c.ox, y = c.y + c.oy;
      if (c.out || !seen(x, y)) return;
      g.save(); g.translate(x, y); g.rotate(-cam.rot);
      const text = k === me ? '▼' : ['', '🔵 ', '🟠 '][c.team || 0] + c.name;
      g.font = `900 ${k === me ? 20 : 16}px system-ui,sans-serif`; g.textAlign = 'center';
      g.lineWidth = 4; g.strokeStyle = 'rgba(20,22,40,.85)'; g.strokeText(text, 0, -30);
      g.fillStyle = PAINT[c.color]; g.fillText(text, 0, -30);
      g.restore();
    });
  }

  /** La safety car: gialla, con i lampeggianti. */
  safetyCar(g, p, time, z) {
    const a = at(Math.floor(p)), b = at(Math.floor(p) + 1), f = p - Math.floor(p);
    if ((a.z ? 1 : 0) !== z) return;
    const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, dir = Math.atan2(b.y - a.y, b.x - a.x);
    drawCar(g, { kind: 1, color: 2, x, y, a: dir, ta: dir, st: 0, crash: 0 }, 'SC');
    const on = Math.floor(time * 6) % 2;
    g.save(); g.translate(x, y); g.rotate(dir);
    for (const s of [-1, 1]) { const lit = on === (s > 0 ? 1 : 0); g.fillStyle = lit ? 'rgba(255,150,30,.45)' : 'rgba(255,150,30,0)'; g.beginPath(); g.arc(-4, s * 7, 20, 0, 7); g.fill(); g.fillStyle = lit ? '#ffb02e' : '#8a4b10'; g.beginPath(); g.arc(-4, s * 7, 4.5, 0, 7); g.fill(); }
    g.restore();
  }

  /** La notte: un velo scuro, bucato da fari e lampioni. Si disegna in piccolo, così non pesa. */
  /** Kart Pazzi: casse, macchie d'olio e razzi. */
  litter(g, P, z, time, seen) {
    for (const [x, y, oz] of P.oils) {
      if (oz !== z || !seen(x, y)) continue;
      g.fillStyle = 'rgba(12,10,20,.85)';
      for (const [dx, dy, r] of [[0, 0, 15], [11, 7, 9], [-10, 8, 7], [4, -11, 8]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(160,120,255,.55)'; g.beginPath(); g.arc(x - 4, y - 4, 4, 0, 7); g.fill();
    }
    boxSpots().forEach((b, k) => {
      if (b.z !== z || P.taken & (1 << k) || !seen(b.x, b.y)) return;
      g.save(); g.translate(b.x, b.y); g.rotate(Math.sin(time * 2 + k) * 0.35);
      g.fillStyle = `hsl(${(time * 90 + k * 47) % 360} 85% 55%)`; g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(-12, -12, 24, 24, 5); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.font = '900 17px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, 1);
      g.restore();
    });
    for (const [x0, y0, a, sz] of P.shots) {
      const x = x0 + Math.cos(a) * ROCKET * P.age, y = y0 + Math.sin(a) * ROCKET * P.age;
      if (sz !== z || !seen(x, y)) continue;
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = '#ffb020'; g.beginPath(); g.moveTo(-12, -5); g.lineTo(-28 - Math.sin(time * 50) * 6, 0); g.lineTo(-12, 5); g.fill();
      g.fillStyle = '#f4f4f8'; g.beginPath(); g.roundRect(-14, -6, 24, 12, 4); g.fill();
      g.fillStyle = '#ff3b4d'; g.beginPath(); g.moveTo(10, -6); g.lineTo(20, 0); g.lineTo(10, 6); g.fill(); g.fillRect(-15, -10, 6, 20);
      g.restore();
    }
  }
  /** Scintille della derapata e bolla dello scudo. */
  madness(g, c, time) {
    const level = driftLevel(c.drift);
    if (level) {
      g.fillStyle = ['#5fd4ff', '#ff9a3c', '#c070ff'][level - 1];
      for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
        const back = 14 + ((time * 90 + k * 7) % 18), out = side * (12 + ((time * 55 + k * 5) % 9));
        g.beginPath(); g.arc(c.x - Math.cos(c.a) * back - Math.sin(c.a) * out, c.y - Math.sin(c.a) * back + Math.cos(c.a) * out, 3.2, 0, 7); g.fill();
      }
    }
    if (c.shield > 0) {
      g.strokeStyle = `rgba(120,220,255,${0.6 + Math.sin(time * 9) * 0.25})`; g.lineWidth = 4;
      g.beginPath(); g.arc(c.x, c.y, 28, 0, 7); g.stroke();
    }
  }

  dark(cars, seen, pace, cam) {
    const g = this.g, { width, height } = this.canvas, k = 0.25;
    const veil = (this.veil ??= document.createElement('canvas')), w = Math.ceil(width * k), h = Math.ceil(height * k);
    if (veil.width !== w || veil.height !== h) { veil.width = w; veil.height = h; }
    const v = veil.getContext('2d'), m = g.getTransform();
    v.setTransform(1, 0, 0, 1, 0, 0); v.globalCompositeOperation = 'source-over';
    v.clearRect(0, 0, w, h); v.fillStyle = 'rgba(5,8,26,.9)'; v.fillRect(0, 0, w, h);
    v.globalCompositeOperation = 'destination-out';
    v.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k);
    const glow = (x, y, r, power) => {
      const c = v.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, `rgba(0,0,0,${power})`); c.addColorStop(1, 'rgba(0,0,0,0)');
      v.fillStyle = c; v.beginPath(); v.arc(x, y, r, 0, 7); v.fill();
    };
    for (const p of [...art.lamps, ...art.street]) if (seen(p.x, p.y, 260)) glow(p.x, p.y, 230, 0.75);
    const s = at(0);
    if (seen(s.x, s.y, 300)) glow(s.x, s.y, 300, 0.7);
    if (pace) { const p = at(pace.p); glow(p.x, p.y, 190, 0.7); }
    for (const c of cars) {
      if (c.out) continue;
      const x = c.x + c.ox, y = c.y + c.oy, a = c.a + c.oa;
      if (!seen(x, y, 640)) continue;
      glow(x, y, 95, 0.75);
      v.save(); v.translate(x, y); v.rotate(a);
      const beam = v.createRadialGradient(20, 0, 10, 20, 0, 600);
      beam.addColorStop(0, 'rgba(0,0,0,.95)'); beam.addColorStop(0.55, 'rgba(0,0,0,.72)'); beam.addColorStop(1, 'rgba(0,0,0,0)');
      v.fillStyle = beam;
      for (const wide of [0.44, 0.3]) { v.beginPath(); v.moveTo(10, 0); v.arc(20, 0, 600, -wide, wide); v.closePath(); v.fill(); }
      v.restore();
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(veil, 0, 0, width, height); g.restore();
  }

  /** Le luci della città: strisce al neon lungo la strada e lampioni. */
  neon(g, seen) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    art.rails.forEach((p, k) => {
      const c = ['64,224,255', '255,64,200', '255,64,200'][k];
      g.strokeStyle = `rgba(${c},.22)`; g.lineWidth = 26; g.stroke(p);
      g.strokeStyle = `rgba(${c},.95)`; g.lineWidth = 5; g.stroke(p);
    });
    for (const p of art.street) {
      if (!seen(p.x, p.y)) continue;
      g.fillStyle = 'rgba(255,226,150,.28)'; g.beginPath(); g.arc(p.x, p.y, 26, 0, 7); g.fill();
      g.fillStyle = '#fff0c2'; g.beginPath(); g.arc(p.x, p.y, 8, 0, 7); g.fill();
    }
  }

  /** Fiocchi di neve, sullo schermo. */
  flakes(time) {
    const g = this.g, { width, height } = this.canvas, s = Math.max(width, height) / 900;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,255,255,.85)'; g.strokeStyle = 'rgba(90,120,160,.25)'; g.lineWidth = s;
    for (let k = 0; k < 70; k++) {
      const v = 0.1 + (k % 5) * 0.03, y = ((k * 0.377 + time * v) % 1.05) * height, x = ((((k * 0.6180339) % 1) + Math.sin(time * 0.8 + k) * 0.02 + 1) % 1) * width;
      g.beginPath(); g.arc(x, y, (1.6 + (k % 4) * 0.8) * s, 0, 7); g.fill(); g.stroke();
    }
  }

  /** Righe d'aria ai lati di chi è in scia. */
  wind(g, c, time) {
    g.save(); g.translate(c.x, c.y); g.rotate(c.a);
    g.strokeStyle = `rgba(255,255,255,${0.55 * c.draft})`; g.lineWidth = 2.5; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { const x = 50 - ((time * 260 + k * 31) % 110), y = (k % 2 ? 1 : -1) * (19 + (k >> 1) * 5); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 26, y); g.stroke(); }
    g.restore();
  }

  /** Pioggia: cielo grigio e gocce, disegnate sullo schermo. */
  drops(time) {
    const g = this.g, { width, height } = this.canvas, s = Math.max(width, height) / 900;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = 'rgba(28,38,66,.3)'; g.fillRect(0, 0, width, height);
    g.strokeStyle = 'rgba(214,230,255,.42)'; g.lineWidth = 1.6 * s; g.lineCap = 'round';
    g.beginPath();
    for (let k = 0; k < 110; k++) {
      const v = 1.5 + (k % 7) * 0.14, y = ((k * 0.377 + time * v) % 1.1) * height, x = (((k * 0.6180339) % 1) * 1.2 * width - y * 0.16);
      g.moveTo(x, y); g.lineTo(x - 4 * s, y + 25 * s);
    }
    g.stroke();
  }

  /** La galleria: un tetto scuro semitrasparente, così le auto si intravedono. */
  drawTunnel(g, seen) {
    g.lineJoin = 'round'; g.lineCap = 'butt';
    g.strokeStyle = 'rgba(28,30,44,.58)'; g.lineWidth = WIDTH + 70; g.stroke(art.tunnel);
    for (const p of art.lamps) {
      if (!seen(p.x, p.y, 120)) continue;
      for (const s of [-1, 1]) {
        const x = p.x + p.nx * (WIDTH / 2 + 14) * s, y = p.y + p.ny * (WIDTH / 2 + 14) * s;
        g.fillStyle = 'rgba(255,214,90,.3)'; g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill();
        g.fillStyle = '#ffd65a'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
      }
    }
  }

  /** Il cavalcavia: copre quello che passa sotto. */
  drawBridge(g) {
    const B = art.bridge;
    g.lineJoin = 'round'; g.lineCap = 'butt';
    g.save(); g.translate(22, 26); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = WIDTH + 26; g.stroke(B.shade); g.restore();
    g.strokeStyle = B.dirt ? '#a87a4a' : '#6a6f80'; g.lineWidth = WIDTH + 20; g.stroke(B.deck);
    g.strokeStyle = 'rgba(60,35,12,.35)'; g.lineWidth = 3;
    for (const p of B.planks) { g.beginPath(); g.moveTo(p.x - p.nx * (WIDTH / 2 + 8), p.y - p.ny * (WIDTH / 2 + 8)); g.lineTo(p.x + p.nx * (WIDTH / 2 + 8), p.y + p.ny * (WIDTH / 2 + 8)); g.stroke(); }
    for (const r of B.rails) {
      g.strokeStyle = '#eef0f7'; g.lineWidth = 13; g.stroke(r);
      g.setLineDash([22, 22]); g.strokeStyle = '#e8344a'; g.stroke(r); g.setLineDash([]);
    }
  }

  start(g) {
    const p = at(0), HALF = WIDTH / 2;
    g.save(); g.translate(p.x, p.y); g.rotate(p.a);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 10; c++) {
      g.fillStyle = (r + c) % 2 ? '#14151d' : '#fff';
      g.fillRect(r * 18 - 18, -HALF + c * 18, 18, 18);
    }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 4; g.lineCap = 'butt';
    for (let k = 0; k < MAX_CARS; k++) {
      const i = N - 5 - k * 4, s = at(i), side = k % 2 ? 40 : -40;
      g.save(); g.translate(s.x + s.nx * side, s.y + s.ny * side); g.rotate(s.a);
      g.beginPath(); g.moveTo(14, -24); g.lineTo(34, -24); g.lineTo(34, 24); g.lineTo(14, 24); g.stroke();
      g.restore();
    }
  }

  /** Il porto, con le barche ormeggiate. */
  harbour(g, x, y, w, h) {
    g.fillStyle = '#d8d3c4'; g.beginPath(); g.roundRect(x - 22, y - 22, w + 44, h + 44, 40); g.fill(); // banchina
    g.fillStyle = '#2f8fd6'; g.beginPath(); g.roundRect(x, y, w, h, 24); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 4;
    for (let r = 60; r < h; r += 90) for (let c = 40 + (r % 180); c < w - 60; c += 190) { g.beginPath(); g.arc(x + c, y + r, 18, 0.3, 2.8); g.stroke(); }
    for (let k = 0; k < 14; k++) {
      const bx = x + 90 + (k % 7) * ((w - 180) / 6), by = k < 7 ? y + 110 : y + h - 110, d = k < 7 ? 1 : -1;
      g.fillStyle = '#7a6a55'; g.fillRect(bx - 7, by - d * 110, 14, d * 40); // pontile
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(bx - 26, by - d * 70); g.lineTo(bx + 26, by - d * 70); g.lineTo(bx + 24, by + d * 30); g.lineTo(bx, by + d * 75); g.lineTo(bx - 24, by + d * 30); g.closePath(); g.fill();
      g.fillStyle = PAINT[k % 6]; g.fillRect(bx - 15, by - d * 45 - 24, 30, 48);
    }
  }

  /** Un palazzo visto dall'alto: ombra, facciata con finestre e tetto. */
  block(g, { x, y, w, h, c, garden, lit }) {
    g.fillStyle = 'rgba(20,20,35,.28)'; g.fillRect(x + 20, y + 26, w, h);
    g.fillStyle = '#8d8477'; g.fillRect(x, y + h, w, 20); // facciata
    g.fillStyle = '#2f3d5c'; for (let k = 8; k < w - 12; k += 18) g.fillRect(x + k, y + h + 5, 9, 10);
    g.fillStyle = c; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(60,45,35,.4)'; g.lineWidth = 3; g.strokeRect(x + 6, y + 6, w - 12, h - 12);
    if (INFO.neon) { // grattacieli: finestre accese e un bordo al neon
      for (let k = 0, r = lit; g.fillStyle = ['#ffd98a', '#8fe3ff', '#ffb0e4'][lit % 3], k < 24; k++) { r = (r * 73 + 41) % 1009; if (r % 3) g.fillRect(x + 14 + (k % 6) * ((w - 34) / 5), y + 14 + (k / 6 | 0) * ((h - 34) / 3), 8, 8); }
      if (lit % 4 === 0) { g.strokeStyle = lit % 8 ? '#ff40c8' : '#40e0ff'; g.lineWidth = 5; g.strokeRect(x + 4, y + 4, w - 8, h - 8); }
    } else if (garden) { g.fillStyle = '#4ea35a'; g.fillRect(x + 16, y + 16, w - 32, h - 32); g.fillStyle = '#48b6e8'; g.fillRect(x + w / 2 - 18, y + h / 2 - 12, 36, 24); }
    else { g.fillStyle = 'rgba(70,60,60,.35)'; g.fillRect(x + w * 0.2, y + h * 0.22, 22, 16); g.fillRect(x + w * 0.58, y + h * 0.6, 16, 16); }
  }

  /** Il Casinò, con la cupola verde e le due torrette. */
  casino(g, x, y) {
    g.fillStyle = 'rgba(20,20,35,.28)'; g.fillRect(x - 110, y - 55, 250, 150);
    g.fillStyle = '#f7e7c1'; g.fillRect(x - 125, y - 75, 250, 150);
    g.strokeStyle = '#b98f4a'; g.lineWidth = 6; g.strokeRect(x - 116, y - 66, 232, 132);
    for (const [dx, r] of [[0, 46], [-82, 24], [82, 24]]) {
      g.fillStyle = '#3f9b83'; g.beginPath(); g.arc(x + dx, y - 6, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(x + dx - r * 0.25, y - 6 - r * 0.25, r * 0.45, 0, 7); g.fill();
    }
    g.fillStyle = '#6b4a1f'; g.font = '900 26px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('CASINÒ', x, y + 62);
  }

  pitMarks(g) {
    const mid = -(PIT.near + PIT.far) / 2;
    const mark = (i, draw) => { const p = at(i); g.save(); g.translate(p.x + p.nx * mid, p.y + p.ny * mid); g.rotate(p.a); draw(); g.restore(); };
    // Frecce prima dell'ingresso e piazzola di sosta.
    for (const i of [PIT.from, PIT.from + 7]) mark(i, () => {
      g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.moveTo(-14, -18); g.lineTo(6, 0); g.lineTo(-14, 18); g.stroke();
    });
    mark(PIT.stop + 7, () => {
      g.fillStyle = 'rgba(255,210,63,.22)'; g.fillRect(-112, -34, 224, 68);
      g.strokeStyle = '#ffd23f'; g.lineWidth = 5; g.strokeRect(-112, -34, 224, 68);
      g.fillStyle = '#fff'; g.font = '900 30px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PIT STOP', 0, 1);
    });
  }

  /** I meccanici intorno all'auto ferma. */
  crew(g, x, y, a, time) {
    g.save(); g.translate(x, y); g.rotate(a);
    for (const [dx, dy] of [[16, -27], [-16, -27], [16, 27], [-16, 27]]) {
      const bob = Math.sin(time * 18 + dx + dy) * 2.5;
      g.fillStyle = '#3d5bd9'; g.beginPath(); g.arc(dx, dy + bob, 8, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(dx, dy + bob, 4.5, 0, 7); g.fill();
    }
    g.restore();
  }

  buildings(g, seen) {
    for (const [x, y, w] of art.stands) {
      if (!seen(x + w / 2, y + 40, w)) continue;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 12, y + 16, w, 92);
      g.fillStyle = '#c9cde0'; g.fillRect(x, y, w, 92);
      g.fillStyle = '#9aa0bd'; for (let r = 0; r < 4; r++) g.fillRect(x, y + 20 + r * 17, w, 4);
      g.fillStyle = '#3d5bd9'; g.fillRect(x - 6, y + 82, w + 12, 26);
      g.fillStyle = '#fff'; for (let c = 0; c < w; c += 40) g.fillRect(x + c, y + 82, 20, 26);
      if (INFO.flag) for (let c = 20; c < w - 40; c += 150) flag(g, INFO.flag, x + c, y - 34, 60);
    }
    for (const b of art.blocks) if (seen(b.x + b.w / 2, b.y + b.h / 2, 130)) this.block(g, b);
    if (INFO.flag === 'mc' && seen(330, 560, 300)) this.casino(g, 330, 560);
    // Box nel lato interno del rettilineo, con bandierine.
    for (const [x, y, k] of art.boxes) {
      if (!seen(x, y, 160)) continue;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 10, y + 12, 160, 90);
      g.fillStyle = '#e9ebf5'; g.fillRect(x, y, 160, 90);
      g.fillStyle = PAINT[k % 6]; g.fillRect(x, y, 160, 26);
      g.fillStyle = '#2b3050'; g.fillRect(x + 16, y + 52, 128, 38);
      g.fillStyle = '#fff'; g.font = '900 18px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(`BOX ${k + 1}`, x + 80, y + 19);
    }
  }

  gantry(g, lights) {
    const p = at(2), HALF = WIDTH / 2;
    g.save(); g.translate(p.x, p.y); g.rotate(p.a);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(16, -HALF - 24, 26, WIDTH + 70);
    g.fillStyle = '#2b3050'; g.fillRect(-9, -HALF - 34, 18, WIDTH + 68);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = lights < 0 ? '#38e06a' : i < lights ? '#ff3344' : '#4a5070';
      g.beginPath(); g.arc(0, -34 + i * 34, 8, 0, 7); g.fill();
    }
    g.restore();
    if (INFO.flag) for (const s of [-1, 1]) flag(g, INFO.flag, p.x - 36, p.y + s * (HALF + 62) - 24, 72);
  }

  /** Mini mappa: la pista e un pallino per auto. */
  map(canvas, cars, me) {
    const g = canvas.getContext('2d');
    const s = Math.min(canvas.width / WORLD.w, canvas.height / WORLD.h);
    if (!this.base) {
      this.base = document.createElement('canvas');
      this.base.width = canvas.width; this.base.height = canvas.height;
      const b = this.base.getContext('2d');
      b.setTransform(s, 0, 0, s, 0, 0); b.lineJoin = 'round';
      b.strokeStyle = 'rgba(12,14,30,.75)'; b.lineWidth = 230; b.stroke(art.road);
      b.strokeStyle = '#fff'; b.lineWidth = 110; b.stroke(art.road);
      b.strokeStyle = '#e0a45f'; for (const p of art.dirt) b.stroke(p);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(this.base, 0, 0);
    g.setTransform(s, 0, 0, s, 0, 0);
    cars.forEach((c, k) => {
      if (c.out) return;
      g.fillStyle = PAINT[c.color]; g.strokeStyle = k === me ? '#000' : '#fff'; g.lineWidth = 40;
      g.beginPath(); g.arc(c.x, c.y, k === me ? 140 : 110, 0, 7); g.fill(); g.stroke();
    });
  }
}
