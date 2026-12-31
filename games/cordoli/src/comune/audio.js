import { tone, hiss, notes, duck } from './sound.js';
export { unlockAudio, toggleMute, setTune, engine } from './sound.js';

export const sfx = {
  tap: () => tone(620, 0.05, 'triangle', 0.12),
  light: () => tone(440, 0.22, 'square', 0.13),
  go: () => { tone(880, 0.5, 'square', 0.14); hiss(0.6, 0.15, 'bandpass', 500, 2500); },
  bump: () => { tone(110, 0.12, 'sine', 0.35, 0, -60); hiss(0.08, 0.2, 'lowpass', 900); },
  skid: () => hiss(0.16, 0.07, 'bandpass', 1900, 1500),
  gravel: () => hiss(0.14, 0.12, 'lowpass', 700),
  turbo: () => { hiss(0.9, 0.22, 'bandpass', 600, 3200); tone(180, 0.7, 'sawtooth', 0.08, 0, 420); },
  siren: () => notes([76, 71, 76, 71, 76, 71], 0.16, 0.18, 'triangle', 0.12),
  out: () => notes([67, 62, 55], 0.12, 0.2, 'square', 0.1),
  lap: () => notes([79, 86], 0.09, 0.16, 'triangle', 0.18),
  finish: () => { duck(1.8); notes([72, 76, 79, 84, 79, 84, 88], 0.12, 0.25, 'triangle', 0.2); },
};
