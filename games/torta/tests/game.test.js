import { describe, it, expect } from 'vitest';
import { Game, waveList, bossList, KINDS, WAVES, SLICES, CENTER, STUCK, CHOICE } from '../src/game.js';
import { Host } from '../src/comune/room.js';

const make = (n = 1) => new Game(Array.from({ length: n }, (_, i) => ({ name: `P${i}` })));
const run = (g, seconds) => { for (let t = 0; t < seconds * 20 && !g.over; t++) g.step(0.05); };

describe('ondate', () => {
  it('crescono con il numero di ondata e di giocatori, con i due boss', () => {
    expect(waveList(3, 4).length).toBeGreaterThan(waveList(3, 1).length);
    expect(waveList(9, 1).length).toBeGreaterThan(waveList(1, 1).length);
    expect(waveList(4, 2)).toContain(4);
    expect(waveList(WAVES, 2)).toContain(5);
  });
});

describe('difficoltà che cresce', () => {
  it('ogni ondata ha più golosi della precedente, anche oltre la decima', () => {
    const sizes = Array.from({ length: 20 }, (_, i) => waveList(i + 1, 1, () => 0.5).length - bossList(i + 1).length);
    sizes.slice(1).forEach((n, i) => expect(n).toBeGreaterThan(sizes[i]));
    expect(bossList(16).length).toBeGreaterThan(bossList(10).length);
  });
  it('più avanti sono più robusti e più veloci, ed entrano da più lati insieme', () => {
    const at = (wave) => {
      const g = make();
      g.pause = 0; g.wave = wave; g.queue = [2, 2, 2, 2, 2, 2];
      g.step(0.02);
      const first = g.enemies[0];
      const before = Math.hypot(CENTER - first.x, CENTER - first.y);
      g.step(0.5);
      const side = (e) => (e.y < 0 ? 0 : e.x > 800 ? 1 : e.y > 800 ? 2 : e.x < 0 ? 3 : -1);
      const g2 = make(); g2.pause = 0; g2.wave = wave; g2.queue = [0, 0, 0, 0, 0, 0]; g2.step(0.001);
      return { group: g2.enemies.length, sides: new Set(g2.enemies.map(side)).size, hp: first.max, moved: before - Math.hypot(CENTER - first.x, CENTER - first.y) };
    };
    const early = at(1), late = at(10);
    expect(late.group).toBeGreaterThan(early.group);
    expect(late.sides).toBeGreaterThanOrEqual(3);
    expect(late.hp).toBeGreaterThan(early.hp);
    expect(late.moved).toBeGreaterThan(early.moved * 1.2);
  });
  it('l’Infinita non finisce con la decima ondata', () => {
    const g = new Game([{ name: 'a' }], Math.random, 'infinita');
    g.wave = WAVES; g.pause = 0; g.queue = [];
    g.step(0.02);
    expect(g.over).toBe(false);
    expect(g.offer.length).toBeGreaterThan(0);
  });
  it('i premi hanno un massimo', () => {
    const g = make();
    g.up = { veloci: 4, urlo: 3, scarpe: 3, braccio: 3, fette: 0 };
    g.makeOffer();
    expect(g.offer).toHaveLength(0);
  });
});

describe('partita', () => {
  it('senza difendere, i golosi mangiano la torta', () => {
    const g = make();
    g.setOnline(0, false);
    run(g, 200);
    expect(g.over).toBe(true);
    expect(g.won).toBe(false);
    expect(g.slices).toBe(0);
  });
  it('la ciabatta parte da sola e colpisce', () => {
    const g = make();
    g.pause = 999;
    g.enemies.push({ id: 99, kind: 0, x: CENTER + 20, y: CENTER - 250, hp: 1, max: 1, stun: 0, slow: 0 });
    run(g, 2);
    expect(g.heroes[0].hits).toBe(1);
    expect(g.slices).toBe(SLICES);
  });
  it("l'urlo spinge via e poi deve ricaricarsi", () => {
    const g = make();
    const h = g.heroes[0];
    g.enemies.push({ id: 9, kind: 3, x: h.x - 60, y: h.y, hp: KINDS[3].hp, max: KINDS[3].hp, stun: 0, slow: 0 });
    g.action(0, { type: 'shout' });
    const x = g.enemies[0].x;
    expect(x).toBeLessThan(h.x - 150);
    g.action(0, { type: 'shout' });
    expect(g.enemies[0].x).toBe(x);
  });
  it('limita la velocità e resta nel campo', () => {
    const g = make();
    g.action(0, { type: 'move', x: 50, y: 50 });
    expect(Math.hypot(g.heroes[0].mx, g.heroes[0].my)).toBeCloseTo(1);
    run(g, 6);
    expect(g.heroes[0].x).toBeLessThanOrEqual(776);
  });
  it('si vince dopo l’ultima ondata', () => {
    const g = make();
    g.wave = WAVES; g.pause = 0; g.queue = [];
    g.step(0.05);
    expect(g.won).toBe(true);
  });
  it('la difficoltà cambia fette e quantità di golosi', () => {
    const count = (level) => { const g = new Game([{ name: 'a' }], () => 0.5, level); g.pause = 0.01; g.step(0.02); return [g.maxSlices, g.queue.length + g.enemies.length]; };
    const [easy, normal, crazy] = ['facile', 'normale', 'pazza'].map(count);
    expect(easy[0]).toBeGreaterThan(crazy[0]);
    expect(easy[1]).toBeLessThan(normal[1]);
    expect(crazy[1]).toBeGreaterThan(normal[1]);
  });
  it('si sceglie l’eroe prima di iniziare, e ognuno attacca a modo suo', () => {
    const g = make(2);
    g.action(0, { type: 'hero', kind: 'nonna' });
    expect(g.pause).toBe(CHOICE);
    g.action(1, { type: 'hero', kind: 'cuoco' });
    expect(g.pause).toBe(1.5);
    g.pause = 999;
    const h = g.heroes[0];
    g.enemies.push({ id: 1, kind: 0, x: h.x, y: h.y - 70, hp: 1, max: 1, stun: 0, slow: 0 });
    g.step(0.02);
    expect(g.shots).toHaveLength(0);
    expect(h.hits).toBe(1);
  });
  it('tra le ondate vince il premio più votato', () => {
    const g = make(2);
    g.wave = 1; g.pause = 0; g.queue = [];
    g.step(0.02);
    expect(g.offer).toHaveLength(3);
    const prize = g.offer[1];
    g.action(0, { type: 'vote', upgrade: prize });
    g.action(1, { type: 'vote', upgrade: prize });
    g.step(2);
    expect(g.wave).toBe(2);
    expect(g.up[prize]).toBe(1);
    expect(g.offer).toHaveLength(0);
  });
  it('un compagno libera chi è impastellato; da solo ci si libera dopo un po’', () => {
    const g = make(2);
    g.pause = 999;
    const [a, b] = g.heroes;
    a.stuck = STUCK; b.x = a.x + 30; b.y = a.y;
    run(g, 1.3);
    expect(a.stuck).toBe(0);
    a.stuck = STUCK; a.safe = 0; b.x = a.x + 300;
    run(g, STUCK - 1);
    expect(a.stuck).toBeGreaterThan(0);
    run(g, 1.5);
    expect(a.stuck).toBe(0);
  });
  it('si può giocare anche da soli', () => {
    const host = new Host({ id: 'h', name: 'H', minPlayers: 1, createGame: (p) => new Game(p) });
    host.start();
    host.tick(0.1);
    host.publish();
    expect(host.game).not.toBeNull();
  });
});
