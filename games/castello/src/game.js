// L'arbitro del castello: gira sul telefono di chi crea la stanza.
import { TILE, W, H, MAP, cells, blocked, toward } from './map.js';

export const INTRO = 6, DURATION = 330, RADIUS = 17, SPEED = 185, COOLDOWN = 10, STUN = 3.5, FROZEN = 9, COLORS_OF_CANDLES = ['rossa', 'blu', 'verde', 'gialla'];
export const LEVELS = { facile: { speed: 72, ghosts: 1, time: 420 }, normale: { speed: 104, ghosts: 1, time: DURATION }, difficile: { speed: 112, ghosts: 2, time: 300 } };
const NAMES = ['Robo Lino', 'Robo Gina', 'Robo Pepe'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Game {
  constructor(players, random = Math.random, { robots = 'auto', level = 'normale' } = {}) {
    this.random = random;
    this.level = LEVELS[level] ?? LEVELS.normale;
    const want = robots === 'no' ? players.length : robots === 'uno' ? players.length + 1 : 4;
    const count = Math.max(players.length, Math.min(4, want));
    const used = new Set(players.map((p) => p.color));
    const all = players.map((p) => ({ name: p.name, color: p.color, bot: false }));
    for (let i = players.length; i < count; i++) {
      const color = [0, 1, 2, 3].find((c) => !used.has(c));
      used.add(color);
      all.push({ name: NAMES[i - players.length], color, bot: true });
    }
    const starts = cells('H');
    this.heroes = all.map((p, i) => ({ ...p, online: true, x: starts[i].x, y: starts[i].y, dx: 0, dy: 1, input: { x: 0, y: 0 }, frozen: 0, safe: 0, cool: 0, out: false, freed: 0, stuck: 0 }));
    this.ghosts = Array.from({ length: this.level.ghosts }, (_, i) => ({ x: i ? W - 80 : 80, y: i ? H - 80 : 80, stun: 0, rest: 5 + i * 4, lonely: 0 }));
    this.plates = cells('P').map((c) => ({ ...c, on: false }));
    const order = [0, 1, 2, 3].sort(() => random() - 0.5);
    this.candles = cells('C').map((c, color) => ({ ...c, color, lit: false }));
    this.order = order;
    this.painting = cells('Q')[0];
    this.done = 0;
    this.keys = [
      { ...cells('1')[0], state: 'hidden', name: 'delle candele' },
      { ...cells('2')[0], state: 'hidden', name: 'delle piastre' },
      { ...cells('K')[0], state: 'run', name: 'con le gambe', hold: 0 },
    ];
    this.exit = cells('E');
    this.open = false;
    this.phase = 'intro'; this.time = INTRO; this.over = false; this.won = false; this.outbox = [];
  }

  sound(name, to = null) { this.outbox.push({ to, msg: { type: 'sound', name } }); }
  say(text, to = null) { this.outbox.push({ to, msg: { type: 'say', text } }); }
  setOnline(i, on) { const h = this.heroes[i]; if (h) { h.online = on; h.input = { x: 0, y: 0 }; } }
  sync() { return []; }
  auto(h) { return h.bot || !h.online; }
  got() { return this.keys.filter((k) => k.state === 'got').length; }

  action(seat, a) {
    const h = this.heroes[seat];
    if (!h || h.bot) return;
    if (a.type === 'steer' && Number.isFinite(a.x) && Number.isFinite(a.y)) h.input = { x: clamp(a.x, -1, 1), y: clamp(a.y, -1, 1) };
    else if (a.type === 'light') this.light(h);
  }

  /** La luce: stordisce i fantasmi vicini e libera gli amici nelle bolle. */
  light(h) {
    if (this.phase !== 'play' || h.frozen || h.out || h.cool > 0) return;
    h.cool = COOLDOWN;
    this.sound('light');
    for (const g of this.ghosts) if (dist(g, h) < 160) { g.stun = STUN; this.sound('stun'); }
  }

  move(e, x, y, speed, dt) {
    const nx = e.x + x * speed * dt, ny = e.y + y * speed * dt;
    if (!blocked(nx, e.y, RADIUS, this.open)) e.x = nx;
    if (!blocked(e.x, ny, RADIUS, this.open)) e.y = ny;
  }

  /** Dove vuole andare un robot. */
  plan(h) {
    const friends = this.heroes.filter((o) => o !== h && !o.out);
    const bots = this.heroes.filter((o) => this.auto(o) && !o.out && !o.frozen);
    const rank = bots.indexOf(h);
    const frozen = friends.find((o) => o.frozen);
    if (frozen && !bots.some((o) => o !== h && dist(o, frozen) < dist(h, frozen))) return frozen;
    if (this.open) return this.exit[h.color % 2];
    const [candles, plates, runner] = this.keys;
    const human = this.heroes.find((o) => !this.auto(o) && !o.out);
    if (plates.state === 'hidden') {
      // Un robot per ogni piastra che nessun giocatore vero sta già occupando.
      const free = this.plates.filter((p) => !this.heroes.some((o) => !this.auto(o) && dist(o, p) < TILE * 1.6));
      const need = free.length === 2 && human ? [free[dist(human, free[0]) < dist(human, free[1]) ? 1 : 0]] : free;
      if (rank < need.length) return need[rank];
    } else if (plates.state === 'free') { if (rank === 0 && !human) return plates; }
    if (candles.state === 'free' && !human) return candles;
    if (runner.state === 'run' && (!human || dist(human, runner) < TILE * 7)) return runner;
    if (candles.state === 'hidden' && !human) {
      // Senza giocatori veri i robot leggono il quadro e accendono le candele.
      return this.candles[this.order[this.done]];
    }
    if (candles.state === 'free' && rank === 0 && dist(h, candles) < TILE * 4) return candles;
    if (!human) return this.keys.find((k) => k.state !== 'got') ?? this.exit[0];
    // Altrimenti stanno vicino a un giocatore vero, senza pestargli i piedi.
    const spot = { x: human.x + (rank - 1) * 40, y: human.y + 46 };
    return { ...(blocked(spot.x, spot.y, 2, this.open) ? human : spot), near: true };
  }

  bot(h, dt) {
    const goal = this.plan(h);
    const scary = this.ghosts.find((g) => !g.stun && g.rest <= 0 && dist(g, h) < 120);
    if (scary && h.cool <= 0 && this.random() < dt * 4) this.light(h);
    if (goal.near && dist(h, goal) < 60) return;
    const open = blocked(goal.x, goal.y, 2, this.open) ? h : goal;
    let d = toward(h, open, this.open);
    if (!d) return;
    const bx = h.x, by = h.y;
    this.move(h, d.x, d.y, SPEED * 0.82, dt);
    // Se resta impigliato in uno spigolo torna un attimo al centro della casella.
    if (Math.hypot(h.x - bx, h.y - by) < SPEED * 0.82 * dt * 0.4) {
      const cx = (Math.floor(h.x / TILE) + 0.5) * TILE, cy = (Math.floor(h.y / TILE) + 0.5) * TILE;
      const n = Math.hypot(cx - h.x, cy - h.y) || 1;
      this.move(h, (cx - h.x) / n, (cy - h.y) / n, SPEED * 0.82, dt);
    }
    h.dx = d.x; h.dy = d.y;
  }

  ghost(g, dt) {
    g.stun = Math.max(0, g.stun - dt);
    g.rest = Math.max(0, g.rest - dt);
    if (g.stun || g.rest) return;
    let prey = null;
    for (const h of this.heroes) if (!h.out && !h.frozen && h.safe <= 0 && (!prey || dist(g, h) < dist(g, prey))) prey = h;
    if (!prey) return;
    let d = dist(g, prey) || 1;
    // Se resta lontano a lungo, ricompare vicino (ma lascia il tempo di accorgersene).
    g.lonely = d > 420 ? g.lonely + dt : 0;
    if (g.lonely > 7) {
      const a = this.random() * Math.PI * 2;
      g.x = clamp(prey.x + Math.cos(a) * 260, 40, W - 40); g.y = clamp(prey.y + Math.sin(a) * 260, 40, H - 40);
      g.lonely = 0; g.rest = 1.2; this.sound('boo');
      return;
    }
    // Ondeggia un po': il Pasticcione non va mai dritto.
    const wob = Math.sin((this.time + g.x * 0.01) * 2) * 0.5;
    const dx = (prey.x - g.x) / d, dy = (prey.y - g.y) / d;
    g.x += (dx - dy * wob) * this.level.speed * dt;
    g.y += (dy + dx * wob) * this.level.speed * dt;
    if (d < RADIUS + 20) {
      prey.frozen = FROZEN; prey.input = { x: 0, y: 0 };
      g.rest = 5;
      this.sound('boo');
      this.say(`👻 ${prey.name} è in una bolla! Toccatelo per liberarlo.`);
    }
  }

  puzzles(dt) {
    const alive = this.heroes.filter((h) => !h.out && !h.frozen);
    const [candleKey, plateKey, runner] = this.keys;
    // 1) Due piastre insieme (da soli senza robot ne basta una per volta).
    for (const p of this.plates) {
      const on = alive.some((h) => dist(h, p) < 30);
      if (on && !p.on) this.sound('plate');
      p.on = on;
    }
    if (plateKey.state === 'hidden') {
      if (this.heroes.length === 1) {
        for (const p of this.plates) if (p.on) p.held = 25;
        for (const p of this.plates) p.held = Math.max(0, (p.held ?? 0) - dt);
      }
      if (this.plates.every((p) => p.on || p.held > 0)) this.appear(plateKey);
    }
    // 2) Candele nell'ordine del quadro.
    if (candleKey.state === 'hidden') {
      // I robot al seguito non accendono né spengono candele per sbaglio: contano solo i giocatori veri, se ci sono.
      const humans = this.heroes.filter((h) => !this.auto(h) && !h.out);
      const hands = humans.length ? alive.filter((h) => !this.auto(h)) : alive;
      for (const c of this.candles) {
        const touch = hands.some((h) => dist(h, c) < 34);
        if (touch && !c.lit && this.order[this.done] === c.color) {
          c.lit = true; this.done++; this.sound('candle');
          if (this.done === 4) this.appear(candleKey);
        } else if (humans.length && touch && !c.lit && !c.touched) {
          for (const o of this.candles) o.lit = false;
          this.done = 0; this.sound('wrong'); this.say('Le candele si spengono: l’ordine è nel quadro!');
        }
        c.touched = touch;
      }
    }
    // 3) La chiave con le gambe scappa: stanca, si fa prendere.
    if (runner.state === 'run') this.run(runner, alive, dt);
    for (const k of this.keys) {
      if (k.state !== 'free') continue;
      const h = alive.find((o) => dist(o, k) < 36);
      if (h) this.take(k, h);
    }
  }

  appear(k) { k.state = 'free'; this.sound('door'); this.say(`✨ È comparsa la chiave ${k.name}!`); }

  take(k, h) {
    k.state = 'got'; h.freed++;
    this.sound('key');
    this.say(`🗝️ ${h.name} ha preso una chiave! (${this.got()}/3)`);
    if (this.got() === 2 && this.level !== LEVELS.facile) {
      this.ghosts.push({ x: W / 2, y: 40, stun: 0, rest: 3, lonely: 0 });
      this.sound('boo'); this.say('👻 Si è svegliato un altro fantasma!');
    }
    if (this.got() === 3) { this.open = true; this.sound('door'); this.say('🚪 Il portone è aperto! Tutti all’uscita, in alto!'); }
  }

  run(k, alive, dt) {
    const near = alive.filter((h) => dist(h, k) < TILE * 3.5);
    k.tired = k.tired ?? 0;
    k.tired = near.length ? k.tired + dt * near.length : Math.max(0, k.tired - dt);
    const close = near.find((h) => dist(h, k) < 34);
    if (close) { this.take(k, close); return; }
    if (!near.length) return;
    let x = 0, y = 0;
    for (const h of near) { const d = dist(h, k) || 1; x += (k.x - h.x) / d / d; y += (k.y - h.y) / d / d; }
    // Tra otto direzioni sceglie quella libera che più si allontana da chi insegue.
    const n = Math.hypot(x, y) || 1;
    let best = null, score = -2;
    for (let a = 0; a < 8; a++) {
      const dx = Math.cos((a * Math.PI) / 4), dy = Math.sin((a * Math.PI) / 4);
      if (blocked(k.x + dx * 34, k.y + dy * 34, 14, false)) continue;
      const s = (dx * x + dy * y) / n;
      if (s > score) [best, score] = [{ dx, dy }, s];
    }
    if (!best) return;
    const speed = Math.max(95, SPEED * 0.93 - k.tired * 9);
    this.move(k, best.dx, best.dy, speed, dt);
  }

  step(dt) {
    if (this.over) return;
    this.time -= dt;
    if (this.phase === 'intro') {
      if (this.time <= 0) { this.phase = 'play'; this.time = this.level.time; this.sound('start'); }
      return;
    }
    for (const h of this.heroes) {
      h.cool = Math.max(0, h.cool - dt);
      h.safe = Math.max(0, h.safe - dt);
      if (h.out) continue;
      if (h.frozen) {
        const saver = this.heroes.find((o) => o !== h && !o.out && !o.frozen && dist(o, h) < 46);
        h.frozen = saver ? 0 : Math.max(0, h.frozen - dt);
        if (saver) { saver.freed++; this.say(`💛 ${saver.name} ha liberato ${h.name}!`); }
        if (!h.frozen) { h.safe = 3; this.sound('free'); }
        continue;
      }
      if (this.auto(h)) this.bot(h, dt);
      else {
        const { x, y } = h.input;
        const n = Math.hypot(x, y);
        if (n > 0.05) {
          this.move(h, x / Math.max(1, n), y / Math.max(1, n), SPEED, dt);
          h.dx = x / n; h.dy = y / n;
        }
      }
      if (this.open && h.y < TILE * 0.9) { h.out = true; this.say(`🎉 ${h.name} è fuori!`); this.sound('free'); }
    }
    for (const g of this.ghosts) this.ghost(g, dt);
    this.puzzles(dt);
    const left = this.heroes.filter((h) => !h.out);
    // Basta che siano usciti tutti i giocatori veri collegati: i robot li raggiungono.
    const humans = this.heroes.filter((h) => !this.auto(h));
    if (!left.length || (humans.length && humans.every((h) => h.out))) this.finish(true);
    else if (this.time <= 0) this.finish(false);
  }

  finish(won) {
    this.won = won; this.phase = 'final'; this.over = true;
    this.used = this.level.time - Math.max(0, this.time);
    this.time = Math.max(0, this.time);
    this.sound(won ? 'win' : 'lose');
  }

  view(seat) {
    const r = Math.round;
    return {
      phase: this.phase, left: Math.max(0, Math.ceil(this.time)), seat, open: this.open, won: this.won, used: r(this.used ?? 0),
      heroes: this.heroes.map((h) => ({
        name: h.name, color: h.color, bot: h.bot, x: r(h.x), y: r(h.y), dx: Math.round(h.dx * 5) / 5, dy: Math.round(h.dy * 5) / 5,
        frozen: Math.ceil(h.frozen), out: h.out, cool: Math.ceil(h.cool), freed: h.freed,
      })),
      ghosts: this.ghosts.map((g) => ({ x: r(g.x), y: r(g.y), stun: g.stun > 0, rest: g.rest > 0 })),
      keys: this.keys.map((k) => ({ x: r(k.x), y: r(k.y), state: k.state })),
      plates: this.plates.map((p) => p.on || p.held > 0),
      candles: this.candles.map((c) => c.lit),
      order: this.order,
    };
  }
}
