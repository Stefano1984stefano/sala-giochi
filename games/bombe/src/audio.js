import { tone, hiss, notes, duck, setTune } from './sound.js';
export { unlockAudio, toggleMute, setTune } from './sound.js';

setTune('bombe');

const fanfare = () => { duck(1.6); notes([72, 76, 79, 84], 0.13, 0.22); notes([60, 64, 67], 0, 0.9, 'triangle', 0.1); tone(1047, 0.7, 'square', 0.09, 0.55); hiss(0.5, 0.08, 'highpass', 5000, 9000, 0.55); };

export const sfx = {
  drop: () => { tone(240, 0.11, 'square', 0.1, 0, -90); hiss(0.05, 0.12, 'highpass', 3000); },
  boom: () => { hiss(0.55, 0.7, 'lowpass', 1600, 90); tone(110, 0.45, 'sine', 0.4, 0, -80); },
  item: () => notes([77, 84, 89], 0.06, 0.12),
  out: () => tone(620, 0.5, 'sine', 0.2, 0, -520),
  go: () => tone(880, 0.4, 'square', 0.13),
  round: () => notes([72, 76, 79], 0.12),
  alarm: () => { for (let i = 0; i < 3; i++) { tone(740, 0.14, 'square', 0.1, i * 0.32); tone(555, 0.14, 'square', 0.1, i * 0.32 + 0.16); } },
  win: fanfare,
  lose: () => { duck(1.2); notes([67, 64, 60, 55], 0.18, 0.26, 'triangle', 0.2); },
};
