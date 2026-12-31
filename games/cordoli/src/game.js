// La gara. La fa girare chi crea la stanza (l'arbitro).
import { N, STEP, TRACKS, setTrack, gridSlot, surprise, newSurprise } from './track.js';
import { MAX_PLAYERS } from './comune/protocol.js';
import { cleanLook } from './garage.js';
import { CARS, LEVELS, BOOST, SPIN, bestTyre, makeCar, stepCar, collide, slipstream, drive, totalLength } from './physics.js';
import { newPazzi, stepPazzi, viewPazzi } from './pazzi.js';

export const MAX_CARS = MAX_PLAYERS; // auto in pista, tra giocatori e computer
export const DT = 1 / 120;
export const LIGHTS = 4; // secondi del semaforo
export const LAPS = [1, 3, 5, 10];
// Partenza lampo: quanti secondi prima del verde (o dopo) va premuto il gas.
export const LAUNCH = { early: 0.8, tooEarly: 1.1, late: 0.3 };
export const CUPS = [3, 5, 7]; // gare di un campionato
export const POINTS = [10, 7, 5, 3, 1]; // dal primo al quinto
const SAFETY = { bang: 270, speed: 230, min: 6, max: 16, every: 25 }; // quando esce la safety car, quanto va piano e quanto resta
const MAX_GAP = 60; // un ritiro non pesa all'infinito sulla somma dei distacchi
const MARK = 4; // ogni quanti campioni di pista si prende il tempo, per i distacchi
const KART = CARS.findIndex((c) => c.id === 'kart');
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
    this.elim = false; // a ogni giro l'ultimo esce
    this.qualify = false; // prima un giro contro il tempo, che decide la griglia
    this.quali = false; // si sta correndo la qualifica
    this.pole = null; // i posti in ordine di partenza, dopo la qualifica
    this.aero = true; // la scia
    this.mad = false; // Kart Pazzi
    this.pazzi = newPazzi();
    this.drs = true; // più velocità a meno di un secondo da chi sta davanti
    this.nitro = true; // il turbo, una volta a giro
    this.night = false; // gara di notte, con i fari
    this.damage = false; // troppi colpi e l'auto rallenta, finché non passa ai box
    this.safety = false; // safety car dopo gli incidenti grossi
    this.seed = 0; // il numero della pista a sorpresa
    this.pace = null; // la safety car in pista: { p: metri dal via, t: da quanti secondi }
    this.calm = 0; // prima di questo momento non ne esce un'altra
    this.teams = false; // due squadre, si sommano i punti
    this.mate = 1; // il compagno di chi ha creato la gara
    this.meteo = 0; // 0 sole, 1 pioggia, 2 a caso, 3 variabile
    this.water = 0; // quanta acqua c'è in pista, da 0 a 1
    this.sky = { to: 0, in: 0 }; // col tempo variabile: dove sta andando e quando cambia ancora
    this.rain = false;
    this.total = 0; // giri della gara in corso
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
    if (c) { c.input = { s: 0, g: 0, b: 0 }; c.ack = 0; c.press = null; }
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
      c.input = { s: clamp(a.s, -1, 1), g: a.g ? 1 : 0, b: a.b ? 1 : 0, t: a.t ? 1 : 0, u: Math.round(clamp(a.u, 0, 999)), m: Math.round(clamp(a.m, 0, 8)), p: a.p ? 1 : 0, k: Math.round(clamp(a.k, 0, 5)) };
      c.ack = Math.max(0, Math.floor(Number(a.n) || 0));
      c.age = 0;
    } else if (a.type === 'look') { p.look = cleanLook(a.look); if (this.cars[seat]) this.cars[seat].look = p.look; }
    else if (seat !== 0) return;
    else if (a.type === 'mad' && this.phase === 'scelta') { this.mad = true; this.kind = KART; this.cups = 0; this.elim = this.teams = false; }
    else if (a.type === 'class' && !this.mad && this.phase === 'scelta' && Number.isInteger(a.kind) && CARS[a.kind]) this.kind = a.kind;
    else if (a.type === 'track' && this.phase === 'scelta' && Object.hasOwn(TRACKS, a.id)) { this.track = a.id; setTrack(a.id); }
    else if (a.type === 'laps' && this.phase === 'scelta' && LAPS.includes(a.n)) this.laps = a.n;
    else if (a.type === 'pits' && this.phase === 'scelta') this.pits = !!a.on;
    else if (a.type === 'bots' && this.phase === 'scelta' && Number.isInteger(a.n) && a.n >= 0 && a.n < MAX_CARS) this.bots = a.n;
    else if (a.type === 'level' && this.phase === 'scelta' && LEVELS[a.n]) this.level = a.n;
    else if (a.type === 'cup' && this.phase === 'scelta' && (a.n === 0 || CUPS.includes(a.n))) {
      if (a.n && !this.cups) this.laps = 1; // gare brevi, ma i giri si possono cambiare
      this.cups = a.n;
      this.elim = this.teams = this.mad = false;
    } else if (a.type === 'elim' && this.phase === 'scelta') { this.elim = true; this.teams = this.mad = false; this.cups = 0; }
    else if (a.type === 'teams' && this.phase === 'scelta') { this.teams = true; this.elim = this.mad = false; this.cups = 0; }
    else if (a.type === 'mate' && this.phase === 'scelta' && Number.isInteger(a.n) && a.n > 0 && a.n < MAX_CARS) this.mate = a.n;
    else if (['night', 'damage', 'safety'].includes(a.type) && this.phase === 'scelta') this[a.type] = !!a.on;
    else if (a.type === 'qualify' && this.phase === 'scelta') this.qualify = !!a.on;
    else if (a.type === 'aero' && this.phase === 'scelta') this.aero = !!a.on;
    else if (a.type === 'drs' && this.phase === 'scelta') this.drs = !!a.on;
    else if (a.type === 'nitro' && this.phase === 'scelta') this.nitro = !!a.on;
    else if (a.type === 'meteo' && this.phase === 'scelta' && [0, 1, 2, 3].includes(a.n)) this.meteo = a.n;
    else if (a.type === 'go' && this.phase === 'scelta') { if (this.cups) this.startCup(); else this.startRace(); }
    else if (a.type === 'next' && this.phase === 'fine' && this.quali) this.startRace();
    else if (a.type === 'next' && this.phase === 'fine' && this.cup) {
      if (this.cup.done < this.cup.races.length) this.startRace(); else { this.leaveCup(); this.startCup(); }
    }
    // Anche a gara in corso: chi è collegato resta nella stanza.
    else if (a.type === 'restart' && this.phase !== 'scelta' && !(this.cup && this.phase === 'fine'))
      this.startRace();
    else if (a.type === 'again' && this.phase !== 'scelta') { this.leaveCup(); this.quali = false; this.pole = null; this.phase = 'scelta'; this.cars = []; this.results = null; }
  }

  grid() {
    const used = new Set(this.players.map((p) => p.color));
    const free = [0, 1, 2, 3, 4, 5].filter((c) => !used.has(c));
    if (this.cup) return this.cupGrid(used, free);
    const n = this.teams ? Math.max(4, this.players.length) : Math.min(MAX_CARS, this.players.length + this.bots); // a squadre si è almeno in 4
    let bot = 0;
    // I robot partono davanti, i giocatori dietro: c'è subito qualcuno da superare.
    return Array.from({ length: n }, (_, i) => {
      const p = this.players[i];
      const team = this.teams ? (i === 0 || i === (this.mate < n ? this.mate : 1) ? 1 : 2) : 0;
      return p ? { kind: this.kind, color: p.color, name: p.name, seat: i, team }
        : { kind: this.kind, color: free[bot], name: BOT_NAMES[bot++], seat: i, team };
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
    // A sorpresa: pista nuova a ogni gara, ma non tra la qualifica e la gara né se si ricomincia a metà.
    if (this.track === 'sorpresa' && !this.pole && this.phase !== 'gara' && this.phase !== 'semaforo') { this.seed = newSurprise(); surprise(this.seed); }
    setTrack(this.track);
    const list = this.grid();
    this.quali = this.qualify && !this.pole && list.length > 1;
    this.knock = this.elim && list.length > 1 && !this.quali;
    this.total = this.quali ? 1 : this.knock ? list.length - 1 : this.laps;
    if (!this.pole) {
      this.water = this.meteo === 1 || (this.meteo === 2 && Math.random() < 0.5) ? 1 : this.meteo === 3 && Math.random() < 0.3 ? 0.5 : 0;
      this.sky = { to: this.water, in: 12 + Math.random() * 18 };
    }
    this.rain = this.water > 0.2;
    const gap = Math.max(4, Math.ceil((totalLength(this.kind) + 24) / STEP)); // i mezzi lunghi stanno più distanti
    const order = [...list].sort((a, b) => (this.players[a.seat] ? 1 : 0) - (this.players[b.seat] ? 1 : 0));
    const place = (e) => { const k = this.pole.indexOf(e.seat); return k < 0 ? 99 : k; };
    if (this.pole) order.sort((a, b) => place(a) - place(b));
    this.cars = list.map((e) => {
      const k = this.quali ? 0 : order.indexOf(e); // in qualifica partono tutti dallo stesso punto, senza toccarsi
      const c = makeCar(e.kind, gridSlot(k, gap));
      return Object.assign(c, { look: this.players[e.seat]?.look, team: e.team || 0, dmg: this.damage && !this.quali && !this.mad, pits: this.pits && !this.mad, mad: this.mad && !this.quali, lastLap: this.total === 1, wet: this.water, tyre: this.pits && !this.mad ? bestTyre(this.water) : 0, solo: this.quali, aero: this.aero, charge: this.nitro && !this.mad ? 1 : 0, color: e.color, name: e.name, input: { s: 0, g: 0, b: 0 }, ack: 0, age: 0, done: 0, lap: 0, lapStart: 0, mark: -Infinity, times: new Map(), last: 0, best: 0, bot: { base: [-28, 28, 0, 14, -14][e.seat], lane: 0, stuck: 0, back: 0 } });
    });
    this.pazzi = newPazzi();
    this.race++; // gara nuova: tutti azzerano la loro previsione
    this.rest = 0;
    this.phase = 'semaforo';
    this.countdown = LIGHTS;
    this.clock = 0;
    this.results = null;
    this.firstDone = 0;
    this.pace = null;
    this.calm = 3;
  }

  step(dt) {
    setTrack(this.track); // anche chi disegna la scelta delle piste usa lo stesso modulo
    this.stamp = performance.now(); // serve a chi arbitra per disegnare senza scatti
    if (this.phase === 'semaforo') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      // Partenza: si ricorda da quanto ognuno sta premendo il gas.
      for (const [i, c] of this.cars.entries()) if (this.human(i)) c.press = c.input.p ? c.press ?? this.countdown : null;
      for (const [i, c] of this.cars.entries()) if (c.pits && this.human(i)) c.tyre = c.next = c.input.k || bestTyre(this.water);
      if (this.countdown <= 0) { this.phase = 'gara'; this.launch(); this.send('go'); } else if (Math.ceil(this.countdown) !== before) this.send('light');
      return;
    }
    if (this.phase !== 'gara' && this.phase !== 'fine') return;
    this.rest += dt;
    while (this.rest >= DT) { this.rest -= DT; this.tick(); }
  }

  /** Tempo variabile: ogni tanto il cielo cambia idea, e la pista si bagna o si asciuga piano. */
  weather(dt) {
    const S = this.sky;
    S.in -= dt;
    if (S.in <= 0) {
      const next = [0, 0.5, 1].filter((w) => w !== S.to);
      const to = next[Math.floor(Math.random() * next.length)];
      this.outbox.push({ to: null, msg: { type: 'weather', up: to > S.to, to } });
      S.to = to;
      S.in = 22 + Math.random() * 25;
    }
    this.water += clamp(S.to - this.water, -0.07 * dt, 0.07 * dt);
    this.rain = this.water > 0.2;
    for (const c of this.cars) c.wet = this.water;
  }

  /** DRS: acceso per chi ha l'auto davanti a meno di un secondo. */
  openDrs() {
    const order = this.drs && !this.mad && !this.quali && !this.pace && this.phase === 'gara' ? this.ranking() : null;
    if (!order) { for (const c of this.cars) c.drs = false; return; }
    const gaps = this.gaps(order);
    order.forEach((i, k) => {
      const c = this.cars[i], g = gaps[i], front = this.cars[order[k - 1]];
      c.drs = !!g && !g.laps && g.s < 1 && !c.done && !c.out && !front.done && !front.out;
    });
  }

  /** Al verde: chi ha dato gas al momento giusto scatta, chi l'ha dato troppo presto pattina. */
  launch() {
    for (const [i, c] of this.cars.entries()) {
      if (!this.human(i)) continue;
      if (c.press == null) c.armed = true; // c'è ancora un attimo dopo il verde
      else if (c.press <= LAUNCH.early) c.turbo = BOOST;
      else if (c.press > LAUNCH.tooEarly) c.stall = SPIN;
    }
  }

  tick() {
    this.clock += DT;
    if (this.meteo === 3 && this.phase === 'gara') this.weather(DT);
    for (const c of this.cars) {
      if (!c.armed) continue;
      if (this.clock > LAUNCH.late) c.armed = false;
      else if (c.input.p) { c.armed = false; c.turbo = BOOST; }
    }
    slipstream(this.cars, DT);
    for (const [i, c] of this.cars.entries()) {
      c.age += DT;
      if (c.out) continue;
      const auto = c.done || !this.human(i);
      // Chi ha finito continua piano, senza intralciare.
      const L = !this.players[i] && !c.done ? LEVELS[this.level] : {}; // solo le auto del computer
      c.boost = L.boost ?? 1; // tenuta e freni
      c.engine = L.engine ?? 1; // motore
      const input = auto ? drive(c, this.cars, c.done ? 0 : this.level, DT) : c.input;
      if (auto) c.input = input;
      stepCar(c, input, DT);
    }
    collide(this.cars);
    if (this.mad && !this.quali) stepPazzi(this, DT);
    this.bangs();
    if (this.pace) this.lead();
    for (const [i, c] of this.cars.entries()) if (!c.out) this.count(i, c);
    this.openDrs();
    if (this.phase !== 'gara') return;
    if (this.knock) this.knockOut();
    const waiting = this.cars.some((c, i) => this.human(i) && !c.done && !c.out);
    if (!waiting || (this.firstDone && this.clock - this.firstDone > 30)) this.finish();
  }

  /** I colpi di questo istante: danni alle auto e, se il botto è grosso, safety car. */
  bangs() {
    for (const c of this.cars) {
      const hard = c.bang || 0, big = hard > SAFETY.bang || (c.crash > 0 && !c.crashed);
      c.crashed = c.crash > 0;
      c.bang = 0;
      if (c.out || c.done) continue;
      if (c.dmg && hard > 110) c.hurt = Math.min(1, c.hurt + Math.min(0.3, (hard - 60) / 1300));
      if (big) this.callSafety();
    }
  }
  callSafety() {
    if (!this.safety || this.mad || this.pace || this.phase !== 'gara' || this.quali || this.knock || this.firstDone || this.clock < this.calm || this.cars.length < 2) return;
    const first = this.cars[this.ranking()[0]];
    if (first.prog < 0 || first.prog > (this.total - 0.6) * N) return; // a fine gara non conviene
    this.pace = { p: first.prog + 16, t: 0 };
    this.outbox.push({ to: null, msg: { type: 'safety', on: true } });
  }
  /** Tutti in fila dietro alla safety car, finché il gruppo non è compatto. */
  lead() {
    const S = this.pace, row = totalLength(this.kind) + 46;
    S.t += DT;
    S.p += (SAFETY.speed * DT) / STEP;
    const line = this.ranking().map((i) => this.cars[i]).filter((c) => !c.out && !c.done);
    let together = true;
    line.forEach((c, k) => {
      const late = (S.p - c.prog) * STEP - 150 - k * row; // quanto è lontana dal suo posto in fila
      c.cap = Math.max(90, SAFETY.speed + late * (late > 0 ? 0.9 : 0.5));
      if (late > 260 && !c.service && !c.lane) together = false;
    });
    if ((S.t > SAFETY.min && together) || S.t > SAFETY.max || this.firstDone) {
      this.pace = null; this.calm = this.clock + SAFETY.every;
      for (const c of this.cars) c.cap = 0;
      this.outbox.push({ to: null, msg: { type: 'safety', on: false } });
    }
  }

  /** Eliminazione: quando tutti gli altri hanno finito il giro, chi resta è fuori. */
  knockOut() {
    const alive = this.cars.filter((c) => !c.out), round = this.cars.length - alive.length + 1;
    if (alive.length < 2) return;
    const late = alive.filter((c) => c.lap < round);
    // Se il primo ha già fatto un giro in più non si aspettano gli altri: fuori chi è più indietro.
    if (late.length > 1 && !alive.some((c) => c.lap > round)) return;
    const c = alive.reduce((a, b) => (b.prog < a.prog ? b : a));
    Object.assign(c, { out: round, done: 0, vx: 0, vy: 0, w: 0 });
    const i = this.cars.indexOf(c);
    this.outbox.push({ to: null, msg: { type: 'out', seat: i, name: c.name } });
  }

  count(i, c) {
    const mark = Math.floor(c.prog / MARK);
    if (mark > c.mark) { c.mark = mark; c.times.set(mark, this.clock); }
    const lap = Math.floor(c.prog / N);
    if (lap <= c.lap || c.done) return;
    c.lap = lap;
    c.lastLap = lap >= this.total - 1;
    c.charge = this.nitro ? 1 : 0; // un turbo nuovo a ogni giro
    c.last = this.clock - c.lapStart;
    c.lapStart = this.clock;
    if (!c.best || c.last < c.best) c.best = c.last;
    if (lap >= this.total) { c.done = this.clock; this.firstDone ||= this.clock; }
    if (this.human(i)) this.outbox.push({ to: i, msg: { type: c.done ? 'finish' : 'lap', time: c.last } });
  }

  ranking() {
    return this.cars.map((c, i) => i).sort((a, b) => {
      const p = this.cars[a], q = this.cars[b];
      if (p.out || q.out) return (q.out || Infinity) - (p.out || Infinity) || 0;
      if (p.done || q.done) return (p.done || Infinity) - (q.done || Infinity);
      return q.prog - p.prog;
    });
  }

  /** Distacco di ogni auto da quella che la precede: secondi, oppure giri se è doppiata. */
  gaps(order) {
    const out = this.cars.map(() => null);
    for (let k = 1; k < order.length; k++) {
      const a = this.cars[order[k - 1]], b = this.cars[order[k]];
      if (b.out) break;
      if (a.done && b.done) { out[order[k]] = { s: b.done - a.done }; continue; }
      if (a.prog - b.prog >= N) { out[order[k]] = { laps: Math.floor((a.prog - b.prog) / N) }; continue; }
      const t = a.times.get(b.mark);
      if (t !== undefined) out[order[k]] = { s: Math.max(0, b.times.get(b.mark) - t) };
    }
    return out;
  }

  finish() {
    this.phase = 'fine';
    this.pace = null;
    for (const c of this.cars) c.cap = 0;
    // Chi non è ancora arrivato: il tempo si stima dalla strada fatta fin qui.
    const goal = this.total * N, time = (c) => c.done || Math.max(this.clock, (this.clock * goal) / Math.max(1, c.prog));
    const order = this.ranking(), first = time(this.cars[order[0]]);
    const gap = (i) => Math.round(Math.min(MAX_GAP, time(this.cars[i]) - first) * 10) / 10;
    this.pole = this.quali ? order : null;
    if (this.cup && !this.quali) {
      order.forEach((i, k) => {
        const e = this.cup.table[i];
        e.points += POINTS[k]; e.gap = Math.round((e.gap + gap(i)) * 10) / 10; if (!k) e.wins++;
      });
      this.cup.done++;
    }
    // A squadre contano i due migliori di ognuna: vale anche in cinque.
    this.sides = !this.teams || this.quali ? null : [1, 2].map((team) => {
      const places = order.map((i, k) => (this.cars[i].team === team ? k : -1)).filter((k) => k >= 0).slice(0, 2);
      return { team, points: places.reduce((n, k) => n + POINTS[k], 0) };
    }).sort((a, b) => b.points - a.points);
    this.results = order.map((i) => ({ i, team: this.cars[i].team, gap: gap(i), out: this.cars[i].out, name: this.cars[i].name, color: this.cars[i].color, time: this.cars[i].done, best: this.cars[i].best }));
  }

  view() {
    const r = (v, d = 10) => Math.round(v * d) / d;
    const order = this.ranking(), gaps = this.gaps(order);
    return {
      phase: this.phase, race: this.race, laps: this.phase === 'scelta' ? this.laps : this.total, elim: this.elim, knock: this.phase !== 'scelta' && this.knock, meteo: this.meteo, qualify: this.qualify, quali: this.phase !== 'scelta' && this.quali, aero: this.aero, mad: this.mad, pazzi: this.mad && this.phase !== 'scelta' && !this.quali ? viewPazzi(this.pazzi) : null, drs: this.drs, nitro: this.nitro, night: this.night, damage: this.damage, safety: this.safety, teams: this.teams, mate: this.mate, sides: this.phase === 'fine' ? this.sides : null,
      pace: this.pace && { p: r(this.pace.p, 100), v: SAFETY.speed / STEP }, rain: this.phase !== 'scelta' && this.rain, water: r(this.water, 100), kind: this.kind, track: this.track, seed: this.seed, level: this.level, bots: this.bots, pits: this.pits, countdown: this.phase === 'semaforo' ? Math.ceil(this.countdown) : 0,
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
        x: r(c.x), y: r(c.y), a: r(c.a, 1000), vx: r(c.vx), vy: r(c.vy), w: r(c.w, 100), st: r(c.st, 100), i: c.i, prog: c.prog, surf: c.surf, z: c.z, ta: r(c.ta, 1000), tw: r(c.tw, 100), stress: r(c.stress, 100), crash: r(c.crash, 100), rolled: c.rolled, boost: c.boost, engine: c.engine,
        look: c.look, team: c.team, dmg: c.dmg, hurt: r(c.hurt, 100), cap: Math.round(c.cap), wet: r(Number(c.wet), 1000), tyre: c.tyre, next: c.next, out: c.out, solo: c.solo, aero: c.aero, draft: r(c.draft, 100), turbo: r(c.turbo, 100), charge: c.charge, gear: c.gear, mad: c.mad, drift: r(c.drift, 100), shield: r(c.shield, 10), item: c.item, drs: c.drs, stall: r(c.stall, 100), pits: c.pits, fuel: r(c.fuel, 1000), wear: r(c.wear, 1000), service: r(c.service, 100), served: c.served, lane: c.lane,
        input: [r(c.input.s, 100), c.input.g, c.input.b, c.input.t ? 1 : 0, c.input.m || 0, c.input.k || 0], ack: c.ack, age: r(c.age, 1000),
        done: r(c.done, 100), lap: c.lap, lapStart: r(c.lapStart, 100), last: r(c.last, 100), best: r(c.best, 100),
      })),
    };
  }
}
