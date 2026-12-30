// L'arbitro: gira sul telefono di chi crea la stanza.
import { Hockey } from './hockey.js';
import { rng } from './local.js';

export const PLAY = 30, INTRO = 5, RESULT = 6.5;
export const CUPS = [3, 2, 1, 0];
export const MINIS = {
  tocca: { icon: '⚡', name: 'Tocca per primo', how: 'Aspetta il VERDE, poi tocca più in fretta che puoi. Se tocchi prima, salti il giro!' },
  hockey: { icon: '🏒', name: 'Mini hockey', how: 'Muovi il dischetto col dito. Difendi la tua porta (in basso) e segna in quelle degli altri.' },
  fune: { icon: '🪢', name: 'Tiro alla fune', how: 'Trascina il dito verso il basso (o tocca) tante volte: tira con la tua squadra!' },
  talpa: { icon: '🐹', name: 'Acchiappa la talpa', how: 'Tocca le talpe. Quella d’oro vale 3. Lascia stare i coniglietti!' },
  stelle: { icon: '🌟', name: 'Pioggia di stelle', how: 'Sposta il cestino col dito: prendi le stelle, schiva le bombe.' },
  torre: { icon: '🥪', name: 'Torre di panini', how: 'Tocca per far cadere il panino. Più sei preciso, più la torre sale!' },
  conta: { icon: '🐸', name: 'Conta gli animaletti', how: 'Guarda bene e conta. Poi tocca il numero giusto!' },
};
export const LEVELS = {
  facile: { label: 'Robot facili', react: 620, pulls: 3.2, hockey: 0.3, talpa: 11, stelle: 14, torre: 8, conta: 7 },
  normale: { label: 'Robot normali', react: 450, pulls: 4.8, hockey: 0.6, talpa: 19, stelle: 23, torre: 14, conta: 11 },
  difficile: { label: 'Robot forti', react: 340, pulls: 6.5, hockey: 0.95, talpa: 28, stelle: 33, torre: 21, conta: 16 },
};
const COLORS = 4;
export const TURNS = 6, TURN_TIME = PLAY / TURNS;

export function cupsFor(scores) {
  return scores.map((s) => (s > 0 ? CUPS[scores.filter((o) => o > s).length] : 0));
}

export class Game {
  constructor(players, random = Math.random, { robots = 'tutti', level = 'normale', rounds = 5, only = null } = {}) {
    this.random = random;
    this.level = LEVELS[level] ? level : 'normale';
    const want = robots === 'no' ? players.length : robots === 'uno' ? players.length + 1 : 4;
    const count = Math.max(2, Math.min(4, want));
    const used = new Set(players.map((p) => p.color));
    this.roster = players.map((p) => ({ name: p.name, color: p.color, bot: false, online: true }));
    for (let i = players.length; i < count; i++) {
      const color = [...Array(COLORS).keys()].find((c) => !used.has(c));
      used.add(color);
      this.roster.push({ name: ['Robo Pino', 'Robo Lella', 'Robo Gino'][i - players.length] ?? 'Robot', color, bot: true, online: true });
    }
    const all = Object.keys(MINIS);
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    this.order = only ? [only] : all.slice(0, Math.max(1, Math.min(all.length, Number(rounds) || 5)));
    this.cups = this.roster.map(() => 0);
    this.outbox = [];
    this.over = false;
    this.round = -1;
    this.next();
  }
  get n() { return this.roster.length; }
  auto(i) { return this.roster[i].bot || !this.roster[i].online; }
  sound(name, to = null) { this.outbox.push({ to, msg: { type: 'sound', name } }); }
  setOnline(i, on) { if (this.roster[i]) this.roster[i].online = on; }
  sync() { return []; }

  next() {
    this.round++;
    if (this.round >= this.order.length) {
      this.phase = 'final';
      this.over = true;
      this.sound('end');
      return;
    }
    this.id = this.order[this.round];
    this.phase = 'intro';
    this.time = INTRO;
    this.seed = Math.floor(this.random() * 1e9);
    this.scores = this.roster.map(() => 0);
    this.gained = this.roster.map(() => 0);
    this.data = null;
  }

  begin() {
    this.phase = 'play';
    this.time = PLAY;
    this.elapsed = 0;
    this.sound('start');
    const level = LEVELS[this.level], r = rng(this.seed ^ 0x5f5f);
    if (this.id === 'hockey') this.data = new Hockey(this.n, r);
    if (this.id === 'fune') this.data = { pos: 0, wins: [0, 0], last: this.roster.map(() => -1), pulls: this.roster.map(() => 0), next: this.roster.map(() => 0.3), rest: 0 };
    if (this.id === 'tocca') { this.data = { turn: -1, r }; this.newTurn(); }
    this.botTarget = this.roster.map(() => (level[this.id] ?? 0) * (0.75 + this.random() * 0.45));
  }

  team(i) { return i % 2; }

  newTurn() {
    const d = this.data, level = LEVELS[this.level];
    d.turn++;
    d.delay = Math.round(1000 + d.r() * 2000);
    d.answers = this.roster.map(() => null);
    d.bots = this.roster.map(() => (this.random() < 0.08 ? { early: true, at: d.delay * 0.8 } : (() => {
      const ms = Math.round(level.react * (0.75 + this.random() * 0.6));
      return { ms, at: d.delay + ms };
    })()));
  }

  endTurn() {
    const d = this.data;
    const times = d.answers.map((a) => (a && !a.early ? a.ms : Infinity));
    times.forEach((ms, i) => {
      if (ms === Infinity) return;
      this.scores[i] += CUPS[times.filter((o) => o < ms).length] + 1;
    });
  }

  pull(i) {
    const d = this.data;
    if (d.rest > 0 || this.elapsed - d.last[i] < 0.07) return;
    d.last[i] = this.elapsed;
    d.pulls[i]++;
    const size = this.roster.filter((_, j) => this.team(j) === this.team(i)).length;
    d.pos += (this.team(i) === 0 ? -1 : 1) * (0.05 / size);
    if (Math.abs(d.pos) >= 1) {
      d.wins[d.pos < 0 ? 0 : 1]++;
      d.pos = 0;
      d.rest = 1.2;
      this.sound('goal');
    }
  }

  action(seat, a) {
    if (this.phase !== 'play' || !this.roster[seat] || this.roster[seat].bot) return;
    const d = this.data;
    if (this.id === 'hockey' && a.type === 'paddle') d.move(seat, a.x, a.y);
    else if (this.id === 'fune' && a.type === 'pull' && this.time > 0) this.pull(seat);
    else if (this.id === 'tocca' && a.type === 'react' && a.turn === d.turn && !d.answers[seat]) {
      if (a.early) d.answers[seat] = { early: true };
      else if (Number.isFinite(a.ms) && a.ms >= 80 && a.ms < TURN_TIME * 1000) d.answers[seat] = { ms: Math.round(a.ms) };
    } else if (a.type === 'score' && a.round === this.round && ['talpa', 'stelle', 'torre', 'conta'].includes(this.id)) {
      if (Number.isInteger(a.v) && a.v >= 0 && a.v <= 150) this.scores[seat] = a.v;
    }
  }

  step(dt) {
    if (this.over) return;
    if (this.phase === 'play') return this.stepPlay(dt);
    this.time -= dt;
    if (this.time > 0) return;
    if (this.phase === 'intro') this.begin();
    else this.next();
  }

  stepPlay(dt) {
    const d = this.data, level = LEVELS[this.level];
    this.elapsed += dt;
    this.time -= dt;
    if (this.id === 'hockey') {
      this.roster.forEach((_, i) => { if (this.auto(i)) d.bot(i, level.hockey, dt); });
      if (this.time > 0) d.step(dt);
      this.scores = [...d.points];
      for (const e of new Set(d.events.splice(0))) this.sound(e);
    } else if (this.id === 'fune') {
      d.rest = Math.max(0, d.rest - dt);
      this.roster.forEach((_, i) => {
        if (!this.auto(i) || this.time <= 0) return;
        d.next[i] -= dt;
        if (d.next[i] > 0) return;
        d.next[i] += (1 / level.pulls) * (0.7 + this.random() * 0.6);
        this.pull(i);
      });
      this.scores = this.roster.map((_, i) => {
        const t = this.team(i), lead = t === 0 ? -d.pos : d.pos;
        return d.wins[t] * 10 + (lead > 0.02 ? 1 : 0);
      });
    } else if (this.id === 'tocca') {
      const inTurn = (this.elapsed - d.turn * TURN_TIME) * 1000;
      this.roster.forEach((_, i) => {
        const b = d.bots[i];
        if (this.auto(i) && !d.answers[i] && inTurn >= b.at) d.answers[i] = b.early ? { early: true } : { ms: b.ms };
      });
      if (this.elapsed >= (d.turn + 1) * TURN_TIME) {
        this.endTurn();
        d.previous = d.answers;
        if (d.turn + 1 < TURNS) this.newTurn();
        else d.answers = this.roster.map(() => ({ early: true }));
      }
    } else {
      const part = Math.min(1, this.elapsed / PLAY);
      this.roster.forEach((p, i) => {
        if (this.auto(i)) this.scores[i] = Math.max(this.scores[i], Math.floor(this.botTarget[i] * part));
      });
    }
    // Un secondo in più per ricevere gli ultimi punti dai telefoni.
    if (this.time <= -1) {
      this.phase = 'result';
      this.time = RESULT;
      this.gained = cupsFor(this.scores);
      this.gained.forEach((c, i) => { this.cups[i] += c; });
      this.sound('cup');
    }
  }

  view(seat) {
    const v = {
      phase: this.phase, round: Math.min(this.round, this.order.length - 1), total: this.order.length,
      id: this.id, seed: this.seed, level: this.level, left: Math.max(0, Math.ceil(this.time ?? 0)),
      roster: this.roster, scores: this.scores, cups: this.cups, gained: this.gained, seat,
    };
    const d = this.data;
    if (this.phase !== 'play') return v;
    const r = Math.round;
    if (this.id === 'hockey') {
      v.puck = [r(d.puck.x), r(d.puck.y)];
      v.paddles = d.paddles.map((p) => [r(p.x), r(p.y)]);
    } else if (this.id === 'fune') {
      v.pos = +d.pos.toFixed(3);
      v.wins = d.wins;
      v.pulls = d.pulls;
    } else if (this.id === 'tocca') {
      v.turn = d.turn;
      v.delay = d.delay;
      v.answers = d.answers;
      v.previous = d.previous ?? null;
    }
    return v;
  }
}
