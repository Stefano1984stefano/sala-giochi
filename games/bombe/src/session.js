// Stanza: chi la crea fa girare la partita e manda a tutti la situazione.
import { MAX_PLAYERS, cleanName } from './protocol.js';
import { Match } from './game.js';
import { createBot } from './bot.js';

const ROBOT_NAMES = ['Bit', 'Vite', 'Molla'];

export class Host {
  constructor({ id, name, color = 0, onRoom = () => {}, onState = () => {}, random = Math.random }) {
    Object.assign(this, { id, onRoom, onState, random });
    this.humans = [{ id, name: cleanName(name), color, online: true }];
    this.conns = new Map();
    this.inputs = new Map();
    this.robots = 0;
    this.arena = 'turno';
    this.phase = 'lobby'; // lobby | game
    this.match = null;
    this.seats = [];
    this.pending = [];
  }

  freeColor(wanted) {
    const used = new Set(this.humans.map((p) => p.color));
    return Number.isInteger(wanted) && wanted >= 0 && wanted < 4 && !used.has(wanted)
      ? wanted : [0, 1, 2, 3].find((c) => !used.has(c)) ?? 0;
  }

  lobbySeats() {
    const colors = new Set(this.humans.map((p) => p.color));
    const free = [0, 1, 2, 3].filter((c) => !colors.has(c));
    const robots = Math.min(this.robots, MAX_PLAYERS - this.humans.length);
    return [
      ...this.humans.map((p) => ({ ...p, robot: false })),
      ...free.slice(0, robots).map((color, i) => ({ id: `robot${i}`, name: ROBOT_NAMES[i], color, robot: true, online: true })),
    ];
  }

  room() { return { type: 'room', phase: this.phase, seats: this.phase === 'game' ? this.seats : this.lobbySeats(), robots: this.robots, arena: this.arena }; }
  send(msg) { for (const c of this.conns.values()) c.send(msg); }
  changed() { const r = this.room(); this.send(r); this.onRoom(r); }

  accept(conn) {
    let pid = null;
    conn.onMessage((m) => {
      if (!m || typeof m !== 'object') return;
      if (m.type === 'hello') {
        if (typeof m.id !== 'string' || m.id.length > 40 || m.id === this.id || m.id.startsWith('robot')) return conn.close();
        let p = this.humans.find((q) => q.id === m.id);
        if (!p) {
          const reason = this.phase === 'game' ? 'in-gara' : this.humans.length >= MAX_PLAYERS ? 'piena' : null;
          if (reason) return conn.send({ type: 'refused', reason });
          p = { id: m.id, name: cleanName(m.name), color: this.freeColor(m.color), online: true };
          this.humans.push(p);
        }
        pid = p.id;
        p.online = true;
        this.seatOnline(pid, true);
        const old = this.conns.get(pid);
        this.conns.set(pid, conn);
        if (old && old !== conn) old.close();
        this.changed();
      } else if (pid && this.conns.get(pid) === conn && m.type === 'input') {
        this.input(pid, m);
      }
    });
    conn.onClose(() => {
      if (!pid || this.conns.get(pid) !== conn) return;
      this.conns.delete(pid);
      this.inputs.delete(pid);
      if (this.phase === 'lobby') this.humans = this.humans.filter((p) => p.id !== pid);
      else {
        this.humans.find((p) => p.id === pid).online = false;
        this.seatOnline(pid, false);
      }
      this.changed();
    });
  }

  seatOnline(id, online) {
    const s = this.seats.find((q) => q.id === id);
    if (s) s.online = online;
  }

  input(id, m) {
    const clamp = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    const before = this.inputs.get(id);
    this.inputs.set(id, { x: clamp(m.x), y: clamp(m.y), bomb: !!m.bomb || !!before?.bomb, boom: !!m.boom || !!before?.boom });
  }

  setRobots(n) {
    if (this.phase !== 'lobby') return;
    this.robots = Math.max(0, Math.min(3, n | 0));
    this.changed();
  }

  setArena(a) {
    if (this.phase !== 'lobby') return;
    this.arena = a;
    this.changed();
  }

  canStart() { return this.lobbySeats().length >= 2; }

  start() {
    if (this.phase === 'lobby') {
      if (!this.canStart()) return;
      this.seats = this.lobbySeats();
    } else if (this.match?.phase !== 'matchEnd') return;
    this.phase = 'game';
    this.bots = this.seats.map((s) => (s.robot ? createBot(this.random) : null));
    this.match = new Match(this.seats.length, this.random, this.arena);
    this.inputs.clear();
    this.changed();
  }

  toLobby() {
    this.phase = 'lobby';
    this.match = null;
    this.humans = this.humans.filter((p) => p.online);
    this.changed();
  }

  /** Avanza la partita. Chiamare spesso; i passi interni sono fissi. */
  tick(dt) {
    if (!this.match) return;
    const STEP = 1 / 60;
    this.left = Math.min(1, (this.left ?? 0) + dt);
    while (this.left >= STEP) {
      this.left -= STEP;
      const inputs = this.seats.map((s, i) => {
        if (s.robot) return this.bots[i](this.match, i, STEP);
        const input = this.inputs.get(s.id);
        if (!input) return null;
        const copy = { ...input };
        input.bomb = false;
        input.boom = false;
        return copy;
      });
      this.match.step(STEP, inputs);
    }
  }

  publish() {
    if (!this.match) return;
    const s = this.match.snapshot();
    const events = this.match.events.splice(0);
    this.send({ type: 'state', s, events });
    this.onState(s, events);
  }
}

export class Client {
  constructor({ conn, id, name, color, onRoom = () => {}, onState = () => {}, onRefused = () => {}, onClose = () => {} }) {
    this.conn = conn;
    conn.onMessage((m) => {
      if (m.type === 'room') onRoom(m);
      else if (m.type === 'state') onState(m.s, m.events);
      else if (m.type === 'refused') onRefused(m.reason);
    });
    conn.onClose(onClose);
    conn.send({ type: 'hello', id, name, color });
  }
  input(i) { this.conn.send({ type: 'input', ...i }); }
}
