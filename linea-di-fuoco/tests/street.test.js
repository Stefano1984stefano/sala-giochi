import test from "node:test";
import assert from "node:assert/strict";
import { BOT, MAPS, MOVE, NET, defaultSettings, mapById } from "../src/config.js";
import { buildMap, hasLineOfSight, resolveMove } from "../src/map.js";
import { createNav } from "../src/nav.js";
import { createRoom, joinRoom } from "../src/room.js";
import { createMapLight } from "../src/visuals.js";

const RADIUS = 0.34;
const map = buildMap({ add() {} }, { mobile: true, id: "via" });
const nav = createNav({
  colliders: map.move, bounds: map.bounds, radius: RADIUS, height: 1.75, stepHeight: MOVE.stepHeight,
  climbHeight: (MOVE.jumpVelocity * MOVE.jumpVelocity) / (2 * MOVE.gravity) + MOVE.mantleHeight - 0.1,
  cell: BOT.cell, margin: BOT.margin, climbCost: BOT.climbCost, start: map.blueSpawns[0],
});

// Cammina con le collisioni del gioco; restituisce dove arriva.
function walk(from, points) {
  const body = { x: from.x, y: 0, z: from.z };
  let steps = 0;
  for (const p of points) {
    while (Math.hypot(p.x - body.x, p.z - body.z) > 0.3) {
      const d = Math.hypot(p.x - body.x, p.z - body.z);
      body.x += ((p.x - body.x) / d) * 0.06;
      body.z += ((p.z - body.z) / d) * 0.06;
      resolveMove(body, RADIUS, 1.75, map.move, map.bounds);
      if (++steps > 4000) return null;
    }
  }
  return body;
}

test("the desert map stays the default and unknown maps fall back to it", () => {
  assert.equal(defaultSettings().map, "deserto");
  assert.equal(mapById("boh").id, "deserto");
  assert.deepEqual(MAPS.map((m) => m.id), ["deserto", "via"]);
});

test("street: every goal and spawn can be walked to from both sides", () => {
  for (const goal of [...map.waypoints, ...map.covers, ...map.blueSpawns, ...map.redSpawns]) {
    const target = nav.spot(goal.x, goal.z);
    assert.ok(Math.hypot(target.x - goal.x, target.z - goal.z) < 2.2, `meta spostata: ${goal.x},${goal.z}`);
    for (const start of [map.blueSpawns[0], map.redSpawns[5]]) {
      const end = walk(start, nav.path(start.x, start.z, goal.x, goal.z));
      assert.ok(end && Math.hypot(end.x - target.x, end.z - target.z) < 0.4, `bloccato verso ${goal.x},${goal.z}`);
    }
  }
});

test("street: the front door opens on the hallway, left of the small bathroom, and all seven rooms are open", () => {
  const door = [{ x: -0.75, z: 21.5 }, { x: -0.75, z: 24.5 }];
  const inside = walk(door[0], [door[1]]);
  assert.ok(inside && inside.z > 24);
  assert.ok(hasLineOfSight(door[0].x, 1.6, door[0].z, door[1].x, 1.6, door[1].z, map.bullets));
  // Dal corridoio a ogni stanza senza uscire di casa.
  const rooms = { matrimoniale: [-4, 25.4], camera3: [-7.4, 28.6], camera4: [2.4, 28], bagnoPiccolo: [2.9, 22], bagnoGrande: [-1.2, 30.6], soggiorno: [8, 24.6] };
  for (const [name, [x, z]] of Object.entries(rooms)) {
    const points = nav.path(door[1].x, door[1].z, x, z);
    assert.ok(walk(door[1], points), name);
    assert.ok(points.every((p) => p.z > 19.7 && p.x > -10.3 && p.x < 17.6), `${name}: si passa da fuori`);
  }
  // Seconda uscita: la portafinestra del soggiorno.
  assert.ok(walk({ x: 11.4, z: 31 }, [{ x: 11.4, z: 35 }]).z > 34);
});

test("street: teams do not see each other at the start", () => {
  for (const b of map.blueSpawns) for (const r of map.redSpawns) assert.ok(!hasLineOfSight(b.x, 1.62, b.z, r.x, 1.62, r.z, map.bullets));
});

test("street: few objects to draw, inside the map, with finite light", () => {
  assert.ok(map.group.children.length <= 8, `oggetti: ${map.group.children.length}`);
  for (const mesh of map.group.children) {
    for (const name of ["position", "normal", "color"]) {
      const a = mesh.geometry.attributes[name];
      if (a) assert.ok(a.array.every(Number.isFinite), name);
    }
  }
  for (const c of map.move) assert.ok(c.maxx > c.minx && c.maxy > c.miny && c.maxz > c.minz);
});

test("lamps light what they reach and walls stop them", () => {
  const lamp = { x: 0, y: 3, z: 0, color: 0xffffff, range: 10, power: 1 };
  const wall = { minx: 2, maxx: 2.2, miny: 0, maxy: 4, minz: -5, maxz: 5 };
  const dark = createMapLight([wall]);
  const lit = createMapLight([wall], undefined, [lamp]);
  const gain = (x) => lit(x, 0, 0, [0, 1, 0])[0] - dark(x, 0, 0, [0, 1, 0])[0];
  assert.ok(gain(1) > 0.3);
  assert.equal(gain(4), 0);
  assert.ok(gain(-6) > 0 && gain(-6) < gain(-1));
  assert.equal(gain(-12), 0);
});

test("the host's map reaches the guests", async () => {
  let accept;
  const pair = () => {
    const a = { backlog: () => 0, close() {} };
    const b = { backlog: () => 0, close() {} };
    a.send = (m) => queueMicrotask(() => b.onMessage?.(JSON.parse(JSON.stringify(m))));
    b.send = (m) => queueMicrotask(() => a.onMessage?.(JSON.parse(JSON.stringify(m))));
    return [a, b];
  };
  const transport = {
    listen: async (id, fn) => ((accept = fn), { close() {} }),
    connect: async () => {
      const [a, b] = pair();
      accept(a);
      return b;
    },
  };
  const host = await createRoom({ transport, name: "Uno", loadout: {}, map: "via" });
  const guest = await joinRoom({ transport, code: host.code, name: "Due", loadout: {} });
  await new Promise((r) => setTimeout(r, 5));
  guest.ready();
  assert.equal(guest.map, "via");
  host.setMap("deserto");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(guest.map, "deserto");
  assert.ok(NET.version >= 2);
  guest.close();
  host.close();
});
