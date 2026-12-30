// Regole di «Difendi la base» per Linea di Fuoco. Nessuna dipendenza e niente grafica:
// il gioco fa nascere, muovere e sparare i bot; questo modulo decide quando, quanti e quali.
// Gira SOLO sull'host; gli altri ricevono snapshot().

export const BASE_HP = 1000, REPAIR = 150, WAVES = 10, BREAK = 8, RESPAWN = 5, GATES = 3;

// hp e speed sono moltiplicatori rispetto a un bot normale; damage = danni alla base al secondo.
export const KINDS = {
  fante: { label: 'Fante', hp: 1, speed: 1, damage: 4 },
  assaltatore: { label: 'Assaltatore', hp: 0.7, speed: 1.35, damage: 3 },
  corazziere: { label: 'Corazziere', hp: 2.5, speed: 0.7, damage: 9 },
  comandante: { label: 'Comandante', hp: 8, speed: 0.65, damage: 18 },
};

export function waveList(wave, players, random = Math.random) {
  const count = Math.round((5 + wave * 1.5) * (0.5 + 0.5 * players));
  const list = Array.from({ length: count }, () => {
    const r = random();
    if (wave >= 4 && r < Math.min(0.25, wave * 0.025)) return 'corazziere';
    if (wave >= 2 && r < 0.5) return 'assaltatore';
    return 'fante';
  });
  if (wave === 5 || wave === WAVES) list.push('comandante');
  return list;
}

export function createDefense({ players = 1, random = Math.random } = {}) {
  let n = Math.max(1, Math.min(4, players));
  let phase = 'break', timer = 5, wave = 0, hp = BASE_HP, nextId = 1, spawnIn = 0, kills = 0;
  let queue = [];
  const alive = new Map(); // id -> kind
  const respawns = new Map(); // posto -> secondi

  const maxAlive = () => Math.min(12, 4 + n * 2);

  return {
    setPlayers(count) { n = Math.max(1, Math.min(4, count)); },

    /** dt in secondi; atBase = id dei bot nemici che ora toccano la zona della base. */
    update(dt, atBase = []) {
      const events = [];
      if (phase === 'won' || phase === 'lost') return events;
      for (const [seat, left] of respawns) {
        if (left - dt > 0) respawns.set(seat, left - dt);
        else { respawns.delete(seat); events.push({ type: 'respawn', seat }); }
      }
      let damage = 0;
      for (const id of new Set(atBase)) damage += KINDS[alive.get(id)]?.damage ?? 0;
      if (damage) {
        hp = Math.max(0, hp - damage * dt);
        if (hp === 0) { phase = 'lost'; events.push({ type: 'defeat', wave }); return events; }
      }
      if (phase === 'break') {
        timer -= dt;
        if (timer > 0) return events;
        phase = 'wave';
        wave++;
        queue = waveList(wave, n, random);
        spawnIn = 0;
        events.push({ type: 'wave', wave, total: queue.length });
      }
      spawnIn -= dt;
      if (spawnIn <= 0 && queue.length && alive.size < maxAlive()) {
        const kind = queue.shift(), id = `onda-${nextId++}`;
        alive.set(id, kind);
        spawnIn = Math.max(0.6, 2 - wave * 0.12);
        events.push({ type: 'spawn', id, kind, gate: Math.floor(random() * GATES), ...KINDS[kind] });
      }
      if (!queue.length && !alive.size) {
        if (wave >= WAVES) { phase = 'won'; events.push({ type: 'victory' }); }
        else {
          phase = 'break';
          timer = BREAK;
          hp = Math.min(BASE_HP, hp + REPAIR);
          events.push({ type: 'wave-cleared', wave, hp });
        }
      }
      return events;
    },

    enemyDied(id) { if (alive.delete(id)) kills++; },
    playerDied(seat) { if (!respawns.has(seat)) respawns.set(seat, RESPAWN); },
    canSpawn(seat) { return !respawns.has(seat); },

    snapshot() {
      return {
        phase, wave, waves: WAVES, hp: Math.round(hp), maxHp: BASE_HP, kills,
        left: queue.length + alive.size, timer: Math.ceil(Math.max(0, phase === 'break' ? timer : 0)),
        respawns: Object.fromEntries([...respawns].map(([s, t]) => [s, Math.ceil(t)])),
      };
    },
  };
}
