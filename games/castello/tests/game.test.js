import { describe, it, expect } from 'vitest';
import { Game, INTRO, FROZEN } from '../src/game.js';
import { MAP, COLS, ROWS, TILE, cells, blocked, wall, toward } from '../src/map.js';

const random = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const players = (n) => Array.from({ length: n }, (_, i) => ({ name: `G${i}`, color: i }));
const run = (g, s) => { for (let i = 0; i < Math.ceil(s * 30) && !g.over; i++) g.step(1 / 30); };
const start = (n, opts, seed = 5) => { const g = new Game(players(n), random(seed), opts); run(g, INTRO + 0.05); g.ghosts.forEach((o) => { o.rest = 9999; }); return g; };
const put = (h, p) => { h.x = p.x; h.y = p.y; };

describe('mappa', () => {
  it('righe tutte uguali e ogni punto raggiungibile', () => {
    expect(MAP.every((r) => r.length === COLS)).toBe(true);
    const seen = new Set(), s = cells('H')[0], queue = [[s.i, s.j]];
    seen.add(`${s.i},${s.j}`);
    while (queue.length) {
      const [i, j] = queue.pop();
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a < 0 || b < 0 || a >= COLS || b >= ROWS || wall(a, b, true) || seen.has(`${a},${b}`)) continue;
        seen.add(`${a},${b}`); queue.push([a, b]);
      }
    }
    for (const ch of ['P', 'C', 'Q', 'K', '1', '2', 'E']) for (const c of cells(ch)) expect(seen.has(`${c.i},${c.j}`), ch).toBe(true);
    expect(cells('C')).toHaveLength(4);
    expect(cells('P')).toHaveLength(2);
  });
});

describe('castello', () => {
  it('i muri e il portone chiuso fermano', () => {
    const g = start(1, { robots: 'no' });
    g.action(0, { type: 'steer', x: 0, y: -1 });
    run(g, 20);
    expect(g.heroes[0].y).toBeGreaterThan(TILE);
    expect(blocked(g.heroes[0].x, g.heroes[0].y, 16, false)).toBe(false);
  });
  it('due piastre insieme fanno comparire la chiave', () => {
    const g = start(2, { robots: 'no' });
    put(g.heroes[0], g.plates[0]); run(g, 0.2);
    expect(g.keys[1].state).toBe('hidden');
    put(g.heroes[1], g.plates[1]); run(g, 0.2);
    expect(g.keys[1].state).toBe('free');
  });
  it('da soli basta toccarle una dopo l’altra', () => {
    const g = start(1, { robots: 'no' });
    put(g.heroes[0], g.plates[0]); run(g, 0.2);
    put(g.heroes[0], g.plates[1]); run(g, 0.2);
    expect(g.keys[1].state).not.toBe('hidden');
  });
  it('candele: ordine sbagliato spegne, giusto dà la chiave', () => {
    const g = start(1, { robots: 'no' });
    const h = g.heroes[0], home = { x: h.x, y: h.y };
    const touch = (color) => { put(h, g.candles[color]); run(g, 0.1); put(h, home); run(g, 0.1); };
    touch(g.order[0]); touch(g.order[2]);
    expect(g.done).toBe(0);
    g.order.forEach(touch);
    expect(g.keys[0].state).toBe('free');
  });
  it('il fantasma mette nella bolla e un amico libera; la luce stordisce', () => {
    const g = start(2, { robots: 'no' });
    const [a, b] = g.heroes;
    put(b, g.plates[1]);
    g.ghosts[0].rest = 0; put(g.ghosts[0], a); run(g, 0.05);
    expect(a.frozen).toBeGreaterThan(FROZEN - 1);
    put(b, a); run(g, 0.05);
    expect(a.frozen).toBe(0);
    g.ghosts[0].rest = 0; g.action(1, { type: 'light' });
    expect(g.ghosts[0].stun).toBeGreaterThan(0);
  });
  it('con tre chiavi il portone si apre e si vince uscendo', () => {
    const g = start(1, { robots: 'no' });
    for (const k of g.keys) { k.state = 'free'; put(g.heroes[0], k); run(g, 0.1); }
    expect(g.open).toBe(true);
    put(g.heroes[0], { x: g.exit[0].x, y: TILE * 1.6 });
    g.action(0, { type: 'steer', x: 0, y: -1 }); run(g, 2);
    expect(g.won).toBe(true);
  });
  it.each(['facile', 'normale', 'difficile'])('i robot da soli risolvono tutto (%s)', (level) => {
    let wins = 0; const times = [];
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game(players(1), random(seed * 31), { level });
      g.setOnline(0, false);
      run(g, 500);
      expect(g.over).toBe(true);
      if (g.won) { wins++; times.push(Math.round(g.used)); } else console.log('persa', g.got(), g.done, g.keys.map((k) => `${k.state} ${Math.round(k.x / TILE)},${Math.round(k.y / TILE)}`), g.heroes.map((h) => `${Math.round(h.x / TILE)},${Math.round(h.y / TILE)}`).join(' '));
    }
    console.log(level, 'vinte', wins, '/8 in', times.join(' '));
    expect(wins).toBeGreaterThanOrEqual(5);
  }, 60000);
});

describe('robot al seguito', () => {
  it('non toccano le candele e non finiscono il gioco da soli mentre il giocatore è fermo', () => {
    const g = start(1, {});
    const h = g.heroes[0];
    put(g.heroes[1], g.candles[g.order[1]]); run(g, 0.2);
    expect(g.done).toBe(0);
    expect(g.candles.some((c) => c.lit)).toBe(false);
    run(g, 60);
    expect(g.open).toBe(false);
    for (const o of g.heroes.slice(1)) expect(Math.hypot(o.x - h.x, o.y - h.y)).toBeLessThan(TILE * 16);
  });
  it('un robot va sulla seconda piastra', () => {
    const g = start(1, {});
    put(g.heroes[0], g.plates[0]);
    run(g, 12);
    expect(g.keys[1].state).not.toBe('hidden');
  });
});

describe('partita intera con un giocatore e i robot al seguito', () => {
  it.each(['facile', 'normale', 'difficile'])('un giocatore che sa cosa fare vince (%s)', (level) => {
    let wins = 0; const times = [];
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game(players(1), random(seed * 97), { level });
      run(g, INTRO + 0.05);
      const h = g.heroes[0];
      const goal = () => {
        const [candles, plates, runner] = g.keys;
        if (g.open) return g.exit[0];
        if (plates.state === 'hidden') return g.plates[0];
        if (plates.state === 'free') return plates;
        if (candles.state === 'hidden') return g.candles[g.order[g.done]];
        if (candles.state === 'free') return candles;
        return runner;
      };
      for (let i = 0; i < 30 * 430 && !g.over; i++) {
        const t = goal();
        const to = g.open ? { x: t.x, y: TILE * 0.5 } : t;
        const d = toward(h, to, g.open);
        // Cammina con la levetta; accende la luce se il fantasma è vicino.
        g.action(0, { type: 'steer', x: d?.x ?? 0, y: d?.y ?? 0 });
        if (g.ghosts.some((o) => Math.hypot(o.x - h.x, o.y - h.y) < 130)) g.action(0, { type: 'light' });
        g.step(1 / 30);
      }
      if (g.won) { wins++; times.push(Math.round(g.used)); }
    }
    console.log(level, 'giocatore+robot: vinte', wins, '/8 in', times.join(' '));
    expect(wins).toBeGreaterThanOrEqual(6);
  }, 60000);
});
