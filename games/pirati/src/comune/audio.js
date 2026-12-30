import { tone, hiss, notes, duck } from './sound.js';
export { unlockAudio, toggleMute, setTune } from './sound.js';

export const sfx = {
  tick: () => tone(700, 0.08, 'square', 0.12),
  start: () => notes([62, 69, 74], 0.1, 0.22),
  fire: () => { hiss(0.25, 0.3, 'lowpass', 1400, 200); tone(140, 0.18, 'square', 0.15, 0, -90); },
  hit: () => { hiss(0.2, 0.3, 'bandpass', 900, 300); tone(220, 0.15, 'sawtooth', 0.14, 0, -120); },
  sink: () => { hiss(0.9, 0.3, 'lowpass', 900, 100); tone(330, 0.8, 'sawtooth', 0.12, 0, -260); },
  coin: () => notes([88, 93], 0.05, 0.1, 'square', 0.09),
  bank: () => notes([76, 81, 85, 88], 0.07, 0.16),
  power: () => notes([72, 76, 79, 84, 88], 0.05, 0.14, 'triangle', 0.18),
  gold: () => { notes([79, 79, 84, 88], 0.12, 0.2); hiss(0.5, 0.12, 'highpass', 4000, 9000, 0.1); },
  end: () => { duck(1.6); notes([74, 77, 81, 86], 0.13, 0.24); notes([62, 65, 69], 0, 0.9, 'triangle', 0.1); },
};
