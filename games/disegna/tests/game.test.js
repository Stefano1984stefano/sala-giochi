import { describe, it, expect } from 'vitest';
import { Game, DRAW, CHOOSE, REVEAL, GRACE, near, normalize } from '../src/game.js';
import { WORDS, THEMES, parseFamily } from '../src/words.js';
import { fillPixels } from '../src/paint.js';
import { Host, Client } from '../src/comune/room.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ name: `P${i}` }));
const game = (n = 3) => { const g = new Game(players(n), () => Math.random()); g.action(0, { type: 'choose', i: 0 }); g.outbox.length = 0; return g; };

describe('parole', () => {
  it('sono tante, uniche e divise per tema e difficoltà', () => {
    expect(WORDS.length).toBeGreaterThan(400);
    for (const levels of Object.values(THEMES)) expect(levels.map((l) => l.length > 8)).toEqual([true, true, true]);
    expect(new Set(WORDS).size).toBe(WORDS.length);
  });
  it('confronto senza accenti e maiuscole, con «quasi»', () => {
    expect(normalize(' Città! ')).toBe('citta');
    expect(near('gato', 'gatto')).toBe(true);
    expect(near('gatti', 'gatto')).toBe(true);
    expect(near('cane', 'gatto')).toBe(false);
  });
});

describe('partita', () => {
  it('solo chi disegna vede la parola', () => {
    const g = game();
    expect(g.view(0).hint).toBe(g.word);
    expect(g.view(1).hint).not.toContain(g.word);
    expect(g.view(1).options).toBeNull();
  });
  it('assegna punti e passa oltre quando tutti indovinano', () => {
    const g = game();
    g.action(1, { type: 'guess', text: g.word.toUpperCase() });
    expect(g.scores[1]).toBe(100);
    expect(g.scores[0]).toBe(25);
    expect(g.level).toBe(1);
    g.action(1, { type: 'guess', text: g.word });
    expect(g.scores[1]).toBe(100);
    g.action(2, { type: 'guess', text: g.word });
    expect(g.phase).toBe('reveal');
  });
  it('non mostra mai la parola esatta nei tentativi', () => {
    const g = game();
    g.action(1, { type: 'guess', text: `il ${g.word}` });
    expect(g.outbox.filter((o) => o.to !== 1)).toHaveLength(0);
  });
  it('solo chi disegna può disegnare, annullare e pulire', () => {
    const g = game();
    const s = { type: 'stroke', id: 1, color: 2, size: 1, pts: [10, 10, 20, 20] };
    g.action(1, s);
    expect(g.ops).toHaveLength(0);
    g.action(0, s);
    g.action(0, { ...s, pts: [30, 99999] });
    expect(g.ops[0].pts).toEqual([10, 10, 20, 20, 30, 1000]);
    expect(g.sync()[0].ops).toHaveLength(1);
    g.action(1, { type: 'clear' });
    expect(g.ops).toHaveLength(1);
    g.action(0, { type: 'undo' });
    expect(g.ops).toHaveLength(0);
  });
  it('dà un aiuto con le lettere e va avanti da sola fino alla fine', () => {
    const g = new Game(players(2));
    for (let t = 0; t < 2 * 2 * (CHOOSE + DRAW + REVEAL) + 5; t++) g.step(1);
    expect(g.over).toBe(true);
    expect(g.used.size).toBe(4);
  });
  it('se chi disegna si scollega il turno finisce', () => {
    const g = game();
    g.setOnline(0, false);
    expect(g.phase).toBe('reveal');
  });
  it('in due aspetta chi esce; riparte se rientra, altrimenti finisce', () => {
    const g = game(2);
    g.setOnline(1, false);
    expect(g.phase).toBe('wait');
    g.step(10);
    g.setOnline(1, true);
    expect(g.phase).toBe('draw');
    expect(g.view(0).time).toBe(DRAW);
    g.setOnline(1, false);
    g.step(GRACE + 1);
    expect(g.over).toBe(true);
  });
  it('le parole difficili valgono il doppio e quelle di famiglia compaiono', () => {
    const family = parseFamily('Nonna Rita, x, Fuffi,Fuffi\n la macchina!');
    expect(family).toEqual(['Nonna Rita', 'Fuffi', 'la macchina']);
    const g = new Game(players(2), Math.random, family);
    expect(g.options.map((o) => o.level)).toEqual([1, 2, 3, 2]);
    expect(g.options[3].theme).toBe('famiglia');
    g.action(0, { type: 'choose', i: 2 });
    g.action(1, { type: 'guess', text: g.word });
    expect(g.scores).toEqual([50, 200]);
  });
  it('secchiello, galleria e voto (non al proprio disegno)', () => {
    const g = game(2);
    g.action(0, { type: 'fill', id: 5, color: 2, x: 10, y: 10 });
    expect(g.ops[0].fill).toBe(true);
    for (let t = 0; t < 600 && !g.over; t++) g.step(1);
    expect(g.gallery).toHaveLength(1);
    g.action(0, { type: 'vote', i: 0 });
    expect(g.view(0).votes).toEqual([0]);
    g.action(1, { type: 'vote', i: 0 });
    expect(g.view(1).votes).toEqual([1]);
    expect(g.sync().map((m) => m.type)).toEqual(['canvas', 'gallery']);
  });
  it('il secchiello riempie solo dentro il contorno', () => {
    const data = new Uint8ClampedArray(5 * 1 * 4).fill(255);
    data.set([0, 0, 0, 255], 8);
    fillPixels(data, 5, 1, 0, 0, [255, 0, 0]);
    expect([0, 1, 2, 3, 4].map((i) => data[i * 4 + 1])).toEqual([0, 0, 0, 255, 255]);
  });
});

function pair() {
  const ends = [{}, {}];
  let live = true;
  const make = (i) => ({
    send: (m) => live && ends[1 - i].fn?.(structuredClone(m)),
    onMessage: (f) => { ends[i].fn = f; },
    onClose: (f) => { ends[i].close = f; },
    close: () => { if (!live) return; live = false; ends.forEach((e) => e.close?.()); },
  });
  return [make(0), make(1)];
}

describe('stanza', () => {
  const setup = () => {
    const host = new Host({ id: 'h', name: 'H', createGame: (p) => new Game(p) });
    const join = (id) => {
      const [a, b] = pair();
      host.accept(a);
      const seen = { conn: b, messages: [] };
      seen.client = new Client({ conn: b, id, name: id, color: 0, onView: (v) => { seen.view = v; },
        onMessage: (m) => seen.messages.push(m), onRefused: (r) => { seen.refused = r; }, onRoom: (r) => { seen.room = r; } });
      return seen;
    };
    return { host, join };
  };
  it('servono 2 giocatori, al massimo 4', () => {
    const { host, join } = setup();
    host.start();
    expect(host.game).toBeNull();
    ['a', 'b', 'c'].forEach(join);
    expect(join('d').refused).toBe('piena');
  });
  it('manda a ciascuno la sua vista e rimanda il disegno a chi rientra', () => {
    const { host, join } = setup();
    const a = join('a');
    host.start();
    host.act({ type: 'choose', i: 0 });
    host.act({ type: 'stroke', id: 1, color: 0, size: 0, pts: [1, 1, 2, 2] });
    host.publish();
    expect(a.view.hint).toContain('_');
    expect(a.messages.some((m) => m.type === 'stroke')).toBe(true);
    a.conn.close();
    expect(host.game.phase).toBe('wait');
    const back = join('a');
    expect(back.room.phase).toBe('game');
    expect(back.messages.find((m) => m.type === 'canvas').ops).toHaveLength(1);
  });
});
