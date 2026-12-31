import { describe, it, expect } from 'vitest';
import { Game, DT, MAX_CARS, POINTS } from '../src/game.js';
import { CARS, MENU, gearsOf, gearTop, bestTyre, makeCar, stepCar, collide, drive } from '../src/physics.js';
import { TRACK, N, STEP, WALL, PIT, at, gridSlot, surfaceAt } from '../src/track.js';
import { Predictor } from '../src/predict.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ name: `G${i}`, color: i }));
const run = (g, secs, until = () => false) => { for (let t = 0; t < secs && !until(); t += 1 / 60) g.step(1 / 60); };
/** Gara in cui anche i posti dei giocatori li guida il computer. */
const robots = (opts = {}) => {
  const g = new Game(people(1));
  Object.assign(g, opts);
  g.action(0, { type: 'go' });
  g.players[0].online = false;
  return g;
};
const straight = (kind = 1, speed = 400) => {
  const c = makeCar(kind, gridSlot(0));
  c.vx = Math.cos(c.a) * speed; c.vy = Math.sin(c.a) * speed;
  return c;
};

describe('pista', () => {
  it('è un anello chiuso, con spazio tra un tratto e l’altro', () => {
    for (let i = 0; i < N; i++) expect(Math.hypot(at(i + 1).x - TRACK[i].x, at(i + 1).y - TRACK[i].y)).toBeLessThan(STEP * 1.3);
    let min = Infinity;
    for (let i = 0; i < N; i += 3) for (let j = i + 60; j < N; j += 3) {
      if (N - (j - i) < 60) continue;
      min = Math.min(min, Math.hypot(TRACK[i].x - TRACK[j].x, TRACK[i].y - TRACK[j].y));
    }
    expect(min).toBeGreaterThan(WALL * 2);
  });
  it('conosce le superfici', () => {
    expect(surfaceAt(20, 0)).toBe('asfalto');
    expect(surfaceAt(20, -(PIT.near + 30))).toBe('asfalto');
    expect(surfaceAt(20, 150)).toBe('erba');
  });
});

describe('guida', () => {
  it('sterzando forte le gomme slittano: l’auto punta più avanti di dove va', () => {
    const c = straight(2, 550);
    let slip = 0;
    for (let t = 0; t < 0.6; t += DT) { stepCar(c, { s: 1, g: 1, b: 0 }, DT); slip = Math.max(slip, c.slip); }
    expect(slip).toBeGreaterThan(0.2);
    expect(Math.abs(Math.atan2(c.vy, c.vx) - c.a)).toBeGreaterThan(0.05);
  });
  it('il freno rallenta e sull’erba si va più piano', () => {
    const c = straight();
    for (let t = 0; t < 0.4; t += DT) stepCar(c, { b: 1 }, DT);
    expect(Math.hypot(c.vx, c.vy)).toBeLessThan(250);
    const grass = straight(1, 500);
    for (let t = 0; t < 0.8; t += DT) { grass.surf = 'erba'; stepCar(grass, { g: 1 }, DT); }
    expect(Math.hypot(grass.vx, grass.vy)).toBeLessThan(420);
  });
  it('con il muso contro le barriere e il gas premuto ci si libera da soli', () => {
    const p = at(60);
    const c = makeCar(1, { x: p.x + p.nx * (WALL - 30), y: p.y + p.ny * (WALL - 30), a: p.a + Math.PI / 2, i: 60, prog: 60 });
    for (let t = 0; t < 5; t += DT) stepCar(c, { s: 0, g: 1, b: 0 }, DT);
    expect(c.prog).toBeGreaterThan(75);
  });
  it('i contatti spingono senza fermare, e la leggera si sposta di più', () => {
    const a = straight(0, 300), b = straight(2, 300);
    b.x = a.x; b.y = a.y + 14;
    const before = [a.y, b.y];
    collide([a, b]);
    expect(Math.abs(a.y - before[0])).toBeGreaterThan(Math.abs(b.y - before[1]));
    expect(Math.hypot(a.vx, a.vy)).toBeGreaterThan(280);
  });
});

describe('griglia e scelte', () => {
  it('in pista ci sono 5 auto, e le auto del computer si scelgono', () => {
    for (let n = 1; n <= 5; n++) expect(new Game(people(n)).grid()).toHaveLength(MAX_CARS);
    const solo = new Game(people(1));
    for (let n = 0; n <= 4; n++) { solo.action(0, { type: 'bots', n }); expect(solo.grid()).toHaveLength(1 + n); }
    for (const n of [5, -1, 1.5, '2', true]) solo.action(0, { type: 'bots', n });
    expect(solo.bots).toBe(4);
    const g = new Game(people(2));
    g.action(0, { type: 'bots', n: 1 });
    expect(g.grid()).toHaveLength(3);
    g.action(0, { type: 'bots', n: 4 });
    g.addPlayer(2, { name: 'G2', color: 2 }); // un amico in più prende il posto di un’auto del computer
    expect(g.grid()).toHaveLength(5);
    expect(g.grid().slice(3).map((c) => c.name)).toEqual(['Turbo', 'Saetta']);
  });
  it('senza auto del computer corrono solo i giocatori', () => {
    const g = new Game(people(2));
    g.action(0, { type: 'bots', n: 0 });
    expect(g.grid().map((c) => c.name)).toEqual(['G0', 'G1']);
    g.action(0, { type: 'go' });
    expect(g.cars).toHaveLength(2);
  });
  it('cinque giocatori: nessun robot, colori tutti diversi', () => {
    const g = new Game(people(5));
    expect(g.grid().map((c) => c.name)).toEqual(['G0', 'G1', 'G2', 'G3', 'G4']);
    expect(new Set(new Game(people(2)).grid().map((c) => c.color)).size).toBe(5);
  });
  it('categoria, giri, soste e robot li sceglie solo chi crea la gara', () => {
    const g = new Game(people(2));
    for (const a of [{ type: 'pits', on: true }, { type: 'bots', n: 0 }, { type: 'laps', n: 10 }, { type: 'class', kind: 0 }, { type: 'go' }]) g.action(1, a);
    expect([g.pits, g.bots, g.laps, g.kind, g.phase]).toEqual([false, 4, 3, 1, 'scelta']);
    g.action(0, { type: 'class', kind: 9 });
    g.action(0, { type: 'laps', n: 7 });
    expect([g.kind, g.laps]).toEqual([1, 3]);
  });
  it.each([0, 1, 2])('categoria %i: in pista ci sono solo auto di quella', (kind) => {
    const g = new Game(people(2));
    g.action(0, { type: 'class', kind });
    g.action(0, { type: 'go' });
    expect(g.cars.map((c) => c.kind)).toEqual(Array(5).fill(kind));
  });
});

describe('gara', () => {
  it('parte dopo il semaforo', () => {
    const g = new Game(people(1));
    g.action(0, { type: 'go' });
    const x = g.cars[0].x;
    g.action(0, { type: 'in', s: 0, g: 1, n: 1 });
    run(g, 3.9);
    expect(g.cars[0].x).toBe(x);
    run(g, 1);
    expect(g.phase).toBe('gara');
    expect(g.cars[0].x).toBeGreaterThan(x);
  });
  it.each([0, 1, 2])('i robot (bravura %i) finiscono la gara restando in pista', (level) => {
    const g = robots({ level });
    let off = 0, frames = 0;
    run(g, 200, () => { frames++; off += g.cars.filter((c) => c.surf === 'erba' || c.surf === 'ghiaia').length; return !!g.cars[0].done; });
    expect(g.cars[0].lap).toBe(3);
    expect(off / frames).toBeLessThan(0.1);
    expect(g.cars[0].done).toBeGreaterThan(50);
  });
});

describe('campionato', () => {
  // I giocatori restano collegati, ma i comandi li dà il pilota automatico.
  const race = (g, secs = 150) => run(g, secs, () => {
    g.players.forEach((_, i) => { if (g.cars[i]) g.cars[i].input = drive(g.cars[i], g.cars, 2, 1 / 60); });
    return g.phase === 'fine';
  });
  const cup = (n = 1, races = 3) => {
    const g = new Game(people(n));
    g.action(0, { type: 'cup', n: races });
    expect(g.laps).toBe(1);
    g.action(0, { type: 'go' });
    return g;
  };
  it('tre gare con piste e mezzi diversi, punti e distacchi sommati, poi la coppa', () => {
    const g = cup(), seen = [], gaps = Array(5).fill(0), points = Array(5).fill(0);
    for (let k = 0; k < 3; k++) {
      race(g);
      const v = JSON.parse(JSON.stringify(g.view()));
      seen.push([v.track, v.kind]);
      v.results.forEach((r, p) => { points[r.i] += POINTS[p]; gaps[r.i] += r.gap; });
      expect(v.results[0].gap).toBe(0);
      expect(v.results.every((r, p) => !p || r.gap >= v.results[p - 1].gap)).toBe(true);
      expect(v.clock).toBeGreaterThan(12); // gara vera, non finita subito
      expect(v.results.at(-1).gap).toBeGreaterThan(0); // i primi due possono arrivare insieme
      expect(v.cup.done).toBe(k + 1);
      expect(!!v.cup.next).toBe(k < 2);
      if (k === 2) {
        for (const e of v.cup.table) { expect(e.points).toBe(points[e.seat]); expect(e.gap).toBeCloseTo(gaps[e.seat], 5); }
        expect(v.cup.table.every((e, p) => !p || v.cup.table[p - 1].points >= e.points)).toBe(true);
      } else g.action(0, { type: 'next' });
    }
    expect(new Set(seen.map((s) => s[0])).size).toBe(3);
    expect(new Set(seen.map((s) => s[1])).size).toBe(3);
    g.action(0, { type: 'next' }); // un campionato nuovo riparte da zero
    expect([g.cup.done, g.cup.table.every((e) => e.points === 0)]).toEqual([0, true]);
  }, 30000);
  it('a pari punti vince chi ha meno secondi di distacco', () => {
    const g = cup();
    g.cup.table.forEach((e, i) => Object.assign(e, { points: i < 2 ? 17 : 5, gap: i ? 3.2 : 8 }));
    expect(g.standings().slice(0, 2).map((e) => e.seat)).toEqual([1, 0]);
  });
  it('ricominciare una gara non dà punti due volte, e finita la gara non si può', () => {
    const g = cup();
    race(g, 8);
    expect(g.phase).toBe('gara');
    g.action(0, { type: 'restart' });
    expect([g.phase, g.cup.done]).toEqual(['semaforo', 0]);
    race(g);
    g.action(0, { type: 'restart' });
    expect([g.phase, g.cup.done]).toEqual(['fine', 1]);
    expect(g.cup.table.reduce((s, e) => s + e.points, 0)).toBe(26);
  });
  it('chi entra a metà prende il posto di un’auto del computer; gli altri tengono i loro punti', () => {
    const g = cup();
    race(g);
    const before = g.cup.table.map((e) => ({ ...e }));
    g.addPlayer(1, { name: 'Nuovo', color: before[3].color });
    g.action(0, { type: 'next' });
    expect(g.cars.map((c) => c.name)).toEqual(['G0', 'Nuovo', ...before.slice(2).map((e) => e.name)]);
    expect(new Set(g.cars.map((c) => c.color)).size).toBe(5);
    expect(g.cup.table.map((e) => e.points)).toEqual(before.map((e) => e.points));
  });
  it('interrompendo si torna alla scelta di prima', () => {
    const g = new Game(people(2));
    g.action(0, { type: 'track', id: 'monaco' });
    g.action(0, { type: 'cup', n: 5 });
    g.action(1, { type: 'cup', n: 0 });
    g.action(0, { type: 'cup', n: 4 });
    expect(g.cups).toBe(5);
    g.action(0, { type: 'go' });
    g.action(0, { type: 'again' });
    expect([g.phase, g.cup, g.track, g.kind]).toEqual(['scelta', null, 'monaco', 1]);
  });
});

describe('eliminazione', () => {
  const drivers = (g) => g.players.forEach((_, i) => { if (g.cars[i]) g.cars[i].input = drive(g.cars[i], g.cars, 2, 1 / 60); });
  it('a ogni giro esce l’ultimo, finché ne resta uno', () => {
    const g = new Game(people(5)), out = [];
    g.action(0, { type: 'elim' });
    g.action(0, { type: 'go' });
    run(g, 200, () => {
      drivers(g);
      for (const { msg } of g.outbox.splice(0)) if (msg.type === 'out') { out.push(msg.seat); expect(g.cars[msg.seat].lap).toBeLessThanOrEqual(out.length); }
      return g.phase === 'fine';
    });
    expect(g.phase).toBe('fine');
    expect(out).toHaveLength(4);
    expect(g.results.map((r) => r.i).slice(1)).toEqual([...out].reverse());
    expect(g.results.map((r) => r.out)).toEqual([0, 4, 3, 2, 1]);
    expect([g.view().laps, g.view().knock]).toEqual([4, true]);
  });
  it('chi è fuori non si muove, non si tocca e la gara va avanti', () => {
    const g = new Game(people(2));
    g.action(0, { type: 'elim' });
    g.action(0, { type: 'go' });
    run(g, 40, () => { drivers(g); g.cars[1].input = { s: 0, g: 0, b: 0 }; return !!g.cars[1].out; });
    expect(g.cars[1].out).toBe(1);
    const x = g.cars[1].x;
    run(g, 2, () => { drivers(g); g.cars[1].input = { s: 0, g: 1, b: 0 }; return false; });
    expect([g.cars[1].x, g.phase]).toEqual([x, 'gara']);
    expect(g.ranking().at(-1)).toBe(1);
  });
  it('due auto ferme non bloccano la gara: escono una per giro', () => {
    const g = new Game(people(3));
    g.action(0, { type: 'elim' });
    g.action(0, { type: 'bots', n: 0 });
    g.action(0, { type: 'go' });
    run(g, 120, () => { drivers(g); for (const i of [1, 2]) g.cars[i].input = { s: 0, g: 0, b: 0 }; return g.phase === 'fine'; });
    expect(g.results.map((r) => r.out)).toEqual([0, 2, 1]);
  });
  it('da soli senza computer è una gara normale; il campionato la spegne', () => {
    const g = new Game(people(1));
    g.action(0, { type: 'elim' });
    g.action(0, { type: 'bots', n: 0 });
    g.action(0, { type: 'go' });
    expect([g.knock, g.total]).toEqual([false, 3]);
    g.action(0, { type: 'again' });
    g.action(0, { type: 'cup', n: 3 });
    expect([g.elim, g.cups]).toEqual([false, 3]);
  });
});

describe('pioggia', () => {
  it('sul bagnato si tiene meno e si frena più lunghi', () => {
    const go = (wet, input) => { const c = Object.assign(straight(1, 450), { wet }); for (let t = 0; t < 0.5; t += DT) stepCar(c, input, DT); return c; };
    const speed = (c) => Math.hypot(c.vx, c.vy);
    expect(speed(go(true, { b: 1 }))).toBeGreaterThan(speed(go(false, { b: 1 })) + 25);
    expect(go(true, { s: 1, g: 1 }).slip).toBeGreaterThan(go(false, { s: 1, g: 1 }).slip);
  });
  it('il computer arriva in fondo anche sotto l’acqua, più piano', () => {
    const lap = (meteo) => { const g = new Game(people(1)); g.action(0, { type: 'meteo', n: meteo }); g.action(0, { type: 'go' }); g.phase = 'gara'; g.cars[0].input = { g: 0 }; run(g, 150, () => g.cars.slice(1).every((c) => c.done)); expect(g.view().rain).toBe(meteo === 1); return Math.min(...g.cars.slice(1).map((c) => c.best)); };
    expect(lap(1)).toBeGreaterThan(lap(0) * 1.05);
  });
});

describe('ricominciare e cambiare gara', () => {
  const racing = () => {
    const g = new Game(people(3));
    g.action(0, { type: 'laps', n: 1 });
    g.action(0, { type: 'go' });
    run(g, 6);
    expect(g.phase).toBe('gara');
    return g;
  };
  it('si ricomincia a gara in corso, con le stesse scelte e gli stessi giocatori', () => {
    const g = racing(), race = g.view().race;
    g.action(0, { type: 'restart' });
    expect([g.phase, g.clock, g.laps, g.view().race]).toEqual(['semaforo', 0, 1, race + 1]);
    expect(g.cars.map((c) => c.name).slice(0, 3)).toEqual(['G0', 'G1', 'G2']);
    expect(g.cars.every((c) => c.lap === 0 && c.vx === 0)).toBe(true);
    run(g, 5);
    expect(g.phase).toBe('gara');
  });
  it('si torna alla scelta e si cambia pista, sempre con gli stessi giocatori', () => {
    const g = racing();
    g.action(0, { type: 'again' });
    expect([g.phase, g.cars.length, g.players.length]).toEqual(['scelta', 0, 3]);
    g.action(0, { type: 'track', id: 'spa' });
    g.action(0, { type: 'go' });
    expect([g.phase, g.view().track, g.cars.length]).toEqual(['semaforo', 'spa', 5]);
  });
  it('lo può fare solo chi ha creato la gara', () => {
    const g = racing();
    g.action(1, { type: 'restart' });
    g.action(2, { type: 'again' });
    expect([g.phase, g.race]).toEqual(['gara', 1]);
  });
});

describe('classifica', () => {
  it('si può correre anche un giro solo', () => {
    const g = new Game(people(1));
    g.action(0, { type: 'laps', n: 1 });
    g.action(0, { type: 'pits', on: true });
    g.action(0, { type: 'go' });
    g.players[0].online = false;
    run(g, 100, () => g.cars.every((c) => c.done));
    expect(g.laps).toBe(1);
    expect(g.cars.every((c) => c.done > 15 && c.lap === 1 && c.best === c.done)).toBe(true);
  });
  it('la gara finisce quando arrivano i giocatori', () => {
    const g = new Game(people(1));
    g.action(0, { type: 'go' });
    run(g, 4.1);
    Object.assign(g.cars[0], { x: at(-2).x, y: at(-2).y, a: at(-2).a, i: N - 2, prog: 3 * N - 2 });
    g.cars[0].lap = 2;
    g.action(0, { type: 'in', g: 1, n: 1 });
    run(g, 3, () => g.phase === 'fine');
    expect(g.phase).toBe('fine');
    expect(g.results[0].name).toBe('G0');
    g.action(0, { type: 'again' });
    expect(g.phase).toBe('scelta');
  });
});

describe('le categorie sono diverse', () => {
  const lap = (kind, level) => {
    const g = robots({ kind, level, bots: 0 });
    run(g, 200, () => !!g.cars[0].done);
    return g.cars[0].best;
  };
  it('la F1 è la più veloce di tutte, davanti alla F2', () => {
    const f1 = CARS.findIndex((c) => c.id === 'f1');
    expect(CARS[0].id).toBe('f2');
    expect(lap(f1, 1)).toBeLessThan(lap(0, 1) * 0.92);
    expect(MENU[0]).toBe(f1);
    expect([...MENU].sort()).toEqual([...CARS.keys()]);
  });
  it('la F2 è nettamente più veloce di turismo e stock car', () => {
    const [mono, turismo, stock] = [0, 1, 2].map((k) => lap(k, 1));
    expect(mono).toBeLessThan(turismo - 3);
    expect(mono).toBeLessThan(stock - 3);
  });
  it('la F2 tiene la curva molto più della stock car', () => {
    const turned = (kind) => { // quanto ha girato la traiettoria in mezzo secondo, a pari velocità
      const c = straight(kind, 450);
      const before = Math.atan2(c.vy, c.vx);
      for (let t = 0; t < 0.5; t += DT) stepCar(c, { s: 1, g: 1 }, DT);
      return Math.abs(Math.atan2(Math.sin(Math.atan2(c.vy, c.vx) - before), Math.cos(Math.atan2(c.vy, c.vx) - before)));
    };
    expect(turned(0)).toBeGreaterThan(turned(2) * 1.6);
  });
});

describe('soste ai box', () => {
  it('senza l’opzione niente si consuma', () => {
    const g = robots();
    run(g, 40);
    expect(g.cars.every((c) => c.fuel === 1 && c.wear === 0)).toBe(true);
  });
  it('gomme e benzina calano; a secco si va piano', () => {
    const c = straight(); c.pits = true;
    for (let t = 0; t < 1; t += DT) stepCar(c, { g: 1 }, DT);
    expect(c.fuel).toBeLessThan(1);
    expect(c.wear).toBeGreaterThan(0);
    c.fuel = 0;
    for (let t = 0; t < 2.5; t += DT) stepCar(c, { g: 1 }, DT);
    expect(Math.hypot(c.vx, c.vy)).toBeLessThan(230);
  });
  it('nella corsia dei box ci si ferma, si fa il pieno e si cambiano le gomme', () => {
    const p = at(2), mid = -(PIT.near + PIT.far) / 2;
    const c = makeCar(1, { x: p.x + p.nx * mid, y: p.y + p.ny * mid, a: p.a, i: 2, prog: 2 });
    Object.assign(c, { pits: true, fuel: 0.2, wear: 0.9, vx: Math.cos(p.a) * 200, vy: Math.sin(p.a) * 200 });
    let stopped = false;
    for (let t = 0; t < 7; t += DT) { stepCar(c, { g: 1 }, DT); if (c.service > 0) stopped = true; }
    expect(stopped).toBe(true);
    expect(c.fuel).toBeGreaterThan(0.85);
    expect(c.wear).toBeLessThan(0.2);
  });
  it('nelle gare lunghe i robot si fermano da soli e non restano a secco', () => {
    const g = robots({ pits: true, laps: 10 });
    let stops = 0, dry = 0, was = false;
    run(g, 600, () => { const s = g.cars[0].service > 0; if (s && !was) stops++; was = s; dry += g.cars.filter((c) => c.fuel <= 0).length; return !!g.cars[0].done; });
    expect(g.cars[0].lap).toBe(10);
    expect(stops).toBeGreaterThanOrEqual(1);
    expect(dry).toBe(0);
  });
});

describe('predizione sul telefono', () => {
  it('la propria auto si muove subito e resta vicina a quella dell’arbitro', () => {
    const g = new Game(people(2));
    g.action(0, { type: 'go' });
    run(g, 4.1);
    const p = new Predictor();
    let worst = 0, time = 0, jumps = 0, last = null;
    const late = [];
    for (let k = 0; k < 240; k++) {
      time += 1 / 60;
      const mine = { s: k > 90 && k < 120 ? 1 : 0, g: 1, b: 0 };
      if (k % 6 === 0) late.push({ at: k + 6, n: p.input(mine, time), mine });
      for (const m of late) if (m.at === k) g.action(1, { type: 'in', ...m.mine, n: m.n });
      g.step(1 / 60);
      p.advance(1 / 60, mine);
      const now = p.shown()[1];
      last = now ? { x: now.x + now.ox, y: now.y + now.oy } : null;
      if (k % 3 === 0) p.snapshot(JSON.parse(JSON.stringify(g.view())), 1, time);
      const s = p.shown()[1];
      if (k > 60 && last) jumps = Math.max(jumps, Math.hypot(s.x + s.ox - last.x, s.y + s.oy - last.y));
      if (k > 60) worst = Math.max(worst, Math.hypot(p.cars[1].x + p.cars[1].ox - g.cars[1].x, p.cars[1].y + p.cars[1].oy - g.cars[1].y));
    }
    expect(worst).toBeLessThan(120);
    expect(jumps).toBeLessThan(4); // l'arrivo di una fotografia non fa saltare l'auto
  });
});

describe('distacchi', () => {
  it('ogni auto sa di quanti secondi è dietro a quella che la precede', () => {
    const g = robots();
    run(g, 20);
    const v = g.view();
    expect(v.cars[v.order[0]].gap).toBeNull();
    for (const i of v.order.slice(1)) {
      expect(v.cars[i].gap.s).toBeGreaterThanOrEqual(0);
      expect(v.cars[i].gap.s).toBeLessThan(8);
    }
  });
  it('il doppiato ha il distacco in giri', () => {
    const g = robots();
    run(g, 6);
    g.cars[0].prog += N * 2;
    const v = g.view();
    expect(v.cars[v.order[1]].gap.laps).toBeGreaterThanOrEqual(1);
  });
});

describe('livello difficile', () => {
  const bestBot = (level) => {
    const g = new Game(people(1));
    Object.assign(g, { level });
    g.action(0, { type: 'go' });
    g.players[0].online = false;
    run(g, 120, () => g.cars.every((c) => c.done));
    return Math.min(...g.cars.slice(1).map((c) => c.best));
  };
  it('le auto del computer sono almeno il 10% più veloci che a normale', () => {
    expect(bestBot(2)).toBeLessThan(bestBot(1) * 0.9);
  });
  it('la spinta in più va solo al computer, mai ai giocatori', () => {
    const g = new Game(people(1));
    g.action(0, { type: 'level', n: 2 });
    g.action(0, { type: 'go' });
    run(g, 8);
    expect(g.cars[0].boost).toBe(1);
    expect(g.cars[1].boost).toBeGreaterThan(1);
  });
});

describe('partenza lampo e cambio', () => {
  const start = (press) => {
    const g = new Game([{ name: 'A', color: 0 }]);
    g.action(0, { type: 'bots', n: 0 });
    g.action(0, { type: 'go' });
    while (g.phase === 'semaforo') { g.action(0, { type: 'in', s: 0, g: 1, b: 0, p: g.countdown <= press ? 1 : 0 }); g.step(1 / 60); }
    g.step(1 / 60);
    return g.cars[0];
  };
  it('gas all\'ultimo momento: si scatta', () => expect(start(0.5).turbo).toBeGreaterThan(0.5));
  it('gas troppo presto: le ruote pattinano', () => { const c = start(3); expect(c.stall).toBeGreaterThan(0.5); expect(c.turbo).toBe(0); });
  it('senza gas niente', () => { const c = start(-1); expect([c.stall, c.turbo]).toEqual([0, 0]); });
  it('a mano la prima non supera il suo limite', () => {
    const c = makeCar(7, gridSlot(0));
    for (let i = 0; i < 240; i++) stepCar(c, { s: 0, g: 1, b: 0, m: 1 }, 1 / 120);
    expect(Math.hypot(c.vx, c.vy)).toBeLessThan(gearTop(7, 1) + 5);
    expect(c.gear).toBe(1);
  });
  it('il kart ha una marcia sola e la F1 resta la prima del menu', () => {
    expect(gearsOf(CARS.findIndex((c) => c.id === 'kart'))).toBe(1);
    expect(CARS[MENU[0]].id).toBe('f1');
    expect(MENU).toHaveLength(CARS.length);
  });
});

describe('gomme e meteo', () => {
  const lap = (tyre, water) => {
    const c = makeCar(7, gridSlot(0)); // di traverso: quanto scivola ancora dopo un attimo
    Object.assign(c, { pits: true, tyre, wet: water, vx: -400 * Math.sin(c.a), vy: 400 * Math.cos(c.a) });
    for (let i = 0; i < 10; i++) stepCar(c, { s: 0, g: 0, b: 0 }, 1 / 120);
    return Math.abs(c.vy * Math.cos(c.a) - c.vx * Math.sin(c.a));
  };
  it('le gomme giuste tengono di più', () => {
    expect(lap(1, 0)).toBeLessThan(lap(5, 0));
    expect(lap(5, 1)).toBeLessThan(lap(1, 1));
    expect([bestTyre(0), bestTyre(0.5), bestTyre(1)]).toEqual([2, 4, 5]);
  });
  it('al via si montano le gomme scelte, o quelle adatte al tempo', () => {
    const g = new Game(people(2));
    g.action(0, { type: 'pits', on: true });
    g.action(0, { type: 'meteo', n: 1 });
    g.action(0, { type: 'go' });
    g.action(1, { type: 'in', s: 0, g: 0, b: 0, k: 4 });
    g.step(1 / 60);
    expect([g.cars[0].tyre, g.cars[1].tyre, g.cars[2].tyre]).toEqual([5, 4, 5]);
  });
  it('col tempo variabile la pista si bagna e si asciuga', () => {
    const g = new Game(people(1));
    g.action(0, { type: 'meteo', n: 3 });
    g.action(0, { type: 'go' });
    g.phase = 'gara';
    g.water = 0; g.sky = { to: 0, in: 0 };
    for (let i = 0; i < 1200; i++) g.weather(1 / 120);
    expect(g.water).toBeGreaterThan(0.3);
    expect(g.cars.every((c) => c.wet === g.water)).toBe(true);
    expect(g.outbox.some((o) => o.msg.type === 'weather' && o.msg.up)).toBe(true);
  });
});
