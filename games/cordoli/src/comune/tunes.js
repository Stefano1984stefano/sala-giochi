// Melodia originale. Note MIDI; 0 = pausa. Otto ottavi per battuta.
const Am = [57, 60, 64], F = [53, 57, 60], C = [60, 64, 67], G = [55, 59, 62];
export const TUNES = {
  corsa: {
    bpm: 148, lead: 'square', hat: true,
    chords: [Am, F, C, G, Am, F, G, G],
    melody: [
      [69, 0, 72, 76, 0, 72, 69, 0], [65, 0, 69, 72, 0, 77, 0, 72],
      [67, 72, 0, 76, 79, 0, 76, 0], [74, 0, 71, 0, 67, 71, 74, 0],
      [76, 0, 76, 72, 0, 69, 72, 0], [77, 0, 72, 0, 69, 0, 65, 69],
      [71, 74, 0, 79, 0, 74, 71, 0], [67, 0, 71, 0, 74, 0, 0, 0],
    ],
  },
};
