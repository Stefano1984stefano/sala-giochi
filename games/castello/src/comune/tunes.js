// Melodia originale. Accordi e note sono numeri MIDI; 0 = pausa. Otto ottavi per battuta.
const Am = [57, 60, 64], Dm = [62, 65, 69], E = [52, 56, 59], F = [65, 69, 72], C = [60, 64, 67], G = [55, 59, 62];
export const TUNES = {
  castello: {
    bpm: 100, lead: 'triangle', hat: true,
    chords: [Am, Am, Dm, E, F, C, Dm, E],
    melody: [
      [69, 0, 72, 0, 76, 0, 75, 76], [72, 0, 69, 0, 0, 0, 64, 0],
      [74, 0, 77, 0, 81, 0, 77, 0], [76, 75, 76, 0, 68, 0, 0, 0],
      [77, 0, 76, 77, 81, 0, 72, 0], [76, 0, 72, 0, 67, 0, 72, 0],
      [74, 77, 74, 0, 69, 0, 74, 0], [71, 0, 68, 0, 64, 0, 0, 0],
    ],
  },
};
