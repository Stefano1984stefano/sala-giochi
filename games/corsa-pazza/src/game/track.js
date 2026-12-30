// La forma del percorso vista dall'alto. La logica di gioco ragiona «lungo la pista» (z) e
// «di lato» (x); solo la grafica la piega in curve e anelli. forma: [[lunghezza, gradi di curva], …]
export function makeTrack(shape = [[100, 0]], loop = false) {
  const parts = [];
  let s = 0, x = 0, z = 0, h = 0;
  for (const [len, deg] of shape) {
    const turn = (deg * Math.PI) / 180;
    parts.push({ s, len, x, z, h, turn });
    ({ x, z, h } = along({ x, z, h, turn, len }, len));
    s += len;
  }
  const length = s;
  const end = { x, z, h };

  function along(p, t) {
    if (!p.turn) return { x: p.x + Math.sin(p.h) * t, z: p.z - Math.cos(p.h) * t, h: p.h };
    const r = p.len / p.turn, h1 = p.h + t / r;
    return { x: p.x + r * (Math.cos(p.h) - Math.cos(h1)), z: p.z - r * (Math.sin(h1) - Math.sin(p.h)), h: h1 };
  }

  /** Centro e direzione della pista al punto s. */
  function frame(at) {
    let d = at;
    if (loop) d = ((d % length) + length) % length;
    else if (d < 0) return along({ x: 0, z: 0, h: parts[0].h, turn: 0 }, d);
    else if (d > length) return along({ ...end, turn: 0 }, d - length);
    let p = parts[0];
    for (const q of parts) if (q.s <= d) p = q;
    return along(p, d - p.s);
  }

  /** Punto nella scena: u = di lato (destra positiva), s = lungo la pista. */
  function point(u, at) {
    const f = frame(at);
    return { x: f.x + Math.cos(f.h) * u, z: f.z + Math.sin(f.h) * u, h: f.h };
  }
  return { length, loop, end, frame, point };
}
