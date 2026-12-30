import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CLASSES, NET, WEAPONS, defaultSettings } from "../src/config.js";
import {
  cleanCode, cleanLoadout, cleanName, createHistory, createLimits, createTimeline, makeCode, packFighter,
  packInput, seededRandom, teamForGuest, unpackFighter, unpackInput,
} from "../src/netcode.js";
import { createRoom, joinRoom } from "../src/room.js";
import { startGame } from "../src/game.js";

// --- Regole di rete ---

test("room codes are short, readable and accepted however they are typed", () => {
  for (let i = 0; i < 200; i++) assert.match(makeCode(), /^[A-HJKMNP-Z2-9]{5}$/);
  assert.equal(cleanCode(" ab-c 23 "), "ABC23");
  assert.equal(cleanCode("ABC"), null);
  assert.equal(cleanCode(null), null);
});

test("names and classes from another device are made safe", () => {
  assert.equal(cleanName("<img src=x onerror=1>"), "img srcx one");
  assert.equal(cleanName("  Nicolò   F. "), "Nicolò F");
  assert.equal(cleanName("<>"), "Giocatore");
  assert.equal(cleanName(undefined), "Giocatore");
  const kit = cleanLoadout({ primary: "cannone", secondary: "duna", tier1: "rpg", tier2: "__proto__" });
  assert.equal(kit.primary, DEFAULT_CLASSES[0].primary);
  assert.equal(kit.secondary, "duna");
  assert.equal(kit.tier1, "rpg");
  assert.equal(kit.tier2, DEFAULT_CLASSES[0].tier2);
  assert.ok(cleanLoadout(null).primary);
});

test("teams: together or split", () => {
  assert.equal(teamForGuest("insieme", 1, 0), "blue");
  assert.equal(teamForGuest("divisi", 1, 0), "red");
  assert.equal(teamForGuest("divisi", 1, 1), "blue");
  assert.equal(teamForGuest("divisi", 2, 1), "red");
});

const body = (id, x, extra = {}) => ({
  id, x, y: 0, z: 0, yaw: 0, pitch: 0, alive: true, crouch: false, downed: false, grounded: true,
  slot: 0, weapons: [{ def: WEAPONS.falco }], kills: 1, deaths: 2, score: 100, life: 1, ads: false, sprinting: false, ...extra,
});

test("fighter state and input survive the trip", () => {
  const back = unpackFighter(JSON.parse(JSON.stringify(packFighter(body(3, 1.234, { crouch: true })))));
  assert.deepEqual([back.id, back.x, back.crouch, back.alive, back.weapon, back.score], [3, 1.23, true, true, "falco", 100]);
  const input = unpackInput(JSON.parse(JSON.stringify(packInput(body(3, 1, { ads: true, slot: 1 }), 2, [["g"]]))), 2);
  assert.equal(input.ads, true);
  assert.equal(input.slot, 1);
  assert.deepEqual(input.commands, [["g"]]);
  assert.equal(unpackInput({ p: [1, 2, null, 0, 0] }, 2), null);
  assert.equal(unpackInput({ p: [1] }, 2), null);
  assert.equal(unpackInput({ p: [0, 0, 0, 0, 0], s: 9 }, 2).slot, 0);
});

test("others move smoothly and never slide across the map on respawn", () => {
  const line = createTimeline(0.1);
  const at = (x, extra) => [unpackFighter(packFighter(body(1, x, extra)))];
  for (let i = 0; i <= 10; i++) line.push(1 + i * 0.05, at(i * 0.2));
  let before = line.sample(1).x;
  for (let i = 0; i < 10; i++) {
    const { x } = line.sample(1);
    assert.ok(x >= before && x - before < 0.2);
    before = x;
    line.advance(0.01);
  }
  const jump = createTimeline(0.1);
  jump.push(1, at(0));
  jump.push(1.05, at(0));
  jump.push(1.1, at(30));
  for (let i = 0; i < 20; i++) {
    const { x } = jump.sample(1);
    assert.ok(x === 0 || x === 30);
    jump.advance(0.01);
  }
});

test("the host checks a shot against what the guest saw, within a limit", () => {
  const history = createHistory();
  const f = body(1, 0);
  for (let i = 0; i <= 60; i++) {
    f.x = i * 0.1;
    history.record(i / 60, [f]);
  }
  assert.ok(Math.abs(history.at(0.8, 1)(f).x - 4.8) < 0.01);
  // Mai più indietro di maxRewind, mai nel futuro.
  assert.ok(Math.abs(history.at(0, 1)(f).x - (1 - NET.maxRewind) * 6) < 0.11);
  assert.ok(Math.abs(history.at(99, 1)(f).x - 6) < 0.01);
  assert.ok(Math.abs(history.at(NaN, 1)(f).x - 6) < 0.01);
});

test("same seed, same spread; speed and fire rate have a ceiling", () => {
  const [a, b] = [seededRandom(42), seededRandom(42)];
  for (let i = 0; i < 20; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
  const limits = createLimits(6.7);
  let fired = 0;
  let walked = 0;
  for (let i = 0; i < 600; i++) {
    limits.step(1 / 60, 600);
    if (limits.shoot()) fired += 1;
    if (limits.move(1)) walked += 1;
  }
  assert.ok(fired >= 99 && fired <= 107, String(fired));
  assert.ok(walked <= 6.7 * NET.speedSlack * 10 + NET.moveSlack + 1, String(walked));
});

// --- Una rete finta: due capi collegati, con ritardo a piacere ---

function fakeNetwork() {
  const listeners = new Map();
  const queue = [];
  const net = {
    delay: 0,
    jitter: 0,
    clock: 0,
    sent: 0,
    listen: async (id, onLink) => {
      listeners.set(id, onLink);
      return { close: () => listeners.delete(id) };
    },
    connect: async (id) => {
      if (!listeners.has(id)) throw new Error("Stanza non trovata");
      const [a, b] = pair();
      listeners.get(id)(b);
      return a;
    },
    step(dt) {
      net.clock += dt;
      while (queue.length && queue[0].at <= net.clock) queue.shift().run();
    },
  };
  let lastAt = 0;
  function pair() {
    const ends = [0, 1].map(() => ({ onMessage: null, onClose: null, closed: false, backlog: () => 0 }));
    ends.forEach((end, i) => {
      const other = ends[1 - i];
      end.send = (msg) => {
        if (end.closed) return;
        const text = JSON.stringify(msg);
        assert.ok(text.length < 16000, "messaggio troppo grande per PeerJS");
        net.sent += text.length;
        const run = () => !other.closed && other.onMessage?.(JSON.parse(text));
        if (!net.delay) return queueMicrotask(run);
        // Ordine garantito, come nel canale vero.
        lastAt = Math.max(lastAt, net.clock + net.delay + Math.random() * net.jitter);
        queue.push({ at: lastAt, run });
      };
      end.close = () => {
        if (end.closed) return;
        end.closed = true;
        queueMicrotask(() => {
          if (!other.closed) {
            other.closed = true;
            other.onClose?.();
          }
        });
      };
    });
    return ends;
  }
  return net;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const loadout = { ...DEFAULT_CLASSES[0] };

test("room: join with the code, see each other, refuse strangers, leave", async () => {
  const transport = fakeNetwork();
  const host = await createRoom({ transport, name: "Stefano", loadout });
  await assert.rejects(joinRoom({ transport, code: "ZZZZZ".replace(/Z/g, host.code[0] === "Z" ? "Y" : "Z"), name: "x", loadout }));
  await assert.rejects(joinRoom({ transport, code: "abc", name: "x", loadout }), /5 caratteri/);
  const a = await joinRoom({ transport, code: host.code.toLowerCase(), name: "Stefano", loadout });
  a.ready();
  await settle();
  assert.equal(a.name, "Stefano 2");
  assert.deepEqual(a.people, ["Stefano", "Stefano 2"]);
  const more = [];
  for (let i = 1; i < NET.maxGuests; i++) more.push(await joinRoom({ transport, code: host.code, name: `G${i}`, loadout }));
  await assert.rejects(joinRoom({ transport, code: host.code, name: "Troppi", loadout }), /piena/);
  more[0].close();
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.equal(host.guests().length, NET.maxGuests - 1);
  let why = "";
  a.onLost = (text) => (why = text);
  host.close();
  await settle();
  assert.match(why, /chiusa|perso/);
  more.forEach((g) => g.close());
});

// --- Due partite vere nello stesso processo, una host e una ospite, senza grafica ---

function world() {
  const listeners = {};
  const elements = new Map();
  const ctx = new Proxy({}, {
    get: (_, key) => {
      if (key === "createImageData" || key === "getImageData") {
        return (...a) => ({ data: new Uint8ClampedArray(a[a.length - 2] * a[a.length - 1] * 4) });
      }
      if (String(key).startsWith("create")) return () => ({ addColorStop() {} });
      if (key === "measureText") return () => ({ width: 1 });
      return () => {};
    },
    set: () => true,
  });
  const element = () => {
    const classes = new Set();
    const el = {
      style: {}, children: [], textContent: "", innerHTML: "", width: 64, height: 64,
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        toggle: (c, on) => ((on ?? !classes.has(c)) ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      prepend(node) {
        el.children.unshift(node);
        node.parent = el;
      },
      remove: () => el.parent && (el.parent.children = el.parent.children.filter((n) => n !== el)),
      get lastChild() {
        return el.children[el.children.length - 1];
      },
      addEventListener() {},
      querySelector: () => element(),
      getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 280, height: 280 }),
    };
    return el;
  };
  const w = {
    frame: null,
    time: 0,
    key(code, down) {
      w.enter();
      for (const fn of listeners[down ? "keydown" : "keyup"] || []) fn({ code, preventDefault() {} });
    },
    window: {
      innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, location: { search: "" },
      matchMedia: () => ({ matches: false }),
      addEventListener: (type, fn) => (listeners[type] ||= []).push(fn),
      removeEventListener() {},
    },
    document: {
      hidden: false,
      body: element(),
      addEventListener() {},
      createElement: element,
      getElementById: (id) => elements.get(id) || elements.set(id, element()).get(id),
    },
    enter() {
      globalThis.window = w.window;
      globalThis.document = w.document;
      globalThis.requestAnimationFrame = (fn) => {
        w.frame = fn;
        return 1;
      };
      globalThis.cancelAnimationFrame = () => (w.frame = null);
      if (w.hook) w.window.__LDF__ = w.hook;
    },
    step(dt) {
      w.enter();
      w.time += dt * 1000;
      const fn = w.frame;
      w.frame = null;
      fn?.(w.time);
    },
    play(options) {
      w.enter();
      w.time = performance.now();
      w.end = null;
      const audio = new Proxy({}, { get: () => () => {} });
      const renderer = {
        setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, info: { render: { calls: 0 } },
      };
      w.match = startGame({
        canvas: element(), settings: defaultSettings(), loadout, audio, onQuit() {},
        onEnd: (stats) => {
          w.end = stats;
          w.match.dispose();
        },
        makeRenderer: () => renderer,
        ...options,
      });
      w.hook = w.window.__LDF__;
      return w;
    },
    get see() {
      return w.hook.snapshot();
    },
  };
  return w;
}

async function twoPlayers({ map = "deserto", mode = "insieme", delay = 0.05, jitter = 0.03, guestLoadout = loadout } = {}) {
  const transport = fakeNetwork();
  const hostRoom = await createRoom({ transport, name: "Stefano", loadout, map });
  hostRoom.setMode(mode);
  const guestRoom = await joinRoom({ transport, code: hostRoom.code, name: "Luca", loadout: guestLoadout });
  await settle();
  const host = world();
  const guest = world();
  guestRoom.onStart = (start) => guest.play({ net: guestRoom, start, loadout: guestLoadout });
  guestRoom.ready();
  transport.delay = delay;
  transport.jitter = jitter;
  host.play({ net: hostRoom });
  const run = (seconds, each) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      host.step(1 / 60);
      transport.step(1 / 60);
      if (guest.match) guest.step(1 / 60);
      if (each?.() === false) break;
    }
  };
  const close = () => {
    host.enter();
    host.match.dispose();
    guest.enter();
    guest.match?.dispose();
    hostRoom.close();
    guestRoom.close();
  };
  const onHost = () => host.see.fighters.find((f) => f.name === "Luca");
  return { host, guest, hostRoom, guestRoom, transport, run, close, onHost };
}

test("host and guest play the same match: same people, score, time and positions", async () => {
  const g = await twoPlayers();
  g.run(1);
  assert.ok(g.guest.see.countdown > 0);
  g.run(12);
  const [h, c] = [g.host.see, g.guest.see];
  assert.equal(h.net.humans, 2);
  assert.equal(h.fighters.length, 12);
  assert.deepEqual(h.fighters.map((f) => [f.id, f.name, f.team]), c.fighters.map((f) => [f.id, f.name, f.team]));
  assert.equal(c.net.humans, 2);
  assert.equal(c.net.name, "Luca");
  assert.equal(c.net.team, "blue");
  assert.ok(Math.abs(h.timeLeft - c.timeLeft) < 0.4);
  let far = 0;
  for (const f of h.fighters) {
    const o = c.fighters.find((x) => x.id === f.id);
    if (f.alive && o.alive && Math.hypot(f.x - o.x, f.z - o.z) > 2.5) far += 1;
  }
  assert.ok(far <= 1, `${far} soldati fuori posto`);
  assert.ok(c.fighters.some((f) => Math.hypot(f.x, f.z) < 30));
  g.close();
});

test("the guest plays on the map chosen by the host", async () => {
  const g = await twoPlayers({ map: "via" });
  g.run(9);
  // La mappa arriva con il messaggio d'inizio.
  for (const see of [g.host.see, g.guest.see]) assert.equal(see.map, "via");
  g.close();
});

test("the guest walks, and the host sees it", async () => {
  const g = await twoPlayers();
  g.run(3.3);
  g.host.enter();
  g.host.hook.freeze(true);
  const before = g.onHost();
  g.guest.key("KeyW", true);
  g.run(1.5);
  g.guest.key("KeyW", false);
  g.run(0.5);
  const after = g.onHost();
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 4);
  assert.ok(Math.hypot(after.x - g.guest.see.player.x, after.z - g.guest.see.player.z) < 0.1);
  g.close();
});

test("the guest shoots and the host decides: hit, kill, score for both", async () => {
  const g = await twoPlayers({ delay: 0.08 });
  g.run(5.5);
  g.host.enter();
  g.host.hook.freeze(true);
  g.host.hook.placeDuel();
  // Il duello spegne tutti tranne host e un rosso: l'ospite rientra e si mette davanti al rosso.
  g.run(0.4);
  const luca = g.onHost();
  if (!luca.alive) {
    g.host.enter();
    g.host.hook.respawnNow(luca.id);
    g.run(0.6);
  }
  g.guest.enter();
  g.guest.hook.standAt(1.5, 15, 0);
  g.run(1.2);
  const red = () => g.host.see.fighters.find((f) => f.team === "red" && f.alive);
  assert.ok(red(), "serve un nemico vivo");
  const scoreBefore = g.host.see.scoreBlue;
  let shots = 0;
  g.run(4, () => {
    if (g.host.see.scoreBlue > scoreBefore) return false;
    g.guest.enter();
    g.guest.hook.aimNearest();
    g.guest.hook.shootAhead();
    shots += 1;
  });
  g.run(0.5);
  assert.ok(g.host.see.scoreBlue > scoreBefore, `nessuna uccisione dopo ${shots} fotogrammi di fuoco`);
  assert.equal(g.onHost().kills, 1);
  assert.equal(g.guest.see.player.kills, 1);
  assert.equal(g.guest.see.scoreBlue, g.host.see.scoreBlue);
  g.close();
});

test("the guest is hurt, dies and comes back when the host says so", async () => {
  const g = await twoPlayers();
  g.run(5.5);
  g.host.enter();
  g.host.hook.freeze(true);
  g.host.hook.hurtFighter(g.onHost().id, 40);
  g.run(0.3);
  assert.ok(g.guest.see.player.health < 100 && g.guest.see.player.alive);
  g.host.enter();
  g.host.hook.hurtFighter(g.onHost().id, 999);
  g.run(0.3);
  assert.equal(g.onHost().alive, false);
  assert.equal(g.guest.see.player.alive, false);
  g.run(8, () => !g.guest.see.player.alive);
  assert.equal(g.guest.see.player.alive, true);
  assert.equal(g.guest.see.player.health, 100);
  const seat = g.onHost();
  assert.ok(Math.hypot(seat.x - g.guest.see.player.x, seat.z - g.guest.see.player.z) < 1);
  g.close();
});

test("a guest cannot teleport", async () => {
  const g = await twoPlayers();
  g.run(3.5);
  g.host.enter();
  g.host.hook.freeze(true);
  const before = g.onHost();
  g.guest.enter();
  g.guest.hook.standAt(0, -30, 0);
  g.run(0.6);
  const after = g.onHost();
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 1);
  assert.ok(Math.hypot(after.x - g.guest.see.player.x, after.z - g.guest.see.player.z) < 1);
  g.close();
});

test("split teams: the guest is red and can fight the host", async () => {
  const g = await twoPlayers({ mode: "divisi" });
  g.run(4);
  assert.equal(g.guest.see.net.team, "red");
  assert.equal(g.onHost().team, "red");
  assert.equal(g.host.see.net.team, "blue");
  g.close();
});

test("when the guest leaves a bot takes the place, and the guest can come back", async () => {
  const g = await twoPlayers();
  g.run(4);
  const { id } = g.onHost();
  g.transport.delay = 0;
  g.guestRoom.close();
  await new Promise((resolve) => setTimeout(resolve, 260));
  g.run(1);
  const seat = g.host.see.fighters.find((f) => f.id === id);
  assert.equal(seat.human, false);
  assert.notEqual(seat.name, "Luca");
  const again = await joinRoom({ transport: g.transport, code: g.hostRoom.code, name: "Luca", loadout });
  let start = null;
  again.onStart = (msg) => (start = msg);
  again.ready();
  await settle();
  assert.ok(start && start.roster.length === 12);
  assert.equal(g.host.see.net.humans, 2);
  again.close();
  g.close();
});

test("a whole match: both see the same end", async () => {
  const g = await twoPlayers({ mode: "divisi", guestLoadout: { ...DEFAULT_CLASSES[3] } });
  g.run(45);
  assert.equal(g.host.end, null);
  g.host.enter();
  const rate = (g.transport.sent * 8) / 45000;
  assert.ok(rate < 600, `${rate.toFixed(0)} kbit/s`);
  g.host.hook.forceEnd();
  g.run(0.5, () => !g.guest.end);
  assert.ok(g.host.end && g.guest.end);
  assert.deepEqual([g.guest.end.scoreBlue, g.guest.end.scoreRed, g.guest.end.result], [g.host.end.scoreBlue, g.host.end.scoreRed, g.host.end.result]);
  if (g.host.end.result !== "draw") assert.notEqual(g.host.end.win, g.guest.end.win);
  assert.ok(g.host.end.scoreBlue + g.host.end.scoreRed > 0);
  g.hostRoom.close();
  g.guestRoom.close();
});

test("single player still works without a room", () => {
  const w = world().play({});
  for (let i = 0; i < 60 * 20; i++) w.step(1 / 60);
  assert.equal(w.see.net, null);
  assert.equal(w.see.fighters[0].name, "Tu");
  assert.equal(w.see.fighters.length, 12);
  assert.ok(w.see.shots > 0);
  w.match.dispose();
});
