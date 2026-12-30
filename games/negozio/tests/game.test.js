import { describe, it, expect } from 'vitest';
import { Game, newShop, parseCard, cardValue, DAY_SECONDS, PACK_SIZE, SLOT_SIZE } from '../src/game.js';
import { MONSTERS, PRODUCTS, RARITY } from '../src/data.js';
import { card, product, monster, person } from '../src/art.js';

function seeded(seed = 1) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}
const two = [{ name: 'Papà', color: 0 }, { name: 'Figlio', color: 1 }];
const make = (opts = {}, players = [two[0]]) => new Game(players, seeded(7), opts);
function until(g, cond, seconds = 200) {
  for (let t = 0; t < seconds * 2 && !cond(); t++) g.step(0.5);
  expect(cond()).toBeTruthy();
}
function withCustomer(g) {
  g.action(0, { type: 'day' });
  until(g, () => g.customers.some((c) => c.state === 'queue' && !c.offer));
  return g.customers.find((c) => c.state === 'queue' && !c.offer);
}
const due = (c) => (c.method === 'card' ? c.total : c.paid - c.total);

describe('carte', () => {
  it('24 mostri inventati, con nomi e scritte in italiano e in giapponese', () => {
    expect(MONSTERS).toHaveLength(24);
    for (const m of MONSTERS) {
      for (const t of [m.name, m.move, m.desc]) { expect(t.it).toBeTruthy(); expect(t.ja).toMatch(/[぀-ヿ一-鿿]/); }
      expect(card(`it:${m.id}:0`)).toContain(m.name.it);
      expect(card(`ja:${m.id}:1`)).toContain(m.name.ja);
    }
    expect(new Set(MONSTERS.map((m) => m.name.it)).size).toBe(24);
  });
  it('la carta giapponese non ha le scritte italiane e viceversa', () => {
    const ja = card('ja:18:0'), it = card('it:18:0');
    expect(ja).toContain('レア'); expect(ja).not.toContain('Rara'); expect(ja).not.toContain('Fiammata');
    expect(it).toContain('Fiammata'); expect(it).not.toContain('かえんほう');
  });
  it('il valore cresce con rarità, foil, lingua e perizia', () => {
    expect(cardValue('it:22:0')).toBeGreaterThan(cardValue('it:18:0'));
    expect(cardValue('it:18:1')).toBeGreaterThan(cardValue('it:18:0'));
    expect(cardValue('ja:18:0')).toBeGreaterThan(cardValue('it:18:0'));
    expect(cardValue('it:18:0:g10')).toBeGreaterThan(cardValue('it:18:0:g9'));
    expect(parseCard('xx:1:0')).toBeNull();
    expect(RARITY).toHaveLength(4);
  });
  it('ogni prodotto, mostro e cliente ha il suo disegno', () => {
    for (const sku of Object.keys(PRODUCTS)) expect(product(sku)).toContain('<svg');
    for (let i = 0; i < 24; i++) { expect(monster(i)).toContain('<svg'); expect(person(i)).toContain('<svg'); }
  });
});

describe('bustine', () => {
  it('una bustina dà 5 carte nella sua lingua, l’ultima è speciale', () => {
    const g = make();
    for (let i = 0; i < 4; i++) g.action(0, { type: 'openPack', sku: 'pack_it' });
    const packs = g.outbox.filter((o) => o.msg.type === 'pack');
    expect(packs).toHaveLength(4);
    expect(g.s.storage.pack_it).toBeUndefined();
    for (const { to, msg } of packs) {
      expect(to).toBe(0);
      expect(msg.cards).toHaveLength(PACK_SIZE);
      for (const c of msg.cards) expect(c.key.startsWith('it:')).toBe(true);
      expect(parseCard(msg.cards[4].key).monster.rarity).toBeGreaterThanOrEqual(1);
      expect(parseCard(msg.cards[0].key).monster.rarity).toBe(0);
    }
  });
  it('senza bustine non succede niente', () => {
    const g = make({ saved: { ...newShop(), storage: {} } });
    g.action(0, { type: 'openPack', sku: 'pack_it' });
    expect(g.outbox).toHaveLength(0);
  });
});

describe('scaffali, fornitori, prezzi', () => {
  it('l’ordine si paga, arriva dopo un po’ e si scarica', () => {
    const g = make();
    const money = g.s.money;
    g.action(0, { type: 'order', sku: 'pack_it' });
    expect(g.s.money).toBe(money - 15);
    const { id } = g.s.orders[0];
    g.action(0, { type: 'unpack', id });
    expect(g.s.orders).toHaveLength(1);
    until(g, () => g.s.orders[0].t === 0);
    g.action(0, { type: 'unpack', id });
    expect(g.s.storage.pack_it).toBe(9);
    expect(g.s.orders).toHaveLength(0);
  });
  it('non si ordina senza soldi o sopra il proprio livello', () => {
    const g = make({ saved: { ...newShop(), money: 2 } });
    g.action(0, { type: 'order', sku: 'pack_it' });
    g.action(0, { type: 'order', sku: 'statue' });
    expect(g.s.orders).toHaveLength(0);
    expect(g.s.money).toBe(2);
  });
  it('si riempie lo scaffale fino al massimo e si può togliere', () => {
    const g = make({ saved: { ...newShop(), storage: { pack_it: 30 } } });
    g.action(0, { type: 'shelve', slot: 2, sku: 'pack_it' });
    expect(g.s.shelves[2]).toEqual({ sku: 'pack_it', n: SLOT_SIZE });
    g.action(0, { type: 'clear', slot: 2 });
    expect(g.s.shelves[2]).toBeNull();
    expect(g.s.storage.pack_it).toBe(30);
  });
  it('i comandi strani vengono ignorati', () => {
    const g = make();
    const before = JSON.stringify(g.s);
    for (const a of [{ type: 'shelve', slot: 2, sku: 'constructor' }, { type: 'shelve', slot: 0.5, sku: 'pack_it' }, { type: 'unshow', slot: 'length' },
      { type: 'order', sku: '__proto__' }, { type: 'show', slot: 1, key: 'constructor' }, { type: 'clear', slot: 'push' }, { type: 'boh' }]) g.action(0, a);
    g.action(3, { type: 'order', sku: 'pack_it' });
    expect(JSON.stringify(g.s)).toBe(before);
  });
  it('i clienti dicono «Troppo caro!» se il prezzo è esagerato', () => {
    const g = make({ saved: { ...newShop(), showcase: [null, null, null], prices: { pack_it: 199, pack_ja: 199 } } });
    g.action(0, { type: 'day' });
    until(g, () => g.customers.some((c) => c.say === 'Troppo caro!'));
  });
});

describe('cassa', () => {
  it('il conto sbagliato non passa, quello giusto incassa', () => {
    const g = make();
    const c = withCustomer(g);
    const money = g.s.money;
    g.action(0, { type: 'checkout', id: c.id, amount: due(c) });
    expect(g.s.money).toBe(money); // prima va preso in cassa
    g.action(0, { type: 'serve', id: c.id });
    g.action(0, { type: 'checkout', id: c.id, amount: due(c) + 1 });
    expect(g.s.money).toBe(money);
    g.action(0, { type: 'checkout', id: c.id, amount: due(c) });
    expect(g.s.money).toBe(money + c.total);
    expect(c.state).toBe('leave');
  });
  it('se nessuno serve il cliente, la merce torna in magazzino', () => {
    const g = make({}, two);
    const c = withCustomer(g);
    const sku = c.items.find((it) => it.kind === 'p')?.id;
    const n = c.items.filter((it) => it.id === sku).length;
    const before = g.s.storage[sku] ?? 0;
    c.patience = 0.1;
    g.step(0.5);
    expect(c.say).toBe('Ho aspettato troppo!');
    if (sku) expect(g.s.storage[sku]).toBe(before + n);
  });
});

describe('cassiere di chi gioca da solo', () => {
  it('serve da solo la fila fin dal primo giorno, anche con un negozio salvato senza cassiere', () => {
    const g = make({ saved: JSON.parse(JSON.stringify(newShop())) });
    expect(g.s.cashier).toBe(0);
    const money = g.s.money;
    g.action(0, { type: 'day' });
    until(g, () => !g.open, DAY_SECONDS + 200);
    expect(g.report.served).toBeGreaterThan(3);
    expect(g.s.money).toBeGreaterThan(money);
  });
  it('il giocatore può prendere il cliente o fermare il cassiere', () => {
    const g = make();
    const c = withCustomer(g);
    g.action(0, { type: 'serve', id: c.id });
    for (let i = 0; i < 30; i++) g.step(0.5);
    expect(c.state).toBe('queue');
    g.action(0, { type: 'checkout', id: c.id, amount: due(c) });
    expect(c.state).toBe('leave');
    g.action(0, { type: 'till', on: false });
    until(g, () => g.customers.some((x) => x.state === 'queue' && !x.offer));
    const served = g.tally.served;
    for (let i = 0; i < 20; i++) g.step(0.5);
    expect(g.tally.served).toBe(served);
    g.action(0, { type: 'till', on: true });
    until(g, () => g.tally.served > served);
  });
  it('chi vuole vendere una carta aspetta il giocatore', () => {
    const g = make({ saved: { ...newShop(), xp: 100 } });
    g.action(0, { type: 'day' });
    until(g, () => g.customers.some((c) => c.offer), DAY_SECONDS);
    const c = g.customers.find((x) => x.offer);
    for (let i = 0; i < 40; i++) g.step(0.5);
    expect(c.state).toBe('queue');
  });
  it('in due non c’è; torna se il secondo esce', () => {
    const g = make({}, two);
    const c = withCustomer(g);
    for (let i = 0; i < 20; i++) g.step(0.5);
    expect(c.state).toBe('queue');
    expect(g.view(0).till).toBeNull();
    g.setOnline(1, false);
    until(g, () => c.state === 'leave', 30);
  });
  it('da soli il cassiere non si compra', () => {
    const g = make({ saved: { ...newShop(), xp: 500, money: 500 } });
    g.action(0, { type: 'upgrade', what: 'cashier' });
    expect(g.s.cashier).toBe(0);
    expect(g.s.money).toBe(500);
  });
});

describe('giornate e salvataggio', () => {
  it('la giornata finisce con il riepilogo e si passa a quella dopo', () => {
    const g = make();
    g.action(0, { type: 'day' });
    until(g, () => !g.open, DAY_SECONDS + 200);
    expect(g.report.day).toBe(1);
    g.action(0, { type: 'day' });
    expect(g.s.day).toBe(2);
    expect(g.open).toBe(true);
  });
  it('il salvataggio riprende il negozio senza perdere merce', () => {
    const g = make();
    const c = withCustomer(g);
    const goods = (s) => Object.values(s.storage).reduce((a, b) => a + b, 0) + s.shelves.reduce((a, x) => a + (x?.n ?? 0), 0);
    const saved = g.save();
    expect(goods(saved)).toBeGreaterThanOrEqual(goods(g.s) + c.items.filter((i) => i.kind === 'p').length);
    const back = make({ saved: JSON.parse(JSON.stringify(saved)) });
    expect(back.s.money).toBe(g.s.money);
    expect(back.open).toBe(false);
  });
});

describe('in due', () => {
  it('negozio e soldi sono in comune, un cliente lo serve uno solo', () => {
    const g = make({}, two);
    const c = withCustomer(g);
    g.action(0, { type: 'serve', id: c.id });
    g.action(1, { type: 'serve', id: c.id });
    expect(c.by).toBe(0);
    const money = g.s.money;
    g.action(1, { type: 'checkout', id: c.id, amount: due(c) });
    expect(g.s.money).toBe(money);
    g.setOnline(0, false);
    expect(c.by).toBeNull();
    g.action(1, { type: 'serve', id: c.id });
    g.action(1, { type: 'checkout', id: c.id, amount: due(c) });
    expect(g.s.money).toBe(money + c.total);
    expect(g.view(0).money).toBe(g.view(1).money);
  });
  it('il secondo può entrare a negozio aperto', () => {
    const g = make();
    g.action(0, { type: 'day' });
    g.addPlayer(1, two[1]);
    expect(g.view(1).players[1].name).toBe('Figlio');
    g.action(1, { type: 'order', sku: 'pack_it' });
    expect(g.s.orders).toHaveLength(1);
  });
});
