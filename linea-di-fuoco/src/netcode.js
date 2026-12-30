import { DEFAULT_CLASSES, NET, PERKS, PRIMARIES, SECONDARIES, TACTICALS, WEAPONS } from "./config.js";

// Regole della partita in rete senza grafica né collegamento: si provano da sole nei test.

// Senza lettere e numeri che si confondono (0/O, 1/I/L).
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const WEAPON_IDS = Object.keys(WEAPONS);

export function makeCode(random = Math.random) {
  let code = "";
  for (let i = 0; i < NET.codeLength; i++) code += CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)];
  return code;
}

export function cleanCode(text) {
  const code = String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === NET.codeLength ? code : null;
}

// I nomi arrivano da altri computer e finiscono sul tabellone: solo lettere, numeri e spazi.
export function cleanName(text, fallback = "Giocatore") {
  const name = String(text ?? "").replace(/[^\p{L}\p{N} _-]/gu, "").replace(/\s+/g, " ").trim();
  return [...name].slice(0, NET.nameLength).join("").trim() || fallback;
}

// Una classe ricevuta da fuori vale solo se fatta di armi e vantaggi che esistono.
export function cleanLoadout(raw) {
  const base = DEFAULT_CLASSES[0];
  const from = raw && typeof raw === "object" ? raw : {};
  const pick = (key, allowed) => (allowed.includes(from[key]) ? from[key] : base[key]);
  const ids = (list) => list.map((item) => item.id);
  return {
    primary: pick("primary", PRIMARIES),
    secondary: pick("secondary", SECONDARIES),
    tactical: pick("tactical", ids(TACTICALS)),
    tier1: pick("tier1", ids(PERKS.tier1)),
    tier2: pick("tier2", ids(PERKS.tier2)),
    tier3: pick("tier3", ids(PERKS.tier3)),
  };
}

// "insieme": tutti blu contro i bot. "divisi": uno per parte, partendo dal primo ospite nei rossi.
export function teamForGuest(mode, blueHumans, redHumans) {
  if (mode !== "divisi") return "blue";
  return redHumans < blueHumans ? "red" : "blue";
}

const round = (v, k) => Math.round(v * k) / k;
const finite = (...values) => values.every(Number.isFinite);

// --- Stato dei soldati, host → ospiti ---

export function packFighter(f) {
  const flags = (f.alive ? 1 : 0) | (f.crouch ? 2 : 0) | (f.downed ? 4 : 0) | (f.grounded ? 8 : 0);
  return [
    f.id, round(f.x, 100), round(f.y, 100), round(f.z, 100), round(f.yaw, 1000), round(f.pitch, 1000), flags,
    WEAPON_IDS.indexOf(f.weapons[f.slot].def.id), f.kills, f.deaths, f.score,
  ];
}

export function unpackFighter(a) {
  return {
    id: a[0], x: a[1], y: a[2], z: a[3], yaw: a[4], pitch: a[5],
    alive: !!(a[6] & 1), crouch: !!(a[6] & 2), downed: !!(a[6] & 4), grounded: !!(a[6] & 8),
    weapon: WEAPON_IDS[a[7]], kills: a[8], deaths: a[9], score: a[10],
  };
}

export function lerpAngle(a, b, k) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
}

function mix(a, b, k) {
  // Rientro in gioco: niente scivolata da un capo all'altro della mappa.
  if (!a || a.alive !== b.alive || Math.hypot(b.x - a.x, b.z - a.z) > 4) return k < 1 && a ? a : b;
  return {
    ...b,
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    z: a.z + (b.z - a.z) * k,
    yaw: lerpAngle(a.yaw, b.yaw, k),
    pitch: a.pitch + (b.pitch - a.pitch) * k,
  };
}

// L'ospite mostra gli altri con un piccolo ritardo costante, così la rete irregolare non si vede.
export function createTimeline(delay = NET.playDelay) {
  const frames = [];
  let clock = null;

  return {
    push(t, fighters) {
      if (!Number.isFinite(t) || (frames.length && t <= frames[frames.length - 1].t)) return;
      frames.push({ t, map: new Map(fighters.map((f) => [f.id, f])) });
      if (frames.length > 60) frames.shift();
      const goal = t - delay;
      if (clock === null || Math.abs(goal - clock) > 0.5) clock = goal;
      else clock += (goal - clock) * 0.15;
    },
    advance(dt) {
      if (clock !== null) clock += dt;
    },
    time: () => clock,
    // Quanto è vecchio l'ultimo stato ricevuto rispetto all'orologio mostrato.
    behind: () => (clock === null ? 0 : clock - frames[frames.length - 1].t),
    sample(id) {
      if (!frames.length) return null;
      let i = frames.length - 1;
      while (i > 0 && frames[i].t > clock) i -= 1;
      const a = frames[i];
      const b = frames[i + 1];
      const last = a.map.get(id);
      if (!b || clock <= a.t) return last || null;
      const next = b.map.get(id);
      return next ? mix(last, next, (clock - a.t) / (b.t - a.t)) : last || null;
    },
  };
}

// L'host ricorda dov'erano tutti, per verificare un colpo su ciò che l'ospite vedeva.
export function createHistory(seconds = NET.maxRewind + 0.2) {
  const frames = [];
  const pose = (f) => ({ id: f.id, x: f.x, y: f.y, z: f.z, yaw: 0, pitch: 0, crouch: f.crouch, downed: f.downed, alive: f.alive });
  return {
    record(t, fighters) {
      frames.push({ t, map: new Map(fighters.map((f) => [f.id, pose(f)])) });
      while (frames.length && frames[0].t < t - seconds) frames.shift();
    },
    // Restituisce la funzione posa(f) all'istante t, limitata a maxRewind.
    at(t, now) {
      const when = Number.isFinite(t) ? Math.min(now, Math.max(now - NET.maxRewind, t)) : now;
      return (f) => {
        let i = frames.length - 1;
        while (i > 0 && frames[i].t > when) i -= 1;
        const a = frames[i]?.map.get(f.id);
        const b = frames[i + 1]?.map.get(f.id);
        // Se allora era morto (rientro appena avvenuto) vale la posizione di adesso.
        if (!a || !a.alive) return f;
        if (!b || !b.alive) return a;
        return mix(a, b, Math.max(0, Math.min(1, (when - frames[i].t) / (frames[i + 1].t - frames[i].t || 1))));
      };
    },
  };
}

// Stesso seme, stessa dispersione: l'ospite disegna la scia che l'host sta verificando.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Comandi dell'ospite → host ---

export function packInput(f, renderTime, commands) {
  const flags = (f.crouch ? 1 : 0) | (f.ads ? 2 : 0) | (f.sprinting ? 4 : 0) | (f.grounded ? 8 : 0);
  return {
    k: "i", l: f.life, t: round(renderTime || 0, 1000),
    p: [round(f.x, 1000), round(f.y, 1000), round(f.z, 1000), round(f.yaw, 10000), round(f.pitch, 10000)],
    f: flags, s: f.slot, c: commands,
  };
}

export function unpackInput(m, slots) {
  if (!m || !Array.isArray(m.p) || !finite(...m.p.slice(0, 5)) || m.p.length < 5) return null;
  const [x, y, z, yaw, pitch] = m.p;
  return {
    life: m.l, time: m.t, x, y: Math.max(0, Math.min(12, y)), z, yaw, pitch: Math.max(-1.6, Math.min(1.6, pitch)),
    crouch: !!(m.f & 1), ads: !!(m.f & 2), sprinting: !!(m.f & 4), grounded: !!(m.f & 8),
    slot: Number.isInteger(m.s) && m.s >= 0 && m.s < slots ? m.s : 0,
    commands: Array.isArray(m.c) ? m.c.slice(0, 12).filter(Array.isArray) : [],
  };
}

// Limiti che l'host applica a un ospite: velocità del soldato e cadenza dell'arma.
export function createLimits(maxSpeed) {
  let metres = NET.moveSlack;
  let shots = 2;
  return {
    step(dt, rpm) {
      metres = Math.min(NET.moveSlack, metres + maxSpeed * NET.speedSlack * dt);
      // La rete può consegnare insieme gli spari di mezzo secondo.
      shots = Math.min(1 + (rpm / 60) * 0.5, shots + (rpm / 60) * dt);
    },
    move(distance) {
      if (distance > metres) return false;
      metres -= distance;
      return true;
    },
    shoot() {
      if (shots < 0.9) return false;
      shots -= 1;
      return true;
    },
  };
}
