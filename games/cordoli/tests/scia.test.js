import { describe, it, expect } from 'vitest';
import { Game, DT } from '../src/game.js';
import { makeCar, stepCar, slipstream, drive, TURBO } from '../src/physics.js';
import { setTrack } from '../src/track.js';
import { saveGhost, loadGhost, ghostAt } from '../src/profilo.js';
import { packView, unpackView } from '../src/comune/protocol.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ name: 'p' + i, color: i }));
const run = (g, secs) => {
  for (let t = 0; t < secs && g.phase !== 'fine'; t += 1 / 30) {
    g.cars.forEach((c, i) => { if (g.players[i]) c.input = drive(c, g.cars, 2, 1 / 30); });
    g.step(1 / 30);
  }
};

describe('qualifica', () => {
  it('un giro da soli, poi si parte in ordine di tempo', () => {
    const g = new Game(people(2));
    g.action(1, { type: 'qualify', on: true });
    expect(g.qualify).toBe(false);
    g.action(0, { type: 'qualify', on: true });
    g.action(0, { type: 'laps', n: 3 });
    g.action(0, { type: 'go' });
    expect([g.view().quali, g.view().laps]).toEqual([true, 1]);
    expect(new Set(g.cars.map((c) => `${c.x},${c.y}`)).size).toBe(1); // sovrapposti e senza urti
    run(g, 120);
    const v = JSON.parse(JSON.stringify(g.view())), order = v.results.map((r) => r.i);
    expect(v.quali).toBe(true);
    expect(v.results[0].time).toBeGreaterThan(12);
    g.action(1, { type: 'next' });
    expect(g.phase).toBe('fine');
    g.action(0, { type: 'next' });
    expect([g.view().quali, g.view().laps]).toEqual([false, 3]);
    const grid = g.cars.map((c, i) => [c.prog, i]).sort((a, b) => b[0] - a[0]).map((e) => e[1]);
    expect(grid).toEqual(order);
    run(g, 200);
    g.action(0, { type: 'restart' });
    expect(g.view().quali).toBe(true); // la gara dopo si qualifica di nuovo
  }, 30000);
  it('nel campionato la qualifica non dà punti', () => {
    const g = new Game(people(1));
    g.action(0, { type: 'qualify', on: true });
    g.action(0, { type: 'cup', n: 3 });
    g.action(0, { type: 'go' });
    run(g, 120);
    expect(g.view().cup.done).toBe(0);
    g.action(0, { type: 'next' });
    expect(g.view().quali).toBe(false);
    run(g, 120);
    expect(g.view().cup.done).toBe(1);
    g.action(0, { type: 'next' });
    expect(g.view().quali).toBe(true);
  }, 30000);
});

describe('scia e turbo', () => {
  it('si scelgono uno per uno', () => {
    for (const [aero, nitro] of [[true, false], [false, true], [false, false], [true, true]]) {
      const g = new Game(people(1));
      g.action(0, { type: 'aero', on: aero }); g.action(0, { type: 'nitro', on: nitro }); g.action(0, { type: 'go' });
      expect([g.view().aero, g.view().nitro]).toEqual([aero, nitro]);
      expect([g.cars[0].aero, g.cars[0].charge]).toEqual([aero, nitro ? 1 : 0]);
      for (let i = 0; i < 6 / DT && g.phase === 'semaforo'; i++) g.step(DT);
      stepCar(g.cars[0], { s: 0, g: 1, b: 0, t: 1 }, DT);
      expect(g.cars[0].turbo > 0).toBe(nitro);
    }
  });
  const car = (x) => Object.assign(makeCar(0, 0), { kind: 0, x, y: 0, a: 0, z: 0, vx: 400, vy: 0, aero: true });
  it('la scia c\'è solo vicino e allineati', () => {
    const go = (dx, dy, on = true) => { const c = car(0), o = Object.assign(car(dx), { y: dy }); c.aero = on; for (let i = 0; i < 240; i++) slipstream([c, o], DT); return c.draft; };
    expect(go(100, 0)).toBeGreaterThan(0.9);
    expect(go(500, 0)).toBe(0);
    expect(go(100, 60)).toBe(0);
    expect(go(-100, 0)).toBe(0);
    expect(go(100, 0, false)).toBe(0);
  });
  it('il turbo spinge, dura poco e si usa una volta a giro', () => {
    setTrack('ovale');
    const speed = (t) => {
      const g = new Game(people(1)); g.track = 'ovale'; g.bots = 0; g.startRace();
      const c = g.cars[0]; let used = 0;
      for (let i = 0; i < 5 / DT; i++) { const was = c.turbo; stepCar(c, { s: 0, g: 1, b: 0, t }, DT); if (c.turbo > was) used++; if (i === Math.round(1.5 / DT)) c.probe = Math.hypot(c.vx, c.vy); }
      return [c.probe, used, c.charge, c.turbo];
    };
    const [slow] = speed(0), [fast, used, charge, left] = speed(1);
    expect(fast).toBeGreaterThan(slow * 1.1);
    expect([used, charge, left]).toEqual([1, 0, 0]);
    expect(TURBO).toBeLessThan(3);
  });
});

it('il fantasma si salva per pilota e si muove fra un punto e l\'altro', () => {
  const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  saveGhost('Anna', 'spa', 1, Array.from({ length: 40 }, (_, i) => [i * 10, 5, 0]), s);
  const g = loadGhost('anna', 'spa', 1, s);
  expect(ghostAt(g, 1.05)).toEqual({ x: 105, y: 5, a: 0 });
  expect(ghostAt(g, 60)).toBe(null);
  expect(ghostAt(loadGhost('Bruno', 'spa', 1, s), 1)).toBe(null);
});

it('la fotografia compatta si riapre uguale e pesa un terzo in meno', () => {
  const g = new Game(people(5)); g.action(0, { type: 'go' }); run(g, 6);
  const v = JSON.parse(JSON.stringify(g.view()));
  const small = JSON.stringify(packView(v));
  expect(unpackView(JSON.parse(small))).toEqual(v);
  expect(small.length).toBeLessThan(JSON.stringify(v).length * 0.65);
});

describe('DRS', () => {
  it.each([true, false])('a meno di un secondo dall\'auto davanti (acceso: %s)', (on) => {
    const g = new Game([{ name: 'A', color: 0 }, { name: 'B', color: 1 }]);
    g.action(0, { type: 'bots', n: 0 });
    g.action(0, { type: 'drs', on });
    g.action(0, { type: 'go' });
    g.phase = 'gara';
    const [a, b] = g.cars;
    a.prog = 40; b.prog = 36; b.mark = 36; a.times = new Map([[36, 1]]); b.times = new Map([[36, 1.5]]);
    g.openDrs();
    expect([!!a.drs, !!b.drs]).toEqual([false, on]);
    b.times.set(36, 2.5);
    g.openDrs();
    expect(!!b.drs).toBe(false);
  });
});
