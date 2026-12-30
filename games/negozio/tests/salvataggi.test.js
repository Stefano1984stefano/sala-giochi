import { describe as group, it, expect } from 'vitest';
import { AUTO, BEFORE, SLOTS, read, write, restore, describe, when } from '../src/saves.js';
import { Game, newShop } from '../src/game.js';
import { Host } from '../src/comune/room.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const shop = (day, money) => ({ ...newShop(), day, money });

group('salva e carica', () => {
  it('ci sono 5 slot, ognuno con data e ora', () => {
    const store = memory();
    expect(SLOTS).toHaveLength(5);
    write(SLOTS[1], shop(4, 250), store, new Date(2026, 11, 27, 23, 47).getTime());
    const e = read(SLOTS[1], store);
    expect(describe(e)).toBe('Giorno 4 · € 250 · livello 1');
    expect(when(e)).toContain('27/12/2026');
    expect(when(e)).toContain('23:47');
    expect(read(SLOTS[0], store)).toBeNull();
  });
  it('legge il salvataggio automatico delle versioni precedenti', () => {
    const store = memory();
    store.setItem(AUTO, JSON.stringify(shop(3, 150)));
    expect(read(AUTO, store).state.day).toBe(3);
    expect(when(read(AUTO, store))).toBe('data non registrata');
  });
  it('caricando, la partita di prima non si perde', () => {
    const store = memory();
    write(SLOTS[0], shop(2, 80), store);
    write(AUTO, shop(9, 900), store);
    expect(restore(SLOTS[0], undefined, store)).toBe(true);
    expect(read(AUTO, store).state.money).toBe(80);
    expect(read(BEFORE, store).state.money).toBe(900);
    expect(restore(BEFORE, undefined, store)).toBe(true);
    expect(read(AUTO, store).state.money).toBe(900);
  });
  it('un salvataggio rovinato o una memoria bloccata non rompono niente', () => {
    const store = memory();
    store.setItem(SLOTS[0], '{"at":1,"state":{"v":1}}');
    store.setItem(SLOTS[1], 'boh');
    expect(read(SLOTS[0], store)).toBeNull();
    expect(read(SLOTS[1], store)).toBeNull();
    expect(restore(SLOTS[1], undefined, store)).toBe(false);
    expect(write(SLOTS[2], newShop(), { setItem() { throw new Error('piena'); } })).toBe(false);
  });
  it('in due, chi ha la stanza ricarica e i giocatori restano gli stessi', () => {
    let saved = null;
    const host = new Host({ id: 'h', name: 'Papà', createGame: (p) => new Game(p, Math.random, { saved }) });
    host.players.push({ id: 'f', name: 'Figlio', color: 1, online: true });
    host.start();
    saved = shop(7, 500);
    host.restart();
    expect(host.game.s.day).toBe(7);
    expect(host.game.view(1).money).toBe(500);
    expect(host.game.players.map((p) => p.name)).toEqual(['Papà', 'Figlio']);
    expect(host.game.view(1).till).toBeNull();
  });
});
