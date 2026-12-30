// Difendi la Torta: cooperativo da 1 a 4. Il mondo è un quadrato di lato SIZE.
export const SIZE = 800, CENTER = 400, SLICES = 10, WAVES = 10;
export const SPEED = 230, THROW_RANGE = 250, THROW_EVERY = 0.55, SHOT_SPEED = 560;
export const SHOUT_EVERY = 9, SHOUT_RANGE = 170, BREAK = 4;

// nome, faccia, vita, velocità, raggio, fette mangiate
export const KINDS = [
  { name: 'Formica golosa', face: '🐜', hp: 1, speed: 62, r: 24, bite: 1 },
  { name: 'Topolino', face: '🐭', hp: 1, speed: 105, r: 26, bite: 1 },
  { name: 'Piccione', face: '🐦', hp: 2, speed: 72, r: 30, bite: 1 },
  { name: 'Nonno goloso', face: '👴', hp: 5, speed: 36, r: 36, bite: 2 },
  { name: 'Gatto Gigante', face: '🐈', hp: 26, speed: 27, r: 60, bite: 4, boss: true },
  { name: 'Zio Affamato', face: '🧔', hp: 44, speed: 25, r: 68, bite: 6, boss: true },
];
export const BONUS = ['caffe', 'tripla', 'fetta'];
export const CHOICE = 10, REWARD = 9, STUCK = 7, FREE_TIME = 1;

// count/speed/hp/boss: moltiplicatori · heal: ogni quante ondate torna una fetta · group: golosi in più per volta
export const LEVELS = {
  facile: { label: 'Facile', count: 0.52, speed: 0.82, hp: 0.7, slices: 12, boss: 0.45, heal: 1, group: -1 },
  normale: { label: 'Normale', count: 0.85, speed: 0.98, hp: 0.95, slices: 10, boss: 1, heal: 2, group: 0 },
  pazza: { label: 'Pazza', count: 1.08, speed: 1.08, hp: 1.12, slices: 9, boss: 1.15, heal: 0, group: 1 },
  infinita: { label: 'Infinita', count: 0.85, speed: 0.98, hp: 0.95, slices: 10, boss: 1, heal: 2, group: 0 },
};
/** Quante volte al massimo si può prendere lo stesso premio. */
export const MAX_UP = { veloci: 4, urlo: 3, scarpe: 3, braccio: 3, fette: Infinity };
export const HEROES = {
  bimbo: { face: '🧒', name: 'Ciabattaro', text: 'Lancia ciabatte · URLO che spinge', every: 0.55, range: 250, damage: 1, speed: 1, melee: false, special: 'URLO', cooldown: 9 },
  nonna: { face: '👵', name: 'Nonna', text: 'Mattarello da vicino · GIRO che colpisce tutti', every: 0.6, range: 95, damage: 2, speed: 0.95, melee: true, targets: 3, special: 'GIRO', cooldown: 11 },
  cuoco: { face: '🧑‍🍳', name: 'Cuoco', text: 'Torte in faccia forti · FARINA che rallenta', every: 0.9, range: 270, damage: 2, speed: 1, melee: false, special: 'FARINA', cooldown: 12 },
  cane: { face: '🐶', name: 'Cagnolino', text: 'Velocissimo, morde · BAU che blocca', every: 0.3, range: 70, damage: 1, speed: 1.3, melee: true, targets: 2, special: 'BAU!', cooldown: 10 },
};

export const UPGRADES = {
  veloci: { icon: '⚡', label: 'Mani veloci' },
  urlo: { icon: '📢', label: 'Mossa più forte' },
  scarpe: { icon: '👟', label: 'Scarpe nuove' },
  braccio: { icon: '💪', label: 'Arrivi più lontano' },
  fette: { icon: '🍰', label: 'Due fette in più' },
};

/** I boss di un'ondata (indici di KINDS). Oltre la decima (Infinita) arrivano sempre più spesso. */
export function bossList(wave, level = 'normale') {
  if (wave > WAVES) {
    const n = 1 + Math.floor((wave - WAVES) / 3);
    return wave % 2 ? Array(n).fill(4) : [...Array(n).fill(4), ...(wave % 4 === 0 ? [5] : [])];
  }
  const list = { 4: [4], 7: [4], 9: [4, 4], 10: [5, 4] }[wave] ?? [];
  if (level === 'pazza' && (wave === 2 || wave === 6 || wave >= 8)) return [...list, 4];
  return [...list];
}

/** Lista dei golosi di un'ondata: prima la folla, poi i boss. */
export function waveList(wave, players, random = Math.random, level = 'normale') {
  const crowd = [1, 1.6, 2.2, 2.75][players - 1] ?? 3;
  const base = 6 + wave * 2.5 + Math.max(0, wave - WAVES) * 2;
  const count = Math.min(120, Math.round(base * crowd * LEVELS[level].count));
  const top = wave < 2 ? 2 : wave < 3 ? 3 : 4;
  // Dalla sesta ondata i golosi duri (piccioni e nonni) sono più frequenti.
  const pick = () => (wave >= 6 && random() < 0.3 ? 2 + Math.floor(random() * 2) : Math.floor(random() * top));
  return [...Array.from({ length: count }, pick), ...bossList(wave, level)];
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Game {
  constructor(players, random = Math.random, level = 'normale') {
    this.random = random;
    this.level = LEVELS[level] ? level : 'normale';
    this.heroes = players.map((p, i) => ({
      name: p.name, x: CENTER + [-110, 110, 0, 0][i], y: CENTER + [0, 0, -110, 110][i],
      mx: 0, my: 0, cool: 0, shout: 0, coffee: 0, triple: 0, hits: 0, online: true,
      kind: 'bimbo', picked: false, stuck: 0, freeing: 0, safe: 0, vote: null,
    }));
    this.enemies = []; this.shots = []; this.bonus = [];
    this.maxSlices = LEVELS[this.level].slices;
    this.slices = this.maxSlices;
    this.last = this.level === 'infinita' ? Infinity : WAVES;
    this.wave = 0; this.nextId = 1;
    this.queue = []; this.spawnIn = 0; this.pause = CHOICE;
    this.up = { veloci: 0, urlo: 0, scarpe: 0, braccio: 0, fette: 0 };
    this.offer = [];
    this.outbox = [];
    this.over = false; this.won = false;
    this.sounds = [];
  }

  sound(name) { this.sounds.push({ type: 'sound', name }); }
  setOnline(seat, online) { const h = this.heroes[seat]; h.online = online; h.mx = h.my = 0; }
  sync() { return []; }

  action(seat, a) {
    const h = this.heroes[seat];
    if (!h || this.over) return;
    if (a.type === 'move') {
      let x = clamp(Number(a.x) || 0, -1, 1), y = clamp(Number(a.y) || 0, -1, 1);
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      h.mx = x; h.my = y;
    } else if (a.type === 'hero' && this.wave === 0 && Object.hasOwn(HEROES, a.kind)) {
      h.kind = a.kind; h.picked = true;
      this.hurry((q) => q.picked);
    } else if (a.type === 'vote' && this.offer.includes(a.upgrade)) {
      h.vote = a.upgrade;
      this.hurry((q) => q.vote);
    } else if (a.type === 'shout') this.special(h, seat);
  }

  /** Se tutti hanno scelto non si aspetta oltre. */
  hurry(done) {
    if (this.pause > 1.5 && this.heroes.every((q) => !q.online || done(q))) this.pause = 1.5;
  }

  special(h, seat) {
    if (h.shout > 0 || h.stuck > 0) return;
    const type = HEROES[h.kind];
    h.shout = Math.max(5, type.cooldown - this.up.urlo);
    this.sound('splat');
    const range = (h.kind === 'bimbo' ? 170 : h.kind === 'cane' ? 220 : h.kind === 'cuoco' ? 230 : 150) + this.up.urlo * 30;
    this.outbox.push({ to: null, msg: { type: 'shout', seat, kind: h.kind, range } });
    for (const e of this.enemies) {
      const d = dist(h, e);
      if (d > range + KINDS[e.kind].r) continue;
      const boss = KINDS[e.kind].boss;
      if (h.kind === 'bimbo') {
        const push = boss ? 40 : 130;
        e.x = clamp(e.x + (e.x - h.x) / (d || 1) * push, -40, SIZE + 40);
        e.y = clamp(e.y + (e.y - h.y) / (d || 1) * push, -40, SIZE + 40);
        e.stun = 0.9;
      } else if (h.kind === 'nonna') { e.hp -= 3 + this.up.urlo; if (e.hp <= 0) this.defeat(e, seat); }
      else if (h.kind === 'cuoco') e.slow = 5;
      else e.stun = boss ? 1 : 2.5;
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
  }

  spawn(kind, side = Math.floor(this.random() * 4)) {
    const t = 40 + this.random() * (SIZE - 80);
    const [x, y] = [[t, -30], [SIZE + 30, t], [t, SIZE + 30], [-30, t]][side];
    const rules = LEVELS[this.level], later = Math.max(0, this.wave - 3);
    const hp = KINDS[kind].boss
      ? KINDS[kind].hp * (0.55 + 0.45 * this.heroes.length) * rules.boss * (1 + later * 0.07)
      : Math.max(1, Math.round(KINDS[kind].hp * rules.hp * (1 + later * 0.1)));
    this.enemies.push({ id: this.nextId++, kind, x, y, hp, max: hp, stun: 0, slow: 0 });
  }

  /** Un gruppo entra insieme da lati diversi. */
  spawnGroup() {
    const many = this.heroes.length > 2 ? 1 : 0;
    const size = clamp(1 + Math.floor((this.wave - 1) / 3) + (this.wave > 3 ? LEVELS[this.level].group : Math.min(0, LEVELS[this.level].group)) + many, 1, 6);
    const sides = [0, 1, 2, 3].map((s) => [this.random(), s]).sort((a, b) => a[0] - b[0]).map((s) => s[1]);
    for (let i = 0; i < size && this.queue.length; i++) this.spawn(this.queue.shift(), sides[i % 4]);
    const gap = Math.max(1.2, 2.9 - this.wave * 0.14);
    this.spawnIn = gap / (0.55 + 0.45 * this.heroes.length);
  }

  startWave() {
    if (this.offer.length) this.reward();
    this.wave++;
    const present = this.heroes.filter((h) => h.online).length || 1;
    this.queue = waveList(this.wave, present, this.random, this.level);
    this.spawnIn = 0;
    this.sound('start');
  }

  /** Vince il premio più votato; a parità (o senza voti) decide il caso. */
  reward() {
    const count = (u) => this.heroes.filter((h) => h.vote === u).length;
    const best = Math.max(...this.offer.map(count));
    const top = this.offer.filter((u) => count(u) === best);
    const prize = top[Math.floor(this.random() * top.length)];
    this.up[prize]++;
    if (prize === 'fette') this.slices = Math.min(this.maxSlices, this.slices + 2);
    this.outbox.push({ to: null, msg: { type: 'prize', prize } });
    this.offer = [];
    for (const h of this.heroes) h.vote = null;
  }

  makeOffer() {
    const all = Object.keys(UPGRADES).filter((u) => (u === 'fette' ? this.slices < this.maxSlices : this.up[u] < MAX_UP[u]));
    this.offer = [];
    while (this.offer.length < 3 && all.length) this.offer.push(all.splice(Math.floor(this.random() * all.length), 1)[0]);
  }

  end(won) {
    this.over = true;
    this.won = won;
    this.offer = [];
    this.sound(this.won ? 'win' : 'lose');
  }

  step(dt) {
    for (let left = dt; left > 1e-6 && !this.over; left -= 1 / 60) this.tick(Math.min(left, 1 / 60));
    for (const msg of this.sounds.splice(0)) this.outbox.push({ to: null, msg });
  }

  tick(dt) {
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.startWave();
    } else {
      this.spawnIn -= dt;
      if (this.spawnIn <= 0 && this.queue.length) this.spawnGroup();
    }
    for (const h of this.heroes) {
      if (!h.online) continue;
      h.cool -= dt; h.shout -= dt; h.coffee -= dt; h.triple -= dt; h.safe -= dt;
      if (h.stuck > 0) { this.rescue(h, dt); continue; }
      const type = HEROES[h.kind];
      const speed = SPEED * type.speed * (h.coffee > 0 ? 1.4 : 1) * (1 + this.up.scarpe * 0.1);
      h.x = clamp(h.x + h.mx * speed * dt, 24, SIZE - 24);
      h.y = clamp(h.y + h.my * speed * dt, 24, SIZE - 24);
      if (h.cool <= 0) this.attack(h);
      this.bonus = this.bonus.filter((b) => {
        if (dist(h, b) > 36) return true;
        if (b.kind === 'caffe') h.coffee = 8;
        else if (b.kind === 'tripla') h.triple = 8;
        else this.slices = Math.min(this.maxSlices, this.slices + 1);
        this.sound('ok');
        return false;
      });
    }
    const pace = (1 + Math.min(1.1, Math.max(0, this.wave - 1) * 0.048)) * LEVELS[this.level].speed;
    for (const e of this.enemies) {
      const k = KINDS[e.kind];
      e.slow -= dt;
      if (e.stun > 0) { e.stun -= dt; continue; }
      // Nonni e boss, se ti vengono addosso, ti «impastellano».
      if (k.boss || e.kind === 3) {
        const caught = this.heroes.find((h) => h.online && h.stuck <= 0 && h.safe <= 0 && dist(h, e) < k.r + 8);
        if (caught) { caught.stuck = STUCK; caught.freeing = 0; this.sound('hurt'); }
      }
      const d = Math.hypot(CENTER - e.x, CENTER - e.y);
      if (d < 52 + k.r / 2) {
        e.hp = 0;
        this.slices = Math.max(0, this.slices - k.bite);
        this.sound('hurt');
      } else {
        const v = k.speed * pace * (e.slow > 0 ? 0.45 : 1);
        e.x += (CENTER - e.x) / d * v * dt;
        e.y += (CENTER - e.y) / d * v * dt;
      }
    }
    this.shots = this.shots.filter((s) => {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      const e = this.enemies.find((t) => t.hp > 0 && dist(s, t) < KINDS[t.kind].r + 8);
      if (!e) return s.life > 0;
      e.hp -= s.damage;
      if (e.hp <= 0) this.defeat(e, s.owner);
      return false;
    });
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.bonus = this.bonus.filter((b) => (b.life -= dt) > 0);
    if (this.slices <= 0) this.end(false);
    else if (this.pause <= 0 && !this.queue.length && !this.enemies.length) {
      if (this.wave >= this.last) this.end(true);
      else {
        this.pause = REWARD;
        const { heal } = LEVELS[this.level];
        if (heal && this.wave % heal === 0) this.slices = Math.min(this.maxSlices, this.slices + 1);
        this.makeOffer();
        this.sound('ok');
      }
    }
  }

  /** Un compagno vicino ti libera in fretta; da soli ci vuole più tempo. */
  rescue(h, dt) {
    h.stuck -= dt;
    const helped = this.heroes.some((o) => o !== h && o.online && o.stuck <= 0 && dist(o, h) < 60);
    h.freeing = helped ? h.freeing + dt : 0;
    if (h.freeing >= FREE_TIME) { h.stuck = 0; this.sound('ok'); }
    if (h.stuck <= 0) { h.stuck = 0; h.safe = 3; h.freeing = 0; }
  }

  attack(h) {
    const type = HEROES[h.kind], seat = this.heroes.indexOf(h);
    const reach = type.range + this.up.braccio * (type.melee ? 14 : 35);
    let best = null, near = reach;
    for (const e of this.enemies) {
      const d = dist(h, e) - KINDS[e.kind].r;
      if (d < near) { near = d; best = e; }
    }
    if (!best) return;
    h.cool = type.every * Math.pow(0.85, this.up.veloci);
    if (type.melee) {
      const near = this.enemies.map((e) => [dist(h, e) - KINDS[e.kind].r, e]).filter(([d, e]) => e.hp > 0 && d < reach)
        .sort((a, b) => a[0] - b[0]).slice(0, type.targets);
      for (const [, e] of near) { e.hp -= type.damage; if (e.hp <= 0) this.defeat(e, seat); }
      this.enemies = this.enemies.filter((e) => e.hp > 0);
      this.outbox.push({ to: null, msg: { type: 'swing', seat, range: reach } });
      return;
    }
    const angle = Math.atan2(best.y - h.y, best.x - h.x);
    for (const spread of h.triple > 0 ? [-0.25, 0, 0.25] : [0]) {
      this.shots.push({ id: this.nextId++, x: h.x, y: h.y, vx: Math.cos(angle + spread) * SHOT_SPEED,
        vy: Math.sin(angle + spread) * SHOT_SPEED, life: (reach + 90) / SHOT_SPEED, owner: seat, damage: type.damage });
    }
    this.sound('throw');
  }

  defeat(e, owner) {
    this.heroes[owner].hits++;
    this.sound('splat');
    if (KINDS[e.kind].boss || this.random() < 0.06) {
      this.bonus.push({ id: this.nextId++, kind: BONUS[Math.floor(this.random() * BONUS.length)],
        x: clamp(e.x, 30, SIZE - 30), y: clamp(e.y, 30, SIZE - 30), life: 10 });
    }
  }

  view(seat = 0) {
    const r = Math.round;
    return {
      wave: this.wave, pause: Math.ceil(Math.max(0, this.pause)), slices: this.slices, max: this.maxSlices,
      level: this.level, over: this.over, won: this.won, offer: this.offer, myVote: this.heroes[seat]?.vote ?? null,
      votes: this.offer.map((u) => this.heroes.filter((h) => h.vote === u).length),
      heroes: this.heroes.map((h) => [r(h.x), r(h.y), Math.ceil(Math.max(0, h.shout)), h.hits, h.coffee > 0 ? 1 : 0,
        h.triple > 0 ? 1 : 0, h.online ? 1 : 0, h.kind, Math.ceil(h.stuck), h.picked ? 1 : 0]),
      enemies: this.enemies.map((e) => [e.id, e.kind, r(e.x), r(e.y), Math.ceil(e.hp * 100 / e.max), e.slow > 0 ? 1 : 0, e.stun > 0 ? 1 : 0]),
      shots: this.shots.map((s) => [s.id, r(s.x), r(s.y), s.damage]),
      bonus: this.bonus.map((b) => [b.id, b.kind, r(b.x), r(b.y)]),
    };
  }
}
