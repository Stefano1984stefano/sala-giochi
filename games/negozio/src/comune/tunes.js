// Melodia originale. Accordi e note sono numeri MIDI; 0 = pausa. Otto ottavi per battuta.
const C = [60, 64, 67], Dm = [62, 65, 69], Em = [64, 67, 71], F = [65, 69, 72], G = [55, 59, 62], Am = [57, 60, 64];
export const TUNES = {
  negozio: {
    bpm: 104, lead: 'triangle', hat: false,
    chords: [C, Am, F, G, C, Em, F, G],
    melody: [
      [76, 0, 79, 0, 84, 79, 76, 0], [72, 0, 76, 0, 81, 0, 76, 0],
      [77, 81, 0, 84, 81, 0, 77, 0], [74, 0, 79, 0, 71, 74, 79, 0],
      [76, 76, 0, 79, 84, 0, 88, 0], [83, 0, 79, 0, 76, 79, 83, 0],
      [81, 0, 77, 81, 84, 0, 81, 77], [79, 0, 74, 0, 72, 0, 0, 0],
    ],
  },
};
