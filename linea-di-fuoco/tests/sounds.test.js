import test from "node:test";
import assert from "node:assert/strict";
import { AUDIO, MAPS, RELOAD_SOUNDS, WEAPONS } from "../src/config.js";
import { buildMap } from "../src/map.js";
import { SHOT_VOICES, SOUND_NAMES, SOUND_RATE, roomEcho, soundPath, soundSamples } from "../src/sounds.js";

test("every sound is audible, never clips and ends in silence", () => {
  for (const name of SOUND_NAMES) {
    const s = soundSamples(name);
    let peak = 0;
    for (const v of s) {
      assert.ok(Number.isFinite(v), name);
      peak = Math.max(peak, Math.abs(v));
    }
    assert.ok(peak > 0.1 && peak <= 1, `${name}: ${peak}`);
    if (["wind", "night"].includes(name)) continue;
    assert.ok(Math.abs(s[s.length - 1]) < 0.02, `${name} finisce di colpo`);
    assert.ok(s.length / SOUND_RATE < 2.6, name);
  }
});

test("backdrops repeat without a click", () => {
  for (const name of ["wind", "night"]) {
    const s = soundSamples(name);
    let jump = 0;
    for (let i = 1; i < s.length; i++) jump = Math.max(jump, Math.abs(s[i] - s[i - 1]));
    assert.ok(Math.abs(s[0] - s[s.length - 1]) <= jump * 1.05, name);
  }
});

// Impronta di uno sparo: quanta energia sta in ogni zona di frequenze e quanto dura.
function print(id) {
  const s = soundSamples(`shot-${id}`);
  const out = [];
  for (const f of [60, 120, 250, 500, 1000, 2000, 4000]) {
    let re = 0;
    let im = 0;
    let e = 0;
    // Finestre brevi: basta un'idea dello spettro.
    for (let start = 0; start + 512 <= Math.min(s.length, 6144); start += 512) {
      re = im = 0;
      for (let i = 0; i < 512; i++) {
        const a = (2 * Math.PI * f * i) / SOUND_RATE;
        re += s[start + i] * Math.cos(a);
        im += s[start + i] * Math.sin(a);
      }
      e += re * re + im * im;
    }
    out.push(10 * Math.log10(e + 1e-9));
  }
  return [...out, (s.length / SOUND_RATE) * 20];
}

test("every weapon has its own voice", () => {
  assert.deepEqual(Object.keys(SHOT_VOICES).sort(), Object.keys(WEAPONS).sort());
  const prints = Object.keys(WEAPONS).map((id) => [id, print(id)]);
  for (const [a, pa] of prints) {
    for (const [b, pb] of prints) {
      if (a >= b) continue;
      const gap = Math.hypot(...pa.map((v, i) => v - pb[i]));
      assert.ok(gap > 5, `${a} e ${b} si somigliano: ${gap.toFixed(1)}`);
    }
  }
});

test("sounds fade with distance and behind walls", () => {
  const at = (d, wall = false) => soundPath(d, AUDIO.shotRange, wall, AUDIO);
  assert.ok(at(2).gain > at(10).gain && at(10).gain > at(40).gain);
  assert.ok(at(10, true).gain < at(10).gain && at(10, true).cutoff < at(10).cutoff);
  assert.equal(at(AUDIO.shotRange + 1), null);
});

test("reload pieces exist and come in order", () => {
  for (const parts of Object.values(RELOAD_SOUNDS)) {
    parts.forEach(([at, name], i) => {
      assert.ok(SOUND_NAMES.includes(name), name);
      assert.ok(at > (i ? parts[i - 1][0] : 0) && at < 1);
    });
  }
});

test("each map says what one walks on and has its backdrop", () => {
  for (const { id, ambience } of MAPS) {
    assert.ok(SOUND_NAMES.includes(ambience));
    const map = buildMap({ add() {} }, { mobile: true, id });
    for (const { x, z } of map.waypoints) assert.ok(SOUND_NAMES.includes(`foot-${map.floorAt(x, z)}-0`));
  }
  const street = buildMap({ add() {} }, { mobile: true, id: "via" });
  assert.equal(street.floorAt(8, 30), "wood");
  assert.equal(street.floorAt(0, 5), "hard");
  assert.equal(street.floorAt(-20, 16), "grass");
});

test("the room echo dies out", () => {
  const [left, right] = roomEcho(0.5, 32000);
  assert.ok(Math.abs(left[left.length - 1]) < 0.001);
  assert.notDeepEqual(left.slice(0, 500), right.slice(0, 500));
});
