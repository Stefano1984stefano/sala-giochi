import { describe, it, expect, afterAll } from 'vitest';
import { Game, DT } from '../src/game.js';
import { CARS, makeCar, stepCar, collide, trailerAt, totalLength } from '../src/physics.js';
import { TRACKS, TRACK, N, STEP, WALL, WIDTH, INFO, setTrack, gridSlot, at, surprise, newSurprise } from '../src/track.js';

afterAll(() => setTrack('autodromo'));
const ids = Object.keys(TRACKS);
const kind = (id) => CARS.findIndex((c) => c.id === id);

describe('le piste', () => {
  it('sono tredici', () => expect(ids).toEqual(['autodromo', 'sterrato', 'ponte', 'monaco', 'suzuka', 'zandvoort', 'spa', 'monza', 'interlagos', 'ovale', 'montagna', 'citta', 'sorpresa']));

  it.each(ids)('%s: anello chiuso e tratti separati (tranne all’incrocio)', (id) => {
    setTrack(id);
    for (let i = 0; i < N; i++) expect(Math.hypot(at(i + 1).x - TRACK[i].x, at(i + 1).y - TRACK[i].y)).toBeLessThan(STEP * 1.3);
    const br = INFO.bridge;
    let min = Infinity;
    for (let i = 0; i < N; i += 3) for (let j = i + 60; j < N; j += 3) {
      if (N - (j - i) < 60 || (br && Math.hypot(TRACK[i].x - br.x, TRACK[i].y - br.y) < 450)) continue;
      min = Math.min(min, Math.hypot(TRACK[i].x - TRACK[j].x, TRACK[i].y - TRACK[j].y));
    }
    expect(min).toBeGreaterThan(WALL * 2);
  });

  it('le nuove hanno curve più strette dell’autodromo', () => {
    const radius = (id) => { setTrack(id); return 1 / Math.max(...TRACK.map((p) => Math.abs(p.k))); };
    expect(radius('sterrato')).toBeLessThan(radius('autodromo'));
    expect(radius('ponte')).toBeLessThan(radius('autodromo'));
  });

  it('lo sterrato è tutto terra, il ponte è metà e metà', () => {
    setTrack('sterrato');
    expect(TRACK.every((p) => p.dirt)).toBe(true);
    setTrack('ponte');
    const share = TRACK.filter((p) => p.dirt).length / N;
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
    expect(TRACK.some((p) => p.z === 1)).toBe(true);
  });

  it('sul ponte chi passa sopra non tocca chi passa sotto', () => {
    setTrack('ponte');
    const up = TRACK.findIndex((p) => p.z === 1 && Math.abs(p.y - INFO.bridge.y) < 10);
    const down = TRACK.findIndex((p) => !p.z && Math.abs(p.x - TRACK[up].x) < 10 && Math.abs(p.y - TRACK[up].y) < 10);
    expect(down).toBeGreaterThan(-1);
    const car = (i, z) => Object.assign(makeCar(1, { x: TRACK[up].x, y: TRACK[up].y, a: TRACK[i].a, i, prog: i }), { z, vx: Math.cos(TRACK[i].a) * 200, vy: Math.sin(TRACK[i].a) * 200 });
    const a = car(up, 1), b = car(down, 0);
    collide([a, b]);
    expect([a.x, a.y, b.x, b.y]).toEqual([TRACK[up].x, TRACK[up].y, TRACK[up].x, TRACK[up].y]);
  });
});

/** Prova di guida su un piazzale: il mezzo resta al suo posto, contano solo velocità e direzione. */
function yard(k, speed, steer, surf = 'asfalto', secs = 2) {
  setTrack('autodromo');
  const c = makeCar(k, gridSlot(0));
  const { x, y, i } = c;
  c.vx = Math.cos(c.a) * speed; c.vy = Math.sin(c.a) * speed;
  let slide = 0;
  for (let t = 0; t < secs && !c.crash; t += DT) {
    c.surf = surf;
    stepCar(c, { s: steer, g: Math.hypot(c.vx, c.vy) < speed ? 1 : 0, b: 0 }, DT);
    slide = Math.max(slide, Math.abs(Math.atan2(Math.sin(Math.atan2(c.vy, c.vx) - c.a), Math.cos(Math.atan2(c.vy, c.vx) - c.a))));
    Object.assign(c, { x, y, i });
  }
  return Object.assign(c, { slide });
}

describe('lo sterrato', () => {
  it('sulla terra le auto scivolano più che sull’asfalto', () => {
    expect(yard(1, 450, 1, 'terra', 0.6).slide).toBeGreaterThan(yard(1, 450, 1, 'asfalto', 0.6).slide + 0.05);
  });
  it('la rally sulla terra è più veloce di F1, F2 e della turismo', () => {
    const best = (id) => {
      const g = new Game([{ name: 'a', color: 0 }]);
      Object.assign(g, { track: 'sterrato', kind: kind(id), laps: 3 });
      g.startRace(); g.players[0].online = false;
      for (let t = 0; t < 200 && !g.cars.every((c) => c.done); t += 1 / 60) g.step(1 / 60);
      return Math.min(...g.cars.map((c) => c.best));
    };
    const rally = best('rally');
    expect(rally).toBeLessThan(best('f1'));
    expect(rally).toBeLessThan(best('f2'));
    expect(rally).toBeLessThan(best('turismo'));
  });
});

describe('rimorchi', () => {
  it('solo la turismo ha la roulotte, e il bilico il semirimorchio', () => {
    expect(CARS.filter((c) => c.trailer).map((c) => c.id)).toEqual(['roulotte', 'bilico']);
    expect(totalLength(kind('bilico'))).toBeGreaterThan(totalLength(kind('trattore')) * 2);
  });
  it.each(['roulotte', 'bilico'])('%s: il rimorchio segue e in curva taglia all’interno', (id) => {
    const c = yard(kind(id), 150, 0.5);
    expect(c.crash).toBe(0);
    expect(Math.atan2(Math.sin(c.a - c.ta), Math.cos(c.a - c.ta))).toBeGreaterThan(0.15);
    const t = trailerAt(c);
    expect(Math.hypot(t.x - c.x, t.y - c.y)).toBeGreaterThan(20);
  });
  it.each(['roulotte', 'bilico'])('%s: tutto lo sterzo a tutta velocità e si ribalta', (id) => {
    const c = yard(kind(id), 420, 1);
    expect(c.crash).toBeGreaterThan(0);
    expect(c.rolled).toBe(true);
  });
  it.each(['roulotte', 'bilico'])('%s: piano non succede niente, sulla terra veloce va in testacoda', (id) => {
    expect(yard(kind(id), 160, 1).crash).toBe(0);
    const c = yard(kind(id), 300, 1, 'terra');
    expect(c.crash).toBeGreaterThan(0);
    expect(c.rolled).toBe(false);
  });
  it('dopo il ribaltamento si riparte dritti', () => {
    const c = yard(kind('bilico'), 420, 1);
    for (let t = 0; t < 4; t += DT) stepCar(c, {}, DT);
    expect([c.crash, c.rolled, c.ta]).toEqual([0, false, c.a]);
  });
});

describe('gare con tutti i mezzi su tutte le piste', () => {
  const all = ids.flatMap((id) => CARS.map((c, k) => [id, c.id, k]));
  it.each(all)('%s, %s: i piloti del computer arrivano in fondo', (track, _name, k) => {
    const g = new Game([{ name: 'a', color: 0 }]);
    g.action(0, { type: 'track', id: track });
    g.action(0, { type: 'class', kind: k });
    g.action(0, { type: 'go' });
    g.players[0].online = false;
    for (let t = 0; t < 300 && !g.cars.every((c) => c.done); t += 1 / 30) g.step(1 / 30);
    expect(g.cars.every((c) => c.done)).toBe(true);
    expect(g.view().track).toBe(track);
  }, 30000);
});

describe('Monaco e Suzuka', () => {
  it('hanno la loro bandiera; a Monaco c’è il tunnel, a Suzuka il ponte', () => {
    expect([TRACKS.monaco.flag, TRACKS.suzuka.flag]).toEqual(['mc', 'jp']);
    setTrack('monaco');
    expect(TRACK.some((p) => p.tunnel)).toBe(true);
    setTrack('suzuka');
    expect(TRACK.some((p) => p.z === 1)).toBe(true);
  });
});

it('Zandvoort: sulle sopraelevate si tiene di più', () => {
  setTrack('zandvoort');
  const lateral = (bank) => {
    const i = TRACK.findIndex((p) => p.bank), p = TRACK[i];
    const c = makeCar(1, { x: p.x, y: p.y, a: p.a, i, prog: i });
    c.a += 0.6; c.vx = p.tx * 400; c.vy = p.ty * 400;
    p.bank = bank;
    stepCar(c, { g: 1 }, DT);
    p.bank = true;
    return Math.hypot(c.vx - p.tx * 400, c.vy - p.ty * 400);
  };
  expect(lateral(true)).toBeGreaterThan(lateral(false) * 1.1);
  expect(Object.keys(TRACKS).filter((id) => { setTrack(id); return TRACK.some((p) => p.bank); })).toEqual(['zandvoort', 'ovale']);
});

it('Spa: è la pista più lunga, e ai box ci si ferma', () => {
  const len = (id) => { setTrack(id); return N; };
  expect(Math.max(...ids.map(len))).toBe(len('spa'));
  const g = new Game([{ name: 'a', color: 0 }]);
  Object.assign(g, { track: 'spa', kind: 0, pits: true, laps: 10 });
  g.startRace();
  g.players[0].online = false;
  const stopped = new Set();
  for (let t = 0; t < 200; t += 1 / 60) { g.step(1 / 60); g.cars.forEach((c, i) => { if (c.service > 0) stopped.add(i); }); }
  expect(stopped.size).toBe(5);
});

it('Monaco: barriere a filo strada, aperte solo per i box', () => {
  setTrack('monaco');
  expect(WALL - WIDTH / 2).toBeLessThan(12);
  const game = new Game([{ name: 'a', color: 0 }]);
  Object.assign(game, { track: 'monaco', kind: 2, pits: true, laps: 10 });
  game.startRace();
  game.players[0].online = false;
  game.step(5);
  const stops = game.cars.map(() => 0), was = game.cars.map(() => false);
  for (let t = 0; t < 160; t += 1 / 60) {
    game.step(1 / 60);
    game.cars.forEach((c, i) => { if (c.service > 0 && !was[i]) stops[i]++; was[i] = c.service > 0; });
  }
  expect(Math.min(...stops.slice(1))).toBeGreaterThan(0);
});

describe('piste nuove', () => {
  it('sul ghiaccio si scivola e il computer frena prima', () => {
    expect(yard(1, 300, 1, 'ghiaccio', 0.6).slide).toBeGreaterThan(yard(1, 300, 1, 'asfalto', 0.6).slide + 0.05);
    setTrack('montagna');
    const share = TRACK.filter((p) => p.ice).length / N;
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.25);
  });
  it('a sorpresa: stesso numero stessa pista, numero nuovo a ogni gara', () => {
    const shape = (seed) => { surprise(seed); setTrack('sorpresa'); return TRACK.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' '); };
    const [a, b] = [newSurprise(), newSurprise()], first = shape(a);
    expect(shape(b)).not.toBe(first);
    expect(shape(a)).toBe(first);
    const g = new Game([{ name: 'a', color: 0 }, { name: 'b', color: 1 }]);
    g.action(0, { type: 'track', id: 'sorpresa' }); g.action(0, { type: 'qualify', on: true }); g.action(0, { type: 'go' });
    const seed = g.view().seed;
    g.action(0, { type: 'restart' });
    expect(g.view().seed).toBe(seed); // ricominciata a metà: la stessa
    g.finish(); g.action(0, { type: 'next' });
    expect(g.view().seed).toBe(seed); // dopo la qualifica si corre lì
    g.finish(); g.action(0, { type: 'restart' });
    expect(g.view().seed).not.toBe(seed); // rivincita: pista nuova
  });
  it('dieci piste a sorpresa: i robot arrivano in fondo', () => {
    for (let k = 0; k < 10; k++) {
      const g = new Game([{ name: 'a', color: 0 }]);
      Object.assign(g, { track: 'sorpresa', kind: k % CARS.length, laps: 1 });
      g.startRace(); g.setOnline(0, false);
      g.finish = () => {}; // si guardano tutte le auto fino in fondo
      for (let t = 0; t < 150 && !g.cars.every((c) => c.done); t += 1 / 30) g.step(1 / 30);
      expect(g.cars.filter((c) => c.done).length, `numero ${g.seed}`).toBe(5);
    }
  }, 30000);
});
