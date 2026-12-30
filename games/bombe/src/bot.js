import { SIZE, EMPTY, CRATE, DIRS, idx } from './game.js';

function dangerMap(m, extra) {
  const danger = new Set();
  m.flames.forEach((t, i) => t > 0 && danger.add(i));
  for (const b of extra ? [...m.bombs, extra] : m.bombs) for (const [x, y] of m.blast(b)) danger.add(idx(x, y));
  return danger;
}

/** Primo percorso verso una cella che soddisfa goal. */
function search(m, sx, sy, goal, allowed) {
  const queue = [[[sx, sy]]];
  const seen = new Set([idx(sx, sy)]);
  while (queue.length) {
    const path = queue.shift();
    const [x, y] = path.at(-1);
    if (goal(x, y)) return path;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, i = idx(nx, ny);
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || seen.has(i)) continue;
      if (!m.free(nx, ny) || !allowed(i)) continue;
      seen.add(i);
      queue.push([...path, [nx, ny]]);
    }
  }
  return null;
}

export function createBot(random = Math.random) {
  let wait = 0, path = null, rest = 0;
  return function think(m, me, dt) {
    const p = m.players[me];
    const out = { x: 0, y: 0, bomb: false, boom: false };
    if (!p.alive || m.phase !== 'play') {
      path = null;
      if (p.ghost && m.phase === 'play') {
        out.bomb = random() < 0.01;
        out.x = out.y = Math.sin(m.time + me) > 0 ? 1 : -1;
      }
      return out;
    }
    // Col telecomando: esplodi appena sei al sicuro.
    if (p.remote) {
      const mine = m.bombs.filter((b) => b.owner === me && !b.thrown);
      const here = idx(Math.round(p.x), Math.round(p.y));
      out.boom = mine.length > 0 && !mine.some((b) => m.blast(b).some(([a, c]) => idx(a, c) === here));
    }
    wait -= dt; rest -= dt;
    const x = Math.round(p.x), y = Math.round(p.y);
    if (wait <= 0) {
      wait = 0.12 + random() * 0.08;
      const danger = dangerMap(m);
      const calm = (i) => !danger.has(i);
      if (danger.has(idx(x, y))) {
        path = search(m, x, y, (a, b) => calm(idx(a, b)), (i) => m.flames[i] <= 0);
      } else {
        const enemies = m.players.filter((q, i) => i !== me && q.alive).map((q) => [Math.round(q.x), Math.round(q.y)]);
        const crateNear = DIRS.some(([dx, dy]) => m.grid[idx(x + dx, y + dy)] === CRATE);
        const extra = { x, y, range: p.range };
        const hitsEnemy = m.blast(extra).some(([a, b]) => enemies.some(([ex, ey]) => ex === a && ey === b));
        if (rest <= 0 && (crateNear || (hitsEnemy && random() < 0.6))) {
          const after = dangerMap(m, extra);
          const escape = search(m, x, y, (a, b) => !after.has(idx(a, b)), (i) => m.flames[i] <= 0);
          if (escape && escape.length <= 5 && m.drop(me)) { rest = 1.5; path = escape; }
        } else {
          const useful = (a, b) => m.items[idx(a, b)] !== undefined ||
            DIRS.some(([dx, dy]) => m.grid[idx(a + dx, b + dy)] === CRATE);
          const hunt = (a, b) => enemies.some(([ex, ey]) => Math.abs(ex - a) + Math.abs(ey - b) <= 1);
          path = search(m, x, y, useful, calm) ?? search(m, x, y, hunt, calm);
        }
      }
    }
    if (!path?.length) return out;
    while (path.length > 1 && path[0][0] === x && path[0][1] === y &&
      Math.hypot(p.x - x, p.y - y) < 0.55) path.shift();
    const [tx, ty] = path[0];
    // Non entrare in una fiamma accesa.
    if (m.grid[idx(tx, ty)] !== EMPTY || (m.flames[idx(tx, ty)] > 0 && (tx !== x || ty !== y))) return out;
    const dx = tx - p.x, dy = ty - p.y;
    if (Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08) return out;
    if (Math.abs(dx) >= Math.abs(dy)) out.x = Math.sign(dx); else out.y = Math.sign(dy);
    return out;
  };
}
