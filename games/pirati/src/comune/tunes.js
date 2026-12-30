// Melodia originale. Accordi e note sono numeri MIDI; 0 = pausa. Otto ottavi per battuta.
const C = [60, 64, 67], Dm = [62, 65, 69], F = [65, 69, 72], G = [55, 59, 62], Am = [57, 60, 64];
export const TUNES = {
  pirati: {
    bpm: 126, lead: 'square', hat: true,
    chords: [Dm, Dm, C, Dm, F, C, G, Am],
    melody: [
      [74, 0, 69, 74, 77, 0, 74, 0], [76, 77, 76, 74, 69, 0, 0, 0],
      [72, 0, 67, 72, 76, 0, 79, 76], [74, 0, 77, 0, 81, 0, 74, 0],
      [77, 77, 0, 81, 84, 0, 81, 77], [76, 0, 72, 0, 79, 76, 72, 0],
      [74, 71, 0, 67, 74, 0, 79, 0], [81, 0, 79, 76, 81, 0, 0, 0],
    ],
  },
};
