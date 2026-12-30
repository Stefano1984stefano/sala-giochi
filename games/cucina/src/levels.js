// Le cucine. Ogni mappa è 9x9:
// . pavimento  # banco  T tagliere  F fornello  P piatti  S consegna  X cestino
// L lattuga  O pomodoro  C carne  B pane  A pasta
export const SIZE = 9;

export const INGREDIENTS = { L: 'lattuga', O: 'pomodoro', C: 'carne', B: 'pane', A: 'pasta' };

/** need: pezzi pronti ("ingrediente:stato") da mettere nel piatto. */
export const RECIPES = {
  insalata: { name: 'Insalata Allegra', need: ['lattuga:chopped', 'pomodoro:chopped'], points: 20 },
  zuppa: { name: 'Zuppa Rossa', need: ['pomodoro:cooked'], points: 20 },
  paninone: { name: 'Paninone', need: ['pane:raw', 'carne:cooked'], points: 30 },
  spaghetti: { name: 'Spaghetti al Sugo', need: ['pasta:cooked', 'pomodoro:cooked'], points: 30 },
  torre: { name: 'Torre Golosa', need: ['pane:raw', 'carne:cooked', 'lattuga:chopped'], points: 40 },
};

export const LEVELS = [
  { name: 'La cucina di casa', floor: ['#f6e3c5', '#efd5ae'], recipes: ['insalata'], every: 19, patience: 75,
    map: ['###P#S###', 'L.......T', '#.......#', 'O.......T', '#..###..#', 'L.......#', '#.......T', 'O.......X', '#########'] },
  { name: 'Il chiosco in spiaggia', floor: ['#ffe9a8', '#ffdf8a'], recipes: ['insalata', 'paninone'], every: 19, patience: 80,
    map: ['##FFPSS##', 'B.......T', '#.......#', 'C..###..T', '#.......#', 'L..###..F', '#.......#', 'O.......X', '#########'] },
  { name: 'La trattoria', floor: ['#e8b48a', '#dfa478'], recipes: ['zuppa', 'insalata', 'spaghetti'], every: 18, patience: 85,
    map: ['#FFF#P#S#', 'A...#...#', '#.......T', 'O...#...#', '##..#..##', 'L...#...T', '#.......#', 'O...#...X', '#########'] },
  { name: 'Il furgone dei panini', floor: ['#b9e3f7', '#a4d6f0'], recipes: ['paninone', 'zuppa', 'torre'], every: 18, patience: 85,
    map: ['#########', 'B.......P', 'C.......#', '#TT#..#.S', '#.......S', 'L..##TT##', 'O.......#', '#.......X', '##FF#F###'] },
  { name: 'La cucina spaziale', floor: ['#4a4f8f', '#434785'], recipes: ['insalata', 'zuppa', 'paninone', 'spaghetti', 'torre'], every: 17, patience: 90,
    map: ['##FF#FF##', 'L...P...A', '#.......#', 'O..TTT..B', '#.......#', 'T..#P#..C', '#.......#', 'X.......O', '##S###S##'] },
];
export const DURATION = 150;
export const CHOP_TIME = 2.4, COOK_TIME = 6, BURN_TIME = 11;
