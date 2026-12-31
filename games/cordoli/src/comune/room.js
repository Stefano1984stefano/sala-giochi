// Stanza generica. Chi la crea è l'arbitro e fa girare il gioco.
// Il gioco espone: action(posto, msg), step(dt), view(posto), sync(posto), setOnline(posto, bool),
// outbox: [{to: posto | null, msg}], over (boolean).
import { COLORS, MAX_PLAYERS, cleanName, packView, unpackView } from './protocol.js';

export class Host {
  constructor({ id, name, color = 0, createGame, minPlayers = 2, onRoom = () => {}, onView = () => {}, onMessage = () => {} }) {
    Object.assign(this, { id, createGame, minPlayers, onRoom, onView, onMessage });
    this.players = [{ id, name: cleanName(name), color, online: true }];
    this.conns = new Map();
    this.sent = new Map();
    this.game = null;
  }
  freeColor(wanted) {
    const used = new Set(this.players.map((p) => p.color));
    return Number.isInteger(wanted) && wanted >= 0 && wanted < COLORS.length && !used.has(wanted)
      ? wanted : Math.max(0, COLORS.findIndex((_, c) => !used.has(c)));
  }
  seat(id) { return this.players.findIndex((p) => p.id === id); }
  room() { return { type: 'room', phase: this.game ? 'game' : 'lobby', players: this.players.map((p) => ({ ...p })) }; }
  changed() {
    const r = this.room();
    for (const c of this.conns.values()) c.send(r);
    this.onRoom(r);
  }
  accept(conn) {
    let pid = null;
    conn.onMessage((m) => {
      if (!m || typeof m !== 'object') return;
      if (m.type === 'hello') {
        if (typeof m.id !== 'string' || m.id.length > 40 || m.id === this.id) return conn.close();
        let i = this.seat(m.id);
        if (i < 0) {
          // Si può entrare anche a gara già creata; chi è uscito lascia il posto.
          const gone = this.game ? this.players.findIndex((p, k) => k > 0 && !p.online) : -1;
          if (gone < 0 && this.players.length >= MAX_PLAYERS) return conn.send({ type: 'refused', reason: 'piena' });
          const player = { id: m.id, name: cleanName(m.name), color: this.freeColor(m.color), online: true };
          if (gone >= 0) { this.players[gone] = player; i = gone; }
          else i = this.players.push(player) - 1;
          this.game?.addPlayer(i, player);
        }
        pid = m.id;
        this.players[i].online = true;
        const old = this.conns.get(pid);
        this.conns.set(pid, conn);
        this.sent.delete(pid);
        if (old && old !== conn) old.close();
        this.game?.setOnline(i, true);
        this.changed();
        for (const msg of this.game?.sync(i) ?? []) conn.send(msg);
      } else if (pid && this.conns.get(pid) === conn && m.type === 'act' && m.a && typeof m.a === 'object') {
        this.game?.action(this.seat(pid), m.a);
      }
    });
    conn.onClose(() => {
      if (!pid || this.conns.get(pid) !== conn) return;
      this.conns.delete(pid);
      const i = this.seat(pid);
      if (!this.game) this.players.splice(i, 1);
      else {
        this.players[i].online = false;
        this.game.setOnline(i, false);
      }
      this.changed();
    });
  }
  canStart() { return this.players.length >= this.minPlayers; }
  start() {
    if (this.game && !this.game.over) return;
    if (this.game) this.toLobby();
    if (!this.canStart()) return;
    this.game = this.createGame(this.players.map((p) => ({ ...p })));
    this.sent.clear();
    this.changed();
  }
  // Ricomincia la partita con gli stessi giocatori (dopo aver caricato un salvataggio).
  restart() {
    if (!this.game) return;
    this.game = this.createGame(this.players.map((p) => ({ ...p })));
    this.players.forEach((p, i) => { if (!p.online) this.game.setOnline(i, false); });
    this.sent.clear();
    this.changed();
  }
  toLobby() {
    this.game = null;
    this.players = this.players.filter((p) => p.online);
    this.changed();
  }
  act(a) { this.game?.action(0, a); }
  tick(dt) { this.game?.step(Math.min(1, dt)); }
  publish() {
    if (!this.game) return;
    for (const { to, msg } of this.game.outbox.splice(0)) {
      this.players.forEach((p, i) => {
        if (to !== null && to !== i) return;
        if (i === 0) this.onMessage(msg); else this.conns.get(p.id)?.send(msg);
      });
    }
    // La fotografia è la stessa per tutti: si prepara una volta sola.
    const v = this.game.view(), text = JSON.stringify(v);
    // In gara agli amici ne bastano venti al secondo (tra una e l'altra ogni telefono va avanti da sé).
    const due = v.phase !== 'gara' || (this.frame = (this.frame ?? 0) + 1) % 3 !== 0;
    let packed = null;
    this.players.forEach((p, i) => {
      if (this.sent.get(p.id) === text) return;
      if (i === 0) this.onView(v); else {
        const c = this.conns.get(p.id);
        if (!c || !due) return;
        // Se la linea è intasata questa si salta: ne arriva subito una più fresca.
        if (c.send({ type: 'view', v: (packed ??= packView(v)) }) === false) return;
      }
      this.sent.set(p.id, text);
    });
  }
}

export class Client {
  constructor({ conn, id, name, color, onRoom = () => {}, onView = () => {}, onMessage = () => {}, onRefused = () => {}, onClose = () => {} }) {
    this.conn = conn;
    conn.onMessage((m) => {
      if (m.type === 'room') onRoom(m);
      else if (m.type === 'view') onView(unpackView(m.v));
      else if (m.type === 'refused') onRefused(m.reason);
      else if (m.type !== 'beat') onMessage(m);
    });
    conn.onClose(onClose);
    conn.send({ type: 'hello', id, name, color });
  }
  act(a) { this.conn.send({ type: 'act', a }); }
}
