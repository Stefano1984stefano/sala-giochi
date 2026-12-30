// Il negozio: lo fa girare chi crea la stanza (l'arbitro).
import { PRODUCTS, MONSTERS, RARITY, LEVELS, GRADES, ELEMENTS } from './data.js';

export const DAY_SECONDS = 150;
export const SLOT_SIZE = 10;
export const PACK_SIZE = 5;
export const NOTES = [1, 2, 5, 10, 20, 50];
// Il cassiere di chi gioca da solo: secondi per cominciare, per ogni articolo e per incassare.
export const TILL = { start: 1.5, item: 1, pay: 1.5 };
export const UPGRADES = {
  shelf: { max: 10, cost: (n) => 40 + (n - 4) * 30, level: 1 },
  showcase: { max: 8, cost: (n) => 40 + (n - 3) * 25, level: 1 },
  table: { max: 3, cost: (n) => 80 + n * 60, level: 2 },
  cashier: { max: 1, cost: () => 220, level: 3 },
};
const NAMES = ['Giulia', 'Marco', 'Sofia', 'Luca', 'Emma', 'Matteo', 'Alice', 'Leo', 'Chiara', 'Tommy', 'Yuki', 'Nonna Pina', 'Sig. Rossi', 'Haru', 'Bea', 'Pietro'];

// ---- carte: chiave "lingua:mostro:foil[:voto]" ----
export function parseCard(key) {
  const [lang, id, foil, grade] = String(key).split(':');
  const monster = MONSTERS[Number(id)];
  if (!monster || (lang !== 'it' && lang !== 'ja')) return null;
  return { lang, id: monster.id, monster, foil: foil === '1', grade: grade ? Number(grade.slice(1)) : 0 };
}
export function cardValue(key) {
  const c = parseCard(key);
  if (!c) return 0;
  return Math.max(1, Math.round(RARITY[c.monster.rarity].value * (c.lang === 'ja' ? 1.5 : 1) * (c.foil ? 3 : 1) * (c.grade ? GRADES[c.grade] : 1)));
}

export function newShop() {
  return {
    v: 1, day: 1, money: 100, xp: 0, stars: 3,
    storage: { sleeves: 5, pack_it: 4, pack_ja: 2 },
    shelves: [{ sku: 'pack_it', n: 8 }, { sku: 'pack_ja', n: 6 }, null, null],
    showcase: [{ key: 'it:12:0', price: 3 }, null, null],
    cards: { 'it:12:0': 0, 'it:0:0': 2, 'it:1:0': 1, 'ja:2:0': 1 },
    prices: {}, tables: 0, cashier: 0, grading: [], orders: [], sold: 0,
  };
}

const isSlot = (list, i) => Number.isInteger(i) && i >= 0 && i < list.length;
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

export class Game {
  constructor(players, random = Math.random, { saved = null } = {}) {
    this.random = random;
    this.s = saved?.v === 1 ? structuredClone(saved) : newShop();
    this.players = players.map((p) => ({ name: p.name, color: p.color, online: true }));
    this.over = false;
    this.outbox = [];
    this.open = false;
    this.time = 0;
    this.spawn = 0;
    this.customers = [];
    this.nextId = 1;
    this.report = null;
    this.tally = null;
    this.tableClock = 0;
    this.auto = 0;
    this.till = null; // cliente che il cassiere sta servendo: { id, t }
    this.tillPaused = false;
    this.market = {};
    this.trend = null;
    this.newMarket();
  }

  // ---- interfaccia della stanza ----
  addPlayer(seat, p) {
    this.players[seat] = { name: p.name, color: p.color, online: true };
    this.say(null, `${p.name} è entrato nel negozio!`, 'door');
  }
  setOnline(seat, on) {
    if (this.players[seat]) this.players[seat].online = on;
    if (!on) for (const c of this.customers) if (c.by === seat) c.by = null;
  }
  sync() { return []; }
  say(to, text, sound) { this.outbox.push({ to, msg: { type: 'say', text, sound } }); }
  sound(to, sound) { this.outbox.push({ to, msg: { type: 'say', sound } }); }

  get solo() { return this.players.filter((p) => p.online).length === 1; }

  get level() { return LEVELS.filter((x) => this.s.xp >= x).length; }
  addXp(n) {
    const before = this.level;
    this.s.xp += n;
    if (this.level > before) this.say(null, `⭐ Negozio al livello ${this.level}! Nuovi prodotti dal fornitore.`, 'level');
  }
  star(delta) { this.s.stars = Math.max(1, Math.min(5, Math.round((this.s.stars + delta) * 100) / 100)); }

  newMarket() {
    for (const sku of Object.keys(PRODUCTS)) this.market[sku] = 0.9 + this.random() * 0.22;
    const els = Object.keys(ELEMENTS);
    const known = Object.keys(PRODUCTS).filter((k) => PRODUCTS[k].level <= this.level);
    this.trend = this.random() < 0.5
      ? { kind: 'element', id: els[Math.floor(this.random() * els.length)] }
      : { kind: 'product', id: known[Math.floor(this.random() * known.length)] };
  }
  marketPrice(sku) { return Math.max(PRODUCTS[sku].cost + 1, Math.round(PRODUCTS[sku].market * this.market[sku])); }
  price(sku) { return this.s.prices[sku] ?? this.marketPrice(sku); }
  trending(item) {
    const t = this.trend;
    if (t.kind === 'product') return item.kind === 'p' && item.id === t.id;
    return item.kind === 'c' && parseCard(item.id)?.monster.el === t.id;
  }

  // ---- azioni ----
  action(seat, a) {
    const f = this[`do_${a?.type}`];
    if (typeof f === 'function' && this.players[seat]) f.call(this, seat, a);
  }
  pay(cost, seat) {
    if (this.s.money < cost) { this.say(seat, 'Non hai abbastanza soldi.', 'no'); return false; }
    this.s.money -= cost;
    if (this.tally) this.tally.spent += cost;
    return true;
  }
  addStorage(sku, n) { this.s.storage[sku] = (this.s.storage[sku] ?? 0) + n; if (!this.s.storage[sku]) delete this.s.storage[sku]; }
  addCard(key, n = 1) { this.s.cards[key] = (this.s.cards[key] ?? 0) + n; if (this.s.cards[key] <= 0) this.s.cards[key] = 0; }

  do_day(seat) {
    if (this.open || this.customers.length) return;
    if (this.report) { this.s.day++; this.report = null; this.newMarket(); }
    this.open = true;
    this.time = DAY_SECONDS;
    this.spawn = 2;
    this.tally = { earned: 0, spent: 0, served: 0, lost: 0 };
    this.say(null, `☀️ Giorno ${this.s.day}: il negozio è aperto!`, 'door');
  }
  do_order(seat, { sku }) {
    const p = Object.hasOwn(PRODUCTS, sku) && PRODUCTS[sku];
    if (!p || p.level > this.level) return;
    if (this.s.orders.length >= 8) return this.say(seat, 'Il camion è pieno: aspetta le consegne.', 'no');
    if (!this.pay(p.cost * p.order, seat)) return;
    this.s.orders.push({ id: this.nextId++, sku, n: p.order, t: 12 });
    this.sound(seat, 'truck');
  }
  do_unpack(seat, { id }) {
    const i = this.s.orders.findIndex((o) => o.id === id && o.t <= 0);
    if (i < 0) return;
    const [o] = this.s.orders.splice(i, 1);
    this.addStorage(o.sku, o.n);
    this.sound(seat, 'tap');
  }
  do_shelve(seat, { slot, sku }) {
    if (!isSlot(this.s.shelves, slot) || !Object.hasOwn(PRODUCTS, sku) || !this.s.storage[sku]) return;
    const cur = this.s.shelves[slot];
    if (cur && cur.sku !== sku && cur.n > 0) return;
    const have = cur?.sku === sku ? cur.n : 0;
    const n = Math.min(SLOT_SIZE - have, this.s.storage[sku]);
    if (n <= 0) return;
    this.addStorage(sku, -n);
    this.s.shelves[slot] = { sku, n: have + n };
    this.sound(seat, 'tap');
  }
  do_clear(seat, { slot }) {
    if (!isSlot(this.s.shelves, slot)) return;
    const cur = this.s.shelves[slot];
    if (!cur) return;
    if (cur.n) this.addStorage(cur.sku, cur.n);
    this.s.shelves[slot] = null;
    this.sound(seat, 'tap');
  }
  do_price(seat, { sku, delta }) {
    if (!Object.hasOwn(PRODUCTS, sku)) return;
    this.s.prices[sku] = clampInt(this.price(sku) + clampInt(delta, -5, 5), 1, 199);
  }
  do_openBox(seat, { sku }) {
    if ((sku !== 'box_it' && sku !== 'box_ja') || !this.s.storage[sku]) return;
    this.addStorage(sku, -1);
    this.addStorage(sku.replace('box', 'pack'), 10);
    this.say(seat, 'Box aperto: 10 bustine in magazzino.', 'rip');
  }
  drawCard(lang, last) {
    const r = this.random();
    const rarity = !last ? (last === 0 && r < 0.3 ? 1 : 0) : r < 0.04 ? 3 : r < 0.3 ? 2 : 1;
    const pool = MONSTERS.filter((m) => m.rarity === rarity);
    const m = pool[Math.floor(this.random() * pool.length)];
    const foil = last && this.random() < 0.1 ? 1 : 0;
    return `${lang}:${m.id}:${foil}`;
  }
  do_openPack(seat, { sku }) {
    if ((sku !== 'pack_it' && sku !== 'pack_ja') || !this.s.storage[sku]) return;
    this.addStorage(sku, -1);
    const lang = PRODUCTS[sku].lang;
    const cards = [];
    for (let i = 0; i < PACK_SIZE; i++) {
      const key = this.drawCard(lang, i === PACK_SIZE - 1 ? true : i === PACK_SIZE - 2 ? 0 : false);
      const isNew = !Object.keys(this.s.cards).some((k) => k.startsWith(key.split(':').slice(0, 2).join(':') + ':'));
      this.addCard(key);
      cards.push({ key, isNew });
    }
    this.addXp(1);
    this.outbox.push({ to: seat, msg: { type: 'pack', lang, cards } });
  }
  do_show(seat, { slot, key }) {
    if (!isSlot(this.s.showcase, slot) || this.s.showcase[slot] || !(this.s.cards[key] > 0)) return;
    this.addCard(key, -1);
    this.s.showcase[slot] = { key, price: cardValue(key) };
    this.sound(seat, 'card');
  }
  do_unshow(seat, { slot }) {
    if (!isSlot(this.s.showcase, slot)) return;
    const cur = this.s.showcase[slot];
    if (!cur) return;
    this.addCard(cur.key);
    this.s.showcase[slot] = null;
  }
  do_cardPrice(seat, { slot, delta }) {
    if (!isSlot(this.s.showcase, slot)) return;
    const cur = this.s.showcase[slot];
    if (cur) cur.price = clampInt(cur.price + clampInt(delta, -10, 10), 1, 999);
  }
  do_doubles(seat) {
    let total = 0, count = 0;
    for (const [key, n] of Object.entries(this.s.cards)) {
      const c = parseCard(key);
      if (!c || n < 2 || c.foil || c.grade || c.monster.rarity > 1) continue;
      count += n - 1;
      total += (n - 1) * cardValue(key) * 0.4;
      this.s.cards[key] = 1;
    }
    total = Math.floor(total);
    if (!count) return this.say(seat, 'Non hai doppioni comuni da vendere.', 'no');
    this.s.money += total;
    if (this.tally) this.tally.earned += total;
    this.say(seat, `Venduti ${count} doppioni al grossista: € ${total}.`, 'cash');
  }
  do_grade(seat, { key }) {
    const c = parseCard(key);
    if (!c || c.grade || !(this.s.cards[key] > 0) || this.s.grading.length >= 3) return;
    if (!this.pay(8, seat)) return;
    this.addCard(key, -1);
    this.s.grading.push({ key, t: 30 });
  }
  do_upgrade(seat, { what }) {
    const u = Object.hasOwn(UPGRADES, what) && UPGRADES[what];
    if (!u || this.level < u.level || (what === 'cashier' && this.solo)) return;
    const n = this.upgradeCount(what);
    if (n >= u.max || !this.pay(u.cost(n), seat)) return;
    if (what === 'shelf') this.s.shelves.push(null);
    else if (what === 'showcase') this.s.showcase.push(null);
    else if (what === 'table') this.s.tables++;
    else this.s.cashier = 1;
    this.say(null, 'Negozio migliorato! 🎉', 'level');
  }
  upgradeCount(what) {
    return { shelf: this.s.shelves.length, showcase: this.s.showcase.length, table: this.s.tables, cashier: this.s.cashier }[what];
  }

  // ---- cassa ----
  do_till(seat, { on }) { if (this.solo) this.tillPaused = !on; }
  // Da soli il cassiere serve la fila; chi vende carte lo decide il giocatore.
  stepTill(dt) {
    const free = (c) => c.state === 'queue' && c.by === null && !c.offer;
    let c = this.till && this.customers.find((x) => x.id === this.till.id && free(x));
    if (!c) {
      c = this.customers.find(free);
      this.till = c ? { id: c.id, t: 0 } : null;
    }
    if (!c) return;
    this.till.t += dt;
    if (this.till.t < TILL.start + c.items.length * TILL.item + TILL.pay) return;
    this.till = null;
    this.complete(c);
  }
  find(id) { return this.customers.find((c) => c.id === id && c.state === 'queue'); }
  do_serve(seat, { id }) {
    const c = this.find(id);
    if (!c || (c.by !== null && c.by !== seat)) return;
    for (const x of this.customers) if (x.by === seat) x.by = null;
    c.by = seat;
  }
  do_release(seat) { for (const c of this.customers) if (c.by === seat) c.by = null; }
  do_checkout(seat, { id, amount }) {
    const c = this.find(id);
    if (!c || c.by !== seat || c.offer) return;
    const due = c.method === 'card' ? c.total : c.paid - c.total;
    if (Number(amount) !== due) {
      c.mistakes++;
      return this.say(seat, c.method === 'card' ? 'Importo sbagliato: controlla il totale.' : 'Resto sbagliato: ricontalo.', 'no');
    }
    this.complete(c);
  }
  complete(c) {
    this.s.money += c.total;
    this.s.sold += c.items.length;
    if (this.tally) { this.tally.earned += c.total; this.tally.served++; }
    this.star(c.mistakes ? 0.03 : 0.12);
    this.leave(c, ['Grazie!', 'Che bello!', 'Tornerò!', 'ありがとう!'][c.id % 4], '😊');
    this.sound(null, 'cash');
    this.addXp(2 + c.items.length);
  }
  do_offer(seat, { id, accept }) {
    const c = this.find(id);
    if (!c?.offer) return;
    if (accept) {
      if (!this.pay(c.offer.ask, seat)) return;
      this.addCard(c.offer.key);
      this.leave(c, 'Affare fatto!', '🤝');
      this.addXp(2);
    } else this.leave(c, 'Peccato!', '🙂');
  }

  // ---- clienti ----
  leave(c, say, face) {
    Object.assign(c, { state: 'leave', t: 2.5, say, face, by: null });
  }
  giveBack(c) {
    for (const it of c.items) {
      if (it.kind === 'p') this.addStorage(it.id, 1);
      else this.addCard(it.id);
    }
    c.items = [];
  }
  addCustomer() {
    const id = this.nextId++;
    const c = {
      id, name: NAMES[Math.floor(this.random() * NAMES.length)], look: Math.floor(this.random() * 24),
      state: 'browse', t: 3 + this.random() * 3, items: [], total: 0, by: null, mistakes: 0, say: '', face: '',
      patience: 60, seller: this.level >= 2 && this.random() < 0.1,
    };
    this.customers.push(c);
    this.sound(null, 'door');
  }
  choose(c) {
    if (c.seller) {
      const rarity = this.random() < 0.75 ? 2 : 1;
      const pool = MONSTERS.filter((m) => m.rarity === rarity);
      const m = pool[Math.floor(this.random() * pool.length)];
      const key = `${this.random() < 0.5 ? 'it' : 'ja'}:${m.id}:${this.random() < 0.15 ? 1 : 0}`;
      const ask = Math.max(1, Math.round(cardValue(key) * (0.5 + this.random() * 0.6)));
      Object.assign(c, { state: 'queue', offer: { key, ask } });
      return;
    }
    const wishes = 1 + Math.floor(this.random() * 3);
    let dear = false;
    for (let w = 0; w < wishes; w++) {
      const goods = [
        ...this.s.shelves.filter((x) => x && x.n > 0).map((x) => ({ kind: 'p', id: x.sku, price: this.price(x.sku), value: this.marketPrice(x.sku), slot: x })),
        ...this.s.showcase.map((x, i) => x && ({ kind: 'c', id: x.key, price: x.price, value: cardValue(x.key), slot: i })).filter(Boolean),
      ];
      if (!goods.length) break;
      const weights = goods.map((g) => (this.trending(g) ? 3 : 1) * (g.value > 30 ? 0.35 : 1));
      let r = this.random() * weights.reduce((a, b) => a + b, 0);
      const g = goods[weights.findIndex((x) => (r -= x) <= 0)] ?? goods[0];
      // Ognuno è disposto a pagare un po' più del mercato.
      const limit = g.value * (1 + this.random() * 0.4 + (this.trending(g) ? 0.3 : 0)) + 0.5;
      if (g.price > limit) { dear = true; continue; }
      if (g.kind === 'p') g.slot.n--;
      else this.s.showcase[g.slot] = null;
      c.items.push({ kind: g.kind, id: g.id, price: g.price });
    }
    if (!c.items.length) {
      this.star(-0.08);
      if (this.tally) this.tally.lost++;
      return this.leave(c, dear ? 'Troppo caro!' : 'Scaffali vuoti…', dear ? '😕' : '🙁');
    }
    c.total = c.items.reduce((n, it) => n + it.price, 0);
    c.method = this.random() < 0.4 ? 'card' : 'cash';
    if (c.method === 'cash') {
      const options = [...new Set([c.total, Math.ceil(c.total / 5) * 5, Math.ceil(c.total / 10) * 10, Math.ceil(c.total / 20) * 20, Math.ceil(c.total / 50) * 50])];
      c.paid = options[Math.floor(this.random() * options.length)];
    }
    c.state = 'queue';
  }

  step(dt) {
    for (const o of this.s.orders) if (o.t > 0) { o.t = Math.max(0, o.t - dt); if (o.t === 0) this.say(null, '🚚 È arrivata la merce!', 'truck'); }
    for (const g of [...this.s.grading]) {
      g.t -= dt;
      if (g.t > 0) continue;
      const r = this.random();
      const grade = r < 0.25 ? 7 : r < 0.62 ? 8 : r < 0.9 ? 9 : 10;
      this.s.grading.splice(this.s.grading.indexOf(g), 1);
      this.addCard(`${g.key}:g${grade}`);
      this.say(null, `🔍 Perizia: ${parseCard(g.key).monster.name.it} ha preso ${grade}!`, grade >= 9 ? 'rare' : 'card');
    }
    for (const c of [...this.customers]) {
      if (c.state === 'browse') { c.t -= dt; if (c.t <= 0) this.choose(c); }
      else if (c.state === 'leave') { c.t -= dt; if (c.t <= 0) this.customers.splice(this.customers.indexOf(c), 1); }
      else if (c.by === null && c.id !== this.till?.id) {
        c.patience -= dt;
        if (c.patience <= 0) {
          this.giveBack(c);
          this.star(-0.2);
          if (this.tally) this.tally.lost++;
          this.leave(c, 'Ho aspettato troppo!', '😠');
        }
      }
    }
    const solo = this.solo;
    if (solo && !this.tillPaused) this.stepTill(dt);
    else this.till = null;
    // In due: il cassiere assunto serve chi aspetta da un po'.
    const waiting = this.customers.find((c) => c.state === 'queue' && c.by === null && !c.offer && c.patience < 50);
    if (!solo && this.s.cashier && waiting) {
      this.auto += dt;
      if (this.auto >= 4) { this.auto = 0; this.complete(waiting); }
    } else this.auto = 0;
    if (!this.open) return;
    this.time = Math.max(0, this.time - dt);
    this.spawn -= dt;
    if (this.time > 0 && this.spawn <= 0 && this.customers.length < 6) {
      this.addCustomer();
      this.spawn = Math.max(4, 14 - this.s.stars * 1.4 - this.level * 0.5) * (0.7 + this.random() * 0.6);
    }
    if (this.s.tables) {
      this.tableClock += dt;
      if (this.tableClock >= 25) {
        this.tableClock = 0;
        const got = this.s.tables * 3;
        this.s.money += got;
        this.tally.earned += got;
        this.say(null, `🎲 I tavoli da gioco rendono € ${got}.`, 'cash');
      }
    }
    if (this.time === 0 && !this.customers.length) this.closeDay();
  }
  closeDay() {
    this.open = false;
    const rent = Math.min(this.s.money, (this.level - 1) * 5);
    this.s.money -= rent;
    // Se si resta senza soldi e senza merce, il nonno dà una mano.
    const stock = Object.values(this.s.storage).reduce((a, b) => a + b, 0) + this.s.shelves.reduce((a, x) => a + (x?.n ?? 0), 0) + this.s.orders.length;
    const gift = this.s.money < 15 && !stock ? 40 : 0;
    this.s.money += gift;
    this.report = { ...this.tally, day: this.s.day, rent, gift };
    this.say(null, '🌙 Giornata finita!', 'level');
  }

  // Quello che si salva: la merce in mano ai clienti torna al negozio.
  save() {
    const s = structuredClone(this.s);
    for (const c of this.customers) {
      if (c.state === 'leave') continue;
      for (const it of c.items) {
        if (it.kind === 'p') s.storage[it.id] = (s.storage[it.id] ?? 0) + 1;
        else s.cards[it.id] = (s.cards[it.id] ?? 0) + 1;
      }
    }
    if (this.report) s.day++;
    return s;
  }

  tillView() {
    if (!this.solo) return null;
    const c = this.till && this.customers.find((x) => x.id === this.till.id);
    const done = c ? Math.max(0, Math.min(c.items.length, Math.floor((this.till.t - TILL.start) / TILL.item))) : 0;
    return { paused: this.tillPaused, id: c?.id ?? null, done };
  }

  view(seat) {
    const s = this.s;
    const market = {}, prices = {};
    for (const sku of Object.keys(PRODUCTS)) { market[sku] = this.marketPrice(sku); prices[sku] = this.price(sku); }
    return {
      seat, day: s.day, money: s.money, level: this.level, xp: s.xp, stars: Math.round(s.stars * 2) / 2,
      open: this.open, time: Math.ceil(this.time), report: this.report, trend: this.trend, market, prices,
      storage: s.storage, shelves: s.shelves, showcase: s.showcase, cards: s.cards, tables: s.tables, cashier: s.cashier,
      grading: s.grading.map((g) => ({ key: g.key, t: Math.ceil(g.t / 5) * 5 })),
      orders: s.orders.map((o) => ({ id: o.id, sku: o.sku, n: o.n, t: Math.ceil(o.t / 3) * 3 })),
      customers: this.customers.map((c) => ({
        id: c.id, name: c.name, look: c.look, state: c.state, say: c.say, face: c.face, by: c.by,
        items: c.state === 'queue' ? c.items : [], total: c.total, method: c.method, paid: c.paid, offer: c.offer,
        hurry: c.state === 'queue' ? Math.ceil(c.patience / 15) : 4,
      })),
      players: this.players,
      till: this.tillView(),
    };
  }
}
