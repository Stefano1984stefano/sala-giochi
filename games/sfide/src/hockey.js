// Mini hockey: lo simula chi ha creato la stanza. Campo 1000x1000, una porta per lato.
export const PUCK = 34, PADDLE = 72, GOAL = 420;
export const SIDES = ['giu', 'su', 'sinistra', 'destra'];
export const TURN = { giu: 0, su: Math.PI, sinistra: -Math.PI / 2, destra: Math.PI / 2 };
const HOME = { giu: [500, 870], su: [500, 130], sinistra: [130, 500], destra: [870, 500] };
const ZONE = {
  giu: [180, 820, 700, 928], su: [180, 820, 72, 300],
  sinistra: [72, 300, 180, 820], destra: [700, 928, 180, 820],
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const clampPaddle = (side, x, y) => {
  const [x0, x1, y0, y1] = ZONE[side];
  return [clamp(x, x0, x1), clamp(y, y0, y1)];
};

export class Hockey {
  constructor(count, random = Math.random) {
    this.random = random;
    this.paddles = SIDES.slice(0, count).map((side) => {
      const [x, y] = HOME[side];
      return { side, x, y, tx: x, ty: y, vx: 0, vy: 0 };
    });
    this.points = Array(count).fill(0);
    this.events = [];
    this.serve(Math.floor(random() * count));
  }
  serve(to) {
    const [x, y] = HOME[this.paddles[to].side];
    const a = Math.atan2(y - 500, x - 500) + (this.random() - 0.5) * 0.8;
    this.puck = { x: 500, y: 500, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430 };
    this.last = null;
    this.pause = 0.8;
  }
  move(seat, x, y) {
    const p = this.paddles[seat];
    if (!p || !Number.isFinite(x) || !Number.isFinite(y)) return;
    [p.tx, p.ty] = clampPaddle(p.side, x, y);
  }
  home(side) { return HOME[side]; }
  step(dt) {
    const n = 5, h = dt / n;
    for (let i = 0; i < n; i++) this.sub(h);
  }
  sub(h) {
    for (const p of this.paddles) {
      let dx = p.tx - p.x, dy = p.ty - p.y;
      const d = Math.hypot(dx, dy), max = (p.speed ?? 2600) * h;
      if (d > max) { dx *= max / d; dy *= max / d; }
      p.x += dx; p.y += dy; p.vx = dx / h; p.vy = dy / h;
    }
    if (this.pause > 0) { this.pause -= h; return; }
    const k = this.puck;
    k.x += k.vx * h; k.y += k.vy * h;
    this.paddles.forEach((p, i) => {
      const dx = k.x - p.x, dy = k.y - p.y, d = Math.hypot(dx, dy) || 1, min = PUCK + PADDLE;
      if (d >= min) return;
      const nx = dx / d, ny = dy / d;
      k.x = p.x + nx * min; k.y = p.y + ny * min;
      const approach = (k.vx - p.vx) * nx + (k.vy - p.vy) * ny;
      if (approach < 0) {
        k.vx -= 1.9 * approach * nx - nx * 90; k.vy -= 1.9 * approach * ny - ny * 90;
        if (this.last !== i || approach < -200) this.events.push('hit');
        this.last = i;
      }
    });
    for (const [axis, v, other] of [['x', 'vx', 'y'], ['y', 'vy', 'x']]) {
      for (const [edge, dir] of [[0, -1], [1000, 1]]) {
        if ((k[axis] - edge) * dir < -PUCK) continue;
        const side = axis === 'x' ? (dir < 0 ? 'sinistra' : 'destra') : (dir < 0 ? 'su' : 'giu');
        const owner = this.paddles.findIndex((p) => p.side === side);
        if (owner >= 0 && Math.abs(k[other] - 500) < GOAL / 2 - PUCK / 2) {
          if ((k[axis] - edge) * dir > PUCK) return this.goal(owner);
        } else {
          k[axis] = edge - dir * PUCK;
          k[v] = -Math.abs(k[v]) * dir * 0.95;
        }
      }
    }
    let speed = Math.hypot(k.vx, k.vy);
    // Disco quasi fermo (magari in un angolo): torna piano verso il centro.
    if (speed < 260) { k.vx += (500 - k.x) * h * 2; k.vy += (500 - k.y) * h * 2; speed = Math.hypot(k.vx, k.vy); }
    const max = 1500;
    const f = speed > max ? max / speed : 1 - 0.12 * h;
    k.vx *= f; k.vy *= f;
  }
  goal(owner) {
    if (this.last !== null && this.last !== owner) this.points[this.last] += 3;
    else this.points.forEach((_, i) => { if (i !== owner) this.points[i] += 1; });
    this.events.push('goal');
    this.serve(owner);
  }
  /** Il robot difende la porta e colpisce; reagisce in ritardo e a volte sbaglia mira. */
  bot(seat, skill, dt = 1 / 30) {
    const p = this.paddles[seat], k = this.puck, [hx, hy] = HOME[p.side];
    p.speed = 260 + skill * 480;
    p.think = (p.think ?? 0) - dt;
    if (p.think > 0) return;
    p.think = 0.3 - skill * 0.16;
    const err = () => (this.random() - 0.5) * (520 - skill * 320);
    const vertical = p.side === 'giu' || p.side === 'su';
    if (Math.hypot(k.x - hx, k.y - hy) < 260 + skill * 120) this.move(seat, k.x + err(), k.y + err() * 0.5);
    else if (vertical) this.move(seat, 500 + (k.x - 500) * 0.6 + err(), hy);
    else this.move(seat, hx, 500 + (k.y - 500) * 0.6 + err());
  }
}
