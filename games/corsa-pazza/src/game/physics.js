import {
  COURSES, moverX, sweeperAngle, pusherX, hammerHead,
} from './course.js';
import { POWERS, ITEM_COOLDOWN } from './powers.js';

export const CFG = {
  speed: 7.5, accel: 45, airAccel: 22, gravity: 28, jump: 10,
  radius: 0.55, height: 1.5, stepUp: 0.5, coyote: 0.12, buffer: 0.12,
  fallY: -9, spring: 17, shove: 0.2, stun: 0.45, boost: 1.45, iceGrip: 0.18, slip: 1,
};
export const STEP = 1 / 60;

export function createPlayer(slot = 0, course = 0) {
  const x = (slot - 1.5) * 2.2;
  return {
    course, x, y: 0, z: COURSES[course].checkpoints[0].spawnZ,
    power: null, boost: 0, shield: 0, ice: false, cooldown: {}, vx: 0, vy: 0, vz: 0, yaw: 0,
    grounded: true, coyote: 0, buffer: 0, stun: 0, immune: 0, assist: 0, shove: 0, safe: 2,
    checkpoint: 0, finished: false, falls: 0, slot, events: [],
  };
}

export function respawn(p) {
  const c = COURSES[p.course].checkpoints[p.checkpoint];
  Object.assign(p, {
    x: (p.slot - 1.5) * 1.6, y: c.y + 0.05, z: c.spawnZ,
    vx: 0, vy: 0, vz: 0, stun: 0, immune: 1, grounded: false, ice: false, boost: 0, shove: 0, safe: 1.5,
  });
}

function surfaces(course, t) {
  return course.platforms.concat(course.movers.map((m) => ({ ...m, x: moverX(m, t) })));
}

const over = (s, x, z, pad) =>
  Math.abs(x - s.x) <= s.w / 2 + pad && Math.abs(z - s.z) <= s.d / 2 + pad;

function knock(p, vx, vz, vy = 7) {
  if (p.immune > 0 || p.shield > 0) return;
  p.vx = vx; p.vz = vz; p.vy = vy;
  p.grounded = false; p.coyote = 0;
  p.stun = CFG.stun; p.immune = 0.8;
  p.events.push('hit');
}

function hazards(p, course, t) {
  for (const s of course.sweepers) {
    const a = sweeperAngle(s, t);
    const dx = Math.cos(a), dz = Math.sin(a);
    const px = p.x - s.x, pz = p.z - s.z;
    const u = Math.max(-s.length, Math.min(s.length, px * dx + pz * dz));
    const dist = Math.hypot(px - u * dx, pz - u * dz);
    if (dist < CFG.radius + 0.3 && p.y < 0.75 && p.y > -0.5) {
      // spinta nel verso di rotazione
      const dir = Math.sign(s.speed) * Math.sign(u || 1);
      knock(p, -dz * dir * 9, dx * dir * 9, 7.5);
    }
  }
  for (const h of course.hammers) {
    const head = hammerHead(h, t);
    const dy = head.y - (p.y + CFG.height / 2);
    if (Math.hypot(head.x - p.x, dy, head.z - p.z) < 1.2 + CFG.radius) {
      knock(p, head.dir * 11, -1, 5);
    }
  }
  for (const b of course.pushers) {
    const bx = pusherX(b, t);
    if (p.y < b.h && p.y > -1 &&
        Math.abs(p.x - bx) < b.w / 2 + CFG.radius && Math.abs(p.z - b.z) < b.d / 2 + CFG.radius) {
      const dir = Math.sign(Math.cos(t * b.speed + b.phase)) || 1;
      knock(p, dir * 10, -5, 5);
    }
  }
}

/** Avanza di un passo. input: {x:-1..1, z:-1..1, jump:boolean (appena premuto)} */
export function stepPlayer(p, input, t, dt = STEP) {
  const course = COURSES[p.course];
  p.events.length = 0;
  p.boost = Math.max(0, p.boost - dt);
  p.shield = Math.max(0, p.shield - dt);
  p.stun = Math.max(0, p.stun - dt);
  p.immune = Math.max(0, p.immune - dt);
  p.shove = Math.max(0, p.shove - dt);
  p.safe = Math.max(0, p.safe - dt);

  // Trasporto sulle zattere
  if (p.grounded) {
    for (const m of course.movers) {
      const before = moverX(m, t - dt);
      if (Math.abs(p.y - m.top) < 0.01 && over({ ...m, x: before }, p.x, p.z, 0.25)) {
        p.x += moverX(m, t) - before;
      }
    }
  }

  if (p.stun <= 0) {
    let { x, z } = input;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    const grip = p.ice ? CFG.iceGrip : 1;
    const a = (p.grounded ? CFG.accel * grip : CFG.airAccel) * (p.shove > 0 ? 0.3 : 1) * dt;
    const top = CFG.speed * (p.boost > 0 ? CFG.boost : 1) * (1 + p.assist);
    const ex = x * top - p.vx, ez = z * top - p.vz;
    const e = Math.hypot(ex, ez);
    const k = e > a ? a / e : 1;
    p.vx += ex * k; p.vz += ez * k;
    if (len > 0.15) p.yaw = Math.atan2(x, z);
  }

  p.coyote = p.grounded ? CFG.coyote : Math.max(0, p.coyote - dt);
  p.buffer = input.jump ? CFG.buffer : Math.max(0, p.buffer - dt);
  if (p.buffer > 0 && p.coyote > 0 && p.stun <= 0) {
    p.vy = CFG.jump; p.buffer = 0; p.coyote = 0; p.grounded = false;
    p.events.push('jump');
  }

  p.vy = Math.max(-30, p.vy - CFG.gravity * dt);
  const prevY = p.y;
  p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;

  p.grounded = false;
  let spring = false;
  if (p.vy <= 0) {
    for (const s of surfaces(course, t)) {
      if (over(s, p.x, p.z, 0.25) && prevY >= s.top - CFG.stepUp && p.y <= s.top) {
        p.y = s.top; p.vy = 0; p.grounded = true; p.ice = !!s.ice;
        if (s.bounce) spring = true;
        if (s.turbo) p.boost = Math.max(p.boost, 0.6);
      }
    }
  }
  if (spring) {
    p.vy = CFG.spring; p.grounded = false; p.coyote = 0;
    p.events.push('spring');
  }

  hazards(p, course, t);

  if (!p.power && !p.finished) {
    const i = course.items.findIndex((it, k) => !(p.cooldown[k] > t) &&
      Math.hypot(it.x - p.x, it.z - p.z) < 1.3 && Math.abs(it.y - p.y) < 2);
    if (i >= 0) { p.cooldown[i] = t + ITEM_COOLDOWN; p.events.push('pickup'); }
  }

  const cps = course.checkpoints;
  for (let i = p.checkpoint + 1; i < cps.length; i++) {
    if (p.grounded && p.z >= cps[i].z) { p.checkpoint = i; p.events.push('checkpoint'); }
  }
  if (p.y < CFG.fallY) { p.falls++; respawn(p); p.events.push('fall'); }
  if (!p.finished && p.grounded && p.z >= course.finishZ) { p.finished = true; p.events.push('finish'); }
  return p;
}

/** Usa il potere tenuto. Restituisce il nome, oppure null. La banana va poi posata. */
export function usePower(p) {
  const kind = p.power;
  if (!kind || p.finished) return null;
  p.power = null;
  if (kind === 'turbo' || kind === 'super') p.boost = POWERS[kind].seconds;
  if (kind === 'scudo') p.shield = POWERS[kind].seconds;
  return kind;
}

/** Scivolata sulla banana. false se protetto. */
export function slip(p) {
  if (p.shield > 0 || p.immune > 0 || p.finished) return false;
  p.stun = CFG.slip; p.immune = CFG.slip + 0.5;
  p.vx *= 0.5; p.vz *= 0.5;
  return true;
}

/** Può urtare gli altri? No appena ripartito, al traguardo o mentre è protetto dallo scudo. */
export const solid = (p) => p.safe <= 0 && !p.finished;

/**
 * Urti tra robottini: spinge via `p` dagli altri. Ogni dispositivo sposta solo i propri,
 * quindi basta che ciascuno faccia la sua metà. others: [{x, y, z, vx, vz}] già «solidi».
 */
export function bump(p, others) {
  if (!solid(p)) return false;
  let hit = false;
  for (const o of others) {
    let dx = p.x - o.x, dz = p.z - o.z;
    let d = Math.hypot(dx, dz);
    const min = CFG.radius * 2;
    if (d >= min || Math.abs(p.y - o.y) > 1.3) continue;
    if (d < 0.001) { dx = p.slot % 2 ? 1 : -1; dz = 0; d = 1; }
    const nx = dx / d, nz = dz / d;
    if (p.shield > 0) continue; // con lo scudo sono gli altri a rimbalzare
    p.x += nx * (min - d) * 0.5; p.z += nz * (min - d) * 0.5;
    if (p.shove > 0) continue;
    const closing = -((p.vx - (o.vx ?? 0)) * nx + (p.vz - (o.vz ?? 0)) * nz);
    const push = 4 + Math.max(0, closing) * 0.7;
    p.vx += nx * push; p.vz += nz * push * 0.6;
    p.shove = CFG.shove;
    hit = true;
  }
  if (hit) p.events.push('bump');
  return hit;
}

export const progress = (z, course = 0) => Math.max(0, Math.min(1, z / COURSES[course].finishZ));
