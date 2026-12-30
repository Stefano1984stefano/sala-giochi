import { describe, it, expect } from 'vitest';
import { assist, MAX_ASSIST, choosePower } from '../src/game/powers.js';
import { createPlayer, stepPlayer, STEP } from '../src/game/physics.js';
import { loadRecord, saveRecord, sample, ghostAt, GAP } from '../src/game/record.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

describe('rimonta', () => {
  it('aiuta solo chi è indietro, con un limite', () => {
    expect(assist(50, [40])).toBe(0);
    expect(assist(10, [15])).toBe(0);
    expect(assist(0, [200])).toBe(MAX_ASSIST);
    expect(assist(0, [])).toBe(0);
    expect(choosePower(0, [60], () => 0)).toBe('super');
  });
  it('con la scia si corre un po’ di più', () => {
    const run = (extra) => { const p = createPlayer(1); p.assist = extra; for (let i = 0; i < 90; i++) stepPlayer(p, { x: 0, z: 1 }, i * STEP); return p.z; };
    expect(run(MAX_ASSIST)).toBeGreaterThan(run(0));
  });
});

describe('record', () => {
  it('tiene solo il tempo migliore per ogni percorso', () => {
    const s = memory();
    expect(saveRecord(0, 40000, [[0, 0, 0, 0]], s)).toBe(true);
    expect(saveRecord(0, 45000, [], s)).toBe(false);
    expect(saveRecord(0, 39000, [[1, 0, 1, 0]], s)).toBe(true);
    expect(loadRecord(0, s).time).toBe(39000);
    expect(loadRecord(1, s)).toBeNull();
  });
  it('il fantasma ripercorre la strada', () => {
    const path = [];
    for (let t = 0; t <= 1000; t += 1000 / 60) sample(path, t, { x: 0, y: 0, z: t / 100, yaw: 0 });
    expect(path.length).toBeGreaterThanOrEqual(Math.floor(1000 / GAP));
    expect(ghostAt(path, 500).z).toBeCloseTo(5, 0);
    expect(ghostAt(path, 99999).z).toBe(path.at(-1)[2]);
  });
});
