import { describe, it, expect } from 'vitest';
import { Match, makeGrid, idx, SIZE, EMPTY, WALL, CRATE, FUSE, COUNTDOWN, WINS, PAUSE, ITEMS, ARENAS } from '../src/game.js';
import { createBot } from '../src/bot.js';

const seeded = (seed = 1) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const open = (n = 2) => {
  const m = new Match(n, seeded(3), 'classica');
  m.grid = m.grid.map((c) => (c === CRATE ? EMPTY : c));
  m.step(COUNTDOWN + 0.1);
  return m;
};
const run = (m, seconds, inputs = []) => { for (let t = 0; t < seconds; t += 1 / 60) m.step(1 / 60, inputs); };

describe('labirinto', () => {
  it('ha il bordo di muri e gli angoli di partenza liberi', () => {
    const g = makeGrid(() => 0);
    for (let i = 0; i < SIZE; i++) expect(g[idx(i, 0)]).toBe(WALL);
    for (const [x, y] of [[1, 1], [2, 1], [1, 2], [9, 9], [8, 9], [9, 1], [1, 9]]) expect(g[idx(x, y)]).toBe(EMPTY);
  });
});

describe('regole', () => {
  it('non si attraversano i muri', () => {
    const m = open();
    run(m, 1, [{ x: -1, y: 0 }]);
    expect(m.players[0].x).toBe(1);
  });
  it('aiuta a imboccare i corridoi', () => {
    const m = open();
    m.players[0].x = 2.6;
    run(m, 1, [{ x: 0, y: 1 }]);
    expect(m.players[0].x).toBe(3);
    expect(m.players[0].y).toBeGreaterThan(2);
  });
  it('la bomba esplode e colpisce chi è in linea', () => {
    const m = open();
    m.drop(0);
    run(m, FUSE + 0.2);
    expect(m.players[0].alive).toBe(false);
    expect(m.players[1].alive).toBe(true);
    run(m, 1);
    expect(m.phase).toBe('roundEnd');
    expect(m.scores).toEqual([0, 1]);
  });
  it('si può uscire dalla propria bomba ma non rientrarci', () => {
    const m = open();
    m.drop(0);
    run(m, 0.6, [{ x: 1, y: 0 }]);
    expect(m.players[0].x).toBeGreaterThan(2);
    run(m, 0.6, [{ x: -1, y: 0 }]);
    expect(m.players[0].x).toBeGreaterThanOrEqual(2);
  });
  it('rompe le casse e si ferma lì; le bombe fanno catena', () => {
    const m = open();
    m.grid[idx(2, 1)] = CRATE;
    m.drop(0);
    m.bombs.push({ x: 1, y: 3, owner: 1, range: 2, t: 99 });
    m.players[0].x = 5; m.players[0].y = 5;
    run(m, FUSE + 0.3);
    expect(m.grid[idx(2, 1)]).toBe(EMPTY);
    expect(m.bombs).toHaveLength(0);
  });
  it('i muri finali chiudono sempre il round', () => {
    const m = open(4);
    for (let t = 0; t < 130 && m.phase === 'play'; t += 1 / 60) m.step(1 / 60);
    expect(m.phase).toBe('roundEnd');
    expect(m.time).toBeGreaterThan(90);
  });
});

describe('novità', () => {
  it('dopo un pareggio si spareggia solo tra gli ultimi caduti, senza contare un round in più', () => {
    const m = open(3);
    m.kill(m.players[2]);
    run(m, 2);
    m.kill(m.players[0]); m.kill(m.players[1]);
    run(m, 1);
    expect(m.winner).toBeNull();
    run(m, PAUSE + 0.2);
    expect(m.tiebreak).toEqual([0, 1]);
    expect(m.round).toBe(1);
    expect(m.players.map((p) => p.alive)).toEqual([true, true, false]);
  });
  it('chi è fuori lancia bombe dal bordo, con una pausa tra una e l’altra', () => {
    const m = open(3);
    m.kill(m.players[0]);
    run(m, 3.2);
    m.step(1 / 60, [{ x: 0, y: 0, bomb: true }]);
    m.step(1 / 60, [{ x: 0, y: 0, bomb: true }]);
    expect(m.bombs).toHaveLength(1);
    expect(m.bombs[0]).toMatchObject({ x: 1, y: 1, range: 1, thrown: true });
  });
  it('lo scudo salva una volta, il telecomando fa esplodere subito', () => {
    const m = open();
    m.players[0].shield = true;
    m.kill(m.players[0]);
    expect(m.players[0].alive).toBe(true);
    m.players[0].safe = 0;
    m.players[1].remote = true;
    m.drop(1);
    m.players[1].x = 5; m.players[1].y = 5;
    run(m, FUSE + 0.5);
    expect(m.bombs).toHaveLength(1);
    m.step(1 / 60, [null, { x: 0, y: 0, boom: true }]);
    expect(m.bombs).toHaveLength(0);
  });
  it('col calcio la bomba scivola fino all’ostacolo', () => {
    const m = open();
    m.players[0].kick = true;
    m.bombs.push({ id: 9, x: 2, y: 1, owner: 1, range: 1, t: 99, slide: null, wait: 0 });
    run(m, 1.2, [{ x: 1, y: 0 }]);
    expect(m.bombs[0].x).toBeGreaterThan(6);
  });
  it('portali, nastri e ghiaccio', () => {
    const at = (arena) => { const m = new Match(2, seeded(3), arena); m.grid = m.grid.map((c) => (c === CRATE ? EMPTY : c)); m.step(COUNTDOWN + 0.1); return m; };
    let m = at('portali');
    Object.assign(m.players[0], { x: 1, y: 4.9 });
    m.step(1 / 60, [{ x: 0, y: 1 }]);
    expect(m.players[0].x).toBe(9);
    m = at('nastri');
    Object.assign(m.players[0], { x: 3, y: 3 });
    run(m, 1, [{ x: 0, y: 0 }]);
    expect(m.players[0].x).toBeGreaterThan(4);
    m = at('ghiaccio');
    run(m, 0.3, [{ x: 1, y: 0 }]);
    const x = m.players[0].x;
    run(m, 1, [{ x: 0, y: 0 }]);
    expect(m.players[0].x).toBeGreaterThan(x + 0.5);
  });
  it('le arene si alternano e i bonus nuovi esistono', () => {
    const m = new Match(2, seeded(1));
    const seen = [m.arena];
    for (let r = 0; r < 3; r++) { m.newRound(); seen.push(m.arena); }
    expect(seen).toEqual(ARENAS);
    expect(ITEMS).toContain('telecomando');
  });
});

describe('robot', () => {
  it('giocano partite intere fino a un vincitore, rompendo casse', () => {
    let out = 0, broken = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const random = seeded(seed);
      const m = new Match(4, random);
      const bots = [0, 1, 2, 3].map(() => createBot(random));
      const crates = m.grid.filter((c) => c === CRATE).length;
      let most = 0;
      for (let t = 0; t < 1500 && m.phase !== 'matchEnd'; t += 1 / 60) {
        m.step(1 / 60, bots.map((b, i) => b(m, i, 1 / 60)));
        most = Math.max(most, crates - m.grid.filter((c) => c === CRATE).length);
        out += m.events.filter((e) => e === 'out').length;
        m.events.length = 0;
      }
      broken += most;
      expect(m.phase).toBe('matchEnd');
      expect(Math.max(...m.scores)).toBe(WINS);
    }
    expect(out).toBeGreaterThan(8);
    expect(broken).toBeGreaterThan(20);
  }, 60000);
});
