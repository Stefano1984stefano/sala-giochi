// Logica delle stanze, indipendente da PeerJS. Una "conn" ha:
// send(msg), close(), onMessage(fn), onClose(fn).
// L'host è l'arbitro: assegna i posti, avvia la gara, inoltra le posizioni.
import { MAX_PLAYERS, cleanName, validState } from './protocol.js';
import { COURSES } from '../game/course.js';

export const COUNTDOWN_MS = 3500;
export const AFTER_WINNER_MS = 45000;
export const MAX_RACE_MS = 300000;
export const TOURNAMENT_ROUNDS = 5;
export const POINTS = [4, 3, 2, 1];
export const ROBOTS = ['no', 'facile', 'normale', 'difficile'];
export const BOT_NAMES = ['Robo Pino', 'Robo Lalla', 'Robo Tobia'];

/** Riempie i posti vuoti con i robot del computer. */
export function addBots(players, smallTeam = () => 0) {
  for (let i = 0; players.length < MAX_PLAYERS; i++) {
    const slot = [0, 1, 2, 3].find((s) => !players.some((q) => q.slot === s));
    const color = [0, 1, 2, 3].find((c) => !players.some((q) => q.color === c));
    players.push({ id: `bot-${i}`, name: BOT_NAMES[i], slot, color, online: true, time: null, points: 0, team: smallTeam(), bot: true });
  }
}

export class Host {
  constructor({ id, name, color, now = () => Date.now(), onChange = () => {}, onStart = () => {}, onStates = () => {} }) {
    Object.assign(this, { id, now, onChange, onStart, onStates });
    this.players = [{ id, name: cleanName(name), slot: 0, color: color | 0, online: true, time: null, points: 0, team: 0 }];
    this.conns = new Map();
    this.states = {};
    this.settings = { course: 0, tournament: false, teams: false, robots: 'no' };
    this.round = 1;
    this.bananas = [];
    this.bananaId = 0;
    this.phase = 'lobby'; // lobby | race | results
    this.startAt = 0;
    this.deadline = 0;
  }

  freeColor(wanted) {
    const used = new Set(this.players.map((p) => p.color));
    if (Number.isInteger(wanted) && wanted >= 0 && wanted < MAX_PLAYERS && !used.has(wanted)) return wanted;
    return [0, 1, 2, 3].find((c) => !used.has(c)) ?? 0;
  }

  accept(conn) {
    let playerId = null;
    conn.onMessage((m) => {
      if (!m || typeof m !== 'object') return;
      if (m.type === 'hello') {
        if (typeof m.id !== 'string' || m.id.length > 40 || m.id === this.id || m.id.startsWith('bot-')) return conn.close();
        let p = this.players.find((q) => q.id === m.id);
        if (!p) {
          const humans = this.players.filter((q) => !q.bot);
          const reason = this.phase === 'race' || this.midTournament() ? 'in-gara' : humans.length >= MAX_PLAYERS ? 'piena' : null;
          if (reason) { conn.send({ type: 'refused', reason }); return; }
          this.players = humans; // i robot lasciano il posto
          const slot = [0, 1, 2, 3].find((s) => !this.players.some((q) => q.slot === s));
          p = { id: m.id, name: cleanName(m.name), slot, color: this.freeColor(m.color), online: true, time: null, points: 0, team: this.smallTeam() };
          this.players.push(p);
          if (this.phase === 'results') this.phase = 'lobby';
        }
        playerId = p.id;
        p.online = true;
        const old = this.conns.get(p.id);
        this.conns.set(p.id, conn);
        if (old && old !== conn) old.close();
        conn.send({ type: 'welcome', slot: p.slot, now: this.now() });
        this.changed();
        if (this.phase === 'race') conn.send(this.startMessage());
      } else if (!playerId || this.conns.get(playerId) !== conn) {
        return;
      } else if (m.type === 'ping') {
        conn.send({ type: 'pong', t: m.t, host: this.now() });
      } else if (m.type === 'state' && validState(m.s)) {
        this.states[playerId] = m.s;
      } else if (m.type === 'finish') {
        this.finish(playerId, m.time);
      } else if (m.type === 'banana') {
        this.addBanana(playerId, m.at);
      } else if (m.type === 'eat') {
        this.eatBanana(m.id);
      }
    });
    conn.onClose(() => {
      if (!playerId || this.conns.get(playerId) !== conn) return;
      this.conns.delete(playerId);
      delete this.states[playerId];
      if (this.phase === 'lobby') this.players = this.players.filter((p) => p.id !== playerId);
      else this.players.find((p) => p.id === playerId).online = false;
      this.changed();
      this.checkEnd();
    });
  }

  snapshot() {
    return {
      type: 'room', phase: this.phase, players: this.players.map((p) => ({ ...p })), deadline: this.deadline,
      settings: { ...this.settings }, round: this.round, course: this.course(),
    };
  }
  broadcast(msg, except) {
    for (const [id, c] of this.conns) if (id !== except) c.send(msg);
  }
  changed() {
    const s = this.snapshot();
    this.broadcast(s);
    this.onChange(s);
  }

  course() {
    const step = this.settings.tournament ? this.round - 1 : 0;
    return (this.settings.course + step) % COURSES.length;
  }
  midTournament() {
    return this.phase === 'results' && this.settings.tournament && this.round < TOURNAMENT_ROUNDS;
  }
  smallTeam() {
    return this.players.filter((p) => p.team === 0).length > this.players.filter((p) => p.team === 1).length ? 1 : 0;
  }
  setSettings(change) {
    if (this.phase !== 'lobby') return;
    const s = { ...this.settings, ...change };
    this.settings = {
      course: Number.isInteger(s.course) && COURSES[s.course] ? s.course : 0,
      tournament: !!s.tournament, teams: !!s.teams,
      robots: ROBOTS.includes(s.robots) ? s.robots : 'no',
    };
    this.changed();
  }
  switchTeam(id) {
    const p = this.players.find((q) => q.id === id);
    if (this.phase !== 'lobby' || !p) return;
    p.team = 1 - p.team;
    this.changed();
  }
  canStart() {
    if (!this.settings.teams) return true;
    // I robot vanno nella squadra con meno giocatori.
    if (this.settings.robots !== 'no' && this.players.filter((p) => p.online && !p.bot).length < MAX_PLAYERS) return true;
    return [0, 1].every((t) => this.players.some((p) => p.online && p.team === t));
  }
  toLobby() {
    if (this.phase !== 'results') return;
    this.players = this.players.filter((p) => p.online && !p.bot);
    this.phase = 'lobby';
    this.round = 1;
    for (const p of this.players) { p.points = 0; p.time = null; }
    this.changed();
  }

  addBanana(owner, at) {
    if (this.phase !== 'race' || !validState({ ...at, yaw: 0, fx: 0 })) return;
    const mine = this.bananas.filter((b) => b.owner === owner);
    if (mine.length >= 2) this.bananas.splice(this.bananas.indexOf(mine[0]), 1);
    this.bananas.push({ id: ++this.bananaId, owner, x: at.x, y: at.y, z: at.z });
  }
  eatBanana(id) {
    this.bananas = this.bananas.filter((b) => b.id !== id);
  }

  startMessage() { return { type: 'start', startAt: this.startAt, course: this.course() }; }

  start() {
    if (this.phase === 'race') return;
    const next = this.midTournament();
    // Nel torneo chi è caduto conserva posto e punti per rientrare.
    if (!next) this.players = this.players.filter((p) => p.online && !p.bot);
    if (!this.canStart()) { if (!next) this.toLobby(); return; }
    if (!next && this.settings.robots !== 'no') addBots(this.players, () => this.smallTeam());
    this.round = next ? this.round + 1 : 1;
    for (const p of this.players) { p.time = null; if (!next) p.points = 0; }
    this.bananas = [];
    this.states = {};
    this.phase = 'race';
    this.startAt = this.now() + COUNTDOWN_MS;
    this.deadline = this.startAt + MAX_RACE_MS;
    this.changed();
    this.broadcast(this.startMessage());
    this.onStart(this.startAt, this.course());
  }

  finish(id, time) {
    const p = this.players.find((q) => q.id === id);
    const max = this.now() - this.startAt + 2000;
    if (this.phase !== 'race' || !p || p.time !== null || !Number.isFinite(time) || time < 5000 || time > max) return;
    p.time = Math.round(time);
    // Il conto alla rovescia parte solo se arriva un giocatore vero, non un robot.
    if (!p.bot) this.deadline = Math.min(this.deadline, this.now() + AFTER_WINNER_MS);
    this.changed();
    this.checkEnd();
  }

  checkEnd() {
    if (this.phase !== 'race') return;
    const waiting = this.players.some((p) => !p.bot && p.online && p.time === null);
    if (!waiting || this.now() >= this.deadline) {
      this.phase = 'results';
      this.players.filter((p) => p.time !== null)
        .sort((a, b) => a.time - b.time)
        .forEach((p, i) => { p.points += POINTS[i] ?? 0; });
      this.changed();
    }
  }

  /** Chiamare circa 15 volte al secondo. */
  tick(ownState) {
    if (this.phase !== 'race') return;
    if (ownState) this.states[this.id] = ownState;
    for (const [id, c] of this.conns) {
      const { [id]: _own, ...others } = this.states;
      c.send({ type: 'states', states: others, bananas: this.bananas });
    }
    const { [this.id]: _me, ...others } = this.states;
    this.onStates(others, this.bananas);
    this.checkEnd();
  }
}

export class Client {
  constructor({ conn, id, name, color, now = () => Date.now(), onChange = () => {}, onStart = () => {}, onStates = () => {}, onRefused = () => {}, onClose = () => {} }) {
    Object.assign(this, { conn, id, now, onChange });
    this.offset = 0; // ora host - ora locale
    this.bestRtt = Infinity;
    this.slot = 0;
    conn.onMessage((m) => {
      if (m.type === 'welcome') { this.slot = m.slot; this.offset = m.now - this.now(); } // stima, poi affinata dai ping
      else if (m.type === 'room') { this.room = m; onChange(m); }
      else if (m.type === 'start') onStart(m.startAt - this.offset, m.course);
      else if (m.type === 'states') onStates(m.states, m.bananas);
      else if (m.type === 'refused') onRefused(m.reason);
      else if (m.type === 'pong') {
        const rtt = this.now() - m.t;
        if (rtt < this.bestRtt) { this.bestRtt = rtt; this.offset = m.host - (m.t + rtt / 2); }
      }
    });
    conn.onClose(onClose);
    conn.send({ type: 'hello', id, name, color });
    this.ping();
  }
  ping() { this.conn.send({ type: 'ping', t: this.now() }); }
  state(s) { this.conn.send({ type: 'state', s }); }
  finish(time) { this.conn.send({ type: 'finish', time }); }
  banana(at) { this.conn.send({ type: 'banana', at }); }
  eat(id) { this.conn.send({ type: 'eat', id }); }
}
