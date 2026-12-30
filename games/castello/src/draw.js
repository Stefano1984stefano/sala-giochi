// Il castello visto dall'alto, al buio: si vede solo attorno alle torce.
import { pen, COLORS, INK } from './comune/play.js';
import { MAP, TILE, COLS, ROWS, W, H, cells } from './map.js';

export const WAX = ['#ff4d5e', '#3fa9ff', '#4bd66a', '#ffd23f'];

export function createRenderer(canvas) {
  const g = canvas.getContext('2d');
  const p = pen(g);
  const dark = document.createElement('canvas');
  const dg = dark.getContext('2d');
  const shown = { heroes: [], ghosts: [], keys: [] };
  let cam = null, clock = 0;
  const door = cells('D'), exit = cells('E'), painting = cells('Q')[0], candles = cells('C'), plates = cells('P');

  function smooth(list, targets, dt) {
    return targets.map((t, i) => {
      let c = list[i];
      if (!c || Math.hypot(c.x - t.x, c.y - t.y) > 180) list[i] = c = { x: t.x, y: t.y };
      const k = Math.min(1, dt * 14);
      c.moving = Math.hypot(t.x - c.x, t.y - c.y) > 2;
      c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k;
      return c;
    });
  }

  function floor(open) {
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const x = i * TILE, y = j * TILE;
      if (MAP[j][i] === '#') {
        g.fillStyle = '#6b5a86'; g.fillRect(x, y, TILE, TILE);
        g.fillStyle = '#8d7aa8'; g.fillRect(x + 2, y + 2, TILE - 4, 18); g.fillRect(x + 2, y + 24, TILE / 2 - 4, 18); g.fillRect(x + TILE / 2 + 2, y + 24, TILE / 2 - 4, 18);
      } else {
        g.fillStyle = (i + j) % 2 ? '#3d3552' : '#453c5c'; g.fillRect(x, y, TILE, TILE);
      }
    }
    for (const c of exit) { g.fillStyle = '#9fe8a0'; g.fillRect(c.i * TILE, c.j * TILE, TILE, TILE); }
    p.label('USCITA', exit[0].x + TILE / 2, exit[0].y, 17, '#8fff9f');
    for (const c of door) {
      const x = c.i * TILE, y = c.j * TILE;
      if (open) { p.box(x, y, 8, TILE, 2, '#8a5a34'); continue; }
      p.box(x, y, TILE, TILE, 4, '#8a5a34', 3);
      g.fillStyle = '#6d4526'; for (let k = 1; k < 4; k++) g.fillRect(x + k * 12, y + 3, 3, TILE - 6);
      p.circle(c.x, c.y, 8, '#ffd23f', 2);
    }
  }

  function chest(order) {
    const { x, y } = painting;
    p.box(x - 44, y - 30, 88, 60, 5, '#ffd23f', 3);
    p.box(x - 37, y - 23, 74, 46, 3, '#fff3d6', 2);
    order.forEach((color, i) => { p.circle(x - 27 + i * 18, y, 7, WAX[color]); p.label(String(i + 1), x - 27 + i * 18, y + 15, 11); });
    p.label('QUADRO', x, y - 42, 14, '#ffd23f');
  }

  function candle(c, color, lit) {
    p.oval(c.x, c.y + 14, 20, 9, '#00000055', 0);
    p.box(c.x - 8, c.y - 12, 16, 28, 4, WAX[color], 3);
    if (lit) {
      const f = Math.sin(clock * 12 + color) * 2;
      p.oval(c.x, c.y - 23, 7 + f / 2, 12 + f, '#ffb020', 2); p.oval(c.x, c.y - 21, 3, 6, '#fff6a0', 0);
    } else p.box(c.x - 1, c.y - 18, 2, 7, 1, INK, 0);
  }

  function key(x, y, legs) {
    const b = y + Math.sin(clock * (legs ? 14 : 3)) * (legs ? 2 : 4);
    if (legs) {
      const s = Math.sin(clock * 18) * 7;
      g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - 3, b + 6); g.lineTo(x - 8 + s, b + 20); g.moveTo(x + 8, b + 6); g.lineTo(x + 13 - s, b + 20); g.stroke();
    }
    p.circle(x - 10, b, 11, '#ffd23f', 3); p.circle(x - 10, b, 4, '#453c5c', 2);
    p.box(x - 1, b - 4, 25, 8, 2, '#ffd23f', 2); p.box(x + 13, b + 3, 4, 8, 1, '#ffd23f', 2); p.box(x + 20, b + 3, 4, 10, 1, '#ffd23f', 2);
    if (legs) { p.circle(x - 13, b - 4, 3.5, '#fff', 1); p.circle(x - 5, b - 4, 3.5, '#fff', 1); p.circle(x - 13, b - 4, 1.4, INK, 0); p.circle(x - 5, b - 4, 1.4, INK, 0); }
  }

  function hero(h, c, me) {
    const x = c.x, y = c.y + (c.moving ? Math.abs(Math.sin(clock * 12)) * -4 : 0);
    p.oval(c.x, c.y + 18, 17, 7, '#00000066', 0);
    p.path([[x - 16, y + 17], [x - 10, y - 4], [x + 10, y - 4], [x + 16, y + 17]], COLORS[h.color], 3);
    p.circle(x, y - 9, 13, '#ffdcb8', 3);
    p.path([[x - 15, y - 16], [x + 15, y - 16], [x + h.dx * 8, y - 40]], COLORS[h.color], 3);
    p.circle(x - 4 + h.dx * 4, y - 9 + h.dy * 3, 2.4, INK, 0); p.circle(x + 4 + h.dx * 4, y - 9 + h.dy * 3, 2.4, INK, 0);
    // torcia
    p.box(x + 13, y - 4, 5, 18, 2, '#8a5a34', 2); p.oval(x + 15.5, y - 10, 5, 8 + Math.sin(clock * 15 + h.color) * 2, '#ffb020', 1);
    if (h.frozen) {
      g.beginPath(); g.arc(x, y - 6, 34 + Math.sin(clock * 4) * 2, 0, Math.PI * 2); g.fillStyle = '#bfe9ff66'; g.fill(); g.strokeStyle = '#e8f8ff'; g.lineWidth = 3; g.stroke();
      p.circle(x - 12, y - 22, 5, '#ffffffaa', 0);
    }
    p.label(h.frozen ? `AIUTO! ${h.frozen}` : me ? 'TU' : h.name, x, y + 32, 14, h.frozen ? '#9fe8ff' : me ? '#ffd23f' : '#fff');
  }

  function ghost(gh, c) {
    const y = c.y + Math.sin(clock * 3) * 6;
    g.globalAlpha = gh.stun || gh.rest ? 0.55 : 0.92;
    g.beginPath();
    g.arc(c.x, y - 6, 26, Math.PI, 0);
    for (let i = 0; i <= 6; i++) g.lineTo(c.x + 26 - i * (52 / 6), y + 22 + (i % 2 ? 9 : 0) + Math.sin(clock * 8 + i) * 2);
    g.closePath(); g.fillStyle = gh.stun ? '#ffe9a8' : '#eef4ff'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    if (gh.stun) p.label('✨ ✨', c.x, y - 44, 18);
    else { p.circle(c.x - 9, y - 8, 6, INK, 0); p.circle(c.x + 9, y - 8, 6, INK, 0); p.circle(c.x - 7, y - 10, 2, '#fff', 0); p.circle(c.x + 11, y - 10, 2, '#fff', 0); }
    p.oval(c.x, y + 7, 7, gh.stun ? 3 : 9, '#ff7a9a', 2);
    g.globalAlpha = 1;
  }

  function darkness(v, heroes, scale, ox, oy) {
    const Wc = canvas.width, Hc = canvas.height;
    if (dark.width !== Wc || dark.height !== Hc) { dark.width = Wc; dark.height = Hc; }
    dg.globalCompositeOperation = 'source-over';
    dg.clearRect(0, 0, Wc, Hc);
    dg.fillStyle = 'rgba(8,4,22,0.93)'; dg.fillRect(0, 0, Wc, Hc);
    dg.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => {
      const sx = x * scale + ox, sy = y * scale + oy, sr = r * scale;
      const grad = dg.createRadialGradient(sx, sy, sr * 0.45, sx, sy, sr);
      grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
      dg.fillStyle = grad; dg.beginPath(); dg.arc(sx, sy, sr, 0, Math.PI * 2); dg.fill();
    };
    v.heroes.forEach((h, i) => { if (!h.out) hole(heroes[i].x, heroes[i].y, (i === v.seat ? 215 : 135) + Math.sin(clock * 9 + i) * 5); });
    v.candles.forEach((lit, i) => { if (lit) hole(candles[i].x, candles[i].y, 90); });
    hole(painting.x, painting.y, 75);
    for (const c of exit) hole(c.x, c.y, v.open ? 130 : 60);
    g.drawImage(dark, 0, 0);
  }

  function arrow(x, y, tx, ty, color, text) {
    if (Math.hypot(tx - x, ty - y) < 190) return;
    const a = Math.atan2(ty - y, tx - x), k = 62 + Math.sin(clock * 8) * 6;
    g.save(); g.translate(x, y); g.rotate(a);
    p.path([[k, -6], [k + 12, -6], [k + 12, -15], [k + 32, 0], [k + 12, 15], [k + 12, 6], [k, 6]], color, 3);
    g.restore();
    p.label(text, x + Math.cos(a) * (k + 52), y + Math.sin(a) * (k + 52), 15, color);
  }

  return {
    reset() { cam = null; shown.heroes.length = shown.ghosts.length = shown.keys.length = 0; },
    draw(v, dt) {
      clock += dt;
      const Wc = canvas.width, Hc = canvas.height;
      const heroes = smooth(shown.heroes, v.heroes, dt), ghosts = smooth(shown.ghosts, v.ghosts, dt), keys = smooth(shown.keys, v.keys, dt);
      const me = heroes[v.seat], mine = v.heroes[v.seat];
      const scale = Math.min(Wc, Hc) / 500;
      if (!cam) cam = { x: me.x, y: me.y };
      cam.x += (me.x - cam.x) * Math.min(1, dt * 8); cam.y += (me.y - cam.y) * Math.min(1, dt * 8);
      const ox = Wc / 2 - cam.x * scale, oy = Hc / 2 - cam.y * scale;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#0b0618'; g.fillRect(0, 0, Wc, Hc);
      g.setTransform(scale, 0, 0, scale, ox, oy);
      floor(v.open);
      chest(v.order);
      plates.forEach((c, i) => {
        p.box(c.x - 24, c.y - 24, 48, 48, 8, v.plates[i] ? '#8fff9f' : '#c9a227', 3);
        p.box(c.x - 15, c.y - 15, 30, 30, 6, v.plates[i] ? '#d8ffd8' : '#f0c94a', 2);
      });
      candles.forEach((c, i) => candle(c, i, v.candles[i]));
      v.keys.forEach((k, i) => { if (k.state === 'free' || k.state === 'run') key(keys[i].x, keys[i].y, k.state === 'run'); });
      v.heroes.forEach((h, i) => { if (!h.out) hero(h, heroes[i], i === v.seat); });
      g.setTransform(1, 0, 0, 1, 0, 0);
      darkness(v, heroes, scale, ox, oy);
      g.setTransform(scale, 0, 0, scale, ox, oy);
      // Fantasmi, chiavi e amici nelle bolle si intravedono anche al buio.
      v.ghosts.forEach((gh, i) => ghost(gh, ghosts[i]));
      v.keys.forEach((k, i) => { if (k.state === 'free' || k.state === 'run') { g.globalAlpha = 0.45; p.label('✨', keys[i].x, keys[i].y - 26, 18); g.globalAlpha = 1; } });
      if (!mine.out) {
        const frozen = v.heroes.findIndex((h, i) => i !== v.seat && h.frozen);
        if (frozen >= 0) arrow(me.x, me.y, heroes[frozen].x, heroes[frozen].y, '#9fe8ff', 'AIUTO');
        else if (v.open) arrow(me.x, me.y, exit[0].x + TILE / 2, exit[0].y, '#8fff9f', 'USCITA');
      }
      // Mappa piccola.
      const m = Math.min(Wc, Hc) * 0.27, k = m / Math.max(W, H);
      g.setTransform(k, 0, 0, k, Wc - m - 6, 6);
      g.globalAlpha = 0.85; g.fillStyle = '#171028'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#8d7aa8';
      MAP.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') g.fillRect(i * TILE, j * TILE, TILE, TILE); }));
      for (const c of exit) { g.fillStyle = '#8fff9f'; g.fillRect(c.i * TILE, 0, TILE, TILE * 1.6); }
      p.box(painting.x - 40, painting.y - 30, 80, 60, 6, '#ffd23f', 0);
      plates.forEach((c, i) => p.box(c.x - 35, c.y - 35, 70, 70, 8, v.plates[i] ? '#8fff9f' : '#c9a227', 0));
      candles.forEach((c, i) => p.circle(c.x, c.y, v.candles[i] ? 44 : 30, WAX[i], 0));
      v.keys.forEach((key_, i) => { if (key_.state === 'free' || key_.state === 'run') p.label('🗝️', keys[i].x, keys[i].y, 130); });
      v.heroes.forEach((h, i) => { if (!h.out) p.circle(heroes[i].x, heroes[i].y, i === v.seat ? 50 : 38, COLORS[h.color], i === v.seat ? 18 : 0); });
      v.ghosts.forEach((_, i) => p.label('👻', ghosts[i].x, ghosts[i].y, 110));
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}
