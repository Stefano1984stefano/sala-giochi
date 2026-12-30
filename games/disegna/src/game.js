import { THEMES } from './words.js';

export const CHOOSE = 12, DRAW = 75, REVEAL = 6, TURNS = 2;
export const WIDTH = 1000, HEIGHT = 1000, GRACE = 60;
export const MULT = { 1: 1, 2: 1.5, 3: 2 };
export const INKS = ['#111111', '#ffffff', '#e63946', '#ff8c00', '#ffd23f', '#2a9d4a', '#1d7fe0', '#8e44ad', '#8d5524', '#ff7eb6'];
export const SIZES = [6, 16, 40];

export const normalize = (s) =>
  String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/** true se manca, avanza o cambia una sola lettera. */
export function near(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0, j = 0, errors = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++errors > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return errors + (a.length - i) + (b.length - j) <= 1;
}

const int = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

export class Game {
  constructor(players, random = Math.random, family = []) {
    this.family = family;
    this.gallery = [];
    this.votes = {};
    this.names = players.map((p) => p.name);
    this.online = players.map(() => true);
    this.scores = players.map(() => 0);
    this.random = random;
    this.outbox = [];
    this.used = new Set();
    this.turn = -1;
    this.turns = players.length * TURNS;
    this.over = false;
    this.fx = 0; this.sound = '';
    this.next();
  }

  play(sound) { this.fx++; this.sound = sound; }
  tell(msg, to = null) { this.outbox.push({ to, msg }); }
  feed(text, seat = null, to = null) { this.tell({ type: 'feed', text, seat }, to); }

  pickWords() {
    const pick = (list) => list[Math.floor(this.random() * list.length)];
    const names = Object.keys(THEMES);
    const out = [];
    for (const level of [1, 2, 3]) {
      let theme, w;
      do { theme = pick(names); w = pick(THEMES[theme][level - 1]); } while (this.used.has(w) || out.some((o) => o.theme === theme));
      out.push({ w, level, theme });
    }
    const mine = this.family.filter((w) => !this.used.has(w));
    if (mine.length) out.push({ w: pick(mine), level: 2, theme: 'famiglia' });
    return out;
  }

  next() {
    do this.turn++; while (this.turn < this.turns && !this.online[this.turn % this.names.length]);
    this.ops = [];
    this.tell({ type: 'canvas', ops: [] });
    if (this.turn >= this.turns || this.online.filter(Boolean).length < 2) return this.finish();
    this.drawer = this.turn % this.names.length;
    this.options = this.pickWords();
    this.word = '';
    this.theme = '';
    this.level = 1;
    this.guessed = new Set();
    this.shown = new Set();
    this.phase = 'choose';
    this.timer = CHOOSE;
  }

  finish() {
    this.over = true;
    this.phase = 'end';
    this.timer = 0;
    this.play('end');
    this.tell({ type: 'gallery', items: this.gallery });
  }

  choose(i) {
    ({ w: this.word, theme: this.theme, level: this.level } = this.options[i]);
    this.used.add(this.word);
    this.phase = 'draw';
    this.timer = DRAW;
    this.play('start');
  }

  keep() {
    if (this.ops.length && this.word) this.gallery.push({ word: this.word, drawer: this.drawer, ops: this.ops });
  }

  reveal(reason) {
    this.keep();
    this.phase = 'reveal';
    this.timer = REVEAL;
    this.feed(`${reason} La parola era «${this.word || '—'}».`);
  }

  setOnline(seat, online) {
    this.online[seat] = online;
    if (this.over) return;
    const present = this.online.filter(Boolean).length;
    if (this.phase === 'wait') {
      if (present >= 2) { this.phase = this.held.phase; this.timer = this.held.timer; this.feed('Si riparte!'); }
      return;
    }
    if (online) return;
    if (present < 2) {
      // Si aspetta chi è uscito: può rientrare senza perdere i punti.
      this.held = { phase: this.phase, timer: this.timer };
      this.phase = 'wait';
      this.timer = GRACE;
      return;
    }
    if (seat === this.drawer && this.phase !== 'reveal') this.reveal('Chi disegnava si è scollegato.');
    else this.checkAllGuessed();
  }

  checkAllGuessed() {
    if (this.phase !== 'draw') return;
    const waiting = this.names.some((_, i) => i !== this.drawer && this.online[i] && !this.guessed.has(i));
    if (!waiting) this.reveal('Avete indovinato tutti!');
  }

  action(seat, a) {
    if (seat < 0) return;
    if (a.type === 'vote') return this.vote(seat, a.i);
    if (this.over) return;
    const drawing = seat === this.drawer && this.phase === 'draw';
    if (a.type === 'choose' && seat === this.drawer && this.phase === 'choose' && this.options[a.i]) this.choose(a.i);
    else if (a.type === 'stroke' && drawing) this.stroke(a);
    else if (a.type === 'undo' && drawing) { this.ops.pop(); this.tell({ type: 'canvas', ops: this.ops }); }
    else if (a.type === 'clear' && drawing) { this.ops = []; this.tell({ type: 'canvas', ops: [] }); }
    else if (a.type === 'fill' && drawing) this.fill(a);
    else if (a.type === 'guess') this.guess(seat, a.text);
  }

  fill(a) {
    if (this.ops.filter((o) => o.fill).length >= 40 || this.ops.length >= 600) return;
    const op = { id: int(a.id, 1e9), fill: true, color: int(a.color, INKS.length - 1), size: 0, pts: [int(a.x, WIDTH - 1), int(a.y, HEIGHT - 1)] };
    this.ops.push(op);
    this.names.forEach((_, i) => i !== this.drawer && this.tell({ type: 'fill', ...op }, i));
  }

  /** A fine partita: un voto a testa al disegno più buffo, non al proprio. */
  vote(seat, i) {
    if (this.over && this.gallery[i] && this.gallery[i].drawer !== seat) this.votes[seat] = i;
  }

  stroke(a) {
    if (!Array.isArray(a.pts) || a.pts.length < 2 || a.pts.length > 400) return;
    const pts = a.pts.slice(0, a.pts.length - (a.pts.length % 2)).map((v, i) => int(v, i % 2 ? HEIGHT : WIDTH));
    const id = int(a.id, 1e9);
    const color = int(a.color, INKS.length - 1), size = int(a.size, SIZES.length - 1);
    let op = this.ops.at(-1);
    if (!op || op.id !== id) {
      if (this.ops.length >= 600) return;
      op = { id, color, size, pts: [] };
      this.ops.push(op);
    }
    if (op.pts.length > 6000) return;
    op.pts.push(...pts);
    const part = { type: 'stroke', id, color: op.color, size: op.size, pts };
    this.names.forEach((_, i) => i !== this.drawer && this.tell(part, i));
  }

  guess(seat, raw) {
    const text = String(raw ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30);
    if (this.phase !== 'draw' || seat === this.drawer || this.guessed.has(seat) || !text) return;
    const guess = normalize(text), word = normalize(this.word);
    if (guess === word) {
      this.guessed.add(seat);
      const mult = MULT[this.level];
      this.scores[seat] += Math.round((50 + 50 * this.timer / DRAW) * mult);
      this.scores[this.drawer] += Math.round(25 * mult);
      this.feed(`${this.names[seat]} ha indovinato!`, seat);
      this.play('ok');
      this.checkAllGuessed();
    } else {
      if (near(guess, word)) this.feed('Ci sei quasi!', null, seat);
      // Un tentativo che contiene la parola la svelerebbe agli altri.
      if (guess.includes(word)) return this.feed(`Tu: ${text}`, seat, seat);
      this.feed(`${this.names[seat]}: ${text}`, seat);
    }
  }

  step(dt) {
    if (this.over) return;
    this.timer -= dt;
    if (this.phase === 'wait') { if (this.timer <= 0) this.finish(); return; }
    if (this.phase === 'draw' && this.word.length > 3) {
      const wanted = this.timer < DRAW * 0.25 ? 2 : this.timer < DRAW * 0.5 ? 1 : 0;
      while (this.shown.size < Math.min(wanted, this.word.length - 2)) this.shown.add(Math.floor(this.random() * this.word.length));
    }
    if (this.timer > 0) return;
    if (this.phase === 'choose') this.choose(0);
    else if (this.phase === 'draw') this.reveal('Tempo scaduto!');
    else this.next();
  }

  view(seat) {
    const knows = seat === this.drawer || this.phase === 'reveal' || this.guessed?.has(seat);
    return {
      phase: this.phase, time: Math.ceil(Math.max(0, this.timer)), drawer: this.drawer,
      turn: Math.min(this.turn + 1, this.turns), turns: this.turns,
      scores: this.scores, online: this.online, guessed: [...(this.guessed ?? [])],
      options: this.phase === 'choose' && seat === this.drawer ? this.options : null,
      theme: this.theme, level: this.level,
      votes: this.over ? this.gallery.map((_, i) => Object.values(this.votes).filter((v) => v === i).length) : null,
      myVote: this.votes[seat] ?? null,
      hint: !this.word ? '' : knows ? this.word
        : [...this.word].map((c, i) => (c === ' ' || c === "'" ? c : this.shown.has(i) ? c : '_')).join(' '),
      letters: this.word.replace(/[ ']/g, '').length, fx: this.fx, sound: this.sound,
    };
  }

  sync() {
    const out = [{ type: 'canvas', ops: this.ops }];
    if (this.over) out.push({ type: 'gallery', items: this.gallery });
    return out;
  }
}
