// Musica ed effetti generati dal codice (Web Audio). Nessun file audio.
// iPhone: l'audio si sblocca al primo tocco e suona anche con la levetta su silenzioso.
import { TUNES } from './tunes.js';

const KEY = 'salagiochi-audio';
let ctx = null, master = null, musicBus = null, fxBus = null, noise = null, timer = null;
let tune = TUNES.corsa, step = 0, nextAt = 0;
let muted = false;
try { muted = localStorage.getItem(KEY) === 'no'; } catch { /* memoria non disponibile */ }

const MUSIC_LEVEL = 0.32;
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

function build() {
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12; limiter.ratio.value = 12;
  limiter.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(limiter);
  musicBus = ctx.createGain(); musicBus.gain.value = MUSIC_LEVEL; musicBus.connect(master);
  fxBus = ctx.createGain(); fxBus.gain.value = 1; fxBus.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return true;
}

/** Da chiamare dentro un tocco, un clic o un tasto. */
export function unlockAudio() {
  try {
    // Safari 16.4+: suona anche con il telefono in silenzioso.
    if (globalThis.navigator?.audioSession) navigator.audioSession.type = 'playback';
    if (!ctx) {
      if (!build()) return;
      // Vecchi iPhone: serve far partire un suono muto dentro il tocco.
      const s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
    }
    if (ctx.state !== 'running') ctx.resume()?.catch(() => {});
    if (!timer) timer = setInterval(schedule, 80);
  } catch { ctx = null; }
}

function envelope(out, at, vol, dur, attack = 0.005) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(out);
  return g;
}

function osc(out, at, f, dur, type, vol, slide = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), at + dur);
  o.connect(envelope(out, at, vol, dur));
  o.start(at); o.stop(at + dur + 0.02);
}

function burst(out, at, dur, vol, filter, from, to = from) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noise;
  f.type = filter;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur);
  s.connect(f).connect(envelope(out, at, vol, dur));
  s.start(at, Math.random() * 0.4); s.stop(at + dur + 0.02);
}

const live = () => ctx && !muted && ctx.state === 'running';
/** Nota di un effetto. */
export function tone(f, dur, type = 'square', vol = 0.12, delay = 0, slide = 0) {
  if (live()) osc(fxBus, ctx.currentTime + delay, f, dur, type, vol, slide);
}
/** Rumore filtrato: scoppi, colpi, fruscii. */
export function hiss(dur, vol = 0.3, filter = 'lowpass', from = 1200, to = from, delay = 0) {
  if (live()) burst(fxBus, ctx.currentTime + delay, dur, vol, filter, from, to);
}
export const notes = (list, gap = 0.11, dur = 0.18, type = 'square', vol = 0.11) =>
  list.forEach((m, i) => tone(freq(m), dur, type, vol, i * gap));

/** Abbassa la musica durante una fanfara. */
export function duck(seconds) {
  if (!live()) return;
  const g = musicBus.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(MUSIC_LEVEL * 0.2, t);
  g.setValueAtTime(MUSIC_LEVEL * 0.2, t + seconds);
  g.linearRampToValueAtTime(MUSIC_LEVEL, t + seconds + 0.6);
}

export function setTune(name) { tune = TUNES[name] ?? tune; step = 0; }

// Sequencer: 8 ottavi per battuta, programmati con un piccolo anticipo.
function playStep(at) {
  const len = 30 / tune.bpm;
  const bar = Math.floor(step / 8) % tune.chords.length;
  const beat = step % 8;
  const [root, third, fifth] = tune.chords[bar];
  if (beat % 2 === 0) osc(musicBus, at, freq((beat % 4 === 0 ? root : fifth) - 24), len * 1.6, 'triangle', 0.3);
  else for (const n of [root, third, fifth]) osc(musicBus, at, freq(n), len * 0.6, 'square', 0.035);
  const note = tune.melody[bar][beat];
  if (note) osc(musicBus, at, freq(note), len * 0.95, tune.lead, 0.14);
  if (beat % 4 === 0) osc(musicBus, at, 150, 0.14, 'sine', 0.45, -100);
  if (beat % 4 === 2) burst(musicBus, at, 0.1, 0.16, 'highpass', 1800);
  if (tune.hat) burst(musicBus, at, 0.035, 0.06, 'highpass', 7000);
}

function schedule() {
  if (!live()) return;
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
  while (nextAt < ctx.currentTime + 0.3) {
    playStep(nextAt);
    nextAt += 30 / tune.bpm;
    step = (step + 1) % (tune.chords.length * 8);
  }
}

const label = () => (muted ? 'Audio no' : 'Audio sì');
let fab = null;
function paint() {
  const main = document.getElementById('mute');
  if (main) main.textContent = label();
  if (fab) { fab.textContent = muted ? '🔇' : '🔊'; fab.setAttribute('aria-label', label()); }
}

export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem(KEY, muted ? 'no' : 'si'); } catch { /* memoria non disponibile */ }
  unlockAudio();
  if (master) master.gain.value = muted ? 0 : 1;
  if (globalThis.document) paint();
  return muted;
}

if (globalThis.document) {
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    addEventListener(type, unlockAudio, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    (document.hidden ? ctx.suspend() : ctx.resume())?.catch(() => {});
  });
  // Tasto audio anche nei menu, quando quello della partita non si vede.
  fab = document.createElement('button');
  fab.id = 'audio-fab';
  fab.type = 'button';
  fab.style.cssText = 'position:fixed;right:max(8px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));z-index:20;width:42px;height:42px;padding:0;border:0;border-radius:50%;background:#232a4d;color:#fff;font-size:20px;line-height:42px;cursor:pointer';
  fab.onclick = () => { toggleMute(); fab.blur(); };
  document.body.append(fab);
  paint();
  setInterval(() => { fab.hidden = !!document.getElementById('mute')?.getClientRects().length; }, 250);
}

/** Motore: un suono continuo la cui altezza segue la velocità (0..1). */
export function engine() {
  let o = null, o2 = null, g = null;
  const stop = () => {
    if (!o) return;
    try { o.stop(); o2.stop(); g.disconnect(); } catch { /* già fermo */ }
    o = null;
  };
  return {
    stop,
    set(rev, gas, pitch = 1) {
      if (!live()) return stop();
      if (!o) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 700;
        g = ctx.createGain(); g.gain.value = 0; f.connect(g).connect(fxBus);
        o = ctx.createOscillator(); o.type = 'sawtooth'; o.connect(f); o.start();
        o2 = ctx.createOscillator(); o2.type = 'square'; o2.connect(f); o2.start();
      }
      // Marce finte: il suono sale e ricade, come un cambio.
      const gear = Math.min(3, Math.floor(rev * 4));
      const inGear = rev * 4 - gear;
      const hz = (55 + gear * 14 + inGear * 75) * pitch;
      o.frequency.setTargetAtTime(hz, ctx.currentTime, 0.05);
      o2.frequency.setTargetAtTime(hz / 2.02, ctx.currentTime, 0.05);
      g.gain.setTargetAtTime(gas ? 0.075 : 0.045, ctx.currentTime, 0.08);
    },
  };
}
