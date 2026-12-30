import { tone, hiss, notes, duck } from './sound.js';
export { unlockAudio, toggleMute, setTune } from './sound.js';

export const sfx = {
  tap: () => tone(620, 0.05, 'triangle', 0.14),
  beep: () => tone(1350, 0.09, 'square', 0.1),
  rip: () => hiss(0.45, 0.35, 'highpass', 900, 5200),
  card: () => notes([76, 83], 0.05, 0.1, 'triangle', 0.16),
  rare: () => { notes([79, 84, 88, 91], 0.07, 0.2, 'triangle', 0.2); hiss(0.6, 0.12, 'highpass', 4000, 9000, 0.1); },
  cash: () => { notes([88, 95], 0.06, 0.14, 'square', 0.1); hiss(0.18, 0.18, 'bandpass', 3000, 3000, 0.05); },
  door: () => notes([81, 76], 0.12, 0.22, 'sine', 0.14),
  truck: () => notes([55, 55, 62], 0.11, 0.16),
  no: () => notes([57, 52], 0.12, 0.18, 'sawtooth', 0.09),
  level: () => { duck(1.4); notes([72, 76, 79, 84, 79, 84], 0.1, 0.22, 'triangle', 0.2); },
};
