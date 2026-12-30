import { describe, it, expect } from 'vitest';
import { Game, parseMap, path, adjacent, mergeable, goalsFor, INTRO } from '../src/kitchen.js';
import { LEVELS, RECIPES, INGREDIENTS, SIZE, DURATION, COOK_TIME, BURN_TIME } from '../src/levels.js';
import { saveStars, loadStars, starText } from '../src/record.js';

const random = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `C${i}`, color: i }));
const run = (g, s) => { for (let i = 0; i < s * 30 && !g.over; i++) g.step(1 / 30); };
const make = (opts = {}, n = 1) => { const g = new Game(players(n), random(), { robots: 'no', ...opts }); run(g, INTRO + 0.05); g.orders = []; g.nextOrder = 1e9; return g; };
/** Va al banco indicato (il numero sceglie quale) e aspetta di arrivare. */
const use = (g, ch, nth = 0, seat = 0) => {
  const t = g.tiles.filter((x) => x.ch === ch)[nth];
  g.action(seat, { type: 'go', x: t.x, y: t.y });
  run(g, 4);
  return t;
};

describe('cucine', () => {
  it('ogni banco è raggiungibile e ogni ricetta ha quello che serve', () => {
    for (const def of LEVELS) {
      expect(def.map).toHaveLength(SIZE);
      def.map.forEach((row) => expect(row).toHaveLength(SIZE));
      const tiles = parseMap(def.map);
      const start = tiles.find((t) => t.ch === '.');
      for (const t of tiles.filter((x) => x.ch === '.')) expect(path(tiles, start, (n) => n === t)).not.toBe(null);
      for (const t of tiles.filter((x) => 'TFPSXLOCBA'.includes(x.ch))) expect(path(tiles, start, (n) => adjacent(n, t)), `${def.name} ${t.ch} ${t.x},${t.y}`).not.toBe(null);
      const has = (ch) => tiles.some((t) => t.ch === ch);
      expect(has('P') && has('S') && has('X') && has('T')).toBe(true);
      for (const id of def.recipes) {
        for (const key of RECIPES[id].need) {
          const [k, s] = key.split(':');
          expect(has(Object.keys(INGREDIENTS).find((l) => INGREDIENTS[l] === k))).toBe(true);
          if (s === 'cooked') expect(has('F')).toBe(true);
        }
      }
    }
  });
});

describe('regole', () => {
  it('insalata: prendi, taglia, impiatta, servi', () => {
    const g = make();
    g.orders = [{ n: 1, id: 'insalata', left: 60, max: 75 }];
    for (const [crate, board] of [['L', 0], ['O', 1]]) {
      use(g, crate); use(g, 'T', board);
      expect(g.tiles.filter((t) => t.ch === 'T')[board].item.s).toBe('chopped');
    }
    use(g, 'P'); use(g, 'T', 0); use(g, 'T', 1); use(g, 'S');
    expect(g.served).toBe(1);
    expect(g.points).toBeGreaterThan(20);
    expect(g.cooks[0].hand).toBe(null);
  });
  it('il fornello cuoce e poi brucia', () => {
    const g = make({ level: 2 });
    use(g, 'A');
    const t = use(g, 'F');
    run(g, COOK_TIME);
    expect(t.item.s).toBe('cooked');
    run(g, BURN_TIME + 1);
    expect(t.item.s).toBe('burnt');
    use(g, 'F'); use(g, 'X');
    expect(g.cooks[0].hand).toBe(null);
  });
  it('un piatto sbagliato non si consegna', () => {
    const g = make();
    use(g, 'P'); use(g, 'S');
    expect(g.served).toBe(0);
    expect(g.cooks[0].hand.k).toBe('piatto');
  });
  it('due piatti a metà si uniscono solo se ha senso', () => {
    expect(mergeable(['lattuga:chopped'], ['pomodoro:chopped'], ['insalata'])).toBe(true);
    expect(mergeable(['lattuga:chopped'], ['lattuga:chopped'], ['insalata'])).toBe(false);
  });
  it('gli ordini scadono e arrivano sempre più fitti', () => {
    const g = new Game(players(1), random(), { robots: 'no' });
    const times = [];
    let count = 0;
    for (let i = 0; i < (INTRO + DURATION + 1) * 30 && !g.over; i++) {
      g.step(1 / 30);
      if (g.orderId > count) { count = g.orderId; times.push(g.time); }
    }
    expect(g.over).toBe(true);
    expect(g.lost).toBeGreaterThan(0);
    expect(times.at(-2) - times.at(-1)).toBeLessThanOrEqual(times[1] - times[2] + 0.01);
  });
});

describe('robot', () => {
  it('riempiono fino a 3 cuochi, con colori diversi', () => {
    expect(new Game(players(1)).cooks).toHaveLength(3);
    expect(new Game(players(3)).cooks).toHaveLength(3);
    expect(new Game(players(4), Math.random, { robots: '2' }).cooks).toHaveLength(4);
    expect(new Set(new Game(players(1)).cooks.map((c) => c.color)).size).toBe(3);
  });
  it('da soli servono piatti in tutte le cucine, con 1, 2, 3 e 4 cuochi', () => {
    LEVELS.forEach((_, level) => {
      for (let n = 1; n <= 4; n++) {
        const g = new Game(players(n), random(level * 10 + n), { level, robots: 'no' });
        g.cooks.forEach((c) => { c.online = false; });
        run(g, INTRO + DURATION + 1);
        expect(g.served, `cucina ${level + 1}, ${n} cuochi`).toBeGreaterThanOrEqual(3);
        expect(g.stars()).toBeGreaterThanOrEqual(1);
      }
    });
  }, 60000);
  it('le soglie delle stelle crescono', () => {
    LEVELS.forEach((_, l) => [1, 2, 3, 4].forEach((n) => {
      const [a, b, c] = goalsFor(l, n);
      expect(a < b && b < c).toBe(true);
    }));
  });
});

describe('stelle salvate', () => {
  it('tiene il risultato migliore', () => {
    const map = new Map(), storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
    expect(saveStars(1, 2, storage)).toBe(true);
    expect(saveStars(1, 1, storage)).toBe(false);
    expect(loadStars(storage)[1]).toBe(2);
    expect(starText(2)).toBe('★★☆');
  });
});
