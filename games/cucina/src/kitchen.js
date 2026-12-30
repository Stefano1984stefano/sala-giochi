// L'arbitro della cucina: gira sul telefono di chi crea la stanza.
import { LEVELS, RECIPES, INGREDIENTS, SIZE, DURATION, CHOP_TIME, COOK_TIME, BURN_TIME } from './levels.js';
import { think } from './bot.js';

export const INTRO = 6;
export const HUMAN_SPEED = 4.2, BOT_SPEED = 3;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const keyOf = (item) => `${item.k}:${item.s}`;
export const isPlate = (item) => item?.k === 'piatto';
/** Si può mettere nel piatto? */
export const isReady = (item) => !!item && !isPlate(item) && Object.values(RECIPES).some((r) => r.need.includes(keyOf(item)));
export const canChop = (item) => !!item && item.s === 'raw' && ['lattuga', 'pomodoro', 'carne'].includes(item.k);
export const canCook = (item) => !!item && ((item.k === 'pasta' && item.s === 'raw') || (['carne', 'pomodoro'].includes(item.k) && item.s === 'chopped'));
export const sameDish = (content, need) => content.length === need.length && [...content].sort().join() === [...need].sort().join();
/** Il piatto accetta questo pezzo solo se porta verso una ricetta della cucina. */
export function fits(content, key, recipes) {
  return recipes.some((id) => {
    const left = [...RECIPES[id].need];
    return [...content, key].every((k) => { const i = left.indexOf(k); if (i < 0) return false; left.splice(i, 1); return true; });
  });
}

export function mergeable(a, b, recipes) {
  const content = [...a];
  return a.length > 0 && b.length > 0 && b.every((k) => { const good = fits(content, k, recipes); content.push(k); return good; });
}

export function parseMap(map) {
  const tiles = [];
  map.forEach((row, y) => [...row].forEach((ch, x) => tiles.push({ x, y, ch, item: null, progress: 0 })));
  return tiles;
}

/** Percorso più breve sul pavimento da `from` fino a una casella che soddisfa `goal`. */
export function path(tiles, from, goal) {
  const at = (x, y) => tiles[y * SIZE + x];
  const start = at(from.x, from.y);
  const seen = new Map([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const t = queue.shift();
    if (goal(t)) {
      const out = [];
      for (let n = t; n !== start; n = seen.get(n)) out.unshift({ x: n.x, y: n.y });
      return out;
    }
    for (const [dx, dy] of DIRS) {
      const x = t.x + dx, y = t.y + dy;
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const n = at(x, y);
      if (n.ch !== '.' || seen.has(n)) continue;
      seen.set(n, t);
      queue.push(n);
    }
  }
  return null;
}
export const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

export class Game {
  constructor(players, random = Math.random, { level = 0, robots = 'auto' } = {}) {
    this.random = random;
    this.level = Math.max(0, Math.min(LEVELS.length - 1, Number(level) || 0));
    this.def = LEVELS[this.level];
    this.tiles = parseMap(this.def.map);
    const n = players.length;
    const bots = robots === 'no' ? 0 : robots === 'auto' ? Math.max(0, 3 - n) : Math.min(Number(robots) || 0, 4 - n);
    const used = new Set(players.map((p) => p.color));
    const roster = players.map((p) => ({ name: p.name, color: p.color, bot: false }));
    for (let i = 0; i < bots; i++) {
      const color = [0, 1, 2, 3].find((c) => !used.has(c));
      used.add(color);
      roster.push({ name: ['Robo Pino', 'Robo Lella', 'Robo Gino'][i], color, bot: true });
    }
    const floor = this.tiles.filter((t) => t.ch === '.');
    this.cooks = roster.map((p, i) => {
      const spot = floor[Math.floor(((i + 0.5) / roster.length) * floor.length)];
      return { ...p, x: spot.x, y: spot.y, path: [], target: null, hand: null, online: true, wait: 0.5 + i * 0.4, move: 0 };
    });
    this.phase = 'intro';
    this.time = INTRO;
    this.orders = [];
    this.nextOrder = 1;
    this.orderId = 0;
    this.points = 0;
    this.served = 0;
    this.lastServe = DURATION;
    this.lost = 0;
    this.outbox = [];
    this.over = false;
  }

  sound(name, seat = null) { this.outbox.push({ to: seat, msg: { type: 'sound', name } }); }
  setOnline(i, on) { if (this.cooks[i]) this.cooks[i].online = on; }
  sync() { return []; }
  auto(c) { return c.bot || !c.online; }
  tile(x, y) { return x >= 0 && y >= 0 && x < SIZE && y < SIZE ? this.tiles[y * SIZE + x] : null; }

  action(seat, a) {
    const c = this.cooks[seat];
    if (!c || c.bot || this.phase !== 'play') return;
    if (a.type === 'go' && Number.isInteger(a.x) && Number.isInteger(a.y)) this.go(c, a.x, a.y);
    else if (a.type === 'dir' && Math.abs(a.dx) + Math.abs(a.dy) === 1 && !c.path.length) {
      this.go(c, Math.round(c.x) + a.dx, Math.round(c.y) + a.dy);
    }
  }

  /** Vai a una casella: se è un banco, ci si ferma accanto e lo si usa. */
  go(c, x, y) {
    const t = this.tile(x, y);
    if (!t) return false;
    // Se sta camminando, riparte dalla casella verso cui è diretto.
    const moving = c.move > 0 && c.path.length;
    const from = moving ? c.path[0] : { x: c.x, y: c.y };
    const way = path(this.tiles, from, t.ch === '.' ? (n) => n === t : (n) => adjacent(n, t));
    if (!way) return false;
    c.path = moving ? [c.path[0], ...way] : way;
    c.target = t.ch === '.' ? null : { x, y };
    if (!c.path.length && c.target) this.arrive(c);
    return true;
  }

  walk(c, dt) {
    if (!c.path.length) return;
    let step = (this.auto(c) ? BOT_SPEED : HUMAN_SPEED) * dt;
    while (step > 0 && c.path.length) {
      const next = c.path[0];
      const fx = c.move > 0 ? c.fromX : (c.fromX = c.x), fy = c.move > 0 ? c.fromY : (c.fromY = c.y);
      const take = Math.min(step, 1 - c.move);
      c.move += take;
      step -= take;
      c.x = fx + (next.x - fx) * c.move;
      c.y = fy + (next.y - fy) * c.move;
      if (c.move >= 1 - 1e-9) { c.x = next.x; c.y = next.y; c.move = 0; c.path.shift(); }
    }
    if (!c.path.length && c.target) this.arrive(c);
  }

  arrive(c) {
    const t = this.tile(c.target.x, c.target.y);
    c.face = { x: c.target.x, y: c.target.y };
    c.target = null;
    this.use(c, t);
  }

  /** Aggiunge al piatto un pezzo pronto, se serve a una ricetta. */
  add(plate, item) {
    if (!isReady(item) || !fits(plate.c, keyOf(item), this.def.recipes)) return false;
    plate.c.push(keyOf(item));
    return true;
  }

  use(c, t) {
    const seat = this.cooks.indexOf(c);
    const h = c.hand, it = t.item;
    const ok = (name) => this.sound(name, seat);
    if (INGREDIENTS[t.ch]) {
      const fresh = { k: INGREDIENTS[t.ch], s: 'raw' };
      if (!h) { c.hand = fresh; return ok('take'); }
      if (isPlate(h) && this.add(h, fresh)) return ok('put');
      if (h.k === fresh.k && h.s === 'raw') { c.hand = null; return ok('put'); }
      return;
    }
    if (t.ch === 'P') {
      const plate = { k: 'piatto', c: [] };
      if (!h) { c.hand = plate; return ok('take'); }
      if (isPlate(h)) { if (!h.c.length) { c.hand = null; ok('put'); } return; }
      if (this.add(plate, h)) { c.hand = plate; return ok('put'); }
      return ok('wrong');
    }
    if (t.ch === 'X') {
      if (h) { c.hand = null; ok('trash'); }
      return;
    }
    if (t.ch === 'S') {
      if (!h) return;
      const i = isPlate(h) ? this.orders.findIndex((o) => sameDish(h.c, RECIPES[o.id].need)) : -1;
      if (i < 0) return ok('wrong');
      const o = this.orders.splice(i, 1)[0];
      this.points += RECIPES[o.id].points + Math.round(10 * (o.left / o.max));
      this.served++;
      this.lastServe = this.time;
      c.hand = null;
      return this.sound('serve');
    }
    // Banchi, taglieri e fornelli tengono un oggetto.
    if (!h) {
      if (!it) return;
      if (t.ch === 'T' && canChop(it)) return; // sta tagliando: resta lì
      c.hand = it; t.item = null; t.progress = 0;
      return ok('take');
    }
    if (!it) {
      if (t.ch === 'T' && !canChop(h)) return ok('wrong');
      if (t.ch === 'F' && !canCook(h)) return ok('wrong');
      t.item = h; c.hand = null; t.progress = 0;
      return ok(t.ch === 'F' ? 'sizzle' : 'put');
    }
    if (isPlate(h) && this.add(h, it)) { t.item = null; t.progress = 0; return ok('put'); }
    if (isPlate(it) && this.add(it, h)) { c.hand = null; return ok('put'); }
    // Due piatti si possono unire.
    if (isPlate(h) && isPlate(it) && mergeable(h.c, it.c, this.def.recipes)) { h.c.push(...it.c); t.item = null; return ok('put'); }
    ok('wrong');
  }

  work(dt) {
    for (const t of this.tiles) {
      if (!t.item) continue;
      if (t.ch === 'T' && canChop(t.item)) {
        const cook = this.cooks.find((c) => !c.path.length && !c.hand && adjacent({ x: c.x, y: c.y }, t));
        if (!cook) continue;
        cook.face = { x: t.x, y: t.y };
        const before = t.progress;
        t.progress += dt / CHOP_TIME;
        if (Math.floor(before * 6) !== Math.floor(t.progress * 6)) this.sound('chop', this.cooks.indexOf(cook));
        if (t.progress >= 1) { t.item = { k: t.item.k, s: 'chopped' }; t.progress = 0; this.sound('ready'); }
      } else if (t.ch === 'F' && t.item.s !== 'burnt') {
        // progress è il tempo sul fuoco, in secondi.
        t.progress += dt;
        if (canCook(t.item) && t.progress >= COOK_TIME) { t.item = { k: t.item.k, s: 'cooked' }; this.sound('ready'); }
        else if (t.item.s === 'cooked' && t.progress >= COOK_TIME + BURN_TIME) { t.item = { k: t.item.k, s: 'burnt' }; this.sound('burn'); }
      }
    }
  }

  newOrder() {
    const list = this.def.recipes;
    const id = list[Math.floor(this.random() * list.length)];
    const max = this.def.patience;
    this.orders.push({ n: ++this.orderId, id, left: max, max });
    this.sound('order');
  }

  step(dt) {
    if (this.over) return;
    if (this.phase === 'intro') {
      this.time -= dt;
      if (this.time <= 0) { this.phase = 'play'; this.time = DURATION; this.sound('start'); }
      return;
    }
    this.time -= dt;
    const progress = 1 - Math.max(0, this.time) / DURATION;
    this.nextOrder -= dt;
    // Ordini sempre più veloci; con più cuochi arrivano un po' più spesso.
    if ((this.nextOrder <= 0 || (!this.orders.length && this.nextOrder > 3)) && this.orders.length < 5) {
      if (this.nextOrder <= 0) {
        this.newOrder();
        const crew = [1.5, 1.15, 0.95, 0.82][this.cooks.length - 1];
        this.nextOrder = this.def.every * crew * (1 - 0.4 * progress);
      } else this.nextOrder = 3;
    }
    for (const o of [...this.orders]) {
      o.left -= dt;
      if (o.left > 0) continue;
      this.orders.splice(this.orders.indexOf(o), 1);
      this.points = Math.max(0, this.points - 10);
      this.lost++;
      this.sound('late');
    }
    for (const c of this.cooks) {
      if (this.auto(c)) think(this, c, dt);
      this.walk(c, dt);
    }
    this.work(dt);
    if (this.time <= 0) {
      this.phase = 'end';
      this.over = true;
      this.sound('end');
    }
  }

  stars() { return starsFor(this.level, this.cooks.length, this.points); }

  view(seat) {
    const r = (v) => Math.round(v * 20) / 20;
    return {
      phase: this.phase, level: this.level, left: Math.max(0, Math.ceil(this.time)), seat,
      cooks: this.cooks.map((c) => ({ name: c.name, color: c.color, bot: c.bot, x: r(c.x), y: r(c.y), hand: c.hand, face: c.face ?? null,
        to: c.path.length ? [c.target ?? c.path[c.path.length - 1]][0] : null })),
      items: this.tiles.flatMap((t, i) => (t.item ? [[i, t.item, t.ch === 'F' ? r(t.progress) : Math.round(t.progress * 20) / 20]] : [])),
      orders: this.orders.map((o) => [o.n, o.id, Math.round((o.left / o.max) * 50) / 50]),
      points: this.points, served: this.served, lost: this.lost,
      stars: this.stars(), goals: goalsFor(this.level, this.cooks.length),
    };
  }
}

// Punti per 1, 2 e 3 stelle, per cucina (righe) e numero di cuochi (colonne). Tarati con i robot.
export const GOALS = [
  [[60, 130, 180], [110, 220, 290], [120, 240, 320], [130, 260, 350]],
  [[70, 150, 210], [100, 200, 270], [110, 230, 310], [120, 250, 330]],
  [[70, 150, 200], [110, 210, 290], [120, 230, 320], [120, 250, 330]],
  [[70, 140, 200], [90, 180, 250], [110, 210, 290], [130, 270, 360]],
  [[90, 180, 240], [110, 220, 300], [120, 250, 340], [150, 290, 400]],
];
export const goalsFor = (level, cooks) => GOALS[level]?.[cooks - 1] ?? [60, 120, 180];
export const starsFor = (level, cooks, points) => goalsFor(level, cooks).filter((g) => points >= g).length;
