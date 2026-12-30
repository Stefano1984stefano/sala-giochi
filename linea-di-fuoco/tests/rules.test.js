import test from "node:test";
import assert from "node:assert/strict";
import {
  falloffDamage,
  headshotDamage,
  outgoingDamage,
  maxHealth,
  penetrationPower,
  regenHealth,
  streakUnlock,
  matchResult,
  xpForMatch,
  levelFromXp,
  reserveAmmo,
  fragCount,
  sprintDuration,
  reloadTime,
  stepSprint,
  recoilDelay,
  addRecoilReturn,
  compensateRecoil,
  recoverRecoil,
  SCORE_LIMIT,
  SCORE_PER_KILL,
  slideState,
  stepSlide,
  slideSpeed,
  landingStrength,
  landingDip,
  stepFall,
  reloadPose,
  supportHeight,
} from "../src/rules.js";

test("damage falls off with range", () => {
  assert.equal(falloffDamage(30, 10, 24, 52, 18), 30);
  assert.equal(falloffDamage(30, 52, 24, 52, 18), 18);
  const mid = falloffDamage(30, 38, 24, 52, 18);
  assert.ok(mid < 30 && mid > 18);
});

test("headshots and stopping power raise damage", () => {
  assert.equal(headshotDamage(30, 1.5, true), 45);
  assert.equal(outgoingDamage(30, { tier2: "stopping" }), 42);
  assert.equal(outgoingDamage(30, { tier2: "juggernaut" }), 30);
});

test("perks change health, ammo, grenades, sprint and reload", () => {
  assert.equal(maxHealth({ tier2: "juggernaut" }), 130);
  assert.equal(maxHealth({ tier2: "stopping" }), 100);
  assert.equal(reserveAmmo({ reserve: 90 }, { tier1: "ammo" }), 158);
  assert.equal(fragCount({ tier1: "frag3" }), 3);
  assert.equal(fragCount({ tier1: "ammo" }), 1);
  assert.equal(sprintDuration({ tier3: "conditioning" }), 7.5);
  assert.equal(reloadTime(2, { tier2: "sleight" }), 1.1);
  assert.equal(penetrationPower(1, { tier3: "deep" }), 2);
});

test("health regenerates only after the delay", () => {
  assert.equal(regenHealth(40, 100, 1, 2), 40);
  assert.ok(regenHealth(40, 100, 1, 5.2) > 40);
  assert.equal(regenHealth(100, 100, 1, 9), 100);
});

test("kill streaks unlock at 3, 5 and 7", () => {
  assert.equal(streakUnlock(2), null);
  assert.equal(streakUnlock(3), "uav");
  assert.equal(streakUnlock(5), "airstrike");
  assert.equal(streakUnlock(7), "heli");
  assert.equal(streakUnlock(4), null);
});

test("match ends at score limit or time", () => {
  assert.equal(SCORE_PER_KILL, 100);
  assert.equal(SCORE_LIMIT, 7500);
  assert.equal(matchResult(7500, 1200, 100), "blue");
  assert.equal(matchResult(200, 400, 0), "red");
  assert.equal(matchResult(300, 300, 0), "draw");
  assert.equal(matchResult(300, 200, 12), null);
});

test("sprint does not flicker when breath hits zero", () => {
  let state = { sprintLeft: 0.02, exhausted: false, locked: false, sprinting: true };
  const seen = [];
  for (let i = 0; i < 8; i++) {
    state = stepSprint(state, true, 0.016, 4.2);
    seen.push(state.sprinting);
  }
  assert.equal(seen[0], true);
  assert.ok(seen.slice(1).every((value) => value === false));
  state = stepSprint(state, false, 0.2, 4.2);
  assert.equal(state.locked, false);
  state = stepSprint(state, true, 0.016, 4.2);
  assert.equal(state.sprinting, false);
  for (let i = 0; i < 40; i++) state = stepSprint(state, false, 0.05, 4.2);
  assert.ok(state.sprintLeft >= 1);
  state = stepSprint(state, true, 0.016, 4.2);
  assert.equal(state.sprinting, true);
});

test("recoil returns part of the climb and yields to downward compensation", () => {
  assert.ok(Math.abs(recoilDelay(750) - 0.12) < 1e-9);
  assert.ok(Math.abs(recoilDelay(68) - 0.19) < 1e-9);
  let recoilReturn = addRecoilReturn(0, 0.02);
  assert.ok(Math.abs(recoilReturn - 0.012) < 1e-9);
  const held = recoverRecoil(0.02, recoilReturn, 0.016, 0.05, 750);
  assert.equal(held.pitch, 0.02);
  assert.equal(held.recoilReturn, recoilReturn);
  const recovered = recoverRecoil(0.02, recoilReturn, 0.05, 0.2, 750);
  assert.ok(recovered.pitch < 0.02);
  assert.ok(recovered.recoilReturn < recoilReturn);
  recoilReturn = compensateRecoil(0.012, -0.02);
  assert.equal(recoilReturn, 0);
  const stayed = recoverRecoil(-0.01, recoilReturn, 0.05, 0.3, 750);
  assert.equal(stayed.pitch, -0.01);
});

test("xp and levels increase after a match", () => {
  const xp = xpForMatch({ kills: 10, deaths: 4, headshots: 2, win: true, score: 1000 });
  assert.ok(xp > 1000);
  assert.equal(levelFromXp(0).level, 1);
  assert.ok(levelFromXp(2000).level > 1);
});

const SLIDE = { enabled: true, duration: 0.7 };
const idle = { pressed: false, held: false, sprinting: false, sprintPressed: false, grounded: true, jump: false, downed: false };
const startSlide = { ...idle, pressed: true, held: true, sprinting: true };

function run(state, input, seconds, options = SLIDE) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) state = stepSlide(state, input, 0.05, options);
  return state;
}

test("slide starts only when sprinting on the ground", () => {
  assert.equal(stepSlide(slideState(), startSlide, 0.016, SLIDE).slideLeft, 0.7);
  assert.equal(stepSlide(slideState(), { ...startSlide, sprinting: false }, 0.016, SLIDE).slideLeft, 0);
  assert.equal(stepSlide(slideState(), { ...startSlide, grounded: false }, 0.016, SLIDE).slideLeft, 0);
});

test("slide lasts 0.7 s, then the player stays crouched", () => {
  let state = stepSlide(slideState(), startSlide, 0.05, SLIDE);
  state = run(state, idle, 0.65);
  assert.ok(state.slideLeft > 0);
  state = run(state, idle, 0.05);
  assert.equal(state.slideLeft, 0);
  assert.equal(state.crouch, true);
  state = run(state, idle, 2);
  assert.equal(state.crouch, true);
  // Un nuovo tocco di Abbassa, un salto o una nuova corsa rialzano.
  assert.equal(stepSlide(state, { ...idle, pressed: true }, 0.016, SLIDE).crouch, false);
  assert.equal(stepSlide(state, { ...idle, jump: true }, 0.016, SLIDE).crouch, false);
  assert.equal(stepSlide(state, { ...idle, sprintPressed: true }, 0.016, SLIDE).crouch, false);
  assert.equal(stepSlide(state, { ...idle, downed: true }, 0.016, SLIDE).crouch, false);
});

test("with the slide disabled crouch works as before", () => {
  const off = { enabled: false, duration: 0.7 };
  let state = stepSlide(slideState(), startSlide, 0.016, off);
  assert.equal(state.slideLeft, 0);
  assert.equal(state.crouch, true);
  state = stepSlide(state, idle, 0.016, off);
  assert.equal(state.crouch, false);
});

test("slide speed goes from sprint to crouch speed", () => {
  assert.equal(slideSpeed(0.7, 0.7, 6.7, 2.3), 6.7);
  assert.equal(slideSpeed(0, 0.7, 6.7, 2.3), 2.3);
  assert.ok(Math.abs(slideSpeed(0.35, 0.7, 6.7, 2.3) - 4.5) < 1e-9);
});

test("landing dip is proportional to fall speed", () => {
  assert.equal(landingStrength(2, 3, 10), 0);
  assert.equal(landingStrength(6.5, 3, 10), 0.5);
  assert.equal(landingStrength(30, 3, 10), 1);
  assert.equal(landingDip(0), 0);
  assert.equal(landingDip(0.5), 1);
  assert.equal(landingDip(1), 0);
});

test("a fall reports its speed only on the frame it lands", () => {
  let body = { y: 2, vy: 0, grounded: false };
  const speeds = [];
  for (let i = 0; i < 60; i++) {
    body = stepFall(body, 0.016, 16, 0);
    if (body.landSpeed > 0) speeds.push(body.landSpeed);
  }
  assert.equal(speeds.length, 1);
  assert.ok(Math.abs(speeds[0] - Math.sqrt(2 * 16 * 2)) < 0.4);
  assert.equal(body.y, 0);
  assert.equal(body.grounded, true);
});

test("reload pose starts and ends with the gun raised", () => {
  assert.equal(reloadPose(0, 0.2, 0.25), 0);
  assert.equal(reloadPose(0.5, 0.2, 0.25), 1);
  assert.equal(reloadPose(1, 0.2, 0.25), 0);
  assert.ok(reloadPose(0.1, 0.2, 0.25) > 0 && reloadPose(0.1, 0.2, 0.25) < 1);
});

const crate = { minx: -0.7, maxx: 0.7, miny: 0, maxy: 1.42, minz: -0.7, maxz: 0.7 };
const step = { minx: 3, maxx: 4, miny: 0, maxy: 0.4, minz: -1, maxz: 1 };

test("crates support whoever is on top of them", () => {
  assert.equal(supportHeight(0, 0, 1.42, 0, 0.34, 1.75, [crate]), 1.42);
  assert.equal(supportHeight(0, 0, 2, 0, 0.34, 1.75, [crate]), 1.42);
  assert.equal(supportHeight(2, 0, 2, 0, 0.34, 1.75, [crate]), 0);
  // Appoggiato di lato (spinto fuori esattamente di un raggio) non si sta sopra.
  assert.equal(supportHeight(0.7 + 0.34, 0, 1.42, 0, 0.34, 1.75, [crate]), 0);
});

test("low steps are walked up, crates need a jump", () => {
  assert.equal(supportHeight(3.5, 0, 0, 0.4, 0.34, 1.75, [step]), 0.4);
  assert.equal(supportHeight(0, 0, 0, 0.4, 0.34, 1.75, [crate]), 0);
  assert.equal(supportHeight(0, 0, 0.85, 0.65, 0.34, 1.75, [crate]), 1.42);
});

test("no climbing where the body does not fit", () => {
  const sill = { minx: -1, maxx: 1, miny: 0, maxy: 1.05, minz: -0.2, maxz: 0.2 };
  const lintel = { minx: -1, maxx: 1, miny: 2.15, maxy: 3.3, minz: -0.2, maxz: 0.2 };
  assert.equal(supportHeight(0, 0, 0.8, 0.65, 0.34, 1.75, [sill, lintel]), 0);
});

test("a jump from the ground lands on top of a crate", () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.05]) {
    let body = { y: 0, vy: 5.4, grounded: false };
    for (let t = 0; t < 1; t += dt) {
      const up = supportHeight(0, 0, body.y, body.grounded ? 0.4 : 0.65, 0.34, 1.75, [crate]);
      if (up > body.y) body = { y: up, vy: 0, grounded: true };
      body = stepFall(body, dt, 16, supportHeight(0, 0, body.y, 0, 0.34, 1.75, [crate]));
    }
    assert.equal(body.y, 1.42, `dt ${dt}`);
  }
});
