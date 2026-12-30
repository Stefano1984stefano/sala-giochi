// Percorsi dei bot: una griglia dei punti dove un soldato può stare in piedi e la strada più corta tra due punti.
// Si calcola una volta all'inizio della partita dagli stessi ostacoli usati per il movimento.

const FREE = 0;
const LOW = 1; // cassa o muretto: ci si può salire con un salto
const WALL = 2;

const STEPS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

export function createNav({ colliders, bounds, radius, height, stepHeight, climbHeight, cell, margin, climbCost, start }) {
  const cols = Math.floor((bounds.maxx - bounds.minx) / cell) + 1;
  const rows = Math.floor((bounds.maxz - bounds.minz) / cell) + 1;
  const kind = new Uint8Array(cols * rows);
  const X = (i) => bounds.minx + (i % cols) * cell;
  const Z = (i) => bounds.minz + Math.floor(i / cols) * cell;
  const reach = radius + margin;

  // Per ogni ostacolo si toccano solo le caselle che ha vicino.
  function stamp(c, extra, mark) {
    const x0 = Math.max(0, Math.ceil((c.minx - extra - bounds.minx) / cell));
    const x1 = Math.min(cols - 1, Math.floor((c.maxx + extra - bounds.minx) / cell));
    const z0 = Math.max(0, Math.ceil((c.minz - extra - bounds.minz) / cell));
    const z1 = Math.min(rows - 1, Math.floor((c.maxz + extra - bounds.minz) / cell));
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) mark(cz * cols + cx);
  }
  for (const c of colliders) {
    if (c.maxy <= stepHeight || c.miny >= height) continue;
    const type = c.miny < 0.01 && c.maxy <= climbHeight ? LOW : WALL;
    stamp(c, reach, (i) => {
      const dx = X(i) - Math.max(c.minx, Math.min(X(i), c.maxx));
      const dz = Z(i) - Math.max(c.minz, Math.min(Z(i), c.maxz));
      if (dx * dx + dz * dz < reach * reach) kind[i] = Math.max(kind[i], type);
    });
  }
  // Sotto un davanzale non si passa: serve spazio anche sopra la cassa.
  for (const c of colliders) {
    if (c.miny <= 0.01 || c.miny >= climbHeight + height) continue;
    stamp(c, reach, (i) => {
      if (kind[i] === LOW) kind[i] = WALL;
    });
  }
  for (let i = 0; i < kind.length; i++) {
    const x = X(i);
    const z = Z(i);
    if (x < bounds.minx + radius || x > bounds.maxx - radius || z < bounds.minz + radius || z > bounds.maxz - radius) kind[i] = WALL;
  }

  const at = (x, z) => {
    const cx = Math.max(0, Math.min(cols - 1, Math.round((x - bounds.minx) / cell)));
    const cz = Math.max(0, Math.min(rows - 1, Math.round((z - bounds.minz) / cell)));
    return cz * cols + cx;
  };

  function each(i, fn) {
    const cx = i % cols;
    const cz = Math.floor(i / cols);
    for (let k = 0; k < STEPS.length; k++) {
      const dx = STEPS[k][0];
      const dz = STEPS[k][1];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
      // In diagonale non si tagliano gli spigoli.
      if (k > 3 && (kind[cz * cols + nx] > kind[i] || kind[nz * cols + cx] > kind[i])) continue;
      fn(nz * cols + nx, STEPS[k][2]);
    }
  }

  // Punti raggiungibili a piedi dalla partenza: le mete fuori da qui si spostano sul punto buono più vicino.
  const open = new Uint8Array(kind.length);
  const queue = [near(start.x, start.z, (i) => kind[i] === FREE)];
  open[queue[0]] = 1;
  while (queue.length) {
    each(queue.pop(), (n) => {
      if (open[n] || kind[n] !== FREE) return;
      open[n] = 1;
      queue.push(n);
    });
  }

  function near(x, z, good) {
    const from = at(x, z);
    if (good(from)) return from;
    const cx = from % cols;
    const cz = Math.floor(from / cols);
    let best = -1;
    let bestD = Infinity;
    for (let ring = 1; ring < Math.max(cols, rows); ring++) {
      if (best >= 0 && (ring - 1) * cell > Math.sqrt(bestD)) break;
      for (let dz = -ring; dz <= ring; dz++) {
        for (let dx = -ring; dx <= ring; dx += Math.abs(dz) === ring ? 1 : ring * 2) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
          const i = nz * cols + nx;
          if (!good(i)) continue;
          const d = (X(i) - x) ** 2 + (Z(i) - z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
    }
    return best;
  }

  const spot = (x, z) => near(x, z, (i) => open[i] === 1);

  // Si va dritti da un punto all'altro senza toccare nulla?
  function clear(ax, az, bx, bz, limit = FREE) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (cell * 0.5)));
    for (let k = 0; k <= n; k++) if (kind[at(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)] > limit) return false;
    return true;
  }

  const cost = new Float64Array(kind.length);
  const done = new Uint8Array(kind.length);
  const from = new Int32Array(kind.length);
  const heap = createHeap();

  // Lista di punti da raggiungere in ordine; l'ultimo è la meta. climb: accetta di scavalcare casse e muretti.
  function path(ax, az, bx, bz, climb = false) {
    const limit = climb ? LOW : FREE;
    const a = spot(ax, az);
    const b = spot(bx, bz);
    const gx = X(b);
    const gz = Z(b);
    const guess = (i) => {
      const dx = Math.abs(X(i) - gx);
      const dz = Math.abs(Z(i) - gz);
      // Un po' ottimista verso la meta: esplora molte meno caselle, la strada resta quasi la più corta.
      return (Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)) * 1.25;
    };
    cost.fill(Infinity);
    done.fill(0);
    heap.clear();
    cost[a] = 0;
    from[a] = -1;
    heap.push(a, guess(a));
    while (heap.size()) {
      const i = heap.pop();
      if (i === b) break;
      if (done[i]) continue;
      done[i] = 1;
      each(i, (n, length) => {
        if (kind[n] > limit || done[n]) return;
        const c = cost[i] + length * cell * (kind[n] === LOW ? climbCost : 1);
        if (c >= cost[n]) return;
        cost[n] = c;
        from[n] = i;
        heap.push(n, c + guess(n));
      });
    }
    if (cost[b] === Infinity) return [];
    const cells = [];
    for (let i = b; i !== -1; i = from[i]) cells.push(i);
    cells.reverse();
    // Toglie i punti inutili: restano gli angoli.
    const out = [];
    let k = 0;
    if (kind[at(ax, az)] !== FREE) out.push({ x: X(a), z: Z(a) });
    while (k < cells.length - 1) {
      let next = k + 1;
      // Un salto si affronta passo passo; sul terreno libero si taglia dritto.
      while (next < cells.length - 1 && clear(X(cells[k]), Z(cells[k]), X(cells[next + 1]), Z(cells[next + 1]), limit)) next += 1;
      out.push({ x: X(cells[next]), z: Z(cells[next]) });
      k = next;
    }
    if (!out.length) out.push({ x: gx, z: gz });
    return out;
  }

  return {
    path,
    clear,
    spot(x, z) {
      const i = spot(x, z);
      return { x: X(i), z: Z(i) };
    },
    isFree: (x, z) => open[at(x, z)] === 1,
  };
}

function createHeap() {
  const ids = [];
  const keys = [];
  const swap = (a, b) => {
    [ids[a], ids[b]] = [ids[b], ids[a]];
    [keys[a], keys[b]] = [keys[b], keys[a]];
  };
  return {
    size: () => ids.length,
    clear() {
      ids.length = 0;
      keys.length = 0;
    },
    push(id, key) {
      let i = ids.push(id) - 1;
      keys.push(key);
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (keys[up] <= keys[i]) break;
        swap(i, up);
        i = up;
      }
    },
    pop() {
      const top = ids[0];
      const id = ids.pop();
      const key = keys.pop();
      if (ids.length) {
        ids[0] = id;
        keys[0] = key;
        for (let i = 0; ; ) {
          let small = i;
          const l = i * 2 + 1;
          if (l < ids.length && keys[l] < keys[small]) small = l;
          if (l + 1 < ids.length && keys[l + 1] < keys[small]) small = l + 1;
          if (small === i) break;
          swap(i, small);
          i = small;
        }
      }
      return top;
    },
  };
}
