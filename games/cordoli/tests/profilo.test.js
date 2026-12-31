import { describe, it, expect } from 'vitest';
import { loadProfile, saveLap, saveRace } from '../src/profilo.js';

const memory = (start = {}) => {
  const m = new Map(Object.entries(start));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};
const view = (order, extra = {}) => ({ players: [{ name: 'Stefano', online: true }, { name: 'Anna', online: true }], results: order.map((i) => ({ i })), ...extra });

describe('bacheca', () => {
  it('conta gare, vittorie, podi e sfide con gli amici', () => {
    const s = memory();
    saveRace(view([0, 1, 2]), 0, new Date(), s);
    saveRace(view([2, 3, 4, 1, 0]), 0, new Date(), s);
    expect(loadProfile('Stefano', s)).toMatchObject({ gare: 2, vittorie: 1, podi: 1, amici: { Anna: { v: 1, s: 1 } } });
    expect(loadProfile('Anna', s).gare).toBe(0);
  });
  it('la coppa arriva solo a chi vince il campionato, alla fine', () => {
    const s = memory(), table = [{ seat: 0, points: 27 }, { seat: 1, points: 20 }], day = new Date('2027-01-02T10:00:00Z');
    saveRace(view([0, 1], { cup: { races: 3, next: { track: 'spa' }, table } }), 0, day, s);
    expect(loadProfile('Stefano', s).coppe).toBe(0);
    saveRace(view([1, 0], { cup: { races: 3, next: null, table } }), 0, day, s);
    saveRace(view([1, 0], { cup: { races: 3, next: null, table } }), 1, day, s);
    expect(loadProfile('stefano ', s)).toMatchObject({ coppe: 1, trofei: [{ data: '2027-01-02', gare: 3, punti: 27 }] });
    expect(loadProfile('Anna', s).coppe).toBe(0);
  });
  it('tiene il giro migliore e recupera i record salvati prima, una volta sola', () => {
    const s = memory({ 'cordoli-record-spa-0': '31.5', 'sala-nome': 'Stefano' });
    expect(saveLap('Stefano', 'spa', 0, 33, s)).toBe(false);
    expect(saveLap('Stefano', 'spa', 0, 30, s)).toBe(true);
    expect(loadProfile('Stefano', s).record).toEqual({ 'spa-0': 30 });
    expect(loadProfile('Anna', s).record).toEqual({});
  });
  it('senza memoria non si rompe', () => {
    expect(loadProfile('x', null).gare).toBe(0);
    expect(saveLap('x', 'spa', 0, 30, null)).toBe(true);
  });
});
