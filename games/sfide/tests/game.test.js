import { describe, it, expect } from 'vitest';
import { Game, MINIS, PLAY, INTRO, RESULT, TURNS, cupsFor } from '../src/game.js';
import { createLocal, rng, HOLES, BUTTONS, COUNT_SHOW, LOCAL } from '../src/local.js';
import { Hockey, clampPaddle, SIDES, GOAL } from '../src/hockey.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `G${i}`, color: i }));
const run = (game, seconds) => { for (let i = 0; i < seconds * 30; i++) game.step(1 / 30); };
const make = (n, only, opts = {}) => { const g = new Game(players(n), rng(5), { only, ...opts }); run(g, INTRO + 0.1); return g; };

describe('partita', () => {
  it('i robot riempiono i posti e hanno colori diversi', () => {
    const g = new Game(players(2), rng(1));
    expect(g.roster).toHaveLength(4);
    expect(g.roster.filter((p) => p.bot)).toHaveLength(2);
    expect(new Set(g.roster.map((p) => p.color)).size).toBe(4);
    expect(new Game(players(2), rng(1), { robots: 'no' }).n).toBe(2);
    expect(new Game(players(1), rng(1), { robots: 'no' }).n).toBe(2);
    expect(new Game(players(2), rng(1), { robots: 'uno' }).n).toBe(3);
  });
  it('sceglie sfide diverse', () => {
    const g = new Game(players(2), rng(2), { rounds: 7 });
    expect(new Set(g.order).size).toBe(Object.keys(MINIS).length);
  });
  it('coppe: pari merito e zero punti', () => {
    expect(cupsFor([10, 8, 8, 0])).toEqual([3, 2, 2, 0]);
    expect(cupsFor([0, 0])).toEqual([0, 0]);
  });
  it('una partita intera arriva alla classifica, poi è finita', () => {
    for (const n of [1, 2, 3, 4]) {
      const g = new Game(players(n), rng(n), { rounds: 7 });
      for (let i = 0; i < n; i++) g.setOnline(i, false);
      run(g, 7 * (INTRO + PLAY + 1 + RESULT) + 5);
      expect(g.over).toBe(true);
      expect(g.view(0).phase).toBe('final');
      expect(Math.max(...g.cups)).toBeGreaterThan(0);
    }
  });
  it('chi si scollega viene sostituito e può rientrare', () => {
    const g = make(2, 'fune', { robots: 'no' });
    g.setOnline(1, false);
    run(g, 3);
    expect(g.data.pulls[1]).toBeGreaterThan(5);
    g.setOnline(1, true);
    const before = g.data.pulls[1];
    run(g, 2);
    expect(g.data.pulls[1]).toBe(before);
  });
  it('i punti dai telefoni valgono solo per la sfida in corso e con numeri sensati', () => {
    const g = make(2, 'talpa', { robots: 'no' });
    g.action(0, { type: 'score', round: 0, v: 12 });
    g.action(1, { type: 'score', round: 3, v: 99 });
    g.action(1, { type: 'score', round: 0, v: 1e9 });
    expect(g.scores).toEqual([12, 0]);
    run(g, PLAY + 1.1);
    expect(g.gained).toEqual([3, 0]);
  });
});

describe('tocca per primo', () => {
  it('il più veloce prende più punti, chi anticipa zero', () => {
    const g = make(3, 'tocca', { robots: 'no' });
    g.action(0, { type: 'react', turn: 0, ms: 300 });
    g.action(1, { type: 'react', turn: 0, ms: 420 });
    g.action(2, { type: 'react', turn: 0, early: true });
    g.action(2, { type: 'react', turn: 0, ms: 100 });
    run(g, PLAY / TURNS);
    expect(g.scores).toEqual([4, 3, 0]);
    expect(g.view(0).turn).toBe(1);
  });
  it('rifiuta tempi impossibili', () => {
    const g = make(2, 'tocca', { robots: 'no' });
    g.action(0, { type: 'react', turn: 0, ms: 5 });
    expect(g.data.answers[0]).toBe(null);
  });
});

describe('tiro alla fune', () => {
  it('la squadra che tira vince la manche', () => {
    const g = make(4, 'fune');
    g.roster.forEach((p) => { p.online = true; });
    for (let i = 0; i < 60; i++) { g.action(0, { type: 'pull' }); g.action(2, { type: 'pull' }); g.step(0.1); }
    expect(g.data.wins[0]).toBeGreaterThan(0);
    expect(g.scores[0]).toBeGreaterThan(g.scores[1]);
    expect(g.scores[0]).toBe(g.scores[2]);
  });
  it('limita le raffiche', () => {
    const g = make(2, 'fune', { robots: 'no' });
    for (let i = 0; i < 50; i++) g.action(0, { type: 'pull' });
    expect(g.data.pulls[0]).toBe(1);
  });
});

describe('hockey', () => {
  it('il dischetto resta nella sua zona', () => {
    expect(clampPaddle('giu', 500, 0)[1]).toBe(700);
    expect(clampPaddle('destra', 0, 500)[0]).toBe(700);
  });
  it('un gol dà punti a chi ha tirato', () => {
    const h = new Hockey(2, rng(1));
    h.pause = 0;
    h.paddles[1].tx = h.paddles[1].x = 200;
    h.puck = { x: 500, y: 300, vx: 0, vy: -900 };
    h.last = 0;
    for (let i = 0; i < 30; i++) h.step(1 / 30);
    expect(h.points).toEqual([3, 0]);
  });
  it('il disco non esce mai dal campo, con 2, 3 o 4 giocatori', () => {
    for (const n of [2, 3, 4]) {
      const h = new Hockey(n, rng(n));
      for (let i = 0; i < 3000; i++) {
        SIDES.slice(0, n).forEach((_, s) => h.bot(s, 0.6));
        h.step(1 / 30);
        expect(h.puck.x).toBeGreaterThan(-80);
        expect(h.puck.x).toBeLessThan(1080);
        expect(h.puck.y).toBeGreaterThan(-80);
        expect(h.puck.y).toBeLessThan(1080);
      }
      expect(h.points.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    }
    expect(GOAL).toBeLessThan(600);
  });
});

describe('minigiochi sul telefono', () => {
  it('stesso seme, stessa sequenza', () => {
    for (const id of Object.keys(LOCAL)) {
      const a = createLocal(id, 42), b = createLocal(id, 42);
      expect(JSON.stringify(a.list ?? a.turns ?? a.stack)).toBe(JSON.stringify(b.list ?? b.turns ?? b.stack));
    }
  });
  it('talpa: colpire dà punti', () => {
    const g = createLocal('talpa', 3);
    const m = g.list.find((x) => x.kind === 'talpa');
    g.t = m.at + 0.1;
    expect(g.tap(HOLES[m.hole].x, HOLES[m.hole].y)).toBe('whack');
    expect(g.score).toBe(1);
    expect(g.tap(HOLES[m.hole].x, HOLES[m.hole].y)).toBe(null);
  });
  it('stelle: il cestino prende la stella', () => {
    const g = createLocal('stelle', 3);
    const o = g.list.find((x) => x.kind === 'stella');
    g.list.splice(0, g.list.length, o);
    g.x = g.target = o.x;
    for (g.t = o.at; g.t < o.at + 4; g.t += 0.02) g.step(0.02);
    expect(g.score).toBe(1);
  });
  it('torre: un tocco al momento giusto alza la torre', () => {
    const g = createLocal('torre', 3);
    for (g.t = 0; Math.abs(g.moving().x - 500) > 10; g.t += 0.005);
    expect(g.tap()).toBe('star');
    expect(g.stack).toHaveLength(2);
    expect(g.score).toBe(2);
  });
  it('conta: il numero giusto è sempre tra le risposte', () => {
    for (let seed = 1; seed < 200; seed++) {
      for (const t of createLocal('conta', seed).turns) {
        expect(t.options).toContain(t.n);
        expect(t.items.filter((i) => i.k === t.want)).toHaveLength(t.n);
      }
    }
    const g = createLocal('conta', 9);
    g.t = COUNT_SHOW + 0.2;
    const { turn } = g.now();
    const b = BUTTONS[turn.options.indexOf(turn.n)];
    expect(g.tap(b.x, b.y)).toBe('ok');
    expect(g.score).toBe(4);
  });
});
