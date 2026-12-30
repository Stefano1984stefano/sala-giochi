// Suoni calcolati dal codice: nessun file da scaricare. Funzioni pure: danno i campioni tra -1 e 1.

export const SOUND_RATE = 32000;

function randomFrom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}

const track = (seconds) => new Float32Array(Math.ceil(seconds * SOUND_RATE));

// Rumore filtrato che si spegne. from/to: taglio in Hz all'inizio e alla fine. band: tiene solo la zona del taglio.
function hiss(out, seed, { at = 0, seconds, level, from, to = from, attack = 0.0008, band = false, q = 0.9 }) {
  const random = randomFrom(seed);
  const start = Math.floor(at * SOUND_RATE);
  const n = Math.min(out.length - start, Math.floor(seconds * SOUND_RATE));
  let low = 0;
  let mid = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SOUND_RATE;
    const k = i / n;
    const f = 2 * Math.sin((Math.PI * Math.min(from * (to / from) ** k, SOUND_RATE / 6.5)) / SOUND_RATE);
    const high = random() - low - q * mid;
    mid += f * high;
    low += f * mid;
    // Scende di circa 60 dB lungo la durata e finisce a zero.
    out[start + i] += (band ? mid : low) * level * Math.min(1, t / attack) * Math.exp(-6.9 * k) * (1 - k);
  }
}

// Nota che scivola da una frequenza all'altra. shape: 1 = pura, di più = più ruvida.
function note(out, { at = 0, seconds, level, from, to = from, attack = 0.001, shape = 1 }) {
  const start = Math.floor(at * SOUND_RATE);
  const n = Math.min(out.length - start, Math.floor(seconds * SOUND_RATE));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    phase += (2 * Math.PI * from * (to / from) ** Math.min(1, k * 1.6)) / SOUND_RATE;
    out[start + i] += Math.tanh(Math.sin(phase) * shape) * level * Math.min(1, i / SOUND_RATE / attack) * Math.exp(-5 * k) * (1 - k);
  }
}

// Scatto metallico: due note alte e corte più un soffio.
function click(out, seed, at, level, pitch = 1) {
  note(out, { at, seconds: 0.035, level: level * 0.5, from: 2100 * pitch, to: 1700 * pitch });
  note(out, { at, seconds: 0.022, level: level * 0.4, from: 3350 * pitch });
  hiss(out, seed, { at, seconds: 0.045, level, from: 3200 * pitch, band: true, q: 0.5 });
  note(out, { at, seconds: 0.03, level: level * 0.5, from: 260 * pitch, to: 150 * pitch });
}

function finish(out, drive, peak) {
  let top = 1e-6;
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.tanh(out[i] * drive);
    top = Math.max(top, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] *= peak / top;
  return out;
}

// La voce di ogni arma.
// crack: schiocco iniziale. blast: soffio dello sparo [Hz inizio, Hz fine, secondi]. thump: colpo basso [Hz, Hz, secondi].
// tail: coda [Hz, secondi, forza]. ring: risonanza metallica [Hz, forza]. mech: scatti dopo il colpo [[secondi, tono]].
export const SHOT_VOICES = {
  tempesta: { crack: 0.9, blast: [5200, 700, 0.16], thump: [190, 62, 0.11, 0.9], tail: [900, 0.42, 0.2], ring: [1450, 0.05], drive: 2.2, peak: 0.8 },
  falco: { crack: 0.8, blast: [3600, 420, 0.21], thump: [150, 46, 0.16, 1.2], tail: [650, 0.55, 0.26], ring: [880, 0.07], drive: 2.6, peak: 0.88 },
  vespa: { crack: 0.75, blast: [6200, 1500, 0.09], thump: [270, 110, 0.06, 0.6], tail: [1500, 0.2, 0.12], ring: [2300, 0.08], drive: 1.8, peak: 0.62 },
  scirocco: { crack: 0.6, blast: [4300, 950, 0.12], thump: [225, 84, 0.08, 0.8], tail: [1050, 0.26, 0.15], ring: [1750, 0.05], drive: 2, peak: 0.68 },
  muro: { crack: 0.7, blast: [2900, 330, 0.2], thump: [125, 42, 0.17, 1.5], tail: [520, 0.5, 0.28], ring: [640, 0.1], drive: 2.8, peak: 0.9 },
  tuono: { crack: 0.7, blast: [2700, 210, 0.34], thump: [110, 33, 0.28, 1.7], tail: [420, 0.75, 0.32], drive: 3.2, peak: 1, mech: [[0.36, 0.7], [0.5, 0.85]] },
  lince: { crack: 1.5, blast: [6800, 380, 0.3], thump: [135, 36, 0.24, 1.4], tail: [780, 1.15, 0.4], ring: [1150, 0.04], drive: 3, peak: 1, mech: [[0.55, 1.1], [0.78, 0.9]] },
  p9: { crack: 0.7, blast: [5600, 1200, 0.1], thump: [240, 92, 0.07, 0.7], tail: [1200, 0.24, 0.13], ring: [2650, 0.1], drive: 1.9, peak: 0.66 },
  duna: { crack: 1, blast: [4000, 480, 0.2], thump: [165, 48, 0.15, 1.3], tail: [700, 0.52, 0.24], ring: [1900, 0.09], drive: 2.7, peak: 0.88 },
  lancia: { crack: 0.2, blast: [1600, 260, 0.7], thump: [82, 30, 0.35, 1.2], tail: [900, 1, 0.45], drive: 2.2, peak: 0.95 },
};

function shot(v, seed) {
  const mech = v.mech || [];
  const out = track(Math.max(v.blast[2], v.tail[1] + 0.02, ...mech.map(([at]) => at + 0.06)));
  hiss(out, seed, { seconds: 0.012, level: v.crack * 1.6, from: 4900, attack: 0.0002, q: 0.6 });
  hiss(out, seed + 1, { seconds: v.blast[2], level: 1.5, from: v.blast[0], to: v.blast[1] });
  note(out, { seconds: v.thump[2], level: v.thump[3], from: v.thump[0], to: v.thump[1], shape: 1.6 });
  if (v.ring) note(out, { seconds: 0.07, level: v.ring[1], from: v.ring[0], to: v.ring[0] * 0.92, shape: 2 });
  // Coda: lo sparo che torna dalle case attorno.
  hiss(out, seed + 2, { at: 0.02, seconds: v.tail[1] - 0.02, level: v.tail[2] * 2, from: v.tail[0], to: v.tail[0] * 0.35, attack: 0.03 });
  for (const [at, tone] of mech) click(out, seed + 3, at, 0.16, tone);
  return finish(out, v.drive, v.peak);
}

const make = (seconds, peak, draw, drive = 1.4) => {
  const out = track(seconds);
  draw(out);
  return finish(out, drive, peak);
};

// Rumore continuo che si ripete senza stacchi: l'inizio e la fine si sfumano uno nell'altro.
function loop(seconds, peak, draw) {
  const fade = 0.8;
  const long = track(seconds + fade);
  draw(long);
  const n = Math.floor(seconds * SOUND_RATE);
  const f = Math.floor(fade * SOUND_RATE);
  const out = long.slice(0, n);
  for (let i = 0; i < f; i++) {
    const k = i / f;
    out[i] = long[i] * Math.sqrt(k) + (long[n + i] || 0) * Math.sqrt(1 - k);
  }
  return finish(out, 1, peak);
}

const step = (peak, seed, { low, from, to, grit = 0, seconds = 0.11 }) =>
  make(seconds, peak, (o) => {
    note(o, { seconds: 0.05, level: low, from: 125, to: 62 });
    hiss(o, seed, { seconds, level: 0.9, from, to, attack: 0.003 });
    if (grit) hiss(o, seed + 1, { at: 0.018, seconds: seconds - 0.02, level: grit, from: 3400, to: 2200, band: true, attack: 0.008 });
  });

const SOUNDS = {
  // Passi. Tre versioni per superficie, così non sembrano una mitraglia.
  ...Object.fromEntries(
    [0, 1, 2].flatMap((i) => [
      [`foot-hard-${i}`, () => step(0.5, 100 + i * 7, { low: 0.7, from: 1500 + i * 160, to: 500, seconds: 0.08 })],
      [`foot-sand-${i}`, () => step(0.42, 130 + i * 7, { low: 0.35, from: 900 + i * 90, to: 420, grit: 0.5, seconds: 0.14 })],
      [`foot-grass-${i}`, () => step(0.38, 160 + i * 7, { low: 0.3, from: 700 + i * 80, to: 400, grit: 0.75, seconds: 0.13 })],
      [
        `foot-wood-${i}`,
        () =>
          make(0.13, 0.55, (o) => {
            note(o, { seconds: 0.12, level: 1, from: 185 + i * 14, to: 120, shape: 1.5 });
            hiss(o, 190 + i, { seconds: 0.05, level: 0.8, from: 1300, to: 500 });
          }),
      ],
    ])
  ),
  land: () =>
    make(0.24, 0.8, (o) => {
      note(o, { seconds: 0.22, level: 1.2, from: 120, to: 44 });
      hiss(o, 11, { seconds: 0.16, level: 1, from: 1100, to: 260 });
    }),
  // Ricarica, un pezzo alla volta.
  "mag-out": () => make(0.16, 0.4, (o) => { click(o, 21, 0, 0.8, 0.8); hiss(o, 22, { at: 0.03, seconds: 0.12, level: 0.4, from: 2600, to: 1500, band: true, attack: 0.02 }); }),
  "mag-in": () => make(0.16, 0.5, (o) => { hiss(o, 23, { seconds: 0.05, level: 0.4, from: 1800, band: true, attack: 0.02 }); click(o, 24, 0.045, 1, 0.65); note(o, { at: 0.045, seconds: 0.09, level: 0.7, from: 170, to: 90 }); }),
  bolt: () => make(0.24, 0.5, (o) => { click(o, 25, 0, 0.9, 1.1); hiss(o, 26, { at: 0.02, seconds: 0.09, level: 0.5, from: 2900, band: true, attack: 0.02 }); click(o, 27, 0.13, 1.1, 0.85); }),
  shell: () => make(0.13, 0.42, (o) => { click(o, 28, 0, 0.6, 0.9); click(o, 29, 0.05, 0.9, 0.6); }),
  empty: () => make(0.06, 0.35, (o) => click(o, 30, 0, 1, 1.25)),
  // Colpi sulle superfici.
  "hit-wall": () => make(0.16, 0.5, (o) => { hiss(o, 41, { seconds: 0.03, level: 1.2, from: 4200 }); hiss(o, 42, { at: 0.01, seconds: 0.14, level: 0.8, from: 1700, to: 500, attack: 0.004 }); }),
  "hit-wood": () => make(0.14, 0.5, (o) => { note(o, { seconds: 0.1, level: 1, from: 330, to: 190, shape: 1.8 }); hiss(o, 43, { seconds: 0.07, level: 1, from: 2400, to: 900 }); }),
  "hit-metal": () => make(0.42, 0.45, (o) => { for (const [f, l] of [[1180, 0.7], [1875, 0.5], [2890, 0.4], [4110, 0.2]]) note(o, { seconds: 0.4, level: l, from: f, to: f * 0.99 }); hiss(o, 44, { seconds: 0.03, level: 1, from: 4600 }); }),
  "hit-earth": () => make(0.16, 0.42, (o) => { note(o, { seconds: 0.07, level: 0.7, from: 150, to: 70 }); hiss(o, 45, { seconds: 0.15, level: 1, from: 1200, to: 350 }); }),
  "hit-flesh": () => make(0.1, 0.45, (o) => { note(o, { seconds: 0.08, level: 1, from: 210, to: 95 }); hiss(o, 46, { seconds: 0.06, level: 0.8, from: 1100, to: 500 }); }),
  // Pallottola che passa vicino alla testa.
  whiz: () =>
    make(0.19, 0.5, (o) => {
      hiss(o, 51, { seconds: 0.19, level: 1, from: 4300, to: 1100, band: true, attack: 0.03, q: 0.18 });
      hiss(o, 52, { seconds: 0.012, level: 1.6, from: 4900, attack: 0.0002 });
    }),
  explode: () =>
    make(1.7, 1, (o) => {
      hiss(o, 61, { seconds: 0.03, level: 2.4, from: 4600, attack: 0.0004 });
      hiss(o, 62, { seconds: 0.65, level: 2.6, from: 2600, to: 130 });
      note(o, { seconds: 0.7, level: 1.8, from: 88, to: 26, shape: 1.8 });
      hiss(o, 63, { at: 0.05, seconds: 1.6, level: 1.6, from: 620, to: 120, attack: 0.06 });
      // Detriti che ricadono.
      for (let i = 0; i < 9; i++) hiss(o, 70 + i, { at: 0.35 + i * 0.09 + (i % 3) * 0.02, seconds: 0.05, level: 0.22 * (1 - i / 12), from: 2600 - i * 130, band: true });
    }, 2.6),
  bang: () => make(0.7, 0.95, (o) => { hiss(o, 81, { seconds: 0.02, level: 3, from: 4900, attack: 0.0002 }); hiss(o, 82, { seconds: 0.3, level: 1.8, from: 4700, to: 500 }); hiss(o, 83, { at: 0.02, seconds: 0.66, level: 0.7, from: 900, to: 300, attack: 0.02 }); }, 2.4),
  bounce: () => make(0.13, 0.4, (o) => { click(o, 85, 0, 0.9, 0.75); note(o, { seconds: 0.1, level: 0.5, from: 520, to: 470 }); }),
  smoke: () => make(1.3, 0.4, (o) => hiss(o, 86, { seconds: 1.3, level: 1, from: 4200, to: 1900, band: true, attack: 0.09 })),
  rotor: () => make(0.13, 0.7, (o) => { note(o, { seconds: 0.12, level: 1.2, from: 95, to: 52, attack: 0.012 }); hiss(o, 87, { seconds: 0.1, level: 0.8, from: 800, to: 260, attack: 0.012 }); }),
  // Fischio nelle orecchie dopo l'accecante.
  ring: () => make(2.4, 0.22, (o) => { note(o, { seconds: 2.4, level: 1, from: 3150, attack: 0.02 }); note(o, { seconds: 2.2, level: 0.4, from: 4720, attack: 0.02 }); }, 1),
  // Sottofondo.
  wind: () =>
    loop(9, 0.5, (o) => {
      const random = randomFrom(91);
      let a = 0;
      let b = 0;
      for (let i = 0; i < o.length; i++) {
        const t = i / SOUND_RATE;
        const gust = 0.55 + 0.3 * Math.sin(t * 0.9) + 0.15 * Math.sin(t * 2.3 + 1);
        a += (random() - a) * (0.03 + 0.03 * gust);
        b += (a - b) * 0.12;
        o[i] = b * gust * 6;
      }
    }),
  night: () =>
    loop(8, 0.4, (o) => {
      const random = randomFrom(92);
      let a = 0;
      for (let i = 0; i < o.length; i++) {
        const t = i / SOUND_RATE;
        a += (random() - a) * 0.012;
        // Tre grilli, ognuno con il suo ritmo.
        let c = 0;
        for (const [f, every, off, l] of [[4150, 0.94, 0, 0.1], [4480, 1.37, 0.4, 0.06], [3890, 2.1, 1.1, 0.05]]) {
          const p = (t + off) % every;
          if (p < 0.3) c += Math.sin(2 * Math.PI * f * t) * l * Math.max(0, Math.sin(2 * Math.PI * 27 * p)) ** 2 * Math.sin((Math.PI * p) / 0.3);
        }
        o[i] = a * 1.6 + c;
      }
    }),
};

for (const [id, voice] of Object.entries(SHOT_VOICES)) SOUNDS[`shot-${id}`] = () => shot(voice, 200 + id.length * 31 + id.charCodeAt(0));

export const SOUND_NAMES = Object.keys(SOUNDS);

const done = new Map();

export function soundSamples(name) {
  if (!done.has(name)) done.set(name, SOUNDS[name]());
  return done.get(name);
}

// Risposta di una stanza: serve per l'eco al chiuso. Due canali un po' diversi danno larghezza.
export function roomEcho(seconds, rate) {
  return [1, 2].map((seed) => {
    const random = randomFrom(seed * 977);
    const out = new Float32Array(Math.ceil(seconds * rate));
    let low = 0;
    for (let i = 0; i < out.length; i++) {
      const k = i / out.length;
      low += (random() - low) * (0.6 - 0.45 * k);
      out[i] = low * Math.exp(-4.5 * k) * (1 - k);
    }
    for (const at of [0.007, 0.013, 0.021, 0.034]) out[Math.floor((at + seed * 0.0013) * rate)] += 0.7 - at * 8;
    return out;
  });
}

// Quanto si attutisce un suono lontano o dietro un muro: volume e taglio degli acuti (Hz).
export function soundPath(distance, range, blocked, { wallGain, wallCutoff }) {
  const k = Math.max(0, 1 - distance / range);
  if (k <= 0) return null;
  const near = 1 / (1 + (distance / range) * 9);
  return {
    gain: near * Math.min(1, k * 4) * (blocked ? wallGain : 1),
    cutoff: Math.min(blocked ? wallCutoff : 20000, 900 + 15000 * k * k),
  };
}
