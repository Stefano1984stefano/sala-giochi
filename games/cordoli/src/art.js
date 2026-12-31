// Le auto, disegnate dal codice: viste dall'alto, con il muso verso destra.
import { CARS, trailerAt, totalLength, TYRES } from './physics.js';
import { GARAGE } from './garage.js';

export const PAINT = ['#ff4d5e', '#27b7ff', '#ffd23f', '#3ed37a', '#a970ff', '#ff9a3c'];
const INK = '#171a2b';

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)));
  return `rgb(${c.join(',')})`;
}
function box(g, x, y, w, h, r, fill, line = INK) {
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
  if (line) { g.strokeStyle = line; g.lineWidth = 1.5; g.stroke(); }
}
const poly = (g, pts, fill) => {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
};
const paintOf = (g, color, w) => {
  const grad = g.createLinearGradient(0, -w / 2, 0, w / 2);
  grad.addColorStop(0, shade(color, -0.28)); grad.addColorStop(0.45, shade(color, 0.18)); grad.addColorStop(1, shade(color, -0.32));
  return grad;
};
function number(g, x, n) {
  g.beginPath(); g.arc(x, 0, 6.2, 0, 7); g.fillStyle = '#fff'; g.fill();
  g.fillStyle = INK; g.font = '900 9px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(x, 0); g.rotate(Math.PI / 2); g.fillText(String(n), 0, 0.5); g.restore();
}

/** Ruote: quelle davanti girano con lo sterzo. */
export function wheels(g, kind, steer, mix = 0) {
  const T = CARS[kind], open = T.open;
  if (T.id === 'trattore' || T.id === 'bilico') { truckWheels(g, T, steer); return; }
  if (T.id === 'kart') { // ruote grosse e scoperte
    for (const s of [-1, 1]) { tyre(g, 10, s * 11.5, 9, 6, steer * 0.45); tyre(g, -10, s * 11, 11, 9); }
    return;
  }
  const dx = T.len * (open ? 0.27 : 0.3), dy = T.wid / 2 - (open ? 2 : 3);
  for (const [x, turn, big] of [[dx, steer * 0.45, open ? 0 : 0], [-dx, 0, open ? 2 : 0]]) {
    for (const y of [-dy, dy]) {
      g.save(); g.translate(x, y); g.rotate(turn);
      box(g, -6 - big / 2, -3.5 - big / 4, 12 + big, 7 + big / 2, 2.5, '#22242e', '#0c0d12');
      g.fillStyle = TYRES[mix]?.color ?? '#5b5f70'; g.fillRect(-3.5, -1.2, 7, 2.4); // la fascia dice la mescola
      g.restore();
    }
  }
}

/** La vernice del garage: metallizzata, arcobaleno o normale. */
function coat(g, color, L, W, skin) {
  if (skin?.rainbow) {
    const r = g.createLinearGradient(-L / 2, 0, L / 2, 0);
    ['#ff4d5e', '#ff9a3c', '#ffe14a', '#3ed37a', '#27b7ff', '#a970ff'].forEach((c, k) => r.addColorStop(k / 5, c));
    return r;
  }
  if (!skin?.metal) return paintOf(g, color, W);
  const m = g.createLinearGradient(-L / 2, -W / 2, L / 2, W / 2);
  [[0, -0.35], [0.3, 0.1], [0.42, 0.75], [0.54, 0.1], [0.8, 0.35], [1, -0.35]].forEach(([at, f]) => m.addColorStop(at, shade(color, f)));
  return m;
}
/** Il casco del pilota, visto dall'alto; `style` è quello scelto in garage. */
function helmet(g, x, y, r, main, band, style) {
  g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = style?.main ?? main; g.fill();
  if (style || band) { g.clip(); g.fillStyle = style?.band ?? band; g.fillRect(-r * 0.3, -r, r * 0.55, r * 2); if (style?.side) { g.fillStyle = style.side; g.fillRect(-r, -r, r * 0.55, r * 2); } }
  g.restore();
}
/** Adesivo e casco: il casco si vede anche dal parabrezza delle auto chiuse. */
function extras(g, T, look) {
  const mark = GARAGE.adesivi[look[1]]?.mark, style = GARAGE.caschi[look[2]], truck = T.id === 'trattore' || T.id === 'bilico';
  if (look[2] && !T.open) helmet(g, truck ? T.len / 2 - 5 : T.id === 'rally' ? 9 : 10, truck ? -8 : -5, 3.2, '#fff', '', style);
  if (!mark) return;
  const spots = T.open ? [[14, 0, 10]] : truck ? [[7, -10, 8], [7, 10, 8]] : [[T.len * 0.37, 0, 12]];
  for (const [x, y, size] of spots) sticker(g, mark, x, y, size);
}
function sticker(g, mark, x, y, size) {
  g.save(); g.translate(x, y); g.rotate(Math.PI / 2);
  g.font = `${size}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(mark, 0, 0.5);
  g.restore();
}

export function body(g, kind, color, num, look = [0, 0, 0]) {
  const T = CARS[kind], style = look[2] ? GARAGE.caschi[look[2]] : null;
  shell(g, T, color, num, look, style);
  extras(g, T, look);
}
function shell(g, T, color, num, look, style) {
  const L = T.len, W = T.wid, paint = coat(g, color, L, W, look[0] ? GARAGE.vernici[look[0]] : null);
  g.lineJoin = 'round';
  if (T.id === 'rally') { rally(g, T, color, paint, num); return; }
  if (T.id === 'trattore' || T.id === 'bilico') { truck(g, T, color, paint, num); return; }
  if (T.id === 'f1') { formula1(g, T, color, paint, num, style); return; }
  if (T.id === 'kart') { kart(g, T, color, paint, num, style); return; }
  if (T.open) {
    box(g, L / 2 - 7, -W / 2 + 2, 7, W - 4, 2, shade(color, -0.35)); // alettone davanti
    box(g, -L / 2, -W / 2 + 4, 8, W - 8, 2, INK); // alettone dietro
    box(g, -L / 2 + 2, -W / 2 + 5, 4, W - 10, 1, shade(color, 0.1), null);
    poly(g, [[L / 2 - 2, -2.5], [L / 2 - 2, 2.5], [6, 5], [-2, 10], [-15, 10], [-20, 5], [-20, -5], [-15, -10], [-2, -10], [6, -5]], paint);
    g.fillStyle = shade(color, -0.45); g.fillRect(-12, -8.5, 8, 3); g.fillRect(-12, 5.5, 8, 3);
    box(g, -7, -4.5, 13, 9, 4.5, INK, null);
    helmet(g, -2, 0, 3.8, '#fff', color, style);
    number(g, -14, num); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(8, -0.8, L / 2 - 12, 1.6);
  } else if (T.id === 'turismo') {
    box(g, -L / 2, -W / 2 + 1.5, L, W - 3, [8, 11, 11, 8], paint);
    box(g, -L / 2 - 1, -W / 2 + 3, 5, W - 6, 2, shade(color, -0.4)); // spoiler
    box(g, -13, -W / 2 + 4, 27, W - 8, 7, '#20314f', null); // vetri
    box(g, -8, -W / 2 + 5, 15, W - 10, 4, shade(color, 0.12), null); // tetto
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(8, -W / 2 + 6, 3, W - 12);
    g.fillStyle = '#fff'; g.fillRect(15, -4, L / 2 - 17, 2.5); g.fillRect(15, 1.5, L / 2 - 17, 2.5);
    number(g, -1, num);
  } else {
    box(g, -L / 2, -W / 2 + 0.5, L, W - 1, [6, 9, 9, 6], paint);
    box(g, -L / 2 - 1, -W / 2 + 1, 4, W - 2, 1.5, INK); // alettone largo
    box(g, -16, -W / 2 + 3.5, 29, W - 7, 6, '#1d2c47', null);
    box(g, -11, -W / 2 + 4.5, 17, W - 9, 3, paint, null);
    g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(8, -W / 2 + 6, 3, W - 12);
    g.fillStyle = '#fff'; g.fillRect(-L / 2 + 3, -W / 2 + 2, L - 7, 2); g.fillRect(-L / 2 + 3, W / 2 - 4, L - 7, 2);
    number(g, -2.5, num);
  }
  if (!T.open) { g.fillStyle = '#fff6b0'; g.fillRect(L / 2 - 3, -W / 2 + 4, 2.5, 4); g.fillRect(L / 2 - 3, W / 2 - 8, 2.5, 4); }
}

/** Il kart: telaio a vista, musetto, fiancate e il pilota in mezzo. */
function kart(g, T, color, paint, num, style) {
  const L = T.len;
  g.strokeStyle = '#9aa0b8'; g.lineWidth = 2;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-L / 2 + 3, s * 6); g.lineTo(L / 2 - 4, s * 5); g.stroke(); }
  box(g, L / 2 - 6, -8, 7, 16, 3, paint); // musetto
  for (const s of [-1, 1]) box(g, -6, s * 9 - 3, 12, 6, 2.5, paint); // fiancate
  box(g, -L / 2 - 1, -8, 6, 16, 2, shade(color, -0.4)); // paraurti e motore
  box(g, -9, -5.5, 10, 11, 4, '#1d2c47', null); // sedile
  helmet(g, -2, 0, 5.2, '#fff', color, style);
  g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.arc(5, 0, 3.5, -1.2, 1.2); g.stroke(); // volante
  number(g, L / 2 - 3, num);
}

/** La F1: più lunga e affilata, alettoni larghi, halo e pinna sul cofano. */
function formula1(g, T, color, paint, num, style) {
  const L = T.len, W = T.wid;
  poly(g, [[L / 2, -4], [L / 2, 4], [L / 2 - 6, W / 2], [L / 2 - 10, W / 2], [L / 2 - 6, 0], [L / 2 - 10, -W / 2], [L / 2 - 6, -W / 2]], INK); // alettone davanti a freccia
  g.fillStyle = color; for (const s of [-1, 1]) g.fillRect(L / 2 - 9, s * (W / 2 - 2.5) - 2, 5, 4);
  box(g, -L / 2, -W / 2 + 2, 9, W - 4, 1.5, INK); // alettone dietro
  g.fillStyle = '#fff'; g.fillRect(-L / 2 + 2, -W / 2 + 4, 3, W - 8);
  poly(g, [[L / 2 - 1, -1.8], [L / 2 - 1, 1.8], [8, 4], [3, 10.5], [-8, 11], [-21, 4], [-21, -4], [-8, -11], [3, -10.5], [8, -4]], paint);
  g.fillStyle = INK; for (const s of [-1, 1]) g.fillRect(1, s * 7.5 - 2, 3, 4); // prese d'aria
  g.fillStyle = '#fff'; for (const s of [-1, 1]) g.fillRect(-11, s * 9 - 1, 11, 2);
  box(g, -5, -4.5, 14, 9, 4.5, INK, null);
  helmet(g, 0, 0, 3.7, '#ffd23f', '', style);
  g.strokeStyle = '#c9cde0'; g.lineWidth = 1.8; // halo
  g.beginPath(); g.arc(1, 0, 5, -2, 2); g.moveTo(6, 0); g.lineTo(11, 0); g.stroke();
  number(g, -12, num);
}

const tyre = (g, x, y, w = 13, h = 7, turn = 0) => {
  g.save(); g.translate(x, y); g.rotate(turn);
  box(g, -w / 2, -h / 2, w, h, 2.5, '#22242e', '#0c0d12');
  g.restore();
};

function truckWheels(g, T, steer) {
  const y = T.wid / 2 - 2;
  for (const s of [-1, 1]) {
    tyre(g, T.len * 0.3, s * y, 14, 7, steer * 0.45);
    tyre(g, -T.len * 0.18, s * y, 13, 8); tyre(g, -T.len * 0.42, s * y, 13, 8);
  }
}

function rally(g, T, color, paint, num) {
  const L = T.len, W = T.wid;
  for (const s of [-1, 1]) box(g, -L / 2 - 2, s * (W / 2 - 6) - 3, 4, 6, 1, '#14151d', null); // paraspruzzi
  box(g, -L / 2, -W / 2 + 1, L, W - 2, [6, 10, 10, 6], paint);
  box(g, -L / 2 - 1, -W / 2 + 1, 6, W - 2, 2, shade(color, -0.45)); // alettone
  box(g, -13, -W / 2 + 4, 26, W - 8, 6, '#1d2c47', null);
  box(g, -10, -W / 2 + 5, 16, W - 10, 3, '#f4f4f8', null); // tetto bianco
  box(g, 1, -3, 6, 6, 1.5, INK, null); // presa d'aria
  g.fillStyle = shade(color, -0.45); g.fillRect(9, -1.5, L / 2 - 11, 3);
  for (const y of [-9, -4, 1, 6]) { g.beginPath(); g.arc(L / 2 - 2, y + 1.5, 2.4, 0, 7); g.fillStyle = '#fff6b0'; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.8; g.stroke(); }
  number(g, -5, num);
}

function truck(g, T, color, paint, num) {
  const L = T.len, W = T.wid;
  box(g, -L / 2 - 1, -W / 2 + 6, L * 0.62, W - 12, 2, '#2c2f3d'); // telaio
  g.beginPath(); g.arc(-L * 0.28, 0, 7, 0, 7); g.fillStyle = '#6b7086'; g.fill(); g.strokeStyle = INK; g.stroke(); // ralla
  box(g, -1, -W / 2, L / 2 + 1, W, [4, 8, 8, 4], paint); // cabina
  box(g, L / 2 - 8, -W / 2 + 3, 5, W - 6, 2, '#1d2c47', null); // parabrezza
  box(g, 2, -W / 2 + 4, 11, W - 8, 4, shade(color, 0.22), null); // spoiler sul tetto
  for (const s of [-1, 1]) { box(g, L / 2 - 9, s * (W / 2 + 2) - 2, 4, 4, 1, INK, null); g.fillStyle = '#fff6b0'; g.fillRect(L / 2 - 2, s * (W / 2 - 6) - 2, 2.5, 4); }
  number(g, 7, num);
}

/** Il rimorchio, disegnato dal gancio verso dietro (x negative). */
function trailerBody(g, R, color) {
  const W = R.wid;
  if (R.kind === 'semi') {
    const front = 7, back = front - R.len;
    for (const s of [-1, 1]) for (const x of [-R.axle + 15, -R.axle, -R.axle - 15]) tyre(g, x, s * (W / 2 - 2), 13, 8);
    box(g, back, -W / 2, R.len, W, 3, '#eef0f7');
    g.fillStyle = color; g.fillRect(back + 3, -W / 2 + 3, R.len - 6, 5); g.fillRect(back + 3, W / 2 - 8, R.len - 6, 5);
    g.strokeStyle = 'rgba(23,26,43,.28)'; g.lineWidth = 1.5;
    for (let x = back + 14; x < front - 6; x += 14) { g.beginPath(); g.moveTo(x, -W / 2 + 9); g.lineTo(x, W / 2 - 9); g.stroke(); }
    g.fillStyle = '#e8344a'; g.fillRect(back - 1, -W / 2 + 3, 3, 6); g.fillRect(back - 1, W / 2 - 9, 3, 6);
  } else {
    g.strokeStyle = '#3a3d4e'; g.lineWidth = 3; // timone
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-12, -6); g.moveTo(0, 0); g.lineTo(-12, 6); g.stroke();
    for (const s of [-1, 1]) tyre(g, -R.axle, s * (W / 2), 13, 7);
    box(g, -R.len - 6, -W / 2, R.len - 4, W, 10, '#fdfdff');
    g.fillStyle = color; g.fillRect(-R.len - 4, -W / 2 + 3, R.len - 8, 4); g.fillRect(-R.len - 4, W / 2 - 7, R.len - 8, 4);
    box(g, -R.len * 0.82, -7, 15, 14, 3, '#8fd0ee'); // oblò
    box(g, -R.len * 0.42, -5, 9, 10, 2, '#d5d8e6');
    box(g, -13, -W / 2 + 5, 3, W - 10, 1, '#1d2c47', null);
  }
}

/** Il rimorchio ribaltato: si vede il fondo, con le ruote per aria. */
function upside(g, R) {
  const back = R.kind === 'semi' ? 7 - R.len : -R.len - 6, len = R.kind === 'semi' ? R.len : R.len - 4;
  box(g, back, -R.wid / 2 + 3, len, R.wid - 2, 3, '#4a4f66');
  g.strokeStyle = '#22242e'; g.lineWidth = 3;
  for (const y of [-6, 6]) { g.beginPath(); g.moveTo(back + 6, y); g.lineTo(back + len - 6, y); g.stroke(); }
  for (const x of [-R.axle + 8, -R.axle - 8]) for (const s of [-1, 1]) tyre(g, x, s * (R.wid / 2 - 4) + 3, 13, 9);
}

/** Il mezzo intero (con ombra) nel punto e nella direzione dati. */
export function drawCar(g, c, num, { braking = false, steer = c.st ?? 0, time = 0 } = {}) {
  const T = CARS[c.kind], R = T.trailer, look = c.look ?? [0, 0, 0], color = GARAGE.vernici[look[0]]?.hex ?? PAINT[c.color];
  const shadow = (x, y, a, from, len, wid) => {
    g.save(); g.translate(x + 5, y + 7); g.rotate(a);
    g.fillStyle = 'rgba(10,12,25,.32)'; g.beginPath(); g.roundRect(from, -wid / 2, len, wid, 8); g.fill();
    g.restore();
  };
  const t = R && trailerAt(c);
  if (R) shadow(t.hx, t.hy, c.ta, R.kind === 'semi' ? 7 - R.len : -R.len - 6, R.len, R.wid);
  shadow(c.x, c.y, c.a, -T.len / 2 - 1, T.len + 2, T.wid);
  const flipped = c.crash > 0 && c.rolled;
  g.save(); g.translate(c.x, c.y); g.rotate(c.a);
  if (c.turbo > 0) for (const [len, fill] of [[26 + Math.sin(time * 60) * 6, '#ff8a1f'], [14 + Math.sin(time * 47) * 4, '#fff3a0']]) { // fiammata del turbo
    g.fillStyle = fill; g.beginPath(); g.moveTo(-T.len / 2, -5); g.lineTo(-T.len / 2 - len, 0); g.lineTo(-T.len / 2, 5); g.fill();
  }
  wheels(g, c.kind, steer, c.tyre);
  body(g, c.kind, color, num, look);
  if (braking) {
    g.fillStyle = 'rgba(255,43,59,.35)'; g.fillRect(-T.len / 2 - 6, -T.wid / 2 + 2, 9, 9); g.fillRect(-T.len / 2 - 6, T.wid / 2 - 11, 9, 9);
    g.fillStyle = '#ff2b3b';
    g.fillRect(-T.len / 2 - 1, -T.wid / 2 + 4, 3, 5); g.fillRect(-T.len / 2 - 1, T.wid / 2 - 9, 3, 5);
  }
  g.restore();
  if (R) {
    g.save(); g.translate(t.hx, t.hy); g.rotate(c.ta);
    if (flipped) upside(g, R); else { trailerBody(g, R, color); if (look[1]) sticker(g, GARAGE.adesivi[look[1]].mark, -R.len * 0.62, 0, R.wid * 0.55); }
    g.restore();
  }
  if (c.crash > 0) { // stelline: che botta!
    g.fillStyle = '#ffd23f'; g.font = '22px system-ui,sans-serif'; g.textAlign = 'center';
    for (let k = 0; k < 3; k++) g.fillText('★', c.x + Math.cos(time * 7 + k * 2.1) * 30, c.y - 14 + Math.sin(time * 7 + k * 2.1) * 14);
  }
}

/** Anteprima per il menu di scelta. */
export function preview(canvas, kind, color, look) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  const long = totalLength(kind) + 18, view = Math.max(70, long);
  g.save(); g.scale(canvas.width / view, canvas.width / view);
  const T = CARS[kind];
  drawCar(g, { x: (view + long) / 2 - T.len / 2 - 10, y: (view * canvas.height) / canvas.width / 2 - 3, a: 0, ta: 0, crash: 0, kind, color, look, st: 0 }, 1);
  g.restore();
}

/** Bandiera del paese della pista: 'mc' Monaco, 'jp' Giappone. */
export function flag(g, code, x, y, w) {
  const h = (w * 2) / 3;
  g.fillStyle = '#fff'; g.fillRect(x, y, w, h);
  if (code === 'mc') { g.fillStyle = '#ce1126'; g.fillRect(x, y, w, h / 2); }
  else if (code === 'jp') { g.fillStyle = '#bc002d'; g.beginPath(); g.arc(x + w / 2, y + h / 2, h * 0.3, 0, 7); g.fill(); }
  else if (code === 'nl') { g.fillStyle = '#ae1c28'; g.fillRect(x, y, w, h / 3); g.fillStyle = '#21468b'; g.fillRect(x, y + (h * 2) / 3, w, h / 3); }
  else if (code === 'it') { g.fillStyle = '#009246'; g.fillRect(x, y, w / 3, h); g.fillStyle = '#ce2b37'; g.fillRect(x + (w * 2) / 3, y, w / 3, h); }
  else if (code === 'br') {
    g.fillStyle = '#009c3b'; g.fillRect(x, y, w, h);
    g.fillStyle = '#ffdf00'; g.beginPath(); g.moveTo(x + w * 0.1, y + h / 2); g.lineTo(x + w / 2, y + h * 0.1); g.lineTo(x + w * 0.9, y + h / 2); g.lineTo(x + w / 2, y + h * 0.9); g.fill();
    g.fillStyle = '#002776'; g.beginPath(); g.arc(x + w / 2, y + h / 2, h * 0.22, 0, 7); g.fill();
  } else if (code === 'us') {
    g.fillStyle = '#b22234'; for (let k = 0; k < 7; k += 2) g.fillRect(x, y + (h * k) / 7, w, h / 7);
    g.fillStyle = '#3c3b6e'; g.fillRect(x, y, w * 0.42, (h * 4) / 7);
  }
  else if (code === 'be') { ['#171a2b', '#fdda24', '#ef3340'].forEach((c, k) => { g.fillStyle = c; g.fillRect(x + (w * k) / 3, y, w / 3, h); }); }
  g.strokeStyle = '#171a2b'; g.lineWidth = Math.max(1, w / 24); g.strokeRect(x, y, w, h);
}
