import { tone, hiss, notes, duck } from './sound.js';
export { unlockAudio, toggleMute, setTune } from './sound.js';

const fanfare = () => { duck(1.6); notes([72, 76, 79, 84], 0.13, 0.22); notes([60, 64, 67], 0, 0.9, 'triangle', 0.1); tone(1047, 0.7, 'square', 0.09, 0.55); };

export const sfx = {
  tick: () => tone(700, 0.07, 'square', 0.11),
  start: () => notes([69, 76, 81], 0.07, 0.2),
  go: () => tone(990, 0.2, 'square', 0.16),
  ok: () => notes([76, 83], 0.08, 0.15),
  star: () => notes([84, 91], 0.05, 0.12, 'triangle', 0.2),
  wrong: () => tone(220, 0.25, 'sawtooth', 0.12, 0, -110),
  whack: () => { hiss(0.1, 0.3, 'lowpass', 1800, 300); tone(330, 0.1, 'sine', 0.2, 0, -180); },
  boom: () => { hiss(0.4, 0.45, 'lowpass', 900, 80); tone(90, 0.3, 'sine', 0.35, 0, -50); },
  hit: () => { tone(520, 0.05, 'triangle', 0.2); hiss(0.04, 0.15, 'highpass', 3000); },
  goal: () => { notes([72, 79, 84], 0.09, 0.2); hiss(0.35, 0.15, 'highpass', 3000, 8000); },
  pull: () => tone(180, 0.07, 'triangle', 0.18, 0, 70),
  drop: () => tone(260, 0.12, 'square', 0.12, 0, -120),
  cup: () => notes([72, 76, 79], 0.1, 0.2),
  end: fanfare,
};
