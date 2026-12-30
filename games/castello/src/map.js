// Il castello, una casella per carattere.
// # muro   . pavimento   H partenza degli eroi   E uscita   D portone (si apre con 3 chiavi)
// P piastra   C candela   Q quadro   K tana della chiave scappante   1/2 dove compaiono le chiavi 1 e 2
export const MAP = [
  '#############EE################',
  '#...........#DD#..............#',
  '#..C.....C..#..#..............#',
  '#...........#..#....##..##....#',
  '#.....1.....#..#....##..##....#',
  '#...........#..#..............#',
  '#..C.....C..#..#.......K......#',
  '#...........#..#..............#',
  '#####...#####..#####...########',
  '#.............................#',
  '#.............................#',
  '#...##......##...##......##...#',
  '#...##......##...##......##...#',
  '#.............................#',
  '#............HHHH.............#',
  '#.............................#',
  '#...##......##...##......##...#',
  '#...##......##...##......##...#',
  '#.............................#',
  '#####...#########.#####...#####',
  '#...........#.....#...........#',
  '#..P........#.....#........P..#',
  '#...........#.....#...........#',
  '#....###....#..Q..#....###....#',
  '#....#2..................#....#',
  '#....###....#.....#....###....#',
  '#...........#.....#...........#',
  '#...........#.....#...........#',
  '###############################',
];
export const TILE = 48;
export const COLS = MAP[0].length, ROWS = MAP.length;
export const W = COLS * TILE, H = ROWS * TILE;

export const cells = (ch) => MAP.flatMap((row, j) => [...row].flatMap((c, i) => (c === ch ? [{ x: (i + 0.5) * TILE, y: (j + 0.5) * TILE, i, j }] : [])));
export const wall = (i, j, doorOpen = false) => {
  const c = MAP[j]?.[i];
  return !c || c === '#' || (c === 'D' && !doorOpen);
};

/** C'è un muro dentro il cerchio? */
export function blocked(x, y, r, doorOpen) {
  for (let j = Math.floor((y - r) / TILE); j <= Math.floor((y + r) / TILE); j++) {
    for (let i = Math.floor((x - r) / TILE); i <= Math.floor((x + r) / TILE); i++) {
      if (!wall(i, j, doorOpen)) continue;
      const dx = x - Math.max(i * TILE, Math.min(x, (i + 1) * TILE));
      const dy = y - Math.max(j * TILE, Math.min(y, (j + 1) * TILE));
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

const fields = new Map();
/** Distanze (in caselle) da ogni punto alla meta, per trovare la strada. */
function field(ti, tj, doorOpen) {
  const key = `${ti},${tj},${doorOpen}`;
  let d = fields.get(key);
  if (d) return d;
  d = new Int16Array(COLS * ROWS).fill(-1);
  const queue = [[ti, tj]];
  d[tj * COLS + ti] = 0;
  for (let q = 0; q < queue.length; q++) {
    const [i, j] = queue[q];
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (wall(a, b, doorOpen) || d[b * COLS + a] >= 0) continue;
      d[b * COLS + a] = d[j * COLS + i] + 1;
      queue.push([a, b]);
    }
  }
  fields.set(key, d);
  return d;
}

/** Direzione (lunga 1) del prossimo passo verso la meta, o null se si è arrivati. */
export function toward(from, to, doorOpen) {
  const i = Math.floor(from.x / TILE), j = Math.floor(from.y / TILE);
  const ti = Math.floor(to.x / TILE), tj = Math.floor(to.y / TILE);
  let gx = to.x, gy = to.y;
  if (i !== ti || j !== tj) {
    const d = field(ti, tj, doorOpen);
    let best = null, low = d[j * COLS + i] < 0 ? Infinity : d[j * COLS + i];
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const v = d[b * COLS + a];
      if (v >= 0 && v < low) { low = v; best = [a, b]; }
    }
    if (best) { gx = (best[0] + 0.5) * TILE; gy = (best[1] + 0.5) * TILE; }
  }
  const n = Math.hypot(gx - from.x, gy - from.y);
  return n < 4 ? null : { x: (gx - from.x) / n, y: (gy - from.y) / n };
}
