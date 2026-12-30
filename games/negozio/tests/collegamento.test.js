// Collegamento tra due giocatori: via diretta (PeerJS) e ripetitore di riserva.
// PeerJS e i broker MQTT sono finti e stanno in memoria; il protocollo MQTT è quello vero.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const net = vi.hoisted(() => ({ mode: 'blocked', peers: new Map(), subs: [], seen: [], where: [], down: new Set(), loseNext: false }));

vi.mock('peerjs', () => {
  const events = () => {
    const l = {};
    return { on: (n, f) => (l[n] ??= []).push(f), emit: (n, v) => (l[n] ?? []).forEach((f) => f(v)) };
  };
  const dcPair = () => {
    const ends = [events(), events()];
    ends.forEach((e, i) => Object.assign(e, {
      open: false,
      send: (m) => queueMicrotask(() => ends[1 - i].emit('data', structuredClone(m))),
      close: () => ends.forEach((x) => { if (x.open) { x.open = false; x.emit('close'); } }),
    }));
    return ends;
  };
  class Peer {
    constructor(a) {
      const ev = events();
      Object.assign(this, { on: ev.on, emit: ev.emit, destroyed: false, id: typeof a === 'string' ? a : null });
      setTimeout(() => {
        if (net.mode === 'nosignal') return this.emit('error', { type: 'network' });
        if (this.id) net.peers.set(this.id, this);
        this.emit('open');
      }, 5);
    }
    connect(id) {
      const [mine, theirs] = dcPair();
      setTimeout(() => {
        const host = net.peers.get(id);
        if (!host) return this.emit('error', { type: 'peer-unavailable' });
        if (net.mode !== 'direct') return; // il canale diretto non si apre mai
        host.emit('connection', theirs);
        mine.open = theirs.open = true;
        theirs.emit('open');
        mine.emit('open');
      }, 5);
      return mine;
    }
    reconnect() {}
    destroy() { this.destroyed = true; if (net.peers.get(this.id) === this) net.peers.delete(this.id); }
  }
  return { Peer };
});

// Broker MQTT finto: CONNECT, SUBSCRIBE, PUBLISH, PING.
class FakeSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.topics = new Set();
    setTimeout(() => {
      if (net.down.has(url)) return this.onerror?.();
      this.readyState = 1;
      this.onopen?.();
    }, 2);
  }
  reply(bytes) { setTimeout(() => this.readyState === 1 && this.onmessage?.({ data: Uint8Array.from(bytes).buffer }), 1); }
  send(data) {
    const type = data[0] >> 4;
    let i = 1;
    while (data[i++] & 128);
    const text = new TextDecoder();
    const topic = (at) => text.decode(data.subarray(at + 2, at + 2 + ((data[at] << 8) | data[at + 1])));
    if (type === 1) this.reply([0x20, 2, 0, 0]);
    else if (type === 8) { this.topics.add(topic(i + 2)); net.subs.push(this); this.reply([0x90, 3, 0, 1, 0]); }
    else if (type === 3) {
      const name = topic(i);
      net.seen.push(text.decode(data));
      net.where.push(this.url);
      if (net.loseNext && text.decode(data).includes('"k":"d"')) { net.loseNext = false; return; }
      for (const s of net.subs) if (s.url === this.url && s.topics.has(name)) s.reply(data);
    }
  }
  close() { this.readyState = 3; net.subs = net.subs.filter((s) => s !== this); }
}

const { createRoom, joinRoom } = await import('../src/comune/peer.js');
const { Host, Client } = await import('../src/comune/room.js');

beforeEach(() => {
  vi.stubGlobal('WebSocket', FakeSocket);
  Object.assign(net, { mode: 'blocked', subs: [], seen: [], where: [], down: new Set(), loseNext: false });
  net.peers.clear();
});
const open = [];
afterEach(async () => {
  open.splice(0).forEach((x) => x.destroy());
  await new Promise((r) => setTimeout(r, 400));
  vi.unstubAllGlobals();
});

const until = async (check, ms = 5000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('tempo scaduto');
    await new Promise((r) => setTimeout(r, 10));
  }
};
async function two() {
  const host = { got: [], closed: false };
  const room = await createRoom((c) => {
    host.conn = c;
    c.onMessage((m) => host.got.push(m));
    c.onClose(() => { host.closed = true; });
  });
  open.push(room);
  const link = await joinRoom(room.code);
  open.push(link);
  const guest = { conn: link.conn, got: [], closed: false, link };
  link.conn.onMessage((m) => guest.got.push(m));
  link.conn.onClose(() => { guest.closed = true; });
  return { room, host, guest };
}
const talk = async ({ host, guest }) => {
  guest.conn.send({ type: 'hello', name: 'Figlio' });
  await until(() => host.got.some((m) => m.type === 'hello'));
  for (let i = 0; i < 30; i++) host.conn.send({ type: 'n', i });
  host.conn.send({ type: 'grande', d: 'x'.repeat(50000) });
  await until(() => guest.got.some((m) => m.type === 'grande'));
  expect(guest.got.filter((m) => m.type === 'n').map((m) => m.i)).toEqual([...Array(30).keys()]);
  expect(guest.got.find((m) => m.type === 'grande').d.length).toBe(50000);
};

describe('collegamento tra due giocatori', () => {
  it('usa la via diretta quando funziona', async () => {
    net.mode = 'direct';
    const t = await two();
    await talk(t);
    expect(net.seen.some((s) => s.includes('"k":"d"'))).toBe(false);
  });

  it('se la via diretta è bloccata passa dal ripetitore', async () => {
    const t = await two();
    await talk(t);
    expect(net.seen.some((s) => s.includes('"k":"d"'))).toBe(true);
    expect(net.seen.join('')).not.toContain('Figlio'); // il broker vede solo dati cifrati
  }, 15000);

  it('funziona anche se il server di PeerJS non risponde', async () => {
    net.mode = 'nosignal';
    await talk(await two());
  }, 15000);

  it('basta un broker su due', async () => {
    net.down.add('wss://broker.hivemq.com:8884/mqtt');
    await talk(await two());
  }, 15000);

  it('preferisce il broker affidabile e raggruppa i messaggi ravvicinati', async () => {
    const t = await two();
    await talk(t);
    net.where.length = 0;
    for (let i = 0; i < 100; i++) t.guest.conn.send({ type: 'raffica', i });
    await until(() => t.host.got.filter((m) => m.type === 'raffica').length === 100);
    expect(net.where.length).toBeLessThan(5);
    expect(net.where.every((u) => u.includes('hivemq'))).toBe(true);
  }, 15000);

  it('se un pacchetto si perde chiude il canale invece di disallinearsi', async () => {
    const t = await two();
    await talk(t);
    net.loseNext = true;
    t.guest.conn.send({ type: 'perso' });
    await new Promise((r) => setTimeout(r, 200));
    t.guest.conn.send({ type: 'dopo' });
    await until(() => t.host.closed && t.guest.closed);
    expect(t.host.got.some((m) => m.type === 'dopo')).toBe(false);
  }, 15000);

  it('chi esce viene salutato', async () => {
    const t = await two();
    await talk(t);
    t.guest.link.destroy();
    await until(() => t.host.closed);
    expect(t.guest.closed).toBe(true);
  }, 15000);

  it('se chiude chi ha creato la stanza, l’altro se ne accorge', async () => {
    const t = await two();
    await talk(t);
    t.room.destroy();
    await until(() => t.guest.closed);
  }, 15000);

  it('codice sbagliato: stanza non trovata', async () => {
    await expect(joinRoom('ZZZZ')).rejects.toThrow('non-trovata');
  }, 15000);

  it('senza alcun collegamento: errore di rete', async () => {
    net.mode = 'nosignal';
    net.down.add('wss://broker.emqx.io:8084/mqtt').add('wss://broker.hivemq.com:8884/mqtt');
    await expect(joinRoom('ZZZZ')).rejects.toThrow('rete');
  }, 15000);


  it('il secondo giocatore entra in negozio, anche a gioco iniziato', async () => {
    let players = [];
    const { Game } = await import('../src/game.js');
    const host = new Host({ id: 'h', name: 'Papà', color: 0, createGame: (p) => new Game(p), minPlayers: 1, onRoom: () => {} });
    host.start();
    const room = await createRoom((conn) => host.accept(conn));
    const link = await joinRoom(room.code);
    open.push(room, link);
    new Client({ conn: link.conn, id: 'figlio', name: 'Figlio', color: 1, onRoom: (r) => { players = r.players; } });
    await until(() => players.length === 2);
    expect(host.players.map((p) => p.name)).toEqual(['Papà', 'Figlio']);
    expect(host.game.players[1].name).toBe('Figlio');
    host.stop?.();
  }, 15000);
});
