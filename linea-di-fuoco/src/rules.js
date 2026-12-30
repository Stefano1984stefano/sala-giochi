export const SCORE_PER_KILL = 100;
export const SCORE_LIMIT = 7500;
export const MATCH_SECONDS = 600;
export const RESPAWN_SECONDS = 4;
export const REGEN_DELAY = 5;
export const REGEN_RATE = 28;
export const UAV_SECONDS = 30;
export const BASE_HEALTH = 100;
export const JUGGERNAUT_HEALTH = 130;

export function falloffDamage(base, distance, rangeStart, rangeEnd, minDamage) {
  if (distance <= rangeStart) return base;
  if (distance >= rangeEnd) return minDamage;
  const t = (distance - rangeStart) / (rangeEnd - rangeStart);
  return base + (minDamage - base) * t;
}

export function headshotDamage(damage, multiplier, isHead) {
  return isHead ? damage * multiplier : damage;
}

export function outgoingDamage(damage, perks) {
  let value = damage;
  if (perks?.tier2 === "stopping") value *= 1.4;
  return value;
}

export function incomingDamage(damage, perks) {
  return damage;
}

export function maxHealth(perks) {
  return perks?.tier2 === "juggernaut" ? JUGGERNAUT_HEALTH : BASE_HEALTH;
}

export function penetrationPower(weaponPen, perks) {
  return weaponPen + (perks?.tier3 === "deep" ? 1 : 0);
}

export function regenHealth(health, max, dt, timeSinceDamage) {
  if (health <= 0 || health >= max) return Math.min(health, max);
  if (timeSinceDamage < REGEN_DELAY) return health;
  return Math.min(max, health + REGEN_RATE * dt);
}

export function streakUnlock(kills) {
  if (kills === 7) return "heli";
  if (kills === 5) return "airstrike";
  if (kills === 3) return "uav";
  return null;
}

export function matchResult(scoreBlue, scoreRed, timeLeft) {
  if (scoreBlue >= SCORE_LIMIT || scoreRed >= SCORE_LIMIT || timeLeft <= 0) {
    if (scoreBlue > scoreRed) return "blue";
    if (scoreRed > scoreBlue) return "red";
    return "draw";
  }
  return null;
}

export function xpForMatch({ kills, deaths, headshots, win, score }) {
  const killXp = kills * 100;
  const headXp = headshots * 25;
  const scoreXp = Math.floor(score / 10);
  const resultXp = win ? 500 : 200;
  const deathPenalty = Math.min(deaths * 5, 100);
  return Math.max(50, killXp + headXp + scoreXp + resultXp - deathPenalty);
}

export function levelFromXp(xp) {
  let level = 1;
  let need = 400;
  let remaining = xp;
  while (remaining >= need && level < 55) {
    remaining -= need;
    level += 1;
    need = 400 + (level - 1) * 80;
  }
  return { level, into: remaining, need };
}

export function reserveAmmo(weapon, perks) {
  const base = weapon.reserve;
  if (perks?.tier1 === "ammo") return Math.round(base * 1.75);
  return base;
}

export function fragCount(perks) {
  return perks?.tier1 === "frag3" ? 3 : 1;
}

export function sprintDuration(perks) {
  return perks?.tier3 === "conditioning" ? 7.5 : 4.2;
}

export function reloadTime(base, perks) {
  return perks?.tier2 === "sleight" ? base * 0.55 : base;
}

export const SPRINT_RECOVER = 0.55;
export const SPRINT_RESUME = 1;
export const RECOIL_RETURN = 0.6;
export const RECOIL_DELAY_CAP = 0.15;
export const RECOIL_DELAY_EXTRA = 0.04;
export const RECOIL_RECOVER = 10;

export function recoilDelay(rpm) {
  return Math.min(60 / rpm, RECOIL_DELAY_CAP) + RECOIL_DELAY_EXTRA;
}

export function addRecoilReturn(recoilReturn, rise) {
  return recoilReturn + Math.max(0, rise) * RECOIL_RETURN;
}

export function compensateRecoil(recoilReturn, pitchDelta) {
  if (pitchDelta >= 0 || recoilReturn <= 0) return recoilReturn;
  return Math.max(0, recoilReturn + pitchDelta);
}

export function recoverRecoil(pitch, recoilReturn, dt, sinceShot, rpm) {
  if (recoilReturn <= 0 || sinceShot < recoilDelay(rpm)) return { pitch, recoilReturn: Math.max(0, recoilReturn) };
  const next = recoilReturn * Math.exp(-RECOIL_RECOVER * dt);
  if (next < 1e-5) return { pitch: pitch - recoilReturn, recoilReturn: 0 };
  return { pitch: pitch - (recoilReturn - next), recoilReturn: next };
}

export function stepSprint(state, want, dt, maxDuration) {
  let sprintLeft = state.sprintLeft;
  let exhausted = !!state.exhausted;
  let locked = !!state.locked;
  if (!want) {
    locked = false;
    sprintLeft = Math.min(maxDuration, sprintLeft + dt * SPRINT_RECOVER);
    if (exhausted && sprintLeft >= SPRINT_RESUME) exhausted = false;
    return { sprinting: false, sprintLeft, exhausted, locked };
  }
  if (locked || exhausted) {
    sprintLeft = Math.min(maxDuration, sprintLeft + dt * SPRINT_RECOVER);
    return { sprinting: false, sprintLeft, exhausted: true, locked: true };
  }
  if (sprintLeft <= 0) {
    return { sprinting: false, sprintLeft: 0, exhausted: true, locked: true };
  }
  sprintLeft = Math.max(0, sprintLeft - dt);
  if (sprintLeft <= 0) return { sprinting: false, sprintLeft: 0, exhausted: true, locked: true };
  return { sprinting: true, sprintLeft, exhausted: false, locked: false };
}

export function spawnScoreAway(spawns, enemies, minDist = 14) {
  let best = spawns[0];
  let bestScore = -Infinity;
  for (const spawn of spawns) {
    let nearest = Infinity;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dx = spawn.x - enemy.x;
      const dz = spawn.z - enemy.z;
      nearest = Math.min(nearest, Math.hypot(dx, dz));
    }
    const score = nearest + (nearest >= minDist ? 20 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = spawn;
    }
  }
  return best;
}

// --- Passo 2: scivolata, atterraggio, appoggio ---

export function slideState() {
  return { slideLeft: 0, latched: false, crouch: false, started: false };
}

// pressed: Abbassa appena premuto. held: Abbassa tenuto. sprintPressed: nuova richiesta di corsa.
// Dopo la scivolata si resta abbassati (latched) finché non si ripreme Abbassa, si salta o si ricorre.
export function stepSlide(state, input, dt, { enabled, duration }) {
  if (input.downed) return slideState();
  let { slideLeft, latched } = state;
  let started = false;
  if (slideLeft <= 0) {
    if (enabled && input.pressed && input.sprinting && input.grounded) {
      slideLeft = duration;
      latched = false;
      started = true;
    } else if (input.pressed || input.sprintPressed) {
      latched = false;
    }
  }
  if (input.jump) {
    slideLeft = 0;
    latched = false;
    started = false;
  } else if (slideLeft > 0 && !started) {
    slideLeft = Math.max(0, slideLeft - dt);
    if (slideLeft < 1e-9) {
      slideLeft = 0;
      latched = true;
    }
  }
  return { slideLeft, latched, started, crouch: slideLeft > 0 || latched || !!input.held };
}

export function slideSpeed(slideLeft, duration, from, to) {
  const t = duration > 0 ? Math.max(0, Math.min(1, slideLeft / duration)) : 0;
  return to + (from - to) * t;
}

// 0 sotto minSpeed, 1 da maxSpeed in su, proporzionale in mezzo.
export function landingStrength(fallSpeed, minSpeed, maxSpeed) {
  if (fallSpeed <= minSpeed) return 0;
  return Math.min(1, (fallSpeed - minSpeed) / (maxSpeed - minSpeed));
}

// Curva dell'abbassamento: progress va da 0 a 1, parte e finisce a zero.
export function landingDip(progress) {
  if (progress <= 0 || progress >= 1) return 0;
  return Math.sin(Math.PI * progress);
}

// Posa dell'arma in ricarica: 0 ferma, 1 tutta abbassata.
export function reloadPose(progress, easeIn, easeOut) {
  if (progress <= 0 || progress >= 1) return 0;
  const t = Math.min(1, progress / easeIn, (1 - progress) / easeOut);
  return t * t * (3 - 2 * t);
}

const TOUCH_MARGIN = 1e-4;

function overFootprint(x, z, radius, c) {
  const dx = x - Math.max(c.minx, Math.min(x, c.maxx));
  const dz = z - Math.max(c.minz, Math.min(z, c.maxz));
  const limit = radius - TOUCH_MARGIN;
  return dx * dx + dz * dz < limit * limit;
}

// Vero se sopra la quota y c'è spazio per un corpo alto height.
function headroom(x, z, radius, y, height, colliders) {
  for (const c of colliders) {
    if (c.miny < y - 1e-6 || c.miny >= y + height) continue;
    if (overFootprint(x, z, radius, c)) return false;
  }
  return true;
}

// Appoggio più alto sotto i piedi, o raggiungibile salendo di al massimo reach. Terreno = 0.
export function supportHeight(x, z, feetY, reach, radius, height, colliders) {
  let best = 0;
  for (const c of colliders) {
    const top = c.maxy;
    if (top <= best || top > feetY + reach + 1e-6) continue;
    if (!overFootprint(x, z, radius, c)) continue;
    // Da dove si sta già non serve altro spazio; per salire sì.
    if (top > feetY + 1e-6 && !headroom(x, z, radius, top, height, colliders)) continue;
    best = top;
  }
  return best;
}

// Gravità e atterraggio. support va calcolato con la quota di partenza.
export function stepFall(body, dt, gravity, support) {
  let vy = body.vy - gravity * dt;
  let y = body.y + vy * dt;
  let grounded = false;
  let landSpeed = 0;
  if (y <= support) {
    if (!body.grounded) landSpeed = Math.max(0, -vy);
    y = support;
    vy = 0;
    grounded = true;
  }
  return { y, vy, grounded, landSpeed };
}
