// Tutti i disegni, fatti con forme semplici (nessuna immagine esterna). Casella = 100x100.
import { COLORS } from './comune/protocol.js';
import { LEVELS, RECIPES, SIZE, INGREDIENTS, COOK_TIME, BURN_TIME } from './levels.js';

const INK = '#2a1f3d';
function pen(g) {
  const paint = (fill, line) => {
    g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
  };
  return {
    circle(x, y, r, fill, line = 4) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); paint(fill, line); },
    oval(x, y, rx, ry, fill, line = 4, a = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2); paint(fill, line); },
    box(x, y, w, h, r, fill, line = 4) { g.beginPath(); g.roundRect(x, y, w, h, r); paint(fill, line); },
    path(points, fill, line = 4) { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); paint(fill, line); },
    line(x0, y0, x1, y1, color, w) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); },
  };
}

/** Un ingrediente, centrato in 0,0 e largo circa 60. */
function food(g, key) {
  const p = pen(g), [k, s] = key.split(':');
  const dark = s === 'burnt';
  const chunks = (color) => [[-16, -10], [12, -14], [-6, 12], [18, 9]].forEach(([x, y]) => p.box(x - 12, y - 11, 24, 22, 7, dark ? '#2b2522' : color, 3));
  if (k === 'lattuga') {
    if (s === 'raw') { p.circle(0, 0, 30, '#6fcf4a'); p.circle(-6, -5, 16, '#9be870', 3); p.circle(8, 8, 11, '#b7f08f', 0); } else chunks('#8ade5e');
  } else if (k === 'pomodoro') {
    if (s === 'raw') { p.circle(0, 3, 28, '#ff4d4d'); p.path([[0, -30], [8, -18], [20, -22], [10, -12], [-10, -12], [-20, -22], [-8, -18]], '#3fae46', 3); p.oval(-10, -4, 7, 10, '#ffffff66', 0); }
    else if (s === 'chopped') [[-14, -8], [14, -4], [-2, 15]].forEach(([x, y]) => { p.circle(x, y, 15, '#ff4d4d', 3); p.circle(x, y, 7, '#ffb1a0', 0); });
    else { p.oval(0, 4, 30, 24, dark ? '#2b2522' : '#e8432f'); p.oval(-6, -2, 13, 8, dark ? '#4a403a' : '#ff8a5c', 0); }
  } else if (k === 'carne') {
    if (s === 'raw') { p.oval(0, 0, 32, 23, '#f27a8a'); p.oval(-8, -4, 10, 6, '#ffd5da', 0); p.circle(14, 6, 5, '#ffd5da', 0); }
    else if (s === 'chopped') { p.oval(0, 2, 29, 25, '#d8566a'); [[-10, -6], [9, 4], [-4, 12], [12, -10]].forEach(([x, y]) => p.circle(x, y, 3, '#ffb6c0', 0)); }
    else { p.oval(0, 2, 30, 26, dark ? '#2b2522' : '#8a4b2a'); [-10, 4, 18].forEach((x) => p.line(x - 8, 14, x + 4, -10, dark ? '#4a403a' : '#4f2814', 5)); }
  } else if (k === 'pane') {
    p.oval(0, 0, 32, 25, '#eeb45c'); p.oval(0, -6, 22, 12, '#ffd38a', 0); [[-9, -8], [5, -11], [12, -3]].forEach(([x, y]) => p.oval(x, y, 3, 2, '#fff3d0', 0));
  } else if (k === 'pasta') {
    if (s === 'raw') { for (let i = -3; i <= 3; i++) p.line(i * 6, -28, i * 6, 28, '#f4cf4f', 4); p.box(-25, -6, 50, 12, 4, '#4a7fe0', 3); }
    else { p.oval(0, 4, 31, 23, dark ? '#2b2522' : '#ffe27a'); g.strokeStyle = dark ? '#4a403a' : '#d9a32b'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-15 + i * 10, 2 + (i % 2) * 9, 10, 0, Math.PI * 1.5); g.stroke(); } }
  }
}

export function drawItem(g, item, x, y, k = 1) {
  const p = pen(g);
  g.save(); g.translate(x, y); g.scale(k, k);
  if (item.k === 'piatto') {
    p.circle(0, 0, 40, '#ffffff'); p.circle(0, 0, 28, '#eef3ff', 0);
    const n = item.c.length;
    item.c.forEach((key, i) => { g.save(); if (n > 1) { const a = (i / n) * Math.PI * 2 - Math.PI / 2; g.translate(Math.cos(a) * 14, Math.sin(a) * 14); g.scale(0.6, 0.6); } else g.scale(0.8, 0.8); food(g, key); g.restore(); });
  } else food(g, `${item.k}:${item.s}`);
  g.restore();
}

export function createRenderer(canvas) {
  const g = canvas.getContext('2d');
  const p = pen(g);
  const shown = [];
  let steam = 0;

  function station(ch, x, y, space) {
    const cx = x + 50, cy = y + 50;
    p.box(x + 2, y + 2, 96, 96, 14, space ? '#8d93c9' : '#c98a52', 4);
    p.box(x + 8, y + 6, 84, 80, 10, space ? '#b9c0ee' : '#e2a96d', 0);
    if (ch === 'T') { p.box(x + 14, y + 14, 72, 66, 8, '#f6dfae', 4); p.line(x + 68, y + 24, x + 84, y + 60, '#9aa3b5', 8); p.line(x + 84, y + 60, x + 87, y + 74, '#5a3a22', 9); }
    else if (ch === 'F') { p.box(x + 6, y + 6, 88, 86, 12, '#4a4f6a', 4); p.circle(cx, cy, 34, '#2a2d40', 0); }
    else if (ch === 'P') [10, 3, -4].forEach((d) => p.oval(cx, cy + d, 32, 24, '#fff', 4));
    else if (ch === 'S') { p.box(x + 4, y + 4, 92, 90, 12, '#35b56a', 4); p.path([[cx - 26, cy + 14], [cx + 26, cy + 14], [cx + 16, cy - 14], [cx - 16, cy - 14]], '#ffd23f'); p.circle(cx, cy - 20, 7, '#ffd23f'); p.box(cx - 32, cy + 14, 64, 10, 4, '#fff', 3); }
    else if (ch === 'X') { p.box(cx - 25, cy - 20, 50, 56, 9, '#7f8aa3'); p.box(cx - 32, cy - 32, 64, 14, 6, '#aab3c8'); [-10, 8].forEach((d) => p.line(cx + d, cy - 8, cx + d, cy + 24, INK, 4)); }
    else if (INGREDIENTS[ch]) {
      p.box(x + 10, y + 10, 80, 76, 8, '#9c5f2c', 4);
      p.box(x + 17, y + 17, 66, 62, 5, '#6b3f1d', 0);
      g.save(); g.translate(cx, cy - 2); g.scale(0.95, 0.95); food(g, `${INGREDIENTS[ch]}:raw`); g.restore();
    }
  }

  function bar(x, y, part, color) {
    p.box(x + 14, y + 4, 72, 14, 7, '#fff', 3);
    p.box(x + 17, y + 7, Math.max(2, 66 * Math.min(1, part)), 8, 4, color, 0);
  }

  function chef(c, i, me) {
    const x = c.x * 100 + 50, y = c.y * 100 + 50;
    const fx = c.face ? Math.sign(c.face.x - Math.round(c.x)) : 0, fy = c.face ? Math.sign(c.face.y - Math.round(c.y)) : 1;
    g.save(); g.translate(x, y); g.scale(1.18, 1.18); g.translate(-x, -y);
    p.oval(x, y + 36, 34, 12, '#00000033', 0);
    [-30, 30].forEach((d) => p.circle(x + d, y + 16, 11, '#ffd9b0', 3));
    p.circle(x, y + 8, 31, COLORS[c.color]);
    p.circle(x, y - 14, 24, c.bot ? '#cfd8ea' : '#ffd9b0');
    [-1, 1].forEach((s) => p.circle(x + s * 9 + fx * 6, y - 12 + fy * 4, 4, INK, 0));
    [[-14, -38, 13], [14, -38, 13], [0, -46, 16]].forEach(([dx, dy, r]) => p.circle(x + dx, y + dy, r, '#fff', 3));
    p.box(x - 18, y - 40, 36, 12, 4, '#fff', 3);
    if (i === me) p.path([[x - 14, y - 82], [x + 14, y - 82], [x, y - 64]], '#ffd23f', 4);
    if (c.hand) drawItem(g, c.hand, x + 24, y + 22, 0.72);
    g.font = '900 19px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = INK; g.strokeText(c.name, x, y + 50); g.fillStyle = '#fff'; g.fillText(c.name, x, y + 50);
    g.restore();
  }

  return {
    reset() { shown.length = 0; },
    draw(v, dt, tapped) {
      steam += dt;
      const def = LEVELS[v.level];
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        const ch = def.map[y][x];
        g.fillStyle = def.floor[(x + y) % 2]; g.fillRect(x * 100, y * 100, 100, 100);
        if (ch !== '.') station(ch, x * 100, y * 100, v.level === 4);
      }
      const items = new Map(v.items.map(([i, item, progress]) => [i, [item, progress]]));
      for (const [i, [item, progress]] of items) {
        const x = (i % SIZE) * 100, y = Math.floor(i / SIZE) * 100, ch = def.map[Math.floor(i / SIZE)][i % SIZE];
        if (ch === 'F') p.oval(x + 50, y + 54, 40, 36, '#7c8299', 4);
        drawItem(g, item, x + 50, y + 50);
        if (ch === 'T' && progress > 0) bar(x, y, progress, '#2ec4ff');
        if (ch === 'F') {
          if (item.s === 'burnt') for (let k = 0; k < 3; k++) p.circle(x + 30 + k * 20, y + 18 - ((steam * 30 + k * 11) % 26), 10, '#4449', 0);
          else if (item.s === 'cooked') {
            const danger = (progress - COOK_TIME) / BURN_TIME;
            if (danger > 0.5 && Math.floor(steam * 5) % 2) { p.circle(x + 80, y + 20, 17, '#ff3b3b', 3); p.box(x + 77, y + 10, 6, 12, 2, '#fff', 0); p.circle(x + 80, y + 27, 3, '#fff', 0); }
            else { p.circle(x + 80, y + 20, 16, '#35b56a', 3); p.line(x + 72, y + 20, x + 78, y + 26, '#fff', 5); p.line(x + 78, y + 26, x + 89, y + 13, '#fff', 5); }
          } else bar(x, y, progress / COOK_TIME, '#ff9f43');
        }
      }
      const mine = v.cooks[v.seat];
      const goal = mine?.to ?? tapped;
      if (goal) { g.strokeStyle = COLORS[mine.color]; g.lineWidth = 9; g.setLineDash([18, 12]); g.strokeRect(goal.x * 100 + 6, goal.y * 100 + 6, 88, 88); g.setLineDash([]); }
      v.cooks.forEach((c, i) => {
        // Movimento morbido tra un aggiornamento e l'altro.
        const s = (shown[i] ??= { x: c.x, y: c.y });
        const k = Math.min(1, dt * 18);
        s.x += (c.x - s.x) * k; s.y += (c.y - s.y) * k;
      });
      v.cooks.map((c, i) => ({ ...c, ...shown[i], i })).sort((a, b) => a.y - b.y).forEach((c) => chef(c, c.i, v.seat));
    },
  };
}

/** Immagine di una ricetta per la riga degli ordini. */
export function drawOrder(canvas, id) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  drawItem(g, { k: 'piatto', c: [] }, 90, 46, 1.05);
  const need = RECIPES[id].need;
  need.forEach((key, i) => {
    const [k, s] = key.split(':');
    drawItem(g, { k, s }, 90 + (i - (need.length - 1) / 2) * 52, 46, 0.78);
  });
  // Sotto: da dove si parte e cosa serve fare.
  const p = pen(g);
  need.forEach((key, i) => {
    const [, s] = key.split(':'), x = 90 + (i - (need.length - 1) / 2) * 56;
    if (s === 'chopped') { p.line(x - 12, 104, x + 6, 116, '#9aa3b5', 8); p.line(x + 6, 116, x + 17, 122, '#5a3a22', 9); }
    else if (s === 'cooked') p.path([[x, 92], [x + 13, 116], [x, 126], [x - 13, 116]], '#ff7b00', 3);
    else p.circle(x, 112, 7, '#35b56a', 3);
  });
}
