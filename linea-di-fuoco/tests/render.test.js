import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { buildMap } from "../src/map.js";
import { SURFACE_STYLES, createBatch, createMapLight, paintSurface, shadowOutline, sunBlocked, tileNoise } from "../src/visuals.js";
import { armedSoldierGeometry, soldierGeometry, stepStride, strideState } from "../src/soldiers.js";
import { WEAPON_SHAPES, createViewGun, weaponGeometry } from "../src/weapons3d.js";
import { GFX, TEAM_LOOK, WEAPONS } from "../src/config.js";

const scene = { add() {} };

test("map colliders, spawns and waypoints are the same as in step 2", () => {
  const { move, bullets, waypoints, covers, blueSpawns, redSpawns, bounds } = buildMap(scene);
  const print = createHash("sha256")
    .update(JSON.stringify({ move, bullets, waypoints, covers, blueSpawns, redSpawns, bounds }))
    .digest("hex");
  assert.equal(print, "8293dd6203eef7ce52ac59b7fa7e62dee7e0416f3be6eebe02780e6e81245389");
});

test("the whole map is drawn with at most 5 objects", () => {
  const { group } = buildMap(scene);
  assert.ok(group.children.length <= 5, `oggetti: ${group.children.length}`);
  for (const mesh of group.children) assert.ok(!Array.isArray(mesh.material));
});

test("every bullet collider is covered by something visible", () => {
  const { group, bullets } = buildMap(scene);
  const points = new Set();
  for (const mesh of group.children) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) points.add(`${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`);
  }
  // I barili sono cilindri: si riconoscono dal collider quadrato alto 1,05.
  const boxes = bullets.filter((c) => !(c.surface === "metal" && c.maxy === 1.05));
  assert.equal(bullets.length - boxes.length, 4);
  for (const c of boxes) {
    for (const x of [c.minx, c.maxx]) for (const y of [c.miny, c.maxy]) for (const z of [c.minz, c.maxz]) {
      assert.ok(points.has([x, y, z].map((v) => Math.fround(v).toFixed(3)).join(",")), `manca ${x},${y},${z}`);
    }
  }
});

test("batched boxes face outwards", () => {
  const batch = createBatch();
  batch.box(-1, 1, -2, 1, 2, 2, { tile: [1, 1] });
  batch.cylinder(0, 1, 2, 0, 0.5, 12);
  const geo = batch.build();
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const at = (i) => [p.getX(i), p.getY(i), p.getZ(i)];
  for (let t = 0; t < geo.index.count; t += 3) {
    const [i, j, k] = [0, 1, 2].map((o) => geo.index.getX(t + o));
    const [a, b, c] = [at(i), at(j), at(k)];
    const e = b.map((v, q) => v - a[q]);
    const f = c.map((v, q) => v - a[q]);
    const cross = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    assert.ok(cross[0] * n.getX(i) + cross[1] * n.getY(i) + cross[2] * n.getZ(i) > 0);
  }
});

test("soldiers keep the size used for hits", () => {
  for (const team of ["blue", "red"]) {
    const geo = soldierGeometry(team);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    assert.ok(min.y >= 0 && min.y < 0.005);
    assert.ok(Math.abs(max.y - 1.74) < 0.01);
    assert.ok(max.x <= 0.28 && min.x >= -0.28);
  }
});

function outward(geo) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  let bad = 0;
  for (let t = 0; t < geo.index.count; t += 3) {
    const [i, j, k] = [0, 1, 2].map((o) => geo.index.getX(t + o));
    const at = (q) => [p.getX(q), p.getY(q), p.getZ(q)];
    const [a, b, c] = [at(i), at(j), at(k)];
    const e = b.map((v, q) => v - a[q]);
    const f = c.map((v, q) => v - a[q]);
    const cross = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    if (cross[0] * (n.getX(i) + n.getX(j) + n.getX(k)) + cross[1] * (n.getY(i) + n.getY(j) + n.getY(k)) + cross[2] * (n.getZ(i) + n.getZ(j) + n.getZ(k)) < 0) bad += 1;
  }
  return bad;
}

test("round shapes face outwards in every direction", () => {
  for (const [from, to] of [[[0, 0, 0], [0, 0, -1]], [[0, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 0]], [[0, 0, 0], [0.5, -0.5, -0.7]]]) {
    const batch = createBatch();
    batch.loft([[from, 0.1, 0.2], [to, 0.1, 0.2]], { corner: 4 });
    const geo = batch.build();
    assert.equal(outward(geo), 0);
    // Volume positivo: le facce guardano davvero fuori.
    const p = geo.attributes.position;
    let volume = 0;
    for (let t = 0; t < geo.index.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((o) => { const q = geo.index.getX(t + o); return [p.getX(q), p.getY(q), p.getZ(q)]; });
      volume += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    assert.ok(volume > 0);
  }
});

test("every weapon has its own shape and keeps the crosshair free", () => {
  assert.deepEqual([...WEAPON_SHAPES].sort(), Object.keys(WEAPONS).sort());
  const seen = new Set();
  const gun = createViewGun();
  for (const def of Object.values(WEAPONS)) {
    const geo = weaponGeometry(def.id, def.color);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    seen.add([...min.toArray(), ...max.toArray()].map((v) => v.toFixed(3)).join());
    // In mira l'arma sta 0,16 sotto il centro con scala 0,82.
    assert.ok(max.y * 0.82 < 0.13, `${def.id} copre il mirino: ${max.y}`);
    assert.ok(max.z <= 0.31, `${def.id} troppo vicina: ${max.z}`);
    assert.ok(geo.attributes.position.count < 6000, def.id);
    assert.equal(outward(geo), 0, def.id);
    gun.userData.show(def);
    assert.equal(gun.userData.shown(), def.id);
    assert.ok(Math.abs(gun.userData.muzzle.position.z - min.z) < 0.01, `${def.id} bocca di fuoco`);
  }
  assert.equal(seen.size, Object.keys(WEAPONS).length);
  assert.equal(gun.children.filter((c) => c.isMesh).length, 1);
});

test("legs are marked for walking and the rest of the body stays still", () => {
  for (const team of ["blue", "red"]) checkLegs(soldierGeometry(team));
});

function checkLegs(geo) {
  const leg = geo.attributes.leg;
  const p = geo.attributes.position;
  const sides = new Set();
  for (let i = 0; i < leg.count; i++) {
    sides.add(leg.getX(i));
    if (leg.getX(i) !== 0) assert.ok(p.getY(i) < 0.9 && p.getX(i) * leg.getX(i) > -0.02);
    else assert.ok(p.getY(i) > 0.69);
  }
  assert.deepEqual([...sides].sort(), [-1, 0, 1]);
  assert.ok(leg.count < 2500);
}

test("steps follow real movement", () => {
  const walk = (move, frames = 60, from = strideState()) => {
    let s = from;
    for (let i = 0; i < frames; i++) s = stepStride(s, { yaw: 0, grounded: true, moveX: 0, moveZ: 0, ...move }, 1 / 60);
    return s;
  };
  const ahead = walk({ moveZ: -3.5 / 60 });
  assert.ok(ahead.forward > 0.5 && Math.abs(ahead.side) < 1e-9 && ahead.phase > 0);
  assert.ok(walk({ moveZ: 3.5 / 60 }).forward < -0.5);
  assert.ok(walk({ moveX: 3.5 / 60 }).side > 0.2);
  const stopped = walk({}, 60, ahead);
  assert.ok(Math.abs(stopped.forward) < 0.01);
  assert.equal(stopped.phase, ahead.phase);
  assert.equal(stepStride(ahead, { moveX: 1, moveZ: 0, yaw: 0, grounded: true }, 0), ahead);
  assert.deepEqual(stepStride(ahead, { moveX: 20, moveZ: 0, yaw: 0, grounded: true }, 1 / 60), strideState());
  assert.equal(walk({ moveZ: -3.5 / 60, grounded: false }).phase, 0);
});

test("textures repeat without seams and stay in range", () => {
  for (const [x, y] of [[0.3, 1.7], [4.2, 6.9]]) {
    assert.ok(Math.abs(tileNoise(x, y, 8, 3) - tileNoise(x + 8, y + 8, 8, 3)) < 1e-9);
  }
  for (const kind of SURFACE_STYLES) {
    for (let u = 0; u < 1; u += 0.05) {
      for (let v = 0; v < 1; v += 0.05) {
        for (const c of paintSurface(kind, u, v)) assert.ok(c >= 0 && c <= 1.2, `${kind} ${c}`);
        const low = paintSurface(kind, v, 0);
        const high = paintSurface(kind, v, 1);
        assert.ok(kind === "crate" || low.every((c, i) => Math.abs(c - high[i]) < 1e-6), `giunta verticale ${kind}`);
        if (kind === "crate") continue;
        const a = paintSurface(kind, 0, v);
        const b = paintSurface(kind, 1, v);
        assert.ok(a.every((c, i) => Math.abs(c - b[i]) < 1e-6), `giunta ${kind}`);
      }
    }
  }
});

test("baked light: sunny in the open, shaded behind a wall and under a roof", () => {
  const wall = { minx: 0, maxx: 0.4, miny: 0, maxy: 3, minz: -5, maxz: 5 };
  const roof = { minx: 20, maxx: 30, miny: 3, maxy: 3.3, minz: -5, maxz: 5 };
  const light = createMapLight([wall, roof]);
  const up = [0, 1, 0];
  const sum = (x) => light(x, 0.01, 0, up).reduce((a, b) => a + b, 0);
  assert.ok(sum(10) > sum(-0.5) * 1.5);
  assert.ok(sum(-0.5) > sum(25));
  assert.ok(sum(25) > 0.5);
  const sun = { x: 1, y: 1, z: 0 };
  assert.equal(sunBlocked(-1, 0, 0, sun, [wall]), true);
  assert.equal(sunBlocked(1, 0, 0, sun, [wall]), false);
});

test("ground shadow outline follows the sun", () => {
  const b = { minx: 0, maxx: 1, miny: 0, maxy: 2, minz: 0, maxz: 1 };
  const xs = shadowOutline(b, { x: 1, y: 1, z: 0 }).map((p) => p[0]);
  assert.equal(Math.min(...xs), -2);
  assert.equal(Math.max(...xs), 1);
});

// Luminosità percepita (0 nero, 1 bianco).
function luminance(hex) {
  const f = (n) => {
    const v = ((hex >> n) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return f(16) * 0.2126 + f(8) * 0.7152 + f(0) * 0.0722;
}

test("teams differ in brightness, not only in hue", () => {
  const { blue, red } = TEAM_LOOK;
  for (const part of ["cloth", "head", "pants"]) {
    const contrast = (luminance(blue[part]) + 0.05) / (luminance(red[part]) + 0.05);
    assert.ok(contrast > 2, `${part}: ${contrast.toFixed(2)}`);
  }
  assert.ok(GFX.soldierLift > 0);
});

test("teams differ in outline: backpack for blue, long coat for red", () => {
  const reach = (team, test) => {
    const p = soldierGeometry(team).attributes.position;
    let best = -Infinity;
    for (let i = 0; i < p.count; i++) best = Math.max(best, test(p.getX(i), p.getY(i), p.getZ(i)));
    return best;
  };
  const back = (x, y, z) => (y > 1 && y < 1.3 ? z : -9);
  assert.ok(reach("blue", back) > reach("red", back) + 0.04);
  const head = (x, y) => (y > 1.6 && y < 1.66 ? Math.abs(x) : -9);
  assert.ok(reach("blue", head) > reach("red", head) + 0.03);
});

test("soldiers carry every weapon of the team in one object", () => {
  const guns = Object.values(WEAPONS);
  const geo = armedSoldierGeometry("red", guns);
  const ids = new Set(geo.attributes.gun.array);
  assert.equal(ids.size, guns.length + 1);
  for (const name of ["position", "normal", "color"]) assert.equal(geo.attributes[name].count, geo.attributes.gun.count);
  assert.ok(Math.max(...geo.index.array) < geo.attributes.gun.count);
  for (let i = 0; i < geo.attributes.gun.count; i++) if (geo.attributes.gun.getX(i) > 0) assert.equal(geo.attributes.leg.getX(i), 0);
});
