import { tone, hiss, notes, duck } from './sound.js';
export { unlockAudio, toggleMute, setTune } from './sound.js';

export const sfx = {
  tick: () => tone(700, 0.08, 'square', 0.12),
  start: () => { tone(110, 1.2, 'triangle', 0.2); notes([69, 72, 76], 0.18, 0.4); },
  light: () => { notes([84, 88, 91], 0.03, 0.2, 'triangle', 0.2); hiss(0.3, 0.15, 'highpass', 3000, 8000); },
  stun: () => tone(600, 0.6, 'sawtooth', 0.12, 0, -450),
  boo: () => { duck(0.6); tone(220, 0.7, 'sine', 0.3, 0, 260); tone(330, 0.7, 'sine', 0.15, 0.05, -200); },
  free: () => notes([72, 79, 84], 0.07, 0.18),
  plate: () => tone(180, 0.2, 'square', 0.16, 0, 60),
  candle: () => { hiss(0.2, 0.2, 'bandpass', 1500, 3000); tone(880, 0.15, 'sine', 0.14); },
  wrong: () => notes([60, 56], 0.14, 0.3, 'square', 0.12),
  key: () => notes([76, 80, 83, 88], 0.09, 0.25),
  door: () => { hiss(0.9, 0.25, 'lowpass', 500, 120); tone(80, 0.9, 'sawtooth', 0.12, 0, 30); },
  win: () => { duck(1.8); notes([72, 76, 79, 84, 79, 84], 0.13, 0.24); notes([60, 64, 67], 0, 1, 'triangle', 0.1); },
  lose: () => { duck(1.8); notes([69, 68, 67, 64], 0.25, 0.4, 'sawtooth', 0.1); },
};
