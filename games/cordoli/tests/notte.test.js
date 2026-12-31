import { describe, it, expect } from 'vitest';
import { Game, POINTS } from '../src/game.js';
import { drive, stepCar, limp } from '../src/physics.js';
import { N, STEP, PIT } from '../src/track.js';
import { saveRace, loadProfile } from '../src/profilo.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ name: 'p' + i, color: i }));
const run = (g, secs, each) => {
  for (let t = 0; t < secs && g.phase !== 'fine'; t += 1 / 30) {
    g.cars.forEach((c, i) => { if (g.players[i]) c.input = drive(c, g.cars, 1, 1 / 30); });
    g.step(1 / 30);
    if (each?.(t)) return true;
  }
  return false;
};
const go = (n, set = {}) => { const g = new Game(people(n)); Object.assign(g, set); g.action(0, { type: 'go' }); return g; };

describe('safety car', () => {
  it('dopo un botto grosso il gruppo si ricompatta, poi si riparte', () => {
    const g = go(1, { safety: true, laps: 5, drs: false }); // col DRS il gruppo è già compatto
    run(g, 22);
    const spread = () => { const p = g.cars.map((c) => c.prog); return (Math.max(...p) - Math.min(...p)) * STEP; };
    const slow = g.cars[0]; // resta indietro
    for (let k = 0; k < 240; k++) { slow.vx = slow.vy = 0; g.tick(); }
    const before = spread();
    slow.bang = 500; g.tick();
    expect(g.view().pace).not.toBe(null);
    expect(g.outbox.some((o) => o.msg.type === 'safety' && o.msg.on)).toBe(true);
    let fastest = 0;
    expect(run(g, 20, (t) => { if (t > 4 && g.pace) fastest = Math.max(fastest, Math.hypot(g.cars[g.ranking()[0]].vx, g.cars[g.ranking()[0]].vy)); return !g.pace; })).toBe(true);
    expect(fastest).toBeLessThan(300);
    expect(spread()).toBeLessThan(before * 0.6);
    expect(g.cars.every((c) => c.cap === 0)).toBe(true);
    slow.bang = 500; g.tick();
    expect(g.pace).toBe(null); // non subito un'altra
  });
  it('non esce se è spenta, né a fine gara', () => {
    for (const set of [{ safety: false, laps: 5 }, { safety: true, laps: 1 }]) {
      const g = go(1, set); run(g, 20);
      g.cars[0].bang = 500; g.tick();
      expect(g.pace).toBe(null);
    }
  });
});

describe('danni', () => {
  it('i primi colpi non pesano, poi si rallenta; ai box si ripara', () => {
    const g = go(1, { damage: true, laps: 10, bots: 0 }), c = g.cars[0];
    run(g, 6);
    c.bang = 200; g.tick();
    expect(c.hurt).toBeGreaterThan(0);
    expect(limp(c)).toBe(0);
    for (let k = 0; k < 12; k++) { c.bang = 400; g.tick(); }
    expect(c.hurt).toBe(1);
    expect(limp(c)).toBeGreaterThan(0.25);
    expect(run(g, 120, () => c.hurt === 0)).toBe(true); // il pilota automatico va a ripararla
    expect(limp(c)).toBe(0);
  });
  it('senza danni i colpi non cambiano nulla', () => {
    const g = go(1, { bots: 0 }); run(g, 6); g.cars[0].bang = 900; g.tick();
    expect([g.cars[0].hurt, limp(g.cars[0])]).toEqual([0, 0]);
  });
});

describe('gara a squadre', () => {
  it('due contro due, si sommano i punti', () => {
    const g = new Game(people(2));
    g.action(0, { type: 'teams' });
    expect(g.view().grid.map((e) => e.team)).toEqual([1, 1, 2, 2]);
    g.action(0, { type: 'mate', n: 3 });
    g.action(1, { type: 'mate', n: 1 });
    expect(g.view().grid.map((e) => e.team)).toEqual([1, 2, 2, 1]);
    g.action(0, { type: 'laps', n: 1 }); g.action(0, { type: 'go' });
    run(g, 120);
    const v = JSON.parse(JSON.stringify(g.view()));
    for (const s of v.sides) expect(s.points).toBe(v.results.reduce((n, r, k) => n + (r.team === s.team ? POINTS[k] : 0), 0));
    expect(v.sides[0].points).toBeGreaterThan(v.sides[1].points);
    const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x), length: 0 };
    const seat = v.sides[0].team === v.results.find((r) => r.i === 0).team ? 0 : 1;
    if (v.results.find((r) => r.i === seat).team === v.sides[0].team) { saveRace(v, seat, new Date(), s); expect(loadProfile('p' + seat, s).squadre).toBe(1); }
    g.action(0, { type: 'again' }); g.action(0, { type: 'cup', n: 0 });
    expect(g.view().grid.length).toBe(5);
  });
  it('in cinque contano i due migliori', () => {
    const g = new Game(people(5)); g.action(0, { type: 'teams' }); g.action(0, { type: 'laps', n: 1 }); g.action(0, { type: 'go' });
    run(g, 120);
    expect(g.view().grid === null && g.cars.length).toBe(5);
    expect(g.sides.reduce((n, s) => n + s.points, 0)).toBeLessThan(26);
  });
});
