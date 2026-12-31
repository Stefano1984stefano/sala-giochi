import { it, expect } from 'vitest';
import { Game } from '../src/game.js';
import { loadProfile, saveProfile, saveRace } from '../src/profilo.js';
import { GARAGE, PARTS, PRIZES, cleanLook, priceOf, dress } from '../src/garage.js';

const memory = (start = {}) => {
  const m = new Map(Object.entries(start));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};
it('si vincono monete correndo, non in qualifica', () => {
  const s = memory(), view = (x = {}) => ({ laps: 3, players: [{ name: 'Ste', online: true }], results: [{ i: 0 }, { i: 1 }], ...x });
  expect(saveRace(view(), 0, new Date(), s).guadagno).toBe(PRIZES.gara + PRIZES.posti[0] + PRIZES.lunga);
  expect(loadProfile('Ste', s).monete).toBe(30 + 20);
  expect(saveRace(view({ quali: true }), 0, new Date(), s)).toBe(null);
  expect(saveRace(view({ results: [{ i: 0 }] }), 0, new Date(), s).guadagno).toBe(PRIZES.gara);
});
it('chi aveva già una bacheca riceve le monete delle gare passate, una volta sola', () => {
  const s = memory({ 'cordoli-pilota:ste': JSON.stringify({ gare: 10, vittorie: 2, coppe: 1 }) });
  const p = loadProfile('Ste', s);
  expect(p.monete).toBe(150);
  p.monete = 0; saveProfile('Ste', p, s);
  expect(loadProfile('Ste', s).monete).toBe(0);
});
it('si paga una volta sola, e senza monete non si compra', () => {
  const p = loadProfile('Ste', memory());
  expect(dress(p, [9, 0, 0])).toBe(false);
  expect(p.garage).toEqual({ look: [0, 0, 0], miei: [] });
  p.monete = 100;
  expect(dress(p, [1, 1, 0])).toBe(true);
  expect(p.monete).toBe(30);
  expect(dress(p, [0, 0, 0]) && dress(p, [1, 0, 0])).toBe(true);
  expect([p.monete, priceOf(p, [1, 1, 0])]).toEqual([30, 0]);
});
it('ognuno veste solo la sua auto e i dati strani si scartano', () => {
  expect([cleanLook([99, -1, 'x']), cleanLook(null), cleanLook([2, 3, 4])]).toEqual([[0, 0, 0], [0, 0, 0], [2, 3, 4]]);
  const g = new Game([{ name: 'a', color: 0 }, { name: 'b', color: 1 }]);
  g.action(1, { type: 'look', look: [9, 2, 1] });
  g.action(0, { type: 'go' });
  expect(g.view().cars.map((c) => c.look)).toEqual([undefined, [9, 2, 1], undefined, undefined, undefined]);
  g.action(0, { type: 'look', look: [3, 0, 0] }); // anche a gara in corso
  expect(g.view().cars[0].look).toEqual([3, 0, 0]);
  expect(PARTS.every((part) => GARAGE[part][0].price === 0)).toBe(true);
});
