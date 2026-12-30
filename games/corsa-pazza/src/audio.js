import { tone, hiss, notes, duck, setTune } from './sound.js';
export { unlockAudio, toggleMute, setTune } from './sound.js';

setTune('corsa');

const fanfare = () => { duck(1.6); notes([72, 76, 79, 84], 0.13, 0.22); notes([60, 64, 67], 0, 0.9, 'triangle', 0.1); tone(1047, 0.7, 'square', 0.09, 0.55); hiss(0.5, 0.08, 'highpass', 5000, 9000, 0.55); };

export const sfx = {
  bump: () => { tone(180, 0.18, 'sine', 0.28, 0, 160); tone(520, 0.1, 'square', 0.05, 0.02, -260); },
  spring: () => tone(260, 0.45, 'sine', 0.22, 0, 640),
  jump: () => tone(300, 0.16, 'square', 0.09, 0, 340),
  hit: () => { hiss(0.2, 0.45, 'lowpass', 1400, 200); tone(170, 0.25, 'sawtooth', 0.14, 0, -110); },
  fall: () => tone(600, 0.55, 'sine', 0.2, 0, -500),
  checkpoint: () => notes([76, 81, 84], 0.09),
  finish: fanfare,
  win: fanfare,
  pickup: () => notes([77, 84, 89], 0.06, 0.12),
  turbo: () => { tone(200, 0.65, 'sawtooth', 0.1, 0, 800); hiss(0.6, 0.18, 'bandpass', 500, 3500); },
  scudo: () => { tone(520, 0.45, 'sine', 0.2, 0, 300); tone(780, 0.45, 'sine', 0.1, 0.05, 300); },
  banana: () => { tone(420, 0.14, 'sine', 0.2, 0, -200); hiss(0.1, 0.12, 'bandpass', 900, 500); },
  beep: () => tone(440, 0.16, 'square', 0.13),
  go: () => tone(880, 0.4, 'square', 0.13),
};
