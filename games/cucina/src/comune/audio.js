import { tone, hiss, notes, duck } from './sound.js';
export { unlockAudio, toggleMute, setTune } from './sound.js';

const fanfare = () => { duck(1.6); notes([72, 76, 79, 84], 0.13, 0.22); notes([60, 64, 67], 0, 0.9, 'triangle', 0.1); tone(1047, 0.7, 'square', 0.09, 0.55); };

export const sfx = {
  take: () => tone(520, 0.08, 'triangle', 0.18, 0, 220),
  put: () => tone(330, 0.09, 'triangle', 0.18, 0, -90),
  chop: () => { hiss(0.05, 0.25, 'highpass', 2500); tone(200, 0.05, 'square', 0.07); },
  ready: () => notes([79, 86], 0.08, 0.14, 'triangle', 0.18),
  sizzle: () => hiss(0.5, 0.14, 'highpass', 4000, 6000),
  burn: () => { hiss(0.4, 0.25, 'bandpass', 1500, 400); tone(200, 0.3, 'sawtooth', 0.1, 0, -80); },
  order: () => { tone(1320, 0.25, 'sine', 0.16); tone(1760, 0.3, 'sine', 0.08, 0.02); },
  serve: () => notes([72, 76, 79, 84], 0.06, 0.16),
  wrong: () => tone(220, 0.25, 'sawtooth', 0.12, 0, -110),
  late: () => { tone(300, 0.18, 'square', 0.1); tone(240, 0.25, 'square', 0.1, 0.18); },
  trash: () => hiss(0.2, 0.25, 'lowpass', 900, 200),
  start: () => notes([69, 76, 81], 0.07, 0.2),
  tick: () => tone(700, 0.07, 'square', 0.11),
  end: fanfare,
};
