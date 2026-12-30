import { tone, hiss, notes, duck } from './sound.js';
export { unlockAudio, toggleMute, setTune } from './sound.js';

const fanfare = () => { duck(1.6); notes([72, 76, 79, 84], 0.13, 0.22); notes([60, 64, 67], 0, 0.9, 'triangle', 0.1); tone(1047, 0.7, 'square', 0.09, 0.55); hiss(0.5, 0.08, 'highpass', 5000, 9000, 0.55); };

export const sfx = {
  ok: () => notes([76, 83], 0.1, 0.17),
  start: () => notes([69, 76, 81], 0.07, 0.2),
  tick: () => tone(700, 0.07, 'square', 0.11),
  end: fanfare,
  win: fanfare,
  lose: () => { duck(1.4); notes([67, 64, 60, 55], 0.2, 0.3, 'triangle', 0.2); },
  throw: () => { tone(380, 0.1, 'sine', 0.12, 0, 260); hiss(0.12, 0.1, 'bandpass', 700, 2500); },
  splat: () => { hiss(0.14, 0.35, 'lowpass', 2200, 300); tone(160, 0.12, 'sawtooth', 0.08, 0, -60); },
  hurt: () => tone(240, 0.28, 'sawtooth', 0.14, 0, -140),
  swing: () => hiss(0.18, 0.3, 'bandpass', 600, 2800),
  shout: () => { tone(330, 0.22, 'sawtooth', 0.09, 0, 120); tone(495, 0.22, 'square', 0.05, 0.03, 160); },
  prize: () => notes([72, 76, 79, 84, 88], 0.06, 0.14),
  fill: () => tone(300, 0.2, 'sine', 0.18, 0, 500),
};
