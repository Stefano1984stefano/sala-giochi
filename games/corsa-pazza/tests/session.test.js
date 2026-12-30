import { describe, it, expect } from 'vitest';
import { Host, Client, AFTER_WINNER_MS, COUNTDOWN_MS } from '../src/net/session.js';
import { makeCode, normalizeCode, cleanName } from '../src/net/protocol.js';

// Collegamento finto in memoria.
function pair() {
  const ends = [{}, {}];
  let open = true;
  const make = (i) => ({
    send: (m) => open && ends[1 - i].fn?.(structuredClone(m)),
    onMessage: (f) => { ends[i].fn = f; },
    onClose: (f) => { ends[i].close = f; },
    close: () => { if (!open) return; open = false; ends.forEach((e) => e.close?.()); },
  });
  return [make(0), make(1)];
}

function setup(now = { t: 1000 }) {
  const host = new Host({ id: 'h', name: 'Papà', color: 0, now: () => now.t });
  const join = (id, extra = {}) => {
    const [a, b] = pair();
    host.accept(a);
    const seen = { conn: b };
    seen.client = new Client({ conn: b, id, name: id, color: 0, now: () => now.t,
      onStart: (at) => { seen.startAt = at; }, onStates: (s) => { seen.states = s; },
      onRefused: (r) => { seen.refused = r; }, ...extra });
    return seen;
  };
  return { host, join, now };
}

describe('codici e nomi', () => {
  it('codice di 4 lettere senza I e O', () => {
    for (let i = 0; i < 200; i++) expect(makeCode()).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(normalizeCode(' ab-cd9 ')).toBe('ABCD');
  });
  it('pulisce il nome', () => {
    expect(cleanName('<b>Anna</b>')).toBe('bAnna/b');
    expect(cleanName('   ')).toBe('Giocatore');
  });
});

describe('stanza', () => {
  it('accetta fino a 4 giocatori con colori diversi', () => {
    const { host, join } = setup();
    ['a', 'b', 'c'].forEach((id) => join(id));
    expect(new Set(host.players.map((p) => p.color)).size).toBe(4);
    expect(join('d').refused).toBe('piena');
  });
  it('avvio uguale per tutti e posizioni inoltrate', () => {
    const { host, join } = setup();
    const a = join('a'), b = join('b');
    host.start();
    expect(a.startAt).toBe(1000 + COUNTDOWN_MS);
    a.client.state({ x: 1, y: 0, z: 5, yaw: 0 });
    a.client.state({ x: NaN, y: 0, z: 5, yaw: 0 });
    host.tick({ x: 0, y: 0, z: 2, yaw: 0 });
    expect(Object.keys(b.states).sort()).toEqual(['a', 'h']);
    expect(b.states.a.x).toBe(1);
    expect(Object.keys(a.states)).toEqual(['h']);
  });
  it('corregge la differenza tra gli orologi', () => {
    const now = { t: 1000 };
    const { host, join } = setup(now);
    const a = join('a', { now: () => now.t - 700 });
    host.start();
    expect(a.startAt).toBe(host.startAt - 700);
  });
  it('a gara iniziata non entrano estranei, ma chi è caduto può rientrare', () => {
    const { host, join } = setup();
    const a = join('a'); join('b');
    host.start();
    const slot = host.players.find((p) => p.id === 'a').slot;
    a.conn.close();
    expect(host.players.find((p) => p.id === 'a').online).toBe(false);
    expect(host.phase).toBe('race');
    expect(join('z').refused).toBe('in-gara');
    const back = join('a');
    expect(back.client.slot).toBe(slot);
    expect(back.startAt).toBe(host.startAt);
  });
  it('classifica quando arrivano tutti, poi rivincita', () => {
    const { host, join, now } = setup();
    const a = join('a');
    host.start();
    now.t = host.startAt + 60000;
    a.client.finish(55000);
    a.client.finish(10000); // il secondo invio è ignorato
    expect(host.phase).toBe('race');
    host.finish('h', 58000);
    expect(host.phase).toBe('results');
    expect(host.players.find((p) => p.id === 'a').time).toBe(55000);
    host.start();
    expect(host.phase).toBe('race');
    expect(host.players.every((p) => p.time === null)).toBe(true);
  });
  it('chiude la gara dopo il tempo concesso dal primo arrivo', () => {
    const { host, join, now } = setup();
    join('a');
    host.start();
    now.t = host.startAt + 50000;
    host.finish('h', 50000);
    now.t += AFTER_WINNER_MS;
    host.tick();
    expect(host.phase).toBe('results');
  });
  it('in sala d’attesa chi esce libera il posto', () => {
    const { host, join } = setup();
    join('a').conn.close();
    expect(host.players).toHaveLength(1);
  });
});

describe('torneo, squadre e banane', () => {
  const race = (host, now, times) => {
    host.start();
    now.t = host.startAt + 90000;
    for (const [id, t] of Object.entries(times)) host.finish(id, t);
  };
  it('somma i punti per 5 gare cambiando percorso, poi ricomincia', () => {
    const { host, join, now } = setup();
    join('a');
    host.setSettings({ tournament: true });
    const courses = [];
    for (let i = 0; i < 5; i++) {
      race(host, now, { h: 40000, a: 50000 });
      courses.push(host.course());
      expect(host.round).toBe(i + 1);
    }
    expect(courses).toEqual([0, 1, 2, 3, 4]);
    expect(host.players.map((p) => p.points)).toEqual([20, 15]);
    host.start();
    expect(host.round).toBe(1);
    expect(host.players.map((p) => p.points)).toEqual([0, 0]);
  });
  it('a metà torneo non entrano estranei ma si può rientrare', () => {
    const { host, join, now } = setup();
    const a = join('a');
    host.setSettings({ tournament: true });
    race(host, now, { h: 40000, a: 50000 });
    a.conn.close();
    host.start();
    expect(host.players).toHaveLength(2);
    expect(join('z').refused).toBe('in-gara');
    expect(join('a').startAt).toBe(host.startAt);
  });
  it('a squadre divide in modo equilibrato e richiede due squadre', () => {
    const { host, join } = setup();
    host.setSettings({ teams: true });
    host.start();
    expect(host.phase).toBe('lobby');
    ['a', 'b', 'c'].forEach((id) => join(id));
    expect(host.players.map((p) => p.team)).toEqual([0, 1, 0, 1]);
    host.switchTeam('a'); host.switchTeam('b');
    expect(host.canStart()).toBe(true);
    host.switchTeam('b'); host.switchTeam('c');
    expect(host.canStart()).toBe(false);
  });
  it('condivide le banane, al massimo due a testa', () => {
    const { host, join } = setup();
    const a = join('a'), b = join('b');
    host.start();
    for (const z of [10, 20, 30]) a.client.banana({ x: 0, y: 0, z });
    a.client.banana({ x: NaN, y: 0, z: 1 });
    expect(host.bananas.map((x) => x.z)).toEqual([20, 30]);
    b.client.eat(host.bananas[0].id);
    expect(host.bananas.map((x) => x.z)).toEqual([30]);
  });
});

describe('robot in gara', () => {
  it('riempiono i posti, non fanno scattare il conto alla rovescia e spariscono in sala d’attesa', () => {
    const { host, join, now } = setup();
    join('a');
    host.setSettings({ robots: 'normale' });
    host.start();
    expect(host.players.map((p) => !!p.bot)).toEqual([false, false, true, true]);
    expect(new Set(host.players.map((p) => p.color)).size).toBe(4);
    expect(new Set(host.players.map((p) => p.slot)).size).toBe(4);
    now.t = host.startAt + 60000;
    const deadline = host.deadline;
    host.finish('bot-0', 40000);
    expect(host.deadline).toBe(deadline);
    host.finish('h', 50000);
    host.finish('a', 55000);
    expect(host.phase).toBe('results');
    host.toLobby();
    expect(host.players).toHaveLength(2);
  });
  it('lasciano il posto a chi arriva dopo la gara', () => {
    const { host, join, now } = setup();
    host.setSettings({ robots: 'facile' });
    host.start();
    now.t = host.startAt + 60000;
    host.finish('h', 50000);
    expect(host.phase).toBe('results');
    expect(join('a').refused).toBeUndefined();
    expect(host.players.map((p) => p.id)).toEqual(['h', 'a']);
  });
  it('a squadre completano la squadra vuota', () => {
    const { host } = setup();
    host.setSettings({ teams: true, robots: 'normale' });
    host.start();
    expect(host.players.filter((p) => p.team === 0)).toHaveLength(2);
    expect(host.players.filter((p) => p.team === 1)).toHaveLength(2);
  });
});
