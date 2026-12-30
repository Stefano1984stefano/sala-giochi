import { describe, it, expect } from 'vitest';
import { createPlayer, stepPlayer, bump, STEP, CFG } from '../src/game/physics.js';
import { COURSES } from '../src/game/course.js';
import { usePower, slip } from '../src/game/physics.js';
import { choosePower } from '../src/game/powers.js';
import { runAutopilot } from './autopilot.js';

const run = (p, input, seconds, from = 0) => {
  const events = [];
  for (let t = from + STEP; t <= from + seconds; t += STEP) { stepPlayer(p, input, t); events.push(...p.events); }
  return events;
};
const still = { x: 0, z: 0, jump: false };

describe('fisica', () => {
  it('da fermo resta sulla piattaforma', () => {
    const p = createPlayer(0);
    run(p, still, 1);
    expect(p.y).toBe(0);
    expect(p.grounded).toBe(true);
  });
  it('corre in avanti alla velocità massima', () => {
    const p = createPlayer(1);
    run(p, { x: 0, z: 1, jump: false }, 1);
    expect(p.vz).toBeCloseTo(CFG.speed);
  });
  it('salta e atterra, senza doppio salto', () => {
    const p = createPlayer(0);
    stepPlayer(p, { x: 0, z: 0, jump: true }, STEP);
    expect(p.events).toContain('jump');
    run(p, still, 0.2);
    stepPlayer(p, { x: 0, z: 0, jump: true }, 0.25);
    expect(p.events).not.toContain('jump');
    run(p, still, 1);
    expect(p.y).toBe(0);
  });
  it('cadendo riparte dal checkpoint raggiunto', () => {
    const p = createPlayer(0);
    Object.assign(p, { checkpoint: 1, x: 40, z: 60, grounded: false });
    const events = run(p, still, 2);
    expect(events).toContain('fall');
    expect(p.z).toBe(COURSES[0].checkpoints[1].spawnZ);
  });
});

describe.each(COURSES.map((c, i) => [c.name, i]))('percorso %s', (_name, i) => {
  const course = COURSES[i];
  it('ogni ripartenza è sopra un pavimento', () => {
    for (const c of course.checkpoints) {
      expect(course.platforms.some((s) => Math.abs(c.spawnZ - s.z) < s.d / 2 && s.top === c.y)).toBe(true);
    }
  });
  it('si può finire in tempi ragionevoli', () => {
    const r = runAutopilot(i);
    expect(r.player.finished).toBe(true);
    expect(r.player.z).toBeGreaterThanOrEqual(course.finishZ);
    expect(r.time).toBeGreaterThan(25);
    expect(r.time).toBeLessThan(170);
  }, 90000);
});

describe('poteri', () => {
  it('si raccolgono dalle scatole', () => {
    const p = createPlayer(0);
    const box = COURSES[0].items[0];
    Object.assign(p, { x: box.x, z: box.z });
    stepPlayer(p, still, STEP);
    expect(p.events).toContain('pickup');
  });
  it('il turbo fa correre di più', () => {
    const p = createPlayer(1);
    p.power = 'turbo';
    expect(usePower(p)).toBe('turbo');
    run(p, { x: 0, z: 1, jump: false }, 1);
    expect(p.vz).toBeCloseTo(CFG.speed * CFG.boost);
  });
  it('lo scudo protegge dalla banana', () => {
    const p = createPlayer(0);
    p.power = 'scudo';
    usePower(p);
    expect(slip(p)).toBe(false);
    p.shield = 0;
    expect(slip(p)).toBe(true);
    expect(p.stun).toBeGreaterThan(0);
  });
  it('chi è molto indietro riceve il super turbo, chi è in testa no', () => {
    expect(choosePower(0, [80], () => 0)).toBe('super');
    expect(choosePower(80, [10, 20], () => 0)).toBe('banana');
  });
});

describe.each(['facile', 'normale', 'difficile'])('robot %s', (level) => {
  it('arrivano in fondo a tutti i percorsi', () => {
    const times = COURSES.map((c, i) => {
      const r = runAutopilot(i, level, 11 + i);
      expect(r.player.finished, `${c.name} z=${Math.round(r.player.z)}/${Math.round(c.finishZ)} cadute ${r.falls}`).toBe(true);
      return `${c.name} ${Math.round(r.time)}s (colpi ${r.hits}, cadute ${r.falls})`;
    });
    console.log(level, times.join(' | '));
  }, 120000);
});

describe('urti', () => {
  const two = () => { const a = createPlayer(1), b = createPlayer(2); a.safe = b.safe = 0; Object.assign(a, { x: 0, z: 5, vx: 4 }); Object.assign(b, { x: 0.8, z: 5, vx: -4 }); return [a, b]; };
  it('si rimbalzano via a vicenda', () => {
    const [a, b] = two();
    const before = { ...b };
    expect(bump(a, [b])).toBe(true);
    bump(b, [{ ...a, x: 0, vx: 4 }]);
    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(a.x).toBeLessThan(0);
    expect(b.x).toBeGreaterThan(before.x);
    expect(a.events).toContain('bump');
  });
  it('niente urti appena partiti, con lo scudo o uno sopra l’altro', () => {
    const [a, b] = two();
    a.safe = 1;
    expect(bump(a, [b])).toBe(false);
    a.safe = 0; a.shield = 2;
    expect(bump(a, [b])).toBe(false);
    a.shield = 0; b.y = 3;
    expect(bump(a, [b])).toBe(false);
  });
});

describe('percorsi nuovi', () => {
  it('gli anelli si chiudono dove cominciano', () => {
    const loops = COURSES.filter((c) => c.laps > 1);
    expect(loops.length).toBeGreaterThanOrEqual(2);
    for (const c of loops) {
      expect(Math.hypot(c.track.end.x, c.track.end.z), c.name).toBeLessThan(1);
      const a = c.track.point(2, 10), b = c.track.point(2, 10 + c.track.length);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.001);
      expect(c.finishZ).toBeCloseTo(c.laps * c.track.length + 4);
    }
  });
  it('trampolino e striscia turbo funzionano', () => {
    const i = COURSES.findIndex((c) => c.name === 'Giostra');
    for (const [kind, check] of [['bounce', (p) => p.events.includes('spring')], ['turbo', (p) => p.boost > 0]]) {
      const s = COURSES[i].platforms.find((q) => q[kind]);
      const p = createPlayer(1, i);
      Object.assign(p, { x: s.x, z: s.z, y: 0, grounded: false });
      stepPlayer(p, still, STEP);
      expect(check(p), kind).toBe(true);
    }
  });
});
