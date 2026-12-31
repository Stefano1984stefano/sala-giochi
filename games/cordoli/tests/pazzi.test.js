import { describe, it, expect } from 'vitest';
import { Game, DT } from '../src/game.js';
import { CARS, makeCar, stepCar } from '../src/physics.js';
import { boxSpots, draw, spin, stepPazzi, use, ITEMS } from '../src/pazzi.js';
import { gridSlot, setTrack, at, N } from '../src/track.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ name: `G${i}`, color: i }));
const start = (n = 2) => {
  const g = new Game(people(n));
  g.action(0, { type: 'bots', n: 0 });
  g.action(0, { type: 'mad' });
  g.action(0, { type: 'go' });
  g.phase = 'gara';
  return g;
};
const put = (c, i) => { const p = at(i); Object.assign(c, { x: p.x, y: p.y, a: p.a, i: ((i % N) + N) % N, z: p.z, vx: 0, vy: 0 }); };

describe('Kart Pazzi', () => {
  it('si corre coi kart, senza turbo di giro né box, e un altro modo la spegne', () => {
    const g = start();
    expect(g.cars.every((c) => CARS[c.kind].id === 'kart' && c.mad && !c.charge && !c.pits)).toBe(true);
    g.phase = 'scelta';
    g.action(0, { type: 'class', kind: 0 });
    expect(CARS[g.kind].id).toBe('kart');
    g.action(0, { type: 'elim' });
    expect(g.mad).toBe(false);
  });
  it('la cassa dà un oggetto e sparisce per un po\'', () => {
    const g = start(), c = g.cars[0];
    Object.assign(c, boxSpots()[1]);
    stepPazzi(g, DT);
    expect(Object.keys(ITEMS)).toContain(c.item);
    expect(g.view().pazzi.taken & 2).toBe(2);
  });
  it('il razzo raggiunge chi sta davanti; lo scudo lo para', () => {
    for (const shield of [0, 5]) {
      const g = start(), [a, b] = g.cars;
      put(a, 10); put(b, 30);
      Object.assign(a, { item: 'razzo' }); b.shield = shield;
      use(g, 0);
      for (let k = 0; k < 120; k++) stepPazzi(g, DT);
      expect(b.crash > 0).toBe(!shield);
      expect(g.pazzi.shots).toHaveLength(0);
    }
  });
  it('l\'olio fa girare chi ci passa sopra', () => {
    const g = start(), [a, b] = g.cars;
    put(a, 40); put(b, 10);
    a.item = 'olio'; use(g, 0);
    expect(g.pazzi.oils).toHaveLength(1);
    Object.assign(b, { x: g.pazzi.oils[0].x, y: g.pazzi.oils[0].y });
    stepPazzi(g, DT);
    expect(b.crash).toBeGreaterThan(0);
    expect(g.pazzi.oils).toHaveLength(0);
  });
  it('il tasto lancia una volta sola', () => {
    const g = start(), c = g.cars[0];
    c.item = 'scudo';
    g.action(0, { type: 'in', s: 0, g: 0, b: 0, u: 1 });
    stepPazzi(g, DT);
    expect([c.item, c.shield > 7]).toEqual(['', true]);
    c.item = 'peperoncino';
    stepPazzi(g, DT);
    expect(c.item).toBe('peperoncino');
  });
  it('chi è ultimo trova più razzi di chi è primo', () => {
    const count = (rank) => { let n = 0; for (let k = 0; k < 100; k++) n += draw(rank, 5, () => k / 100) === 'razzo'; return n; };
    expect(count(4)).toBeGreaterThan(count(0));
    expect(spin({ shield: 1 })).toBe(false);
  });
  it('turbo in derapata: parte quando si raddrizza dopo una curva lunga', () => {
    setTrack('autodromo');
    const c = makeCar(8, gridSlot(0));
    Object.assign(c, { mad: true, vx: 400 * Math.cos(c.a), vy: 400 * Math.sin(c.a) });
    for (let k = 0; k < 110; k++) stepCar(c, { s: 1, g: 1, b: 0 }, DT);
    expect(c.drift).toBeGreaterThan(0.8);
    expect(c.turbo).toBe(0);
    for (let k = 0; k < 20; k++) stepCar(c, { s: 0, g: 1, b: 0 }, DT);
    expect(c.turbo).toBeGreaterThan(0.3);
  });
});
