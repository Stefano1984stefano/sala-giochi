// Il tachimetro: la lancetta della velocità e la marcia inserita.
const FULL = 360; // fondo scala in km/h
export const kmh = (v) => Math.round(v * 0.37);

export function drawDial(canvas, v, gear, gears, back, drs, item) {
  const g = canvas.getContext('2d'), w = canvas.width, speed = kmh(v);
  const key = `${speed}-${gear}-${gears}-${back}-${!!drs}-${item}`;
  if (canvas.dataset.v === key) return; // niente è cambiato: non si ridisegna
  canvas.dataset.v = key;
  const x = w / 2, y = 112, r = 104, from = Math.PI * 0.94, span = Math.PI * 1.12;
  const angle = (n) => from + span * Math.min(1, n / FULL);
  g.clearRect(0, 0, w, canvas.height);
  g.fillStyle = '#161b33d9'; g.beginPath(); g.roundRect(0, 0, w, canvas.height, 30); g.fill();
  g.lineCap = 'round';
  g.lineWidth = 9; g.strokeStyle = '#ffffff30'; g.beginPath(); g.arc(x, y, r, from, from + span); g.stroke();
  g.strokeStyle = speed > 260 ? '#ff4d5e' : speed > 150 ? '#ffd23f' : '#4fe07c';
  if (speed) { g.beginPath(); g.arc(x, y, r, from, angle(speed)); g.stroke(); }
  g.fillStyle = '#b8c0e0'; g.font = '800 15px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let n = 0; n <= FULL; n += 60) {
    const a = angle(n);
    g.fillText(String(n), x + Math.cos(a) * (r - 22), y + Math.sin(a) * (r - 22));
  }
  if (drs) {
    g.fillStyle = '#4fe07c'; g.beginPath(); g.roundRect(8, 144, 58, 30, 9); g.fill();
    g.fillStyle = '#0c2a15'; g.font = '900 19px system-ui,sans-serif'; g.fillText('DRS', 37, 160);
  }
  if (item) { g.font = '34px system-ui,sans-serif'; g.fillText(item, 30, 158); }
  const a = angle(speed); // la lancetta
  g.strokeStyle = '#ff4d5e'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8)); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
  g.font = '900 34px system-ui,sans-serif'; g.fillText(String(speed), x, 146);
  g.fillStyle = '#b8c0e0'; g.font = '800 14px system-ui,sans-serif'; g.fillText('km/h', x, 172);
  g.fillStyle = '#ffd23f'; g.font = '900 40px system-ui,sans-serif'; g.fillText(back ? 'R' : String(gear), w - 34, 154);
  g.fillStyle = '#b8c0e0'; g.font = '800 13px system-ui,sans-serif'; g.fillText(gears > 1 ? 'marcia' : 'unica', w - 34, 178);
}
