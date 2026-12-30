import test from "node:test";
import assert from "node:assert/strict";
import { createDefense, waveList, BASE_HP, REPAIR, WAVES, RESPAWN } from "../src/difesa-base.js";

const run = (d, seconds, handle = () => []) => {
  const all = [];
  let atBase = [];
  for (let t = 0; t < seconds * 10; t++) {
    const events = d.update(0.1, atBase);
    all.push(...events);
    atBase = handle(events, atBase) ?? atBase;
  }
  return all;
};

test("ondate più grandi con più giocatori, comandante alla 5 e alla 10", () => {
  assert.ok(waveList(3, 4).length > waveList(3, 1).length);
  assert.ok(waveList(5, 1).includes("comandante"));
  assert.ok(waveList(WAVES, 1).includes("comandante"));
  assert.ok(waveList(1, 1).every((k) => k === "fante"));
});

test("abbattendo tutti si vince dopo 10 ondate", () => {
  const d = createDefense({ players: 2 });
  const events = run(d, 900, (ev) => ev.filter((e) => e.type === "spawn").forEach((e) => d.enemyDied(e.id)));
  assert.equal(events.filter((e) => e.type === "wave").length, WAVES);
  assert.equal(events.at(-1).type, "victory");
});

test("se i nemici restano sulla base si perde", () => {
  const d = createDefense();
  const ids = [];
  const events = run(d, 300, (ev) => {
    ev.forEach((e) => e.type === "spawn" && ids.push(e.id));
    return ids;
  });
  assert.equal(events.at(-1).type, "defeat");
  assert.equal(d.snapshot().hp, 0);
});

test("non fa nascere più di 12 nemici insieme", () => {
  const d = createDefense({ players: 4 });
  assert.equal(run(d, 120).filter((e) => e.type === "spawn").length, 12);
});

test("ripara la base tra un’ondata e l’altra", () => {
  const d = createDefense();
  const first = d.update(5.1).find((e) => e.type === "spawn");
  d.update(10, [first.id]).forEach((e) => e.type === "spawn" && d.enemyDied(e.id));
  const hurt = d.snapshot().hp;
  assert.equal(hurt, BASE_HP - 40);
  d.enemyDied(first.id);
  const events = run(d, 30, (ev) => ev.forEach((e) => e.type === "spawn" && d.enemyDied(e.id)));
  const cleared = events.find((e) => e.type === "wave-cleared");
  assert.equal(cleared.hp, Math.min(BASE_HP, hurt + REPAIR));
});

test("fa rinascere i giocatori dopo qualche secondo", () => {
  const d = createDefense();
  d.playerDied(0);
  assert.equal(d.canSpawn(0), false);
  const events = run(d, RESPAWN + 0.2);
  assert.ok(events.some((e) => e.type === "respawn" && e.seat === 0));
});
