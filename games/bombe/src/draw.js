import { SIZE, WALL, CRATE, FUSE, ITEMS, PORTALS, BELTS } from './game.js';
import { COLORS } from './protocol.js';

export function createView(canvas) {
  const g = canvas.getContext('2d');
  const shown = []; // posizioni ammorbidite
  const slid = new Map();
  let cell = 32;
  const resize = () => {
    const side = Math.floor(Math.min(canvas.parentElement.clientWidth, canvas.parentElement.clientHeight));
    if (side <= 0) return;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.style.width = canvas.style.height = `${side}px`;
    canvas.width = canvas.height = side * ratio;
    cell = (side * ratio) / SIZE;
  };
  addEventListener('resize', resize);

  const rect = (x, y, w, h, color, r = 0) => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x * cell, y * cell, w * cell, h * cell, r * cell);
    g.fill();
  };
  const circle = (x, y, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc((x + 0.5) * cell, (y + 0.5) * cell, r * cell, 0, Math.PI * 2);
    g.fill();
  };
  const text = (t, x, y, size, color) => {
    g.font = `800 ${size * cell}px system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = cell * 0.1; g.strokeStyle = '#111'; g.lineJoin = 'round';
    g.strokeText(t, x * cell, y * cell);
    g.fillStyle = color; g.fillText(t, x * cell, y * cell);
  };

  function robot(p, color, label, now) {
    const { x, y } = p;
    const bob = p.moving ? Math.sin(now * 14) * 0.04 : 0;
    g.globalAlpha = 0.3; circle(x, y + 0.3, 0.28, '#000'); g.globalAlpha = 1;
    rect(x + 0.2, y + 0.42 + bob, 0.6, 0.4, color, 0.1);
    rect(x + 0.24, y + 0.1 + bob, 0.52, 0.38, color, 0.1);
    rect(x + 0.31, y + 0.19 + bob, 0.38, 0.17, '#14213d', 0.05);
    const [fx, fy] = p.face;
    for (const e of [-0.08, 0.08]) circle(x + e + fx * 0.05, y - 0.23 + fy * 0.03 + bob, 0.035, '#fff');
    rect(x + 0.48, y - 0.02 + bob, 0.04, 0.13, '#ddd');
    circle(x, y - 0.52 + bob, 0.07, '#fff');
    rect(x + 0.26, y + 0.78 + bob, 0.18, 0.14, '#2b2d42', 0.04);
    rect(x + 0.56, y + 0.78 - bob, 0.18, 0.14, '#2b2d42', 0.04);
    text(label, x + 0.5, Math.max(0.25, y - 0.18), 0.32, color);
  }

  return {
    resize,
    reset() { shown.length = 0; slid.clear(); },
    draw(s, seats, myIndex, dt, now) {
      for (let i = 0; i < SIZE * SIZE; i++) {
        const x = i % SIZE, y = Math.floor(i / SIZE);
        const kind = Number(s.grid[i]);
        const tones = { ghiaccio: ['#9fd8ef', '#b4e4f5'], portali: ['#4a3f78', '#544889'], nastri: ['#7a7f8c', '#868b99'] }[s.arena] ?? ['#3f8f63', '#46996b'];
        rect(x, y, 1.02, 1.02, tones[(x + y) % 2]);
        if (kind === WALL) { rect(x, y, 1, 1, '#2b2d55', 0.12); rect(x + 0.08, y + 0.05, 0.84, 0.78, '#50548c', 0.1); }
        if (kind === CRATE) {
          rect(x + 0.05, y + 0.05, 0.9, 0.9, '#a5673f', 0.08);
          rect(x + 0.13, y + 0.13, 0.74, 0.74, '#d08c52', 0.05);
          rect(x + 0.13, y + 0.45, 0.74, 0.1, '#a5673f');
        }
      }
      if (s.arena === 'portali') {
        PORTALS.forEach((pair, n) => pair.forEach(([x, y]) => {
          if (Number(s.grid[y * SIZE + x]) === WALL) return;
          const color = n ? '#ff9f1c' : '#2ec4ff';
          rect(x + 0.05, y + 0.05, 0.9, 0.9, color, 0.18);
          g.save();
          g.translate((x + 0.5) * cell, (y + 0.5) * cell);
          g.rotate(now * 3);
          g.strokeStyle = '#fff'; g.lineWidth = cell * 0.08; g.lineCap = 'round';
          for (let arm = 0; arm < 3; arm++) { g.rotate((Math.PI * 2) / 3); g.beginPath(); g.arc(cell * 0.1, 0, cell * 0.2, 0, 3.6); g.stroke(); }
          g.restore();
        }));
      }
      if (s.arena === 'nastri') {
        for (const [x, y, dir] of BELTS) {
          if (Number(s.grid[y * SIZE + x]) === WALL) continue;
          rect(x, y + 0.1, 1.01, 0.8, '#2b2d42');
          const shift = ((now * 1.3 * dir) % 0.5 + 0.5) % 0.5;
          for (const o of [0, 0.5]) text(dir > 0 ? '›' : '‹', x + o + shift, y + 0.5, 0.6, '#ffd23f');
        }
      }
      for (const [i, kind] of s.items) {
        const x = i % SIZE, y = Math.floor(i / SIZE);
        circle(x, y, 0.36 + Math.sin(now * 5) * 0.02, '#fff');
        text({ bomba: '+1', raggio: '↔', velocita: '»', calcio: '👟', scudo: '🛡', telecomando: '📡' }[ITEMS[kind]], x + 0.5, y + 0.52, 0.45, '#ffd23f');
      }
      for (const [bx, by, owner, t, id] of s.bombs) {
        const last = slid.get(id) ?? { x: bx, y: by };
        const f = Math.min(1, dt * 18);
        const x = last.x + (bx - last.x) * f, y = last.y + (by - last.y) * f;
        slid.set(id, { x, y });
        const color = COLORS[seats[owner]?.color ?? 0];
        const pulse = 1 + Math.sin((FUSE - t) * (t < 0.8 ? 30 : 10)) * 0.08;
        circle(x, y + 0.04, 0.36 * pulse, '#14213d');
        circle(x, y + 0.04, 0.2 * pulse, color);
        circle(x + 0.2, y - 0.26, 0.07, t % 0.2 < 0.1 ? '#fff' : '#ffb703');
      }
      for (const [i, owner] of s.flames) {
        const x = i % SIZE, y = Math.floor(i / SIZE);
        const color = COLORS[seats[owner]?.color ?? 0];
        rect(x + 0.04, y + 0.04, 0.92, 0.92, color, 0.3);
        circle(x, y, 0.22 + Math.sin(now * 30 + i) * 0.05, '#fff6c2');
      }
      s.players.forEach((p, i) => {
        if (!p.alive) {
          shown[i] = null;
          if (p.ghost) {
            const color = COLORS[seats[i]?.color ?? 0];
            g.globalAlpha = p.ghost.ready ? 1 : 0.55;
            circle(p.ghost.x, p.ghost.y, 0.34, color);
            text('👻', p.ghost.x + 0.5, p.ghost.y + 0.52, 0.45, '#fff');
            g.globalAlpha = 1;
            if (i === myIndex) text('TU', p.ghost.x + 0.5, Math.max(0.2, p.ghost.y - 0.05), 0.3, color);
          }
          return;
        }
        const last = shown[i];
        const k = !last || Math.hypot(p.x - last.x, p.y - last.y) > 1.5 ? 1 : Math.min(1, dt * 25);
        shown[i] = { x: (last?.x ?? p.x) + (p.x - (last?.x ?? p.x)) * k, y: (last?.y ?? p.y) + (p.y - (last?.y ?? p.y)) * k };
        const seat = seats[i];
        robot({ ...p, ...shown[i] }, COLORS[seat?.color ?? 0], i === myIndex ? 'TU' : seat?.name ?? '', now);
        if (p.shield) {
          g.strokeStyle = '#9fe8ff'; g.lineWidth = cell * 0.08;
          g.beginPath(); g.arc((shown[i].x + 0.5) * cell, (shown[i].y + 0.45) * cell, cell * 0.55, 0, Math.PI * 2); g.stroke();
        }
        if (p.remote) text('📡', shown[i].x + 0.9, shown[i].y + 0.3, 0.3, '#fff');
        if (p.kick) text('👟', shown[i].x + 0.1, shown[i].y + 0.8, 0.3, '#fff');
      });
    },
  };
}
