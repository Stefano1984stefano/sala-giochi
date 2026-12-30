// Minigiochi che ogni telefono fa girare da sé (stessa sequenza per tutti, grazie al seme).
// Così il ritardo della rete non avvantaggia nessuno. Coordinate: quadrato 1000x1000.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const HOLES = Array.from({ length: 9 }, (_, i) => ({ x: 200 + (i % 3) * 300, y: 270 + Math.floor(i / 3) * 280 }));

function talpa(seed) {
  const r = rng(seed), list = [];
  for (let at = 0.4; at < 29.5; at += 0.42 + r() * 0.4) {
    let hole = Math.floor(r() * 9);
    const busy = (h) => list.some((m) => m.hole === h && at < m.at + m.dur + 0.1);
    for (let k = 0; k < 9 && busy(hole); k++) hole = (hole + 1) % 9;
    const p = r();
    list.push({ at, hole, dur: 0.9 + r() * 0.6, kind: p < 0.14 ? 'coniglio' : p < 0.22 ? 'oro' : 'talpa', hit: false });
  }
  return {
    list,
    up() { return list.filter((m) => !m.hit && this.t >= m.at && this.t < m.at + m.dur); },
    tap(x, y) {
      const m = this.up().find((q) => Math.hypot(HOLES[q.hole].x - x, HOLES[q.hole].y - y) < 140);
      if (!m) return null;
      m.hit = true;
      this.add(m.kind === 'coniglio' ? -2 : m.kind === 'oro' ? 3 : 1);
      return m.kind === 'coniglio' ? 'wrong' : m.kind === 'oro' ? 'star' : 'whack';
    },
  };
}

export const CATCH_Y = 860;
function stelle(seed) {
  const r = rng(seed), list = [];
  for (let at = 0.2; at < 28; at += 0.45 + r() * 0.25) {
    const p = r();
    list.push({ at, x: 90 + r() * 820, speed: 360 + r() * 160 + at * 5, kind: p < 0.22 ? 'bomba' : p < 0.3 ? 'oro' : 'stella', done: false });
  }
  return {
    list, x: 500, target: 500,
    y(o) { return -60 + (this.t - o.at) * o.speed; },
    move(x) { this.target = Math.max(90, Math.min(910, x)); },
    step(dt) {
      const d = this.target - this.x, max = 2200 * dt;
      this.x += Math.max(-max, Math.min(max, d));
      let sound = null;
      for (const o of list) {
        if (o.done || this.t < o.at) continue;
        const y = this.y(o);
        if (y >= CATCH_Y - 60 && y <= CATCH_Y + 60 && Math.abs(o.x - this.x) < 120) {
          o.done = true;
          this.add(o.kind === 'bomba' ? -3 : o.kind === 'oro' ? 3 : 1);
          sound = o.kind === 'bomba' ? 'boom' : 'star';
        } else if (y > 1100) o.done = true;
      }
      return sound;
    },
  };
}

export const BLOCK_H = 70;
function torre(seed) {
  const r = rng(seed);
  const phase = r() * 6;
  return {
    stack: [{ x: 500, w: 360 }], count: 0, wait: 0,
    moving() {
      const top = this.stack[this.stack.length - 1];
      const speed = 2.0 + Math.min(1.6, this.count * 0.08);
      return { x: 500 + Math.sin(this.t * speed + phase + this.count * 1.7) * 330, w: top.w };
    },
    step(dt) { this.wait = Math.max(0, this.wait - dt); return null; },
    tap() {
      if (this.wait > 0) return null;
      const top = this.stack[this.stack.length - 1], m = this.moving();
      const left = Math.max(top.x - top.w / 2, m.x - m.w / 2), right = Math.min(top.x + top.w / 2, m.x + m.w / 2);
      this.wait = 0.25;
      if (right - left < 25) {
        // La torre crolla: si ricomincia largo, i punti restano.
        this.stack = [{ x: 500, w: 360 }];
        return 'boom';
      }
      const perfect = Math.abs(m.x - top.x) < 18;
      this.stack.push(perfect ? { x: top.x, w: top.w } : { x: (left + right) / 2, w: right - left });
      this.count++;
      this.add(perfect ? 2 : 1);
      return perfect ? 'star' : 'drop';
    },
  };
}

export const COUNT_TURN = 6, COUNT_SHOW = 2.6;
export const ANIMALS = ['🐸', '🐤', '🐷', '🐙'];
export const BUTTONS = [{ x: 200, y: 780 }, { x: 500, y: 780 }, { x: 800, y: 780 }];
function conta(seed) {
  const r = rng(seed);
  const turns = Array.from({ length: 5 }, () => {
    const want = Math.floor(r() * 4), n = 3 + Math.floor(r() * 7);
    const others = Array.from({ length: 4 + Math.floor(r() * 6) }, () => (want + 1 + Math.floor(r() * 3)) % 4);
    const kinds = [...Array(n).fill(want), ...others];
    // Posti a griglia mescolati, così gli animaletti non si coprono.
    const slots = Array.from({ length: 24 }, (_, i) => i).sort(() => r() - 0.5);
    const items = kinds.map((k, i) => ({ k, x: 110 + (slots[i] % 6) * 156, y: 230 + Math.floor(slots[i] / 6) * 130 }));
    const first = n - Math.floor(r() * 3);
    return { want, n, items, options: [first, first + 1, first + 2], picked: null };
  });
  return {
    turns,
    now() {
      const i = Math.min(turns.length - 1, Math.floor(this.t / COUNT_TURN));
      const local = this.t - i * COUNT_TURN;
      return { i, local, turn: turns[i], asking: local >= COUNT_SHOW, over: this.t >= turns.length * COUNT_TURN };
    },
    tap(x, y) {
      const { turn, asking, local, over } = this.now();
      if (over || !asking || turn.picked !== null) return null;
      const b = BUTTONS.findIndex((p) => Math.abs(p.x - x) < 140 && Math.abs(p.y - y) < 120);
      if (b < 0) return null;
      turn.picked = turn.options[b];
      if (turn.picked !== turn.n) return 'wrong';
      this.add(local - COUNT_SHOW < 1.5 ? 4 : 3);
      return 'ok';
    },
  };
}

export const LOCAL = { talpa, stelle, torre, conta };

/** base: punti già fatti (serve se si rientra a metà sfida). */
export function createLocal(id, seed, base = 0) {
  const g = LOCAL[id](seed);
  g.id = id;
  g.t = 0;
  g.score = base;
  g.add = (n) => { g.score = Math.max(0, g.score + n); };
  return g;
}
