// Ogni telefono fa girare la stessa fisica per non aspettare la rete:
// la propria auto risponde subito e la posizione dell'arbitro corregge piano gli errori.
import { stepCar, collide, slipstream } from './physics.js';
import { setTrack } from './track.js';
import { DT } from './game.js';

const MAX_AHEAD = 0.5;
const MAX_LATE = 0.3;
const FADE = 6; // quanto in fretta si assorbono le correzioni

export class Predictor {
  constructor() { this.lead = 0; this.reset(); }
  reset() { this.cars = []; this.history = []; this.n = 0; this.seat = -1; this.running = false; this.rest = 0; this.ahead = null; this.offset = null; this.clock = 0; }

  /** Comando nuovo del giocatore: restituisce il numero da mandare all'arbitro. */
  input(input, time) {
    this.n++;
    this.history.push({ n: this.n, t: time, input: { ...input } });
    if (this.history.length > 120) this.history.shift();
    return this.n;
  }

  inputAt(time) {
    for (let k = this.history.length - 1; k >= 0; k--) if (this.history[k].t <= time) return this.history[k].input;
    return null;
  }

  snapshot(view, seat, time) {
    setTrack(view.track);
    this.seat = seat;
    this.running = view.phase === 'gara' || view.phase === 'fine';
    const old = this.cars;
    this.lead = this.rest;
    const cars = view.cars.map((c) => ({ ...c, input: { s: c.input[0], g: c.input[1], b: c.input[2], t: c.input[3], m: c.input[4], k: c.input[5] }, slip: 0, hit: 0, ox: 0, oy: 0, oa: 0 }));
    // Quanto è vecchia questa fotografia: lo dice l'ultimo comando che l'arbitro ha ricevuto.
    const mine = view.cars[seat];
    const sent = mine && this.history.find((h) => h.n === mine.ack);
    // La rete non è regolare: l'anticipo si cambia poco per volta, altrimenti le auto saltellano.
    let measured = sent ? Math.max(0, Math.min(MAX_AHEAD, time - sent.t - mine.age)) : null;
    // Alcune fotografie arrivano in ritardo rispetto alle altre: l'orologio della gara dice di
    // quanto, e quelle si portano avanti di più, così le auto non tornano indietro.
    let late = 0;
    if (this.running) {
      const d = time - view.clock;
      if (this.offset === null || view.clock < this.clock || d < this.offset) this.offset = d;
      else this.offset += 0.001; // la rete può anche diventare stabilmente più lenta
      this.clock = view.clock;
      late = Math.min(MAX_LATE, d - this.offset);
    }
    if (measured !== null) measured = Math.max(0, measured - late);
    if (measured !== null) this.ahead = this.ahead === null ? measured : this.ahead + (measured - this.ahead) * 0.08;
    const ahead = Math.min(MAX_AHEAD, (this.ahead ?? 0) + late);
    if (this.running && ahead > 0) {
      const steps = Math.floor(ahead / DT);
      this.rest = ahead - steps * DT;
      for (let k = 0, t = time - ahead; k < steps; k++, t += DT) {
        slipstream(cars, DT);
        for (const [i, c] of cars.entries()) {
          const input = (i === seat && !c.done && this.inputAt(t)) || c.input;
          stepCar(c, input, DT);
        }
        collide(cars);
      }
    }
    cars.forEach((c, i) => {
      const p = old[i];
      if (!p || p.kind !== c.kind) return;
      const ox = p.x + p.vx * this.lead + p.ox - c.x - c.vx * this.rest, oy = p.y + p.vy * this.lead + p.oy - c.y - c.vy * this.rest;
      if (Math.hypot(ox, oy) > 220) return;
      c.ox = ox; c.oy = oy; c.oa = Math.atan2(Math.sin(p.a + p.oa - c.a), Math.cos(p.a + p.oa - c.a));
      c.slip = p.slip;
    });
    this.cars = cars;
  }

  advance(dt, mine) {
    const fade = Math.exp(-dt * FADE);
    for (const c of this.cars) { c.ox *= fade; c.oy *= fade; c.oa *= fade; }
    if (!this.running) return;
    this.rest = Math.min(0.1, this.rest + dt);
    while (this.rest >= DT) {
      this.rest -= DT;
      slipstream(this.cars, DT);
      this.cars.forEach((c, i) => stepCar(c, i === this.seat && !c.done && mine ? mine : c.input, DT));
      collide(this.cars);
    }
  }

  /** Posizioni da disegnare in questo istante (anche tra un passo di fisica e l'altro). */
  shown() { return this.cars.map((c) => ahead(c, this.running ? this.rest : 0, c)); }
}

/** L'auto spostata in avanti di `t` secondi, per disegnarla in modo fluido. */
export function ahead(c, t, offset = null) {
  return { ...c, x: c.x + c.vx * t, y: c.y + c.vy * t, a: c.a + (c.crash && c.rolled ? 0 : c.w * t), ta: c.ta + (c.crash ? 0 : c.tw * t), ox: offset?.ox ?? 0, oy: offset?.oy ?? 0, oa: offset?.oa ?? 0 };
}
