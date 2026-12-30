import * as THREE from "three";
import { GFX } from "./config.js";

// --- Geometria: tante scatole in un solo oggetto, quindi un solo draw call ---

const _color = new THREE.Color();

function splits(from, to, step) {
  const n = Math.max(1, Math.ceil((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

// Raccoglie scatole e cilindri e li unisce in una sola geometria con colori per vertice.
export function createBatch() {
  const shapes = [];
  const position = [];
  const normal = [];
  const uv = [];
  const color = [];
  const index = [];
  const leg = [];
  let side = 0;

  function vertex(p, n, u, v, rgb, shade) {
    position.push(...p);
    normal.push(...n);
    uv.push(u, v);
    color.push(_color.r * rgb[0] * shade, _color.g * rgb[1] * shade, _color.b * rgb[2] * shade);
    leg.push(side);
  }

  // Faccia rettangolare: origin + a * U + b * V. tex(a, b) dà le coordinate della texture.
  // Se la luce cambia lungo la faccia viene divisa in riquadri, altrimenti resta di un pezzo.
  function face(origin, U, V, w, h, n, tex, light, grounded) {
    const at = (a, b) => origin.map((o, i) => o + U[i] * a + V[i] * b);
    const inset = 0.03;
    const lit = (a, b) => {
      if (!light) return [1, 1, 1];
      const p = at(Math.max(inset, Math.min(w - inset, a)), Math.max(inset, Math.min(h - inset, b)));
      return light(p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02, n);
    };
    const base = grounded && h > GFX.baseShadeHeight * 1.5 ? GFX.baseShadeHeight : 0;
    let as = splits(0, w, light ? GFX.bakeStep : Infinity);
    let bs = splits(base, h, light ? GFX.bakeStep : Infinity);
    if (base) bs.unshift(0);
    let values = bs.map((b) => as.map((a) => lit(a, b)));
    const first = values[0][0];
    if (values.every((row) => row.every((c) => c.every((x, i) => Math.abs(x - first[i]) < 1e-6)))) {
      as = [0, w];
      bs = base ? [0, base, h] : [0, h];
      values = bs.map(() => as.map(() => first));
    }
    const start = position.length / 3;
    bs.forEach((b, j) => {
      as.forEach((a, i) => vertex(at(a, b), n, ...tex(a, b), values[j][i], grounded && b === 0 ? GFX.baseShade : 1));
    });
    const row = as.length;
    for (let j = 0; j < bs.length - 1; j++) {
      for (let i = 0; i < row - 1; i++) {
        const q = start + j * row + i;
        index.push(q, q + 1, q + row + 1, q, q + row + 1, q + row);
      }
    }
  }

  function emitBox({ min, max, hex, tile, grounded }, light) {
    _color.setHex(hex);
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    const up = [0, 1, 0];
    // Con tile la texture segue le coordinate del mondo, così i pezzi vicini combaciano.
    const tex = (u0, v0, width, height) => (a, b) =>
      tile ? [(u0 + a) / tile[0], (v0 + b) / tile[1]] : [a / width, b / height];
    face([x1, y0, z1], [0, 0, -1], up, d, h, [1, 0, 0], tex(-z1, y0, d, h), light, grounded);
    face([x0, y0, z0], [0, 0, 1], up, d, h, [-1, 0, 0], tex(z0, y0, d, h), light, grounded);
    face([x0, y0, z1], [1, 0, 0], up, w, h, [0, 0, 1], tex(x0, y0, w, h), light, grounded);
    face([x1, y0, z0], [-1, 0, 0], up, w, h, [0, 0, -1], tex(-x1, y0, w, h), light, grounded);
    face([x0, y1, z1], [1, 0, 0], [0, 0, -1], w, d, [0, 1, 0], tex(x0, -z1, w, d), light, false);
    // La faccia sotto si vede solo se la scatola è sollevata da terra.
    if (y0 > 0.001) face([x0, y0, z0], [1, 0, 0], [0, 0, 1], w, d, [0, -1, 0], tex(x0, z0, w, d), light, false);
  }

  function emitCylinder({ x, y0, y1, z, radius, segments, hex, tile }, light) {
    _color.setHex(hex);
    const step = (Math.PI * 2) / segments;
    const lit = (px, py, pz, n) => (light ? light(px + n[0] * 0.08, py + n[1] * 0.02, pz + n[2] * 0.08, n) : [1, 1, 1]);
    const side = position.length / 3;
    for (let i = 0; i <= segments; i++) {
      const n = [Math.sin(i * step), 0, Math.cos(i * step)];
      const px = x + n[0] * radius;
      const pz = z + n[2] * radius;
      for (const y of [y0, y1]) {
        vertex([px, y, pz], n, (i * step * radius) / tile[0], y / tile[1], lit(px, Math.max(y, 0.03), pz, n), y === y0 ? GFX.baseShade : 1);
      }
      if (i === segments) break;
      const q = side + i * 2;
      index.push(q, q + 2, q + 3, q, q + 3, q + 1);
    }
    const up = [0, 1, 0];
    const top = position.length / 3;
    const topLight = lit(x, y1, z, up);
    vertex([x, y1, z], up, x / tile[0], z / tile[1], topLight, 0.8);
    for (let i = 0; i <= segments; i++) {
      const px = x + Math.sin(i * step) * radius;
      const pz = z + Math.cos(i * step) * radius;
      vertex([px, y1, pz], up, px / tile[0], pz / tile[1], topLight, 1);
      if (i < segments) index.push(top, top + 1 + i, top + 2 + i);
    }
  }

  // Forma tonda che segue una linea: anelli [centro, raggio a, raggio b].
  // corner 2 = ellisse, più alto = rettangolo con angoli arrotondati.
  function emitLoft({ rings, hex, corner, segments, smoothEnds }, light) {
    _color.setHex(hex);
    // Il punto si scosta un po' dalla forma, che di solito sta dentro la sua scatola di collisione.
    const lit = (p, n) => (light ? light(p[0] + n[0] * 0.3, Math.max(0.05, p[1] + n[1] * 0.3), p[2] + n[2] * 0.3, n) : [1, 1, 1]);
    const put = (p, n) => vertex(p, n, 0, 0, lit(p, n), 1);
    const centers = rings.map((r) => new THREE.Vector3(...r[0]));
    const points = rings.map(([, a, b], i) => {
      const along = new THREE.Vector3().subVectors(centers[Math.min(i + 1, rings.length - 1)], centers[Math.max(i - 1, 0)]).normalize();
      // Raggio a: in orizzontale. Raggio b: perpendicolare ad a e alla linea.
      const across = Math.abs(along.x) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const v = new THREE.Vector3().crossVectors(along, across).normalize();
      const u = new THREE.Vector3().crossVectors(v, along).normalize();
      return Array.from({ length: segments }, (_, k) => {
        const angle = (k / segments) * Math.PI * 2;
        const bend = (w) => Math.sign(w) * Math.abs(w) ** (2 / corner);
        return centers[i].clone().addScaledVector(u, bend(Math.cos(angle)) * a).addScaledVector(v, bend(Math.sin(angle)) * b);
      });
    });
    const normals = points.map((ring) => ring.map(() => new THREE.Vector3()));
    const faces = [];
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const tri = (...ids) => {
      const [p, q, r] = ids.map(([i, k]) => points[i][k]);
      const n = new THREE.Vector3().crossVectors(ab.subVectors(q, p), ac.subVectors(r, p));
      if (n.lengthSq() < 1e-18) return;
      for (const [i, k] of ids) normals[i][k].add(n);
      faces.push(ids);
    };
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < segments; k++) {
        const m = (k + 1) % segments;
        tri([i, k], [i, m], [i + 1, m]);
        tri([i, k], [i + 1, m], [i + 1, k]);
      }
    }
    const start = position.length / 3;
    points.forEach((ring, i) =>
      ring.forEach((p, k) => put(p.toArray(), normals[i][k].normalize().toArray()))
    );
    for (const ids of faces) index.push(...ids.map(([i, k]) => start + i * segments + k));
    if (smoothEnds) return;
    // Chiude le due estremità con una faccia piana.
    for (const [i, next, flip] of [[0, 1, true], [rings.length - 1, rings.length - 2, false]]) {
      const n = new THREE.Vector3().subVectors(centers[i], centers[next]).normalize().toArray();
      const cap = position.length / 3;
      put(centers[i].toArray(), n);
      for (const p of points[i]) put(p.toArray(), n);
      for (let k = 0; k < segments; k++) {
        const a = cap + 1 + k;
        const b = cap + 1 + ((k + 1) % segments);
        index.push(cap, flip ? b : a, flip ? a : b);
      }
    }
  }

  // Tetto a due falde con il colmo lungo x o z.
  function emitGable({ min, max, hex, tile, along, side }, light) {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const h = y1 - y0;
    const alongX = along === "x";
    const half = (alongX ? z1 - z0 : x1 - x0) / 2;
    const slope = Math.hypot(half, h);
    const s = half / slope;
    const r = h / slope;
    const tex = (a, b) => [a / tile[0], b / tile[1]];
    _color.setHex(hex);
    if (alongX) {
      face([x0, y0, z1], [1, 0, 0], [0, r, -s], x1 - x0, slope, [0, s, r], tex, light, false);
      face([x1, y0, z0], [-1, 0, 0], [0, r, s], x1 - x0, slope, [0, s, -r], tex, light, false);
    } else {
      face([x1, y0, z1], [0, 0, -1], [-s, r, 0], z1 - z0, slope, [r, s, 0], tex, light, false);
      face([x0, y0, z0], [0, 0, 1], [s, r, 0], z1 - z0, slope, [-r, s, 0], tex, light, false);
    }
    // Sotto, dove il tetto sporge dai muri, e i due triangoli in testa.
    _color.setHex(side);
    face([x0, y0, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0, [0, -1, 0], () => [0.02, 0.02], light, false);
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    const ends = alongX
      ? [[[1, 0, 0], [x1, y0, z1], [x1, y0, z0], [x1, y1, mz]], [[-1, 0, 0], [x0, y0, z0], [x0, y0, z1], [x0, y1, mz]]]
      : [[[0, 0, 1], [x0, y0, z1], [x1, y0, z1], [mx, y1, z1]], [[0, 0, -1], [x1, y0, z0], [x0, y0, z0], [mx, y1, z0]]];
    for (const [n, ...points] of ends) {
      const q = position.length / 3;
      for (const p of points) vertex(p, n, 0.02, 0.02, light ? light(p[0] + n[0] * 0.05, p[1], p[2] + n[2] * 0.05, n) : [1, 1, 1], 1);
      index.push(q, q + 1, q + 2);
    }
  }

  return {
    // tile: metri per ripetizione [orizzontale, verticale]. Senza tile la texture riempie ogni faccia.
    // grounded: scurisce la base, come l'ombra di contatto.
    // bright: resta del suo colore pieno anche al buio (lampade e finestre accese).
    box(minx, miny, minz, maxx, maxy, maxz, { hex = 0xffffff, tile = null, grounded = false, bright = false } = {}) {
      shapes.push({ min: [minx, miny, minz], max: [maxx, maxy, maxz], hex, tile, grounded, bright });
    },
    gable(minx, miny, minz, maxx, maxy, maxz, { hex = 0xffffff, side = hex, tile = [1, 1], along = "x" } = {}) {
      shapes.push({ min: [minx, miny, minz], max: [maxx, maxy, maxz], hex, side, tile, along });
    },
    cylinder(x, y0, y1, z, radius, segments, { hex = 0xffffff, tile = [1, 1] } = {}) {
      shapes.push({ x, y0, y1, z, radius, segments, hex, tile });
    },
    // leg: -1 gamba sinistra, 1 destra, 0 il resto. Serve a muovere le gambe dei soldati.
    loft(rings, { hex = 0xffffff, corner = 2, segments = 12, smoothEnds = false, leg: which = 0 } = {}) {
      shapes.push({ rings, hex, corner, segments, smoothEnds, leg: which });
    },
    // light(x, y, z, normale) dà la luce [r, g, b] in un punto. Senza, resta il colore pieno.
    build(light = null) {
      for (const shape of shapes) {
        side = shape.leg || 0;
        (shape.rings ? emitLoft : shape.along ? emitGable : shape.min ? emitBox : emitCylinder)(shape, shape.bright ? null : light);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      if (leg.some((s) => s !== 0)) geo.setAttribute("leg", new THREE.Float32BufferAttribute(leg, 1));
      geo.setIndex(index);
      return geo;
    },
  };
}

// --- Luce della mappa, calcolata una volta sola al caricamento ---

function sunVector(look = GFX) {
  return new THREE.Vector3(...look.sunDirection).normalize();
}

// Vero se tra il punto e il sole c'è una scatola.
export function sunBlocked(x, y, z, sun, boxes) {
  for (const b of boxes) {
    if (b.maxy <= y) continue;
    let near = 0;
    let far = Infinity;
    for (const [o, d, min, max] of [
      [x, sun.x, b.minx, b.maxx],
      [y, sun.y, b.miny, b.maxy],
      [z, sun.z, b.minz, b.maxz],
    ]) {
      if (Math.abs(d) < 1e-9) {
        if (o < min || o > max) far = -1;
        continue;
      }
      const a = (min - o) / d;
      const c = (max - o) / d;
      near = Math.max(near, Math.min(a, c));
      far = Math.min(far, Math.max(a, c));
    }
    if (near < far) return true;
  }
  return false;
}

// Vero se una scatola copre il tratto tra il punto e la lampada.
function lampBlocked(x, y, z, lamp, boxes) {
  const dx = lamp.x - x;
  const dy = lamp.y - y;
  const dz = lamp.z - z;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    let near = 0;
    let far = 1;
    let a = (b.minx - x) / dx;
    let c = (b.maxx - x) / dx;
    if (dx === 0) {
      if (x < b.minx || x > b.maxx) continue;
    } else {
      near = Math.max(near, Math.min(a, c));
      far = Math.min(far, Math.max(a, c));
    }
    a = (b.minz - z) / dz;
    c = (b.maxz - z) / dz;
    if (dz === 0) {
      if (z < b.minz || z > b.maxz) continue;
    } else {
      near = Math.max(near, Math.min(a, c));
      far = Math.min(far, Math.max(a, c));
    }
    if (near >= far) continue;
    a = (b.miny - y) / dy;
    c = (b.maxy - y) / dy;
    if (dy === 0) {
      if (y < b.miny || y > b.maxy) continue;
    } else {
      near = Math.max(near, Math.min(a, c));
      far = Math.min(far, Math.max(a, c));
    }
    if (near < far) return true;
  }
  return false;
}

// look: colori e forza delle luci. lamps: lampade ferme { x, y, z, color, range, power }.
export function createMapLight(boxes, look = GFX, lamps = []) {
  const sun = sunVector(look);
  const sunColor = new THREE.Color(look.sunColor);
  const sky = new THREE.Color(look.skyLight);
  const ground = new THREE.Color(look.groundLight);
  const bulbs = lamps.map((l) => ({
    ...l,
    rgb: new THREE.Color(l.color),
    boxes: boxes.filter(
      (b) => b.maxx > l.x - l.range && b.minx < l.x + l.range && b.maxz > l.z - l.range && b.minz < l.z + l.range && b.miny < l.y
    ),
  }));
  const up = new THREE.Vector3(0, 1, 0);
  // Solo le scatole vicine possono fare ombra: si cercano per celle.
  const cell = 4;
  const reach = (Math.max(...boxes.map((b) => b.maxy)) * Math.hypot(sun.x, sun.z)) / sun.y;
  const cells = new Map();
  const nearby = (x, z) => {
    const i = Math.floor(x / cell);
    const j = Math.floor(z / cell);
    const key = `${i},${j}`;
    if (!cells.has(key)) {
      cells.set(
        key,
        boxes.filter(
          (b) =>
            b.maxx > i * cell - reach && b.minx < (i + 1) * cell + reach && b.maxz > j * cell - reach && b.minz < (j + 1) * cell + reach
        )
      );
    }
    return cells.get(key);
  };
  function light(x, y, z, n) {
    const around = nearby(x, z);
    const facing = Math.max(0, n[0] * sun.x + n[1] * sun.y + n[2] * sun.z);
    const direct = facing > 0 && !(GFX.mapShadows && sunBlocked(x, y, z, sun, around)) ? (facing * look.sunIntensity) / Math.PI : 0;
    const covered = sunBlocked(x, y, z, up, around) ? GFX.indoorAmbient : 1;
    const ambient = (look.ambientIntensity * covered) / Math.PI;
    const t = n[1] * 0.5 + 0.5;
    const out = ["r", "g", "b"].map((k) => sunColor[k] * direct + (ground[k] * (1 - t) + sky[k] * t) * ambient);
    for (const l of bulbs) {
      const dx = l.x - x;
      const dy = l.y - y;
      const dz = l.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const fall = 1 - d2 / (l.range * l.range);
      if (fall <= 0) continue;
      // Un po' di luce arriva anche di striscio, come rimbalzando.
      const dot = (n[0] * dx + n[1] * dy + n[2] * dz) / Math.sqrt(d2 || 1);
      const amount = l.power * fall * fall * Math.max(0, (dot + 0.35) / 1.35);
      if (amount < 0.004 || lampBlocked(x, y, z, l, l.boxes)) continue;
      out[0] += l.rgb.r * amount;
      out[1] += l.rgb.g * amount;
      out[2] += l.rgb.b * amount;
    }
    return out;
  }
  return light;
}

// Contorno dell'ombra di una scatola sul terreno (poligono convesso, punti [x, z]).
export function shadowOutline(b, sun) {
  const points = [];
  for (const y of [Math.max(0, b.miny), b.maxy]) {
    for (const x of [b.minx, b.maxx]) for (const z of [b.minz, b.maxz]) points.push([x - (y * sun.x) / sun.y, z - (y * sun.z) / sun.y]);
  }
  points.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, c] = out.slice(-2);
        if ((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]) > 1e-9) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(points), ...half(points.reverse())];
}

// --- Texture disegnate dal codice, ripetibili senza giunte ---

function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Rumore tra 0 e 1 che si ripete ogni period celle (periodY in verticale).
export function tileNoise(x, y, period, seed, periodY = period) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const wrap = (v, size) => ((v % size) + size) % size;
  const x0 = wrap(xi, period);
  const x1 = wrap(xi + 1, period);
  const y0 = wrap(yi, periodY);
  const y1 = wrap(yi + 1, periodY);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash(x0, y0, seed) * (1 - sx) + hash(x1, y0, seed) * sx;
  const low = hash(x0, y1, seed) * (1 - sx) + hash(x1, y1, seed) * sx;
  return top * (1 - sy) + low * sy;
}

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const layered = (u, v, cells, seed) =>
  tileNoise(u * cells, v * cells, cells, seed) * 0.55 +
  tileNoise(u * cells * 2, v * cells * 2, cells * 2, seed + 1) * 0.3 +
  tileNoise(u * cells * 4, v * cells * 4, cells * 4, seed + 2) * 0.15;
// Come layered, su un disegno largo il triplo: u va da 0 a 3.
const layeredWide = (u, v, cells, seed) =>
  tileNoise(u * cells, v * cells, cells * 3, seed, cells) * 0.55 +
  tileNoise(u * cells * 2, v * cells * 2, cells * 6, seed + 1, cells * 2) * 0.3 +
  tileNoise(u * cells * 4, v * cells * 4, cells * 12, seed + 2, cells * 4) * 0.15;

// Ogni funzione riceve u, v tra 0 e 1 (v = 0 in basso) e restituisce [r, g, b] tra 0 e 1.
// I toni sono quasi bianchi: il colore vero arriva dai vertici.
const PAINTERS = {
  sand(u, v) {
    const dune = layered(u, v, 5, 11);
    const grain = tileNoise(u * 128, v * 128, 128, 14);
    const pebble = smooth(0.86, 0.93, tileNoise(u * 48, v * 48, 48, 15));
    const s = 0.76 + dune * 0.26 + (grain - 0.5) * 0.12 - pebble * 0.2;
    return [s, s * 0.985, s * 0.96];
  },
  plaster(wide, v) {
    const u = wide * 3;
    const stain = layeredWide(u, v, 4, 21);
    const grain = tileNoise(u * 96, v * 96, 288, 24, 96);
    const vein = Math.abs(layeredWide(u, v, 5, 27) - 0.5);
    const crack = (1 - smooth(0.002, 0.012, vein)) * smooth(0.5, 0.62, tileNoise(u * 3, v * 3, 9, 28, 3));
    let s = 0.8 + stain * 0.24 + (grain - 0.5) * 0.07 - crack * 0.26;
    let rgb = [s, s * 0.99, s * 0.97];
    // Dove l'intonaco è caduto si vedono i mattoni.
    const bare = smooth(0.71, 0.74, layeredWide(u, v, 6, 31));
    if (bare > 0) {
      const row = Math.floor(v * 32);
      const bx = u * 12 + (row % 2) * 0.5;
      const my = Math.min(v * 32 - row, 1 - (v * 32 - row));
      const mx = Math.min(bx - Math.floor(bx), 1 - (bx - Math.floor(bx)));
      const mortar = Math.max(1 - smooth(0.06, 0.16, my), 1 - smooth(0.02, 0.06, mx));
      const tone = 0.72 + hash(Math.floor(bx) % 36, row, 33) * 0.14 + (grain - 0.5) * 0.1;
      const brick = [tone, tone * 0.86, tone * 0.76];
      rgb = rgb.map((c, i) => c * (1 - bare) + (brick[i] * (1 - mortar) + 0.66 * mortar) * bare);
    }
    return rgb;
  },
  crate(u, v) {
    const edge = Math.min(u, v, 1 - u, 1 - v);
    const frame = edge < 0.11;
    const upright = frame && Math.min(u, 1 - u) < Math.min(v, 1 - v);
    const along = frame && !upright ? u : v;
    const across = frame && !upright ? v : u;
    const plank = frame ? 9 : Math.floor(u * 5);
    const gap = frame ? 1 : smooth(0, 0.05, Math.min(u * 5 - plank, 1 - (u * 5 - plank)));
    const grain = tileNoise(across * 60, along * 5, 60, 41 + plank) * 0.6 + tileNoise(across * 120, along * 9, 120, 43) * 0.4;
    let s = 0.72 + hash(plank, 3, 44) * 0.16 + (grain - 0.5) * 0.3 + (frame ? 0.1 : 0);
    s *= 0.45 + gap * 0.55;
    if (!frame) s *= 0.62 + 0.38 * smooth(0.11, 0.17, edge);
    const nx = Math.min(u, 1 - u) - 0.055;
    const ny = Math.min(v, 1 - v) - 0.055;
    if (Math.hypot(nx, ny) < 0.014) s = 0.3;
    return [s, s * 0.95, s * 0.88];
  },
  bag(u, v) {
    const row = Math.floor(v * 4);
    const y = v * 4 - row;
    const bx = u * 2 + (row % 2) * 0.5;
    const x = bx - Math.floor(bx);
    // Sacco gonfio: chiaro al centro, scuro nelle giunture arrotondate.
    const bulge = 1 - Math.abs(2 * x - 1) ** 5 - Math.abs(2 * y - 1) ** 3;
    const round = Math.sqrt(Math.max(0, bulge));
    const weave = tileNoise(u * 128, v * 64, 128, 51, 64) - 0.5;
    const s = (0.3 + 0.7 * round) * (0.86 + hash(Math.floor(bx) % 2, row % 4, 52) * 0.14 + weave * 0.14) * (0.84 + 0.16 * y);
    return [s, s * 0.98, s * 0.93];
  },
  // Intonaco in buono stato.
  stucco(u, v) {
    const s = 0.86 + layered(u, v, 4, 81) * 0.16 + (tileNoise(u * 96, v * 96, 96, 84) - 0.5) * 0.08;
    return [s, s * 0.995, s * 0.985];
  },
  // Assi di legno, lunghe in orizzontale.
  planks(u, v) {
    const row = Math.floor(v * 8);
    const y = v * 8 - row;
    const bx = u * 2 + (row % 2) * 0.5 + (row % 3) * 0.2;
    const x = bx - Math.floor(bx);
    const grain = tileNoise(u * 6, v * 90, 6, 85, 90) * 0.6 + tileNoise(u * 14, v * 180, 14, 86, 180) * 0.4;
    const gap = smooth(0, 0.07, Math.min(y, 1 - y)) * smooth(0, 0.008, Math.min(x, 1 - x));
    const s = (0.8 + (hash(Math.floor(bx) % 2, row, 87) - 0.5) * 0.18 * gap + (grain - 0.5) * 0.26 * gap) * (0.55 + 0.45 * gap);
    return [s, s * 0.96, s * 0.9];
  },
  brick(u, v) {
    const row = Math.floor(v * 16);
    const bx = u * 6 + (row % 2) * 0.5;
    const my = Math.min(v * 16 - row, 1 - (v * 16 - row));
    const mx = Math.min(bx - Math.floor(bx), 1 - (bx - Math.floor(bx)));
    const mortar = Math.max(1 - smooth(0.05, 0.14, my), 1 - smooth(0.015, 0.045, mx));
    const s = 0.74 + hash(Math.floor(bx) % 6, row, 71) * 0.2 + (tileNoise(u * 96, v * 96, 96, 72) - 0.5) * 0.12;
    return [s, s * 0.97, s * 0.94].map((c) => c * (1 - mortar) + 0.62 * mortar);
  },
  // Coppi: file di tegole tonde.
  roof(u, v) {
    const row = Math.floor(v * 5);
    const col = Math.floor(u * 8);
    const x = u * 8 - col;
    const y = v * 5 - row;
    const round = Math.sqrt(Math.max(0, 1 - (2 * x - 1) ** 2));
    const edge = smooth(0, 0.14, Math.min(y, 1 - y));
    const s = (0.4 + 0.6 * round) * (0.7 + 0.3 * edge) * (0.92 + (hash(col, row, 73) - 0.5) * 0.3 * edge * round) + (tileNoise(u * 64, v * 64, 64, 74) - 0.5) * 0.08;
    return [s, s * 0.96, s * 0.92];
  },
  leaf(u, v) {
    const big = tileNoise(u * 14, v * 14, 14, 75);
    const small = tileNoise(u * 40, v * 40, 40, 76);
    const s = 0.35 + 0.4 * smooth(0.25, 0.75, small) + 0.3 * big;
    return [s * 0.96, s, s * 0.9];
  },
  asphalt(u, v) {
    const s = 0.82 + (layered(u, v, 4, 77) - 0.5) * 0.18 + (tileNoise(u * 128, v * 128, 128, 80) - 0.5) * 0.22;
    return [s, s, s];
  },
  metal(u, v) {
    const rust = smooth(0.5, 0.66, layered(u, v, 5, 61));
    const scratch = smooth(0.8, 0.9, tileNoise(u * 6, v * 90, 6, 64, 90));
    const s = 0.86 + (tileNoise(u * 64, v * 64, 64, 65) - 0.5) * 0.1 + scratch * 0.12;
    const r = 0.82 + (tileNoise(u * 40, v * 40, 40, 66) - 0.5) * 0.3;
    return [s * (1 - rust) + r * rust, s * (1 - rust) + r * 0.62 * rust, s * (1 - rust) + r * 0.42 * rust];
  },
};

export const SURFACE_STYLES = Object.keys(PAINTERS);

export function paintSurface(kind, u, v) {
  return PAINTERS[kind](u, v);
}

// I disegni si riusano da una partita all'altra: si calcolano una volta sola.
const canvases = new Map();

function surfaceCanvas(kind, size) {
  const key = `${kind}-${size}`;
  if (canvases.has(key)) return canvases.get(key);
  const canvas = document.createElement("canvas");
  const wide = kind === "plaster" ? size * 3 : size;
  canvas.width = wide;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(wide, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < wide; x++) {
      const rgb = PAINTERS[kind]((x + 0.5) / wide, 1 - (y + 0.5) / size);
      const i = (y * wide + x) * 4;
      image.data[i] = rgb[0] * 255;
      image.data[i + 1] = rgb[1] * 255;
      image.data[i + 2] = rgb[2] * 255;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  canvases.set(key, canvas);
  return canvas;
}

function surfaceTexture(kind, mobile) {
  // Uno stile senza disegno resta a tinta unita.
  if (typeof document === "undefined" || !GFX.mapTextures || !PAINTERS[kind]) return null;
  const texture = new THREE.CanvasTexture(surfaceCanvas(kind, mobile ? GFX.texturePhone : GFX.texturePc));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // Filtro più leggero su telefono.
  if (mobile) texture.minFilter = THREE.LinearMipmapNearestFilter;
  texture.anisotropy = mobile ? GFX.anisotropyPhone : GFX.anisotropyPc;
  return texture;
}

// Lampo di sparo del giocatore sulla mappa: posizione e intensità, uguali per tutti i materiali.
export function createGlow() {
  return { at: { value: new THREE.Vector3() }, color: { value: new THREE.Color(0) } };
}

// La luce è già nei vertici (o nella mappa di luce del terreno): basta il materiale più leggero.
function mapMaterial(options, glow) {
  const mat = new THREE.MeshBasicMaterial(options);
  if (!glow) return mat;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.glowAt = glow.at;
    shader.uniforms.glowColor = glow.color;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPlace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPlace;\nuniform vec3 glowAt;\nuniform vec3 glowColor;")
      .replace(
        "#include <opaque_fragment>",
        `float glowFall = max(0.0, 1.0 - distance(vPlace, glowAt) / ${GFX.glowRange.toFixed(1)});
        outgoingLight += diffuseColor.rgb * glowColor * glowFall * glowFall;
        #include <opaque_fragment>`
      );
  };
  return mat;
}

export function surfaceMaterial(kind, mobile, glow) {
  return mapMaterial({ vertexColors: true, map: surfaceTexture(kind, mobile) }, glow);
}

// Terreno: sabbia più una mappa di luce con le ombre, disegnata una volta.
export function createGround(size, hex, boxes, mobile, glow) {
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  geo.setAttribute("uv1", uv.clone());
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * size) / GFX.sandTile, (uv.getY(i) * size) / GFX.sandTile);
  const mat = mapMaterial({ color: hex, map: surfaceTexture("sand", mobile) }, glow);
  if (typeof document !== "undefined") {
    const res = mobile ? GFX.groundLightPhone : GFX.groundLightPc;
    mat.lightMap = new THREE.CanvasTexture(groundLightCanvas(size, boxes, res));
    mat.lightMap.channel = 1;
    mat.lightMapIntensity = Math.PI * GROUND_LIGHT_MAX;
  }
  return new THREE.Mesh(geo, mat);
}

// Terreno di una mappa con lampade: la luce si calcola su una griglia e il colore della zona
// (strada, prato, pietra) finisce nello stesso disegno. tint(x, z) dà [r, g, b].
export function createPaintedGround(size, { kind, light, tint, boxes, max, mobile, glow }) {
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  geo.setAttribute("uv1", uv.clone());
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * size) / GFX.sandTile, (uv.getY(i) * size) / GFX.sandTile);
  const mat = mapMaterial({ map: surfaceTexture(kind, mobile) }, glow);
  if (typeof document !== "undefined") {
    const small = mobile ? 200 : 360;
    // Metà del disegno del deserto: qui ogni punto si calcola, e il caricamento deve restare breve.
    const res = (mobile ? GFX.groundLightPhone : GFX.groundLightPc) / 2;
    const half = size / 2;
    const up = [0, 1, 0];
    // Luce su una griglia larga (è sfumata), colori sul disegno grande (hanno bordi netti).
    const rgb = new Float32Array(small * small * 3);
    for (let j = 0; j < small; j++) {
      for (let i = 0; i < small; i++) rgb.set(light(((i + 0.5) / small) * size - half, 0.04, ((j + 0.5) / small) * size - half, up), (j * small + i) * 3);
    }
    const canvas = document.createElement("canvas");
    canvas.width = res;
    canvas.height = res;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(res, res);
    const code = new Uint8ClampedArray(4097).map((_, i) => 255 * (i / 4096) ** (1 / 2.2));
    for (let y = 0; y < res; y++) {
      const gy = Math.max(0, Math.min(small - 1.001, ((y + 0.5) / res) * small - 0.5));
      const j = Math.floor(gy);
      const fy = gy - j;
      for (let x = 0; x < res; x++) {
        const gx = Math.max(0, Math.min(small - 1.001, ((x + 0.5) / res) * small - 0.5));
        const i = Math.floor(gx);
        const fx = gx - i;
        const color = tint(((x + 0.5) / res) * size - half, ((y + 0.5) / res) * size - half);
        const a = (j * small + i) * 3;
        const b = a + small * 3;
        const at = (y * res + x) * 4;
        for (let k = 0; k < 3; k++) {
          const v = (rgb[a + k] * (1 - fx) + rgb[a + 3 + k] * fx) * (1 - fy) + (rgb[b + k] * (1 - fx) + rgb[b + 3 + k] * fx) * fy;
          image.data[at + k] = code[Math.min(4096, Math.round(((v * color[k]) / max) * 4096))];
        }
        image.data[at + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    contactShade(ctx, boxes, half, res / size);
    mat.lightMap = new THREE.CanvasTexture(canvas);
    mat.lightMap.colorSpace = THREE.SRGBColorSpace;
    mat.lightMap.channel = 1;
    mat.lightMapIntensity = Math.PI * max;
  }
  return new THREE.Mesh(geo, mat);
}

// Il disegno va da 0 a 255: 255 vale questa luce.
const GROUND_LIGHT_MAX = 2;

function groundLightCanvas(size, boxes, res) {
  const half = size / 2;
  const px = res / size;
  const canvas = document.createElement("canvas");
  canvas.width = res;
  canvas.height = res;
  const ctx = canvas.getContext("2d");
  const tone = (rgb) => `rgb(${rgb.map((c) => Math.round((Math.min(c, GROUND_LIGHT_MAX) / GROUND_LIGHT_MAX) * 255)).join(",")})`;
  const up = [0, 1, 0];
  const roof = { minx: -1, maxx: 1, miny: 3, maxy: 4, minz: -1, maxz: 1 };
  ctx.fillStyle = tone(createMapLight([{ ...roof, minx: 500, maxx: 501 }])(0, 0, 0, up));
  ctx.fillRect(0, 0, res, res);
  if (GFX.mapShadows) {
    const sun = sunVector();
    const wide = { ...roof, minx: -99, maxx: 99, minz: -99, maxz: 99 };
    const shade = createMapLight([wide])(0, 0, 0, up).map((c) => c / GFX.indoorAmbient);
    ctx.fillStyle = tone(shade);
    for (const b of boxes) {
      ctx.beginPath();
      for (const [x, z] of shadowOutline(b, sun)) ctx.lineTo((x + half) * px, (z + half) * px);
      ctx.fill();
    }
  }
  contactShade(ctx, boxes, half, px);
  return canvas;
}

// Contatto morbido ai piedi di muri e casse.
function contactShade(ctx, boxes, half, px) {
  const steps = 8;
  ctx.fillStyle = `rgba(0,0,0,${GFX.contactShade / steps})`;
  for (const b of boxes) {
    if (b.miny > 0.01) continue;
    for (let s = 1; s <= steps; s++) {
      const grow = (GFX.contactWidth * s) / steps;
      ctx.fillRect((b.minx - grow + half) * px, (b.minz - grow + half) * px, (b.maxx - b.minx + grow * 2) * px, (b.maxz - b.minz + grow * 2) * px);
    }
  }
}

// --- Luci e cielo ---

export function createSky(scene, look = GFX) {
  scene.background = new THREE.Color(look.hazeColor);
  scene.fog = new THREE.Fog(look.hazeColor, look.fogNear, look.fogFar);
  const sun = sunVector(look);
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(90, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        haze: { value: new THREE.Color(look.hazeColor) },
        zenith: { value: new THREE.Color(look.zenithColor) },
        glow: { value: new THREE.Color(look.sunColor) },
        sun: { value: sun },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 haze;
        uniform vec3 zenith;
        uniform vec3 glow;
        uniform vec3 sun;
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          float up = clamp(dir.y, 0.0, 1.0);
          vec3 color = mix(haze, zenith, pow(up, 0.55));
          float near = max(dot(dir, sun), 0.0);
          color += glow * (0.22 * pow(near, 12.0) + smoothstep(0.9988, 0.9994, near));
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  );
  mesh.frustumCulled = false;
  // Dopo gli oggetti opachi: si colorano solo i pixel di cielo che restano visibili.
  mesh.renderOrder = 1;
  scene.add(mesh);
  return mesh;
}

// Queste luci servono solo a soldati, arma e oggetti mobili: la mappa ha già la sua.
export function createLights(scene, look = GFX) {
  // Di notte i soldati hanno una luce loro, più forte di quella della mappa: devono restare riconoscibili.
  const { skyLight, groundLight, ambientIntensity, sunColor, sunIntensity } = { ...look, ...look.soldiers };
  scene.add(new THREE.HemisphereLight(skyLight, groundLight, ambientIntensity));
  const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
  sun.position.copy(sunVector(look)).multiplyScalar(50);
  scene.add(sun);
}

// Libera la memoria grafica a fine partita.
export function disposeScene(scene) {
  scene.traverse((node) => {
    node.geometry?.dispose();
    node.userData.dispose?.();
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const mat of materials) {
      mat.map?.dispose();
      mat.lightMap?.dispose();
      mat.dispose();
    }
    if (node.isInstancedMesh || node.isLight) node.dispose?.();
  });
}
