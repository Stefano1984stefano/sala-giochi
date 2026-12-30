// Comodità per i giochi in tempo reale: levetta virtuale, tastiera, avvisi, classifica e disegno.
import { COLORS } from './protocol.js';
export { COLORS };
export const INK = '#1f1a33';

export const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

/** Levetta: si appoggia il dito dovunque e si trascina. Frecce/WASD dal computer. send(x, y) tra -1 e 1. */
export function joystick(area, send) {
  const base = el('div', undefined, 'stick'), knob = el('div', undefined, 'knob');
  base.hidden = true; base.append(knob); area.append(base);
  let id = null, ox = 0, oy = 0, last = '';
  const keys = new Set();
  const emit = (x, y) => {
    const rx = Math.round(x * 5) / 5, ry = Math.round(y * 5) / 5, key = `${rx},${ry}`;
    if (key !== last) { last = key; send(rx, ry); }
  };
  area.addEventListener('pointerdown', (e) => {
    if (id !== null || e.target.closest('button')) return;
    e.preventDefault();
    id = e.pointerId; ox = e.clientX; oy = e.clientY;
    area.setPointerCapture?.(id);
    const r = area.getBoundingClientRect();
    base.style.left = `${ox - r.left}px`; base.style.top = `${oy - r.top}px`;
    knob.style.transform = ''; base.hidden = false;
  });
  area.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    let dx = (e.clientX - ox) / 46, dy = (e.clientY - oy) / 46;
    const d = Math.hypot(dx, dy);
    if (d > 1) { dx /= d; dy /= d; }
    knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
    emit(d < 0.2 ? 0 : dx, d < 0.2 ? 0 : dy);
  });
  const end = (e) => { if (e.pointerId !== id) return; id = null; base.hidden = true; emit(0, 0); };
  area.addEventListener('pointerup', end);
  area.addEventListener('pointercancel', end);
  const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
  const fromKeys = () => {
    let x = 0, y = 0;
    for (const k of keys) { x += ARROWS[k][0]; y += ARROWS[k][1]; }
    const d = Math.hypot(x, y) || 1;
    emit(x / d, y / d);
  };
  addEventListener('keydown', (e) => { if (!ARROWS[e.code] || e.target instanceof HTMLInputElement) return; e.preventDefault(); keys.add(e.code); fromKeys(); });
  addEventListener('keyup', (e) => { if (keys.delete(e.code)) fromKeys(); });
  addEventListener('blur', () => { keys.clear(); id = null; base.hidden = true; emit(0, 0); });
  return { reset() { last = ''; keys.clear(); id = null; base.hidden = true; } };
}

let toastTimer = null;
export function toast(node, text) {
  node.textContent = text; node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 2600);
}

export function ranking(players, unit, medals) {
  const list = el('ol');
  list.append(...[...players].sort((a, b) => b.score - a.score).map((p) => {
    const li = el('li');
    li.style.borderColor = COLORS[p.color];
    const place = players.filter((q) => q.score > p.score).length;
    li.append(el('span', `${p.bot ? '🤖 ' : ''}${p.name}`), el('span', `${medals ? ['🥇', '🥈', '🥉', '🎈'][place] + ' ' : ''}${p.score} ${unit}`));
    return li;
  }));
  return list;
}

export function pen(g) {
  const paint = (fill, line) => {
    g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
  };
  return {
    circle(x, y, r, fill, line = 2) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); paint(fill, line); },
    oval(x, y, rx, ry, fill, line = 2) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); paint(fill, line); },
    box(x, y, w, h, r, fill, line = 2) { g.beginPath(); g.roundRect(x, y, w, h, r); paint(fill, line); },
    path(points, fill, line = 2) { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); paint(fill, line); },
    label(text, x, y, size, color = '#fff') {
      g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = size * 0.28; g.lineJoin = 'round'; g.strokeStyle = INK; g.strokeText(text, x, y);
      g.fillStyle = color; g.fillText(text, x, y);
    },
  };
}

/** Disegna a ogni fotogramma, con il canvas grande quanto lo spazio che ha. */
export function loop(canvas, draw) {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (w && h) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      draw(dt, ratio);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
