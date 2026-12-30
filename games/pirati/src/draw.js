// Il mare visto dall'alto. La telecamera segue la propria nave.
import { pen, COLORS, INK } from './comune/play.js';
import { WORLD, PORTS, ISLANDS, HEARTS } from './game.js';

export function createRenderer(canvas) {
  const g = canvas.getContext('2d');
  const p = pen(g);
  const shown = [];
  let cam = null, clock = 0;

  function island([x, y, r]) {
    p.circle(x, y, r + 14, '#7fd8ee', 0);
    p.circle(x, y, r, '#f6d98b', 4);
    p.circle(x - r * 0.1, y - r * 0.1, r * 0.62, '#59c36a', 0);
    const palm = (px, py, k) => {
      p.path([[px - 4 * k, py + 22 * k], [px + 4 * k, py + 22 * k], [px + 7 * k, py - 14 * k], [px + 1 * k, py - 14 * k]], '#a9744f');
      for (const [dx, dy] of [[-18, -18], [20, -20], [-4, -32], [18, -4], [-16, -2]]) p.oval(px + 4 * k + dx * k * 0.7, py - 14 * k + (dy + 14) * k * 0.7, 14 * k, 6 * k, '#2f9e44');
    };
    palm(x - r * 0.2, y - r * 0.15, r / 75);
    if (r > 60) palm(x + r * 0.35, y + r * 0.1, r / 110);
  }

  function ship(s, x, y, me) {
    g.save(); g.translate(x, y);
    p.oval(3, 6, 36, 22, '#0b4f7a55', 0);
    g.save(); g.rotate(s.a);
    if (s.v) p.path([[-32, -8], [-58, -16], [-50, 0], [-58, 16], [-32, 8]], '#ffffff88', 0);
    p.path([[38, 0], [20, -18], [-28, -18], [-34, 0], [-28, 18], [20, 18]], '#9a6239', 3);
    p.path([[28, 0], [16, -11], [-24, -11], [-24, 11], [16, 11]], '#c98a52', 0);
    for (const k of [-13, 7]) { p.circle(k, -18, 4, INK, 0); p.circle(k, 18, 4, INK, 0); }
    g.restore();
    p.box(-2, -40, 4, 42, 2, '#5c3b22', 0);
    p.path([[-24, -36], [24, -36], [20, -10], [-20, -10]], COLORS[s.color], 3);
    p.circle(0, -24, 7, '#fff', 0); p.circle(-3, -25, 1.8, INK, 0); p.circle(3, -25, 1.8, INK, 0); p.box(-3, -21, 6, 3, 1, INK, 0);
    p.path([[0, -52], [18, -46], [0, -40]], INK, 0);
    if (s.shield) { g.beginPath(); g.arc(0, -8, 48, 0, Math.PI * 2); g.strokeStyle = `rgba(180,240,255,${0.6 + Math.sin(clock * 8) * 0.3})`; g.lineWidth = 5; g.stroke(); }
    g.restore();
    p.label(`${'❤'.repeat(s.hp)}${'♡'.repeat(HEARTS - s.hp)}`, x, y - 66, 18, '#ff5a72');
    p.label(me ? 'TU' : s.name, x, y + 40, 16, me ? '#ffd23f' : '#fff');
  }

  function coin(x, y, v) {
    const b = y + Math.sin(clock * 3 + x) * 3;
    if (v >= 5) { p.box(x - 15, b - 8, 30, 20, 3, '#8a5a34'); p.path([[x - 15, b - 8], [x - 10, b - 17], [x + 10, b - 17], [x + 15, b - 8]], '#a86b3c'); p.box(x - 4, b - 11, 8, 10, 2, '#ffd23f'); return; }
    p.circle(x, b, v > 1 ? 13 : 11, '#ffd23f', 3); p.circle(x, b, 4, '#f2a900', 0);
  }

  function arrow(x, y, tx, ty, color, text) {
    const d = Math.hypot(tx - x, ty - y);
    if (d < 260) return;
    const a = Math.atan2(ty - y, tx - x), k = 100 + Math.sin(clock * 8) * 8;
    g.save(); g.translate(x, y); g.rotate(a);
    p.path([[k, -9], [k + 18, -9], [k + 18, -20], [k + 44, 0], [k + 18, 20], [k + 18, 9], [k, 9]], color, 4);
    g.restore();
    p.label(text, x + Math.cos(a) * (k + 66), y + Math.sin(a) * (k + 66), 18, color);
  }

  return {
    reset() { cam = null; shown.length = 0; },
    draw(v, dt) {
      clock += dt;
      const W = canvas.width, H = canvas.height;
      const pos = v.ships.map((s, i) => {
        let c = shown[i];
        if (!c || Math.hypot(c.x - s.x, c.y - s.y) > 250) shown[i] = c = { x: s.x, y: s.y, a: s.a, ox: s.x, oy: s.y };
        const k = Math.min(1, dt * 14);
        c.v = Math.hypot(s.x - c.x, s.y - c.y) > 2;
        c.x += (s.x - c.x) * k; c.y += (s.y - c.y) * k;
        c.a += Math.atan2(Math.sin(s.a - c.a), Math.cos(s.a - c.a)) * k;
        return c;
      });
      const me = pos[v.seat], mine = v.ships[v.seat];
      const scale = Math.min(W, H) / 640;
      if (!cam) cam = { x: me.x, y: me.y };
      cam.x += (me.x - cam.x) * Math.min(1, dt * 8); cam.y += (me.y - cam.y) * Math.min(1, dt * 8);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#155f8f'; g.fillRect(0, 0, W, H);
      g.setTransform(scale, 0, 0, scale, W / 2 - cam.x * scale, H / 2 - cam.y * scale);
      g.fillStyle = '#2aa3d1'; g.fillRect(0, 0, WORLD, WORLD);
      g.strokeStyle = '#ffffff30'; g.lineWidth = 4; g.lineCap = 'round';
      for (let y = 60; y < WORLD; y += 120) for (let x = (y / 120) % 2 ? 60 : 130; x < WORLD; x += 150) {
        g.beginPath(); g.arc(x + Math.sin(clock + y) * 10, y, 16, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
      }
      PORTS.forEach(([x, y], i) => {
        const s = v.ships[i];
        if (!s) return;
        g.beginPath(); g.arc(x, y, 90, 0, Math.PI * 2); g.fillStyle = `${COLORS[s.color]}44`; g.fill();
        g.setLineDash([16, 10]); g.strokeStyle = COLORS[s.color]; g.lineWidth = 6; g.stroke(); g.setLineDash([]);
        p.label(i === v.seat ? '⚓ IL TUO PORTO' : `⚓ ${s.name}`, x, y + 70, 16);
      });
      ISLANDS.forEach(island);
      v.coins.forEach(([x, y, value]) => coin(x, y, value));
      for (const [x, y, kind] of v.ups) {
        p.circle(x, y + Math.sin(clock * 4) * 4, 22, '#fff', 3);
        p.label({ turbo: '💨', triplo: '💣', scudo: '🛡️', cuore: '❤️' }[kind], x, y + Math.sin(clock * 4) * 4 + 1, 24);
      }
      if (v.gold) {
        const [x, y] = v.gold;
        g.beginPath(); g.arc(x, y, 46 + Math.sin(clock * 5) * 8, 0, Math.PI * 2); g.fillStyle = '#fff20055'; g.fill();
        coin(x, y, 5); p.label('👑', x, y - 30, 28);
      }
      v.ships.forEach((s, i) => { if (!s.dead) ship({ ...s, a: pos[i].a, v: pos[i].v }, pos[i].x, pos[i].y, i === v.seat); });
      for (const [x, y] of v.balls) p.circle(x, y, 8, INK, 0);
      if (!mine.dead) {
        if (v.gold) arrow(me.x, me.y, v.gold[0], v.gold[1], '#ffd23f', 'ORO');
        else if (mine.coins >= 8) arrow(me.x, me.y, ...PORTS[v.seat], '#8fff9f', 'PORTO');
      }
      // Mappa piccola.
      const m = Math.min(W, H) * 0.26, k = m / WORLD;
      g.setTransform(k, 0, 0, k, W - m - 8, H * 0.09);
      g.globalAlpha = 0.9; g.fillStyle = '#0f4a70'; g.fillRect(0, 0, WORLD, WORLD);
      for (const [x, y, r] of ISLANDS) p.circle(x, y, r, '#f6d98b', 0);
      v.ships.forEach((s, i) => { if (!s.dead) p.circle(s.x, s.y, i === v.seat ? 70 : 50, COLORS[s.color], i === v.seat ? 24 : 0); });
      if (v.gold) p.circle(...v.gold, 70, '#fff200', 0);
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}
