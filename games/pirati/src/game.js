// L'arbitro della battaglia: gira sul telefono di chi crea la stanza.
export const WORLD = 1500, INTRO = 4, DURATION = 150, RADIUS = 28, BALL_SPEED = 430, RANGE = 390, HEARTS = 3;
export const PORTS = [[140, 140], [WORLD - 140, WORLD - 140], [WORLD - 140, 140], [140, WORLD - 140]];
export const ISLANDS = [[750, 750, 120], [430, 480, 70], [1080, 1010, 75], [1060, 430, 60], [440, 1050, 65], [750, 230, 48], [750, 1270, 48]];
export const POWERS = ['turbo', 'triplo', 'scudo', 'cuore'];
const LEVELS = { facile: { reload: 3, miss: 0.45, speed: 0.6 }, normale: { reload: 2.3, miss: 0.28, speed: 0.74 }, difficile: { reload: 1.5, miss: 0.1, speed: 0.92 } };
const NAMES = ['Robo Uncino', 'Robo Barbetta', 'Robo Sardina'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const turn = (from, to, max) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + clamp(d, -max, max);
};

export class Game {
  constructor(players, random = Math.random, { robots = 'auto', level = 'normale' } = {}) {
    this.random = random;
    this.level = LEVELS[level] ?? LEVELS.normale;
    const want = robots === 'no' ? players.length : robots === 'uno' ? players.length + 1 : 4;
    const count = Math.max(2, Math.min(4, want));
    const used = new Set(players.map((p) => p.color));
    const all = players.map((p) => ({ name: p.name, color: p.color, bot: false }));
    for (let i = players.length; i < count; i++) {
      const color = [0, 1, 2, 3].find((c) => !used.has(c));
      used.add(color);
      all.push({ name: NAMES[i - players.length], color, bot: true });
    }
    this.ships = all.map((p, i) => ({ ...p, online: true, port: PORTS[i], coins: 0, bank: 0, sunk: 0, sinks: 0, input: { x: 0, y: 0 }, firing: false, think: 0, goal: null }));
    this.ships.forEach((s) => this.spawn(s));
    this.balls = []; this.coins = []; this.ups = []; this.gold = null;
    this.nextId = 1; this.upIn = 6; this.golds = [105, 50];
    this.phase = 'intro'; this.time = INTRO; this.over = false; this.outbox = [];
    for (let i = 0; i < 34; i++) this.addCoin();
  }

  sound(name, to = null) { this.outbox.push({ to, msg: { type: 'sound', name } }); }
  say(text, to = null) { this.outbox.push({ to, msg: { type: 'say', text } }); }
  setOnline(i, on) { const s = this.ships[i]; if (s) { s.online = on; s.input = { x: 0, y: 0 }; s.firing = false; } }
  sync() { return []; }
  auto(s) { return s.bot || !s.online; }

  spawn(s) {
    const [x, y] = s.port;
    Object.assign(s, { x, y, a: Math.atan2(WORLD / 2 - y, WORLD / 2 - x), v: 0, hp: HEARTS, dead: 0, shield: 3, turbo: 0, triple: 0, reload: 0.5, goal: null });
  }

  sea(margin = 40) {
    for (;;) {
      const x = margin + this.random() * (WORLD - margin * 2), y = margin + this.random() * (WORLD - margin * 2);
      if (ISLANDS.every(([ix, iy, r]) => Math.hypot(x - ix, y - iy) > r + margin) && PORTS.every(([px, py]) => Math.hypot(x - px, y - py) > 130)) return { x, y };
    }
  }
  addCoin(at = this.sea(), v = this.random() < 0.08 ? 5 : 1, life = null) { this.coins.push({ id: this.nextId++, x: at.x, y: at.y, v, life }); }

  action(seat, a) {
    const s = this.ships[seat];
    if (!s || s.bot) return;
    if (a.type === 'steer' && Number.isFinite(a.x) && Number.isFinite(a.y)) s.input = { x: clamp(a.x, -1, 1), y: clamp(a.y, -1, 1) };
    else if (a.type === 'fire') { s.firing = !!a.on; if (s.firing) this.fire(s); }
  }

  /** Il nemico più vicino a tiro. */
  target(s, range = RANGE) {
    let best = null, far = range;
    for (const o of this.ships) if (o !== s && !o.dead && dist(s, o) < far) [best, far] = [o, dist(s, o)];
    return best;
  }

  fire(s) {
    if (this.phase !== 'play' || s.dead || s.reload > 0) return;
    const t = this.target(s);
    let a = s.a;
    if (t) {
      // Mira un po' avanti: dove sarà la nave quando arriva la palla.
      const when = dist(s, t) / BALL_SPEED;
      a = Math.atan2(t.y + Math.sin(t.a) * t.v * when - s.y, t.x + Math.cos(t.a) * t.v * when - s.x);
    }
    if (this.auto(s)) a += (this.random() - 0.5) * 2 * this.level.miss;
    for (const d of s.triple ? [-0.22, 0, 0.22] : [0]) {
      this.balls.push({ x: s.x + Math.cos(a + d) * 34, y: s.y + Math.sin(a + d) * 34, vx: Math.cos(a + d) * BALL_SPEED, vy: Math.sin(a + d) * BALL_SPEED, life: RANGE / BALL_SPEED + 0.1, from: this.ships.indexOf(s) });
    }
    s.reload = this.auto(s) ? this.level.reload : 0.9;
    s.shield = 0; // chi spara perde lo scudo di partenza
    this.sound('fire', this.ships.indexOf(s));
  }

  hurt(s, from) {
    const i = this.ships.indexOf(s), by = this.ships[from];
    if (s.shield > 0) return;
    s.hp--;
    this.sound('hit', i); this.sound('hit', from);
    if (s.hp > 0) return;
    const lost = Math.ceil(s.coins / 2);
    s.coins -= lost;
    for (let left = lost; left > 0; left -= 2) {
      const a = this.random() * Math.PI * 2, d = 40 + this.random() * 60;
      this.addCoin({ x: clamp(s.x + Math.cos(a) * d, 20, WORLD - 20), y: clamp(s.y + Math.sin(a) * d, 20, WORLD - 20) }, Math.min(2, left), 15);
    }
    s.dead = 3; s.sunk++; by.sinks++; by.bank += 3;
    this.say(`💥 ${by.name} ha affondato ${s.name}!`);
    this.sound('sink');
  }

  bot(s, dt) {
    s.think -= dt;
    if (s.think <= 0) {
      s.think = 0.3 + this.random() * 0.3;
      const enemy = this.target(s, 320);
      const near = (list) => list.reduce((best, o) => (!best || dist(s, o) / (o.v || 1) < dist(s, best) / (best.v || 1) ? o : best), null);
      if (s.coins >= 14) s.goal = { x: s.port[0], y: s.port[1] };
      else if (this.gold) s.goal = this.gold;
      else if (enemy && s.hp > 1 && this.random() < 0.35) s.goal = { x: enemy.x, y: enemy.y };
      else s.goal = (s.hp < HEARTS && this.ups.find((u) => u.kind === 'cuore')) || near([...this.coins, ...this.ups]);
    }
    const g = s.goal ?? { x: WORLD / 2, y: WORLD / 2 };
    let x = g.x - s.x, y = g.y - s.y;
    const d = Math.hypot(x, y) || 1;
    x /= d; y /= d;
    // Gira al largo delle isole.
    for (const [ix, iy, r] of ISLANDS) {
      const k = Math.hypot(s.x - ix, s.y - iy) - r - RADIUS;
      if (k < 80) {
        const ax = (s.x - ix) / (k + r + RADIUS), ay = (s.y - iy) / (k + r + RADIUS), w = (80 - k) / 40;
        const side = ax * y - ay * x > 0 ? 1 : -1;
        x += (ax - ay * side) * w; y += (ay + ax * side) * w;
      }
    }
    const n = Math.hypot(x, y) || 1;
    s.input = { x: (x / n) * this.level.speed, y: (y / n) * this.level.speed };
    if (s.reload <= 0 && this.target(s, 330)) this.fire(s);
  }

  move(s, dt) {
    const power = Math.min(1, Math.hypot(s.input.x, s.input.y));
    if (power > 0.05) s.a = turn(s.a, Math.atan2(s.input.y, s.input.x), 4 * dt);
    const top = (s.turbo ? 290 : 200) * power;
    s.v += clamp(top - s.v, -260 * dt, 320 * dt);
    s.x = clamp(s.x + Math.cos(s.a) * s.v * dt, RADIUS, WORLD - RADIUS);
    s.y = clamp(s.y + Math.sin(s.a) * s.v * dt, RADIUS, WORLD - RADIUS);
    for (const [ix, iy, r] of ISLANDS) {
      const d = Math.hypot(s.x - ix, s.y - iy), min = r + RADIUS - 6;
      if (d < min) { s.x = ix + ((s.x - ix) / (d || 1)) * min; s.y = iy + ((s.y - iy) / (d || 1)) * min; }
    }
  }

  collect(s) {
    const i = this.ships.indexOf(s);
    this.coins = this.coins.filter((c) => {
      if (dist(s, c) > RADIUS + 18) return true;
      s.coins += c.v; this.sound('coin', i);
      return false;
    });
    this.ups = this.ups.filter((u) => {
      if (dist(s, u) > RADIUS + 22) return true;
      if (u.kind === 'cuore') s.hp = Math.min(HEARTS, s.hp + 1);
      else s[u.kind === 'turbo' ? 'turbo' : u.kind === 'triplo' ? 'triple' : 'shield'] = u.kind === 'scudo' ? 6 : 8;
      this.sound('power', i);
      return false;
    });
    if (this.gold && dist(s, this.gold) < RADIUS + 30) {
      s.coins += 15; this.gold = null;
      this.say(`👑 ${s.name} ha preso il tesoro d’oro!`); this.sound('gold');
    }
    if (s.coins && Math.hypot(s.x - s.port[0], s.y - s.port[1]) < 90) {
      s.bank += s.coins; s.coins = 0; this.sound('bank', i);
      this.say('🏝️ Tesoro al sicuro nel tuo porto!', i);
    }
  }

  step(dt) {
    if (this.over) return;
    this.time -= dt;
    if (this.phase === 'intro') {
      if (this.time <= 0) { this.phase = 'play'; this.time = DURATION; this.sound('start'); }
      return;
    }
    for (const s of this.ships) {
      if (s.dead) { s.dead -= dt; if (s.dead <= 0) this.spawn(s); continue; }
      for (const k of ['shield', 'turbo', 'triple', 'reload']) s[k] = Math.max(0, s[k] - dt);
      if (this.auto(s)) this.bot(s, dt);
      else if (s.firing) this.fire(s);
      this.move(s, dt);
      this.collect(s);
    }
    this.balls = this.balls.filter((b) => {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD || b.y > WORLD) return false;
      if (ISLANDS.some(([ix, iy, r]) => Math.hypot(b.x - ix, b.y - iy) < r * 0.75)) return false;
      const hit = this.ships.find((s, i) => i !== b.from && !s.dead && dist(s, b) < RADIUS + 8);
      if (!hit) return true;
      this.hurt(hit, b.from);
      return false;
    });
    for (const c of this.coins) if (c.life !== null) c.life -= dt;
    this.coins = this.coins.filter((c) => c.life === null || c.life > 0);
    if (this.coins.filter((c) => c.life === null).length < 30 && this.random() < dt * 3) this.addCoin();
    this.upIn -= dt;
    if (this.upIn <= 0 && this.ups.length < 3) { this.upIn = 9; this.ups.push({ id: this.nextId++, ...this.sea(), kind: POWERS[Math.floor(this.random() * POWERS.length)] }); }
    if (this.golds.length && this.time <= this.golds[0]) {
      this.golds.shift();
      this.gold = { id: this.nextId++, ...this.sea(160), v: 15 };
      this.say('👑 È spuntato il tesoro d’oro! Segui la freccia!'); this.sound('gold');
    }
    if (this.time <= 0) { this.phase = 'final'; this.time = 0; this.over = true; this.sound('end'); }
  }

  view(seat) {
    const r = Math.round;
    return {
      phase: this.phase, left: Math.max(0, Math.ceil(this.time)), seat,
      ships: this.ships.map((s) => ({
        name: s.name, color: s.color, bot: s.bot, x: r(s.x), y: r(s.y), a: Math.round(s.a * 20) / 20, hp: s.hp,
        coins: s.coins, score: s.coins + s.bank, sinks: s.sinks, dead: Math.ceil(s.dead), shield: s.shield > 0, turbo: s.turbo > 0, triple: s.triple > 0,
      })),
      balls: this.balls.map((b) => [r(b.x), r(b.y)]),
      coins: this.coins.map((c) => [r(c.x), r(c.y), c.v]),
      ups: this.ups.map((u) => [r(u.x), r(u.y), u.kind]),
      gold: this.gold ? [r(this.gold.x), r(this.gold.y)] : null,
    };
  }
}
