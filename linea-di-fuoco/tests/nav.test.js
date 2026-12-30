import test from "node:test";
import assert from "node:assert/strict";
import { BOT, MOVE } from "../src/config.js";
import { buildMap, resolveMove } from "../src/map.js";
import { createNav } from "../src/nav.js";

const RADIUS = 0.34;
const climbHeight = (MOVE.jumpVelocity * MOVE.jumpVelocity) / (2 * MOVE.gravity) + MOVE.mantleHeight - 0.1;
const setup = (map) =>
  createNav({
    colliders: map.move, bounds: map.bounds, radius: RADIUS, height: 1.75, stepHeight: MOVE.stepHeight, climbHeight,
    cell: BOT.cell, margin: BOT.margin, climbCost: BOT.climbCost, start: map.blueSpawns[0],
  });
const map = buildMap({ add() {} }, { mobile: true });
const nav = setup(map);

// Cammina lungo la strada con le stesse collisioni del gioco.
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

test("every place a bot may want to reach can really be walked to", () => {
  const goals = [...map.waypoints, ...map.covers, ...map.redSpawns];
  for (const goal of goals) {
    for (const start of [map.blueSpawns[0], map.redSpawns[3], { x: 0, z: 0 }]) {
      const points = nav.path(start.x, start.z, goal.x, goal.z);
      assert.ok(points.length, `nessuna strada per ${goal.x},${goal.z}`);
      const end = walk(start, points);
      assert.ok(end, `bloccato verso ${goal.x},${goal.z}`);
      const target = nav.spot(goal.x, goal.z);
      assert.ok(Math.hypot(end.x - target.x, end.z - target.z) < 0.4);
      assert.ok(Math.hypot(target.x - goal.x, target.z - goal.z) < 2.2, `meta spostata troppo: ${goal.x},${goal.z}`);
    }
  }
});

test("buildings are entered through the door", () => {
  // L'edificio in basso a sinistra ha una porta sola, sul lato z = -25.
  const points = nav.path(-22, -5, -22, -20);
  assert.ok(points.some((p) => p.z < -25), JSON.stringify(points));
  const straight = nav.path(-6, 32, 6, 32);
  assert.equal(straight.length, 1);
});

test("low covers are walked around, or climbed when asked", () => {
  const box = { minx: -4, maxx: 4, miny: 0, maxy: 1.4, minz: -0.5, maxz: 0.5 };
  const small = setup({ move: [box], bounds: { minx: -10, maxx: 10, minz: -10, maxz: 10 }, blueSpawns: [{ x: 0, z: 8 }] });
  const around = small.path(0, 5, 0, -5);
  assert.ok(around.some((p) => Math.abs(p.x) > 4.3));
  const over = small.path(0, 5, 0, -5, true);
  assert.ok(over.every((p) => Math.abs(p.x) < 1));
  const tall = setup({ move: [{ ...box, maxy: 3 }], bounds: { minx: -10, maxx: 10, minz: -10, maxz: 10 }, blueSpawns: [{ x: 0, z: 8 }] });
  assert.ok(tall.path(0, 5, 0, -5, true).some((p) => Math.abs(p.x) > 4.3));
});

test("a bot standing on a crate or against a wall still finds its way", () => {
  for (const [x, z] of [[-6, -10], [10, 0], [6.6, 5.6], [-12, 13.7]]) assert.ok(nav.path(x, z, 0, 30).length);
});
