import { describe, it, expect } from 'vitest';
import { cleared, saveRecord, loadRecords, recordText } from '../src/record.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

describe('record Infinita', () => {
  it('conta solo le ondate finite', () => {
    expect(cleared({ wave: 0, pause: 10 })).toBe(0);
    expect(cleared({ wave: 4, pause: 0 })).toBe(3);
    expect(cleared({ wave: 4, pause: 9 })).toBe(4);
    expect(cleared({ wave: 7, pause: 0, over: true })).toBe(6);
  });
  it('tiene il migliore per numero di giocatori', () => {
    const s = memory();
    expect(saveRecord(1, 8, s)).toBe(true);
    expect(saveRecord(1, 6, s)).toBe(false);
    expect(saveRecord(2, 5, s)).toBe(true);
    expect(loadRecords(s)).toEqual({ 1: 8, 2: 5 });
    expect(recordText(s)).toBe('da solo 8 ondate · in 2 5 ondate');
  });
});
