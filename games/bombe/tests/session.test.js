import { describe, it, expect } from 'vitest';
import { Host, Client } from '../src/session.js';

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
const setup = () => {
  const host = new Host({ id: 'h', name: 'Papà' });
  const join = (id) => {
    const [a, b] = pair();
    host.accept(a);
    const seen = { conn: b };
    seen.client = new Client({ conn: b, id, name: id, color: 0,
      onRoom: (r) => { seen.room = r; }, onState: (s) => { seen.state = s; }, onRefused: (r) => { seen.refused = r; } });
    return seen;
  };
  return { host, join };
};

describe('stanza', () => {
  it('serve almeno un avversario, anche robot', () => {
    const { host } = setup();
    host.start();
    expect(host.phase).toBe('lobby');
    host.setRobots(3);
    expect(host.lobbySeats()).toHaveLength(4);
    host.start();
    expect(host.phase).toBe('game');
  });
  it('i giocatori veri prendono il posto dei robot, massimo 4', () => {
    const { host, join } = setup();
    host.setRobots(3);
    join('a'); join('b'); join('c');
    expect(host.lobbySeats().filter((s) => s.robot)).toHaveLength(0);
    expect(new Set(host.lobbySeats().map((s) => s.color)).size).toBe(4);
    expect(join('d').refused).toBe('piena');
  });
  it('manda la situazione e riceve i comandi', () => {
    const { host, join } = setup();
    const a = join('a');
    host.start();
    host.tick(1); host.tick(1); host.tick(1); host.tick(0.1);
    a.client.input({ x: 0, y: -1, bomb: true });
    host.tick(0.05);
    host.publish();
    expect(a.state.phase).toBe('play');
    expect(a.state.bombs).toHaveLength(1);
    expect(a.state.bombs[0][2]).toBe(1);
  });
  it('a partita iniziata non entrano estranei, chi cade rientra', () => {
    const { host, join } = setup();
    const a = join('a');
    host.start();
    a.conn.close();
    expect(host.seats[1].online).toBe(false);
    expect(join('z').refused).toBe('in-gara');
    const back = join('a');
    expect(back.room.phase).toBe('game');
    expect(host.seats[1].online).toBe(true);
  });
});
