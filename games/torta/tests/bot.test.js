import { describe, it, expect } from 'vitest';
import { Game, CENTER } from '../src/game.js';

// Giocatore automatico: la Nonna piazzata sulla torta (il modo più comodo di difendersi).
function play(n, seed, level) {
  let s = seed;
  const random = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const g = new Game(Array.from({ length: n }, (_, i) => ({ name: `B${i}` })), random, level);
  g.heroes.forEach((_, i) => g.action(i, { type: 'hero', kind: 'nonna' }));
  const prefer = ['veloci', 'braccio', 'fette', 'urlo', 'scarpe'];
  for (let t = 0; t < 20 * 1200 && !g.over; t++) {
    g.heroes.forEach((h, i) => {
      if (g.offer.length && !h.vote) g.action(i, { type: 'vote', upgrade: prefer.find((u) => g.offer.includes(u)) });
      g.action(i, { type: 'move', x: (CENTER - h.x) / 30, y: (CENTER - h.y) / 30 });
      if (g.enemies.filter((e) => Math.hypot(e.x - h.x, e.y - h.y) < 140).length >= 3) g.action(i, { type: 'shout' });
    });
    g.step(0.05);
  }
  return g;
}
const games = (n, level) => [1, 2, 3, 4].map((seed) => play(n, seed * 977, level));

describe('equilibrio', () => {
  it('Facile si vince', () => {
    expect(games(1, 'facile').filter((g) => g.won).length).toBeGreaterThanOrEqual(3);
  });
  it('Normale da soli non si vince stando fermi, ma si arriva avanti', () => {
    const r = games(1, 'normale');
    expect(r.every((g) => !g.won && g.wave >= 6)).toBe(true);
  });
  it('Pazza finisce molto prima', () => {
    expect(games(1, 'pazza').every((g) => !g.won && g.wave <= 8)).toBe(true);
  });
  it('l’Infinita prima o poi travolge anche quattro giocatori', () => {
    expect(games(4, 'infinita').every((g) => g.over && g.wave < 30)).toBe(true);
  });
});
