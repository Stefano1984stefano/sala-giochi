// Disegno sul foglio: tratti e secchiello, usato dalla partita e dalla galleria.
import { INKS, SIZES, WIDTH, HEIGHT } from './game.js';

export function segment(ctx, op, from = 0) {
  const p = op.pts;
  ctx.strokeStyle = INKS[op.color];
  ctx.lineWidth = SIZES[op.size];
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  const start = Math.max(0, from - 2);
  ctx.moveTo(p[start], p[start + 1]);
  for (let i = start; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
}

/** Riempie i pixel collegati di colore simile a quello toccato. */
export function fillPixels(data, width, height, x, y, rgb, tolerance = 120) {
  const at = (y * width + x) * 4;
  const start = [data[at], data[at + 1], data[at + 2]];
  if (start.every((v, i) => v === rgb[i])) return;
  const seen = new Uint8Array(width * height);
  const stack = [y * width + x];
  seen[stack[0]] = 1;
  while (stack.length) {
    const p = stack.pop(), i = p * 4;
    if (Math.abs(data[i] - start[0]) + Math.abs(data[i + 1] - start[1]) + Math.abs(data[i + 2] - start[2]) > tolerance) continue;
    data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
    const col = p % width;
    for (const q of [col > 0 ? p - 1 : -1, col < width - 1 ? p + 1 : -1, p - width, p + width]) {
      if (q >= 0 && q < width * height && !seen[q]) { seen[q] = 1; stack.push(q); }
    }
  }
}

export function floodFill(ctx, x, y, hex) {
  const image = ctx.getImageData(0, 0, WIDTH, HEIGHT);
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  fillPixels(image.data, WIDTH, HEIGHT, x, y, rgb);
  ctx.putImageData(image, 0, 0);
}

export function redraw(ctx, ops) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (const op of ops) {
    if (op.fill) floodFill(ctx, op.pts[0], op.pts[1], INKS[op.color]);
    else segment(ctx, op);
  }
}
