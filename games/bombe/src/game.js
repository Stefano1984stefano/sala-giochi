// Regole del gioco, senza grafica né rete. Le celle hanno coordinate intere.
export const SIZE = 11;
export const EMPTY = 0, WALL = 1, CRATE = 2;
export const FUSE = 2.4, FLAME = 0.55, SUDDEN_DEATH = 90, COUNTDOWN = 3, PAUSE = 3.5, WINS = 3;
export const ITEMS = ['bomba', 'raggio', 'velocita', 'calcio', 'scudo', 'telecomando'];
const ODDS = [0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 5];
export const ARENAS = ['classica', 'ghiaccio', 'portali', 'nastri'];
export const PORTALS = [[[1, 5], [9, 5]], [[5, 1], [5, 9]]];
export const BELTS = [...[3, 4, 5, 6, 7].map((x) => [x, 3, 1]), ...[3, 4, 5, 6, 7].map((x) => [x, 7, -1])];
export const REMOTE_FUSE = 7, THROW_EVERY = 5, TIE_DEATH = 8;
const SPECIAL = [...PORTALS.flat(), ...BELTS];
const belt = (x, y) => BELTS.find(([a, b]) => a === x && b === y)?.[2] ?? 0;
const SPAWNS = [[1, 1], [9, 9], [9, 1], [1, 9]];
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const idx = (x, y) => y * SIZE + x;

export function makeGrid(random = Math.random, arena = 'classica') {
  const grid = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const wall = x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1 || (x % 2 === 0 && y % 2 === 0);
      const nearSpawn = SPAWNS.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 2);
      const clear = nearSpawn || (arena === 'portali' && PORTALS.flat().some(([a, b]) => a === x && b === y))
        || (arena === 'nastri' && SPECIAL.some(([a, b]) => a === x && b === y));
      grid.push(wall ? WALL : !clear && random() < 0.75 ? CRATE : EMPTY);
    }
  }
  return grid;
}

function spiral() {
  const out = [];
  for (let r = 1; r < SIZE / 2; r++) {
    const end = SIZE - 1 - r;
    for (let x = r; x <= end; x++) out.push([x, r]);
    for (let y = r + 1; y <= end; y++) out.push([end, y]);
    for (let x = end - 1; x >= r; x--) out.push([x, end]);
    for (let y = end - 1; y > r; y--) out.push([r, y]);
  }
  return out.filter(([x, y]) => !(x % 2 === 0 && y % 2 === 0));
}
const SPIRAL = spiral();

export class Match {
  constructor(count, random = Math.random, arena = 'turno') {
    this.random = random;
    this.arenaChoice = arena;
    this.tiebreak = null;
    this.bombId = 1;
    this.scores = Array(count).fill(0);
    this.round = 0;
    this.events = [];
    this.newRound();
  }

  newRound() {
    if (!this.tiebreak) this.round++;
    this.arena = ARENAS.includes(this.arenaChoice) ? this.arenaChoice : ARENAS[(this.round - 1) % ARENAS.length];
    this.grid = makeGrid(this.random, this.arena);
    this.players = this.scores.map((_, i) => ({
      x: SPAWNS[i][0], y: SPAWNS[i][1], alive: !this.tiebreak || this.tiebreak.includes(i), bombs: 1, range: this.tiebreak ? 3 : 2, speed: 3.4,
      face: [0, 1], moving: false, kick: false, shield: false, remote: false, safe: 0, ghost: null, cool: 2, glide: 0, warped: false,
    }));
    this.lastOut = [];
    this.bombs = [];
    this.flames = new Array(SIZE * SIZE).fill(0);
    this.flameOwner = new Array(SIZE * SIZE).fill(-1);
    this.items = {};
    this.phase = 'countdown';
    this.timer = COUNTDOWN;
    this.time = 0;
    this.fallen = 0;
    this.winner = null;
    this.ending = 0;
  }

  bombAt(x, y) { return this.bombs.find((b) => b.x === x && b.y === y); }

  free(x, y) { return this.grid[idx(x, y)] === EMPTY && !this.bombAt(x, y); }

  /** Chi è fuori cammina sul bordo e ogni tanto lancia una bomba dentro. */
  ghost(i, input, dt) {
    const p = this.players[i], g = p.ghost, max = SIZE - 1, step = 5 * dt;
    const onRow = g.y === 0 || g.y === max, onCol = g.x === 0 || g.x === max;
    if (onRow && Math.abs(input.x) > 0.3) g.x = Math.max(0, Math.min(max, g.x + Math.sign(input.x) * step));
    else if (onCol && Math.abs(input.y) > 0.3) g.y = Math.max(0, Math.min(max, g.y + Math.sign(input.y) * step));
    if (!input.bomb || g.cool > 0) return false;
    const dx = g.x === 0 ? 1 : g.x === max ? -1 : 0, dy = dx ? 0 : g.y === 0 ? 1 : -1;
    const lane = (v) => Math.max(1, Math.min(max - 1, Math.round(v)));
    for (let k = 1; k <= 4; k++) {
      const x = dx ? (dx > 0 ? k : max - k) : lane(g.x), y = dy ? (dy > 0 ? k : max - k) : lane(g.y);
      if (!this.free(x, y)) continue;
      this.bombs.push({ id: this.bombId++, x, y, owner: i, range: 1, t: FUSE, thrown: true, slide: null, wait: 0 });
      g.cool = THROW_EVERY;
      this.events.push('drop');
      return true;
    }
    return false;
  }

  /** Telecomando: fa esplodere le proprie bombe. */
  detonate(i) {
    if (!this.players[i]?.remote) return;
    for (const b of this.bombs) if (b.owner === i && !b.thrown) b.t = 0;
  }

  drop(i) {
    const p = this.players[i];
    if (this.phase !== 'play' || !p?.alive) return false;
    const x = Math.round(p.x), y = Math.round(p.y);
    if (this.bombAt(x, y) || this.bombs.filter((b) => b.owner === i && !b.thrown).length >= p.bombs) return false;
    this.bombs.push({ id: this.bombId++, x, y, owner: i, range: p.range, t: p.remote ? REMOTE_FUSE : FUSE, slide: null, wait: 0 });
    this.events.push('drop');
    return true;
  }

  /** dir: {x,y} in -1..1; si muove sull'asse principale, o sull'altro se bloccato. */
  move(p, dir, dt) {
    p.moving = false;
    const axes = Math.abs(dir.x) >= Math.abs(dir.y) ? ['x', 'y'] : ['y', 'x'];
    for (const a of axes) {
      const d = Math.abs(dir[a]) > 0.3 ? Math.sign(dir[a]) : 0;
      if (d && this.walk(p, a, d, p.speed * dt)) {
        p.face = a === 'x' ? [d, 0] : [0, d];
        p.moving = true;
        return;
      }
    }
  }

  walk(p, a, d, step) {
    const o = a === 'x' ? 'y' : 'x';
    const cell = Math.round(p[a]), lane = Math.round(p[o]);
    const open = a === 'x' ? this.free(cell + d, lane) : this.free(lane, cell + d);
    const off = lane - p[o];
    if (p.kick && !open) {
      const b = a === 'x' ? this.bombAt(cell + d, lane) : this.bombAt(lane, cell + d);
      if (b && !b.slide && Math.abs(off) < 0.3 && (p[a] - cell) * d >= -0.15) { b.slide = a === 'x' ? [d, 0] : [0, d]; b.wait = 0; this.events.push('drop'); }
    }
    if (Math.abs(off) > 1e-6) {
      // Aiuto in curva: prima si allinea alla corsia, se da lì si può proseguire.
      if (!open && (p[a] - cell) * d >= -1e-6) return false;
      p[o] += Math.sign(off) * Math.min(step, Math.abs(off));
      return true;
    }
    let next = p[a] + d * step;
    if (!open) next = d > 0 ? Math.min(next, Math.max(p[a], cell)) : Math.max(next, Math.min(p[a], cell));
    const moved = Math.abs(next - p[a]) > 1e-6;
    p[a] = next;
    return moved;
  }

  /** Bombe calciate o sul nastro: avanzano di una casella alla volta. */
  slideBombs(dt) {
    for (const b of this.bombs) {
      const push = this.arena === 'nastri' ? belt(b.x, b.y) : 0;
      const dir = b.slide ?? (push ? [push, 0] : null);
      if (!dir) continue;
      b.wait -= dt;
      if (b.wait > 0) continue;
      const x = b.x + dir[0], y = b.y + dir[1];
      const busy = this.players.some((p) => p.alive && Math.round(p.x) === x && Math.round(p.y) === y);
      if (!this.free(x, y) || busy) { b.slide = null; continue; }
      b.x = x; b.y = y;
      b.wait = b.slide ? 0.1 : 0.6;
    }
  }

  /** Ghiaccio, portali e nastri, dopo il passo del giocatore. */
  floor(p, input, dt) {
    if (this.arena === 'ghiaccio') {
      if (p.moving) p.glide = 0.45;
      else if (p.glide > 0 && !input.x && !input.y) {
        p.glide -= dt;
        const a = p.face[0] ? 'x' : 'y';
        this.walk(p, a, p.face[a === 'x' ? 0 : 1], p.speed * dt * 0.8);
      }
    } else if (this.arena === 'nastri') {
      const push = belt(Math.round(p.x), Math.round(p.y));
      if (push && Math.abs(p.y - Math.round(p.y)) < 0.05) this.walk(p, 'x', push, 1.3 * dt);
    } else if (this.arena === 'portali') {
      const cx = Math.round(p.x), cy = Math.round(p.y);
      let to = null;
      for (const [a, b] of PORTALS) {
        if (a[0] === cx && a[1] === cy) to = b;
        if (b[0] === cx && b[1] === cy) to = a;
      }
      if (!to) p.warped = false;
      else if (!p.warped && Math.hypot(p.x - cx, p.y - cy) < 0.2 && this.free(...to)) {
        [p.x, p.y] = to;
        p.warped = true;
        this.events.push('item');
      }
    }
  }

  blast(b) {
    const cells = [[b.x, b.y]];
    for (const [dx, dy] of DIRS) {
      for (let k = 1; k <= b.range; k++) {
        const x = b.x + dx * k, y = b.y + dy * k;
        const g = this.grid[idx(x, y)];
        if (g === WALL) break;
        cells.push([x, y]);
        if (g === CRATE || this.bombAt(x, y)) break;
      }
    }
    return cells;
  }

  explode(bomb) {
    const cells = this.blast(bomb);
    this.bombs.splice(this.bombs.indexOf(bomb), 1);
    this.events.push('boom');
    for (const [x, y] of cells) {
      const i = idx(x, y);
      this.flames[i] = FLAME;
      this.flameOwner[i] = bomb.owner;
      if (this.grid[i] === CRATE) {
        this.grid[i] = EMPTY;
        if (this.random() < 0.33) this.items[i] = { kind: ODDS[Math.floor(this.random() * ODDS.length)], safe: FLAME };
      } else if (this.items[i] && this.items[i].safe <= 0) delete this.items[i];
      const other = this.bombAt(x, y);
      if (other) other.t = Math.min(other.t, 0.08); // reazione a catena
    }
  }

  fall() {
    const [x, y] = SPIRAL[this.fallen++];
    const i = idx(x, y);
    this.grid[i] = WALL;
    delete this.items[i];
    this.bombs = this.bombs.filter((b) => b.x !== x || b.y !== y);
    for (const p of this.players) if (p.alive && Math.round(p.x) === x && Math.round(p.y) === y) this.kill(p, true);
  }

  kill(p, crushed = false) {
    if (!crushed) {
      if (p.safe > 0) return;
      if (p.shield) { p.shield = false; p.safe = 1.5; this.events.push('item'); return; }
    }
    p.alive = false;
    this.events.push('out');
    const i = this.players.indexOf(p);
    // Chi cade negli ultimi istanti del round spareggia in caso di pareggio.
    this.lastOut = this.lastOut.filter((o) => this.time - o.time < 1);
    this.lastOut.push({ i, time: this.time });
    if (!this.tiebreak) p.ghost = { x: p.x, y: p.y < SIZE / 2 ? 0 : SIZE - 1, cool: 3 };
  }

  /** inputs[i] = {x, y, bomb} */
  step(dt, inputs = []) {
    if (this.phase === 'matchEnd') return;
    if (this.phase === 'countdown') {
      this.timer -= dt;
      if (this.timer <= 0) { this.phase = 'play'; this.events.push('go'); }
      return;
    }
    if (this.phase === 'roundEnd') {
      this.timer -= dt;
      if (this.timer <= 0) this.newRound();
      return;
    }
    this.time += dt;
    this.players.forEach((p, i) => {
      const input = inputs[i];
      p.safe -= dt;
      if (!p.alive) { if (p.ghost) { p.ghost.cool -= dt; if (input) this.ghost(i, input, dt); } return; }
      if (!input) return;
      if (input.boom) this.detonate(i);
      if (input.bomb) this.drop(i);
      this.move(p, input, dt);
      this.floor(p, input, dt);
    });
    this.slideBombs(dt);
    for (let i = 0; i < this.flames.length; i++) this.flames[i] = Math.max(0, this.flames[i] - dt);
    for (const it of Object.values(this.items)) it.safe -= dt;
    for (const b of this.bombs) b.t -= dt;
    let due;
    while ((due = this.bombs.find((b) => b.t <= 0))) this.explode(due);
    const death = this.tiebreak ? TIE_DEATH : SUDDEN_DEATH;
    if (this.time > death) {
      const target = Math.min(SPIRAL.length, Math.floor((this.time - death) / 0.35) + 1);
      while (this.fallen < target) this.fall();
    }
    for (const p of this.players) {
      if (!p.alive) continue;
      const i = idx(Math.round(p.x), Math.round(p.y));
      if (this.flames[i] > 0) { this.kill(p); continue; }
      const it = this.items[i];
      if (it) {
        if (ITEMS[it.kind] === 'bomba') p.bombs = Math.min(5, p.bombs + 1);
        if (ITEMS[it.kind] === 'raggio') p.range = Math.min(6, p.range + 1);
        if (ITEMS[it.kind] === 'velocita') p.speed = Math.min(5.2, p.speed + 0.45);
        if (ITEMS[it.kind] === 'calcio') p.kick = true;
        if (ITEMS[it.kind] === 'scudo') p.shield = true;
        if (ITEMS[it.kind] === 'telecomando') p.remote = true;
        delete this.items[i];
        this.events.push('item');
      }
    }
    // Piccola attesa prima del verdetto: se cadono insieme è pareggio.
    const alive = this.players.filter((p) => p.alive).length;
    if (alive <= 1) {
      this.ending += dt;
      if (this.ending >= 0.8) this.endRound();
    }
  }

  endRound() {
    const w = this.players.findIndex((p) => p.alive);
    this.winner = w < 0 ? null : w;
    if (w >= 0) { this.scores[w]++; this.tiebreak = null; }
    else {
      const out = this.lastOut.map((o) => o.i);
      this.tiebreak = out.length >= 2 ? out : this.scores.map((_, i) => i);
    }
    this.phase = w >= 0 && this.scores[w] >= WINS ? 'matchEnd' : 'roundEnd';
    this.timer = PAUSE;
    this.events.push('round');
  }

  snapshot() {
    return {
      phase: this.phase, timer: this.timer, time: this.time, round: this.round, winner: this.winner,
      arena: this.arena, tiebreak: !!this.tiebreak, death: this.tiebreak ? TIE_DEATH : SUDDEN_DEATH,
      scores: this.scores, grid: this.grid.join(''),
      players: this.players.map((p) => ({ x: p.x, y: p.y, alive: p.alive, face: p.face, moving: p.moving,
        shield: p.shield || p.safe > 0, remote: p.remote, kick: p.kick,
        ghost: p.ghost && { x: p.ghost.x, y: p.ghost.y, ready: p.ghost.cool <= 0 } })),
      bombs: this.bombs.map((b) => [b.x, b.y, b.owner, b.t, b.id]),
      flames: this.flames.flatMap((t, i) => (t > 0 ? [[i, this.flameOwner[i]]] : [])),
      items: Object.entries(this.items).map(([i, it]) => [Number(i), it.kind]),
    };
  }
}
