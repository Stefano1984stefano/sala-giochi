// La gara. La fa girare chi crea la stanza (l'arbitro).
import { N, STEP, TRACKS, setTrack, gridSlot } from './track.js';
import { MAX_PLAYERS } from './comune/protocol.js';
import { CARS, LEVELS, makeCar, stepCar, collide, drive, totalLength } from './physics.js';

export const MAX_CARS = MAX_PLAYERS; // auto in pista, tra giocatori e computer
export const DT = 1 / 120;
export const LIGHTS = 4; // secondi del semaforo
export const LAPS = [1, 3, 5, 10];
export const CUPS = [3, 5, 7]; // gare di un campionato
export const POINTS = [10, 7, 5, 3, 1]; // dal primo al quinto
const MAX_GAP = 60; // un ritiro non pesa all'infinito sulla somma dei distacchi
const MARK = 4; // ogni quanti campioni di pista si prende il tempo, per i distacchi
const BOT_NAMES = ['Turbo', 'Saetta', 'Fulmine', 'Razzo'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export class Game {
  constructor(players) {
    this.players = players.map((p) => ({ name: p.name, color: p.color, online: true }));
    this.kind = 1; // il mezzo della gara: uguale per tutti
    this.track = 'autodromo';
    setTrack(this.track);
    this.laps = 3;
    this.level = 1;
    this.bots = MAX_CARS - 1; // quante auto del computer si vorrebbero: entrano nei posti liberi
    this.pits = false; // gomme e benzina, con soste ai box
    this.over = false;
    this.race = 0;
    this.cups = 0; // quante gare ha il campionato (0 = gara singola)
    this.cup = null; // il campionato in corso
    this.outbox = [];
    this.phase = 'scelta';
    this.cars = [];
    this.results = null;
    this.clock = 0;
    this.rest = 0;
  }

  // ---- interfaccia della stanza ----
  addPlayer(seat, p) { this.players[seat] = { name: p.name, color: p.color, online: true }; }
  setOnline(seat, on) {
    if (this.players[seat]) this.players[seat].online = on;
    const c = this.cars[seat];
    if (c) { c.input = { s: 0, g: 0, b: 0 }; c.ack = 0; }
  }
  sync() { return []; }
  send(type) { this.outbox.push({ to: null, msg: { type } }); }
  human(i) { return !!this.players[i]?.online; }

  action(seat, a) {
    const p = this.players[seat];
    if (!p) return;
    if (a.type === 'in') {
      const c = this.cars[seat];
      if (!c) return;
      c.input = { s: clamp(a.s, -1, 1), g: a.g ? 1 : 0, b: a.b ? 1 : 0 };
      c.ack = Math.max(0, Math.floor(Number(a.n) || 0));
      c.age = 0;
    } else if (seat !== 0) return;
    else if (a.type === 'class' && this.phase === 'scelta' && Number.isInteger(a.kind) && CARS[a.kind]) this.kind = a.kind;
    else if (a.type === 'track' && this.phase === 'scelta' && Object.hasOwn(TRACKS, a.id)) { this.track = a.id; setTrack(a.id); }
    else if (a.type === 'laps' && this.phase === 'scelta' && LAPS.includes(a.n)) this.laps = a.n;
    else if (a.type === 'pits' && this.phase === 'scelta') this.pits = !!a.on;
    else if (a.type === 'bots' && this.phase === 'scelta' && Number.isInteger(a.n) && a.n >= 0 && a.n < MAX_CARS) this.bots = a.n;
    else if (a.type === 'level' && this.phase === 'scelta' && LEVELS[a.n]) this.level = a.n;
    else if (a.type === 'cup' && this.phase === 'scelta' && (a.n === 0 || CUPS.includes(a.n))) {
      if (a.n && !this.cups) this.laps = 1; // gare brevi, ma i giri si possono cambiare
      this.cups = a.n;
    } else if (a.type === 'go' && this.phase === 'scelta') { if (this.cups) this.startCup(); else this.startRace(); }
    else if (a.type === 'next' && this.phase === 'fine' && this.cup) {
      if (this.cup.done < this.cup.races.length) this.startRace(); else { this.leaveCup(); this.startCup(); }
    }
    // Anche a gara in corso: chi è collegato resta nella stanza.
    else if (a.type === 'restart' && this.phase !== 'scelta' && !(this.cup && this.phase === 'fine'))
      this.startRace();
    else if (a.type === 'again' && this.phase !== 'scelta') { this.leaveCup(); this.phase = 'scelta'; this.cars = []; this.results = null; }
  }

  grid() {
    const used = new Set(this.players.map((p) => p.color));
    const free = [0, 1, 2, 3, 4, 5].filter((c) => !used.has(c));
    if (this.cup) return this.cupGrid(used, free);
    const n = Math.min(MAX_CARS, this.players.length + this.bots);
    let bot = 0;
    // I robot partono davanti, i giocatori dietro: c'è subito qualcuno da superare.
    return Array.from({ length: n }, (_, i) => {
      const p = this.players[i];
      return p ? { kind: this.kind, color: p.color, name: p.name, seat: i }
        : { kind: this.kind, color: free[bot], name: BOT_NAMES[bot++], seat: i };
    });
  }

  /** Nel campionato ogni posto resta di chi ce l'ha: chi entra dopo prende auto e punti di un'auto del computer. */
  cupGrid(used, free) {
    const table = this.cup.table;
    this.players.forEach((p, i) => { table[i] = { points: 0, gap: 0, wins: 0, ...table[i], name: p.name, color: p.color }; });
    const taken = new Set(used);
    for (const e of table.slice(this.players.length)) {
      if (taken.has(e.color)) e.color = free.find((c) => !taken.has(c));
      taken.add(e.color);
    }
    return table.map((e, i) => ({ kind: this.kind, color: e.color, name: e.name, seat: i }));
  }

  /** Campionato: a ogni gara una pista e un mezzo a caso, senza ripetizioni. */
  startCup() {
    const kinds = shuffle(CARS.keys());
    const races = shuffle(Object.keys(TRACKS)).slice(0, this.cups).map((track, i) => ({ track, kind: kinds[i] }));
    const table = this.grid().map((e) => ({ name: e.name, color: e.color, points: 0, gap: 0, wins: 0 }));
    this.cup = { races, done: 0, table, before: { track: this.track, kind: this.kind } };
    this.startRace();
  }
  leaveCup() {
    if (!this.cup) return;
    Object.assign(this, this.cup.before);
    this.cup = null;
  }
  /** Prima i punti; a pari punti, chi ha perso meno secondi dai vincitori. */
  standings() {
    return this.cup.table.map((e, seat) => ({ ...e, seat })).sort((a, b) => b.points - a.points || a.gap - b.gap || b.wins - a.wins);
  }

  startRace() {
    if (this.cup) Object.assign(this, this.cup.races[this.cup.done]);
    setTrack(this.track);
    const list = this.grid();
    const gap = Math.max(4, Math.ceil((totalLength(this.kind) + 24) / STEP)); // i mezzi lunghi stanno più distanti
    const order = [...list].sort((a, b) => (this.players[a.seat] ? 1 : 0) - (this.players[b.seat] ? 1 : 0));
    this.cars = list.map((e) => {
      const k = order.indexOf(e);
      const c = makeCar(e.kind, gridSlot(k, gap));
      return Object.assign(c, { pits: this.pits, lastLap: this.laps === 1, color: e.color, name: e.name, input: { s: 0, g: 0, b: 0 }, ack: 0, age: 0, done: 0, lap: 0, lapStart: 0, mark: -Infinity, times: new Map(), last: 0, best: 0, bot: { base: [-28, 28, 0, 14, -14][e.seat], lane: 0, stuck: 0, back: 0 } });
    });
    this.race++; // gara nuova: tutti azzerano la loro previsione
    this.rest = 0;
    this.phase = 'semaforo';
    this.countdown = LIGHTS;
    this.clock = 0;
    this.results = null;
    this.firstDone = 0;
  }

  step(dt) {
    setTrack(this.track); // anche chi disegna la scelta delle piste usa lo stesso modulo
    this.stamp = performance.now(); // serve a chi arbitra per disegnare senza scatti
    if (this.phase === 'semaforo') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      if (this.countdown <= 0) { this.phase = 'gara'; this.send('go'); } else if (Math.ceil(this.countdown) !== before) this.send('light');
      return;
    }
    if (this.phase !== 'gara' && this.phase !== 'fine') return;
    this.rest += dt;
    while (this.rest >= DT) { this.rest -= DT; this.tick(); }
  }

  tick() {
    this.clock += DT;
    for (const [i, c] of this.cars.entries()) {
      c.age += DT;
      const auto = c.done || !this.human(i);
      // Chi ha finito continua piano, senza intralciare.
      c.boost = !this.players[i] && !c.done ? LEVELS[this.level].boost ?? 1 : 1; // solo le auto del computer
      const input = auto ? drive(c, this.cars, c.done ? 0 : this.level, DT) : c.input;
      if (auto) c.input = input;
      stepCar(c, input, DT);
    }
    collide(this.cars);
    for (const [i, c] of this.cars.entries()) this.count(i, c);
    if (this.phase !== 'gara') return;
    const waiting = this.cars.some((c, i) => this.human(i) && !c.done);
    if (!waiting || (this.firstDone && this.clock - this.firstDone > 30)) this.finish();
  }

  count(i, c) {
    const mark = Math.floor(c.prog / MARK);
    if (mark > c.mark) { c.mark = mark; c.times.set(mark, this.clock); }
    const lap = Math.floor(c.prog / N);
    if (lap <= c.lap || c.done) return;
    c.lap = lap;
    c.lastLap = lap >= this.laps - 1;
    c.last = this.clock - c.lapStart;
    c.lapStart = this.clock;
    if (!c.best || c.last < c.best) c.best = c.last;
    if (lap >= this.laps) { c.done = this.clock; this.firstDone ||= this.clock; }
    if (this.human(i)) this.outbox.push({ to: i, msg: { type: c.done ? 'finish' : 'lap', time: c.last } });
  }

  ranking() {
    return this.cars.map((c, i) => i).sort((a, b) => {
      const p = this.cars[a], q = this.cars[b];
      if (p.done || q.done) return (p.done || Infinity) - (q.done || Infinity);
      return q.prog - p.prog;
    });
  }

  /** Distacco di ogni auto da quella che la precede: secondi, oppure giri se è doppiata. */
  gaps(order) {
    const out = this.cars.map(() => null);
    for (let k = 1; k < order.length; k++) {
      const a = this.cars[order[k - 1]], b = this.cars[order[k]];
      if (a.done && b.done) { out[order[k]] = { s: b.done - a.done }; continue; }
      if (a.prog - b.prog >= N) { out[order[k]] = { laps: Math.floor((a.prog - b.prog) / N) }; continue; }
      const t = a.times.get(b.mark);
      if (t !== undefined) out[order[k]] = { s: Math.max(0, b.times.get(b.mark) - t) };
    }
    return out;
  }

  finish() {
    this.phase = 'fine';
    // Chi non è ancora arrivato: il tempo si stima dalla strada fatta fin qui.
    const goal = this.laps * N, time = (c) => c.done || Math.max(this.clock, (this.clock * goal) / Math.max(1, c.prog));
    const order = this.ranking(), first = time(this.cars[order[0]]);
    const gap = (i) => Math.round(Math.min(MAX_GAP, time(this.cars[i]) - first) * 10) / 10;
    if (this.cup) {
      order.forEach((i, k) => {
        const e = this.cup.table[i];
        e.points += POINTS[k]; e.gap = Math.round((e.gap + gap(i)) * 10) / 10; if (!k) e.wins++;
      });
      this.cup.done++;
    }
    this.results = order.map((i) => ({ i, gap: gap(i), name: this.cars[i].name, color: this.cars[i].color, time: this.cars[i].done, best: this.cars[i].best }));
  }

  view() {
    const r = (v, d = 10) => Math.round(v * d) / d;
    const order = this.ranking(), gaps = this.gaps(order);
    return {
      phase: this.phase, race: this.race, laps: this.laps, kind: this.kind, track: this.track, level: this.level, bots: this.bots, pits: this.pits, countdown: this.phase === 'semaforo' ? Math.ceil(this.countdown) : 0,
      cups: this.cups,
      cup: this.cup && {
        races: this.cup.races.length, done: this.cup.done,
        next: this.phase === 'fine' ? this.cup.races[this.cup.done] ?? null : null,
        table: this.phase === 'fine' ? this.standings() : null,
      },
      clock: r(this.clock, 100), players: this.players, results: this.results,
      grid: this.phase === 'scelta' ? this.grid() : null,
      order,
      cars: this.cars.map((c, i) => ({
        kind: c.kind, color: c.color, name: c.name, gap: gaps[i] && (gaps[i].laps ? gaps[i] : { s: r(gaps[i].s, 10) }), auto: !this.human(i),
        x: r(c.x), y: r(c.y), a: r(c.a, 1000), vx: r(c.vx), vy: r(c.vy), w: r(c.w, 100), st: r(c.st, 100), i: c.i, prog: c.prog, surf: c.surf, z: c.z, ta: r(c.ta, 1000), tw: r(c.tw, 100), stress: r(c.stress, 100), crash: r(c.crash, 100), rolled: c.rolled, boost: c.boost,
        pits: c.pits, fuel: r(c.fuel, 1000), wear: r(c.wear, 1000), service: r(c.service, 100), served: c.served, lane: c.lane,
        input: [r(c.input.s, 100), c.input.g, c.input.b], ack: c.ack, age: r(c.age, 1000),
        done: r(c.done, 100), lap: c.lap, lapStart: r(c.lapStart, 100), last: r(c.last, 100), best: r(c.best, 100),
      })),
    };
  }
}
