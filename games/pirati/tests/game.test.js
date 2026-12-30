import { describe, it, expect } from 'vitest';
import { Game, INTRO, DURATION, PORTS, ISLANDS, RADIUS, HEARTS } from '../src/game.js';

const random = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const players = (n) => Array.from({ length: n }, (_, i) => ({ name: `G${i}`, color: i }));
const run = (g, s) => { for (let i = 0; i < Math.ceil(s * 30) && !g.over; i++) g.step(1 / 30); };
const duel = () => {
  const g = new Game(players(2), random(4), { robots: 'no' });
  run(g, INTRO + 0.1);
  g.coins = []; g.ups = [];
  Object.assign(g.ships[0], { x: 300, y: 750, a: 0, shield: 0, reload: 0 });
  Object.assign(g.ships[1], { x: 500, y: 750, a: 0, shield: 0 });
  return g;
};

describe('pirati', () => {
  it('posti riempiti dai robot, con colori diversi', () => {
    const g = new Game(players(1), random());
    expect(g.ships).toHaveLength(4);
    expect(new Set(g.ships.map((s) => s.color)).size).toBe(4);
  });
  it('si naviga e le isole fermano', () => {
    const g = duel();
    g.action(0, { type: 'steer', x: 1, y: 0 });
    run(g, 4);
    for (const [x, y, r] of ISLANDS) expect(Math.hypot(g.ships[0].x - x, g.ships[0].y - y)).toBeGreaterThan(r + RADIUS - 8);
    expect(g.ships[0].x).toBeGreaterThan(500);
  });
  it('tre colpi affondano: metà monete in mare, tre di premio, poi si torna al porto', () => {
    const g = duel();
    g.ships[1].coins = 10;
    for (let i = 0; i < HEARTS; i++) { g.action(0, { type: 'fire', on: true }); g.action(0, { type: 'fire', on: false }); run(g, 1); }
    const [a, b] = g.ships;
    expect(b.sunk).toBe(1);
    expect(b.coins).toBe(5);
    expect(a.bank).toBe(3);
    expect(g.coins.filter((c) => c.life !== null).reduce((n, c) => n + c.v, 0) + a.coins).toBeGreaterThanOrEqual(5);
    run(g, 3);
    expect(b.dead).toBe(0);
    expect(Math.hypot(b.x - b.port[0], b.y - b.port[1])).toBeLessThan(5);
  });
  it('le monete portate al porto sono al sicuro', () => {
    const g = duel();
    Object.assign(g.ships[0], { x: PORTS[0][0], y: PORTS[0][1], coins: 7 });
    run(g, 0.2);
    expect(g.ships[0].bank).toBe(7);
    expect(g.ships[0].coins).toBe(0);
  });
  it.each(['facile', 'normale', 'difficile'])('partite di soli robot (%s): raccolgono, sparano, finiscono', (level) => {
    let sinks = 0, score = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const g = new Game(players(1), random(seed * 13), { level });
      g.setOnline(0, false);
      run(g, INTRO + DURATION + 1);
      expect(g.over).toBe(true);
      for (const s of g.ships) { sinks += s.sinks; score += s.coins + s.bank; expect(s.coins + s.bank, s.name).toBeGreaterThan(8); }
    }
    console.log(level, 'affondamenti a partita', sinks / 4, 'monete per nave', Math.round(score / 16));
    expect(sinks).toBeGreaterThan(4);
  }, 60000);
});
