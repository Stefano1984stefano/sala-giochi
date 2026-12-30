import * as THREE from "three";
import { mapById, WEAPONS, DIFFICULTY, BOT_NAMES, AUDIO, BOT, FX, GFX, MOVE, NET, RELOAD_SOUNDS, DEFENSE } from "./config.js";
import { createDefense, KINDS, RESPAWN } from "./difesa-base.js";
import {
  SCORE_PER_KILL,
  SCORE_LIMIT,
  MATCH_SECONDS,
  RESPAWN_SECONDS,
  UAV_SECONDS,
  falloffDamage,
  headshotDamage,
  outgoingDamage,
  maxHealth,
  penetrationPower,
  regenHealth,
  streakUnlock,
  matchResult,
  reserveAmmo,
  fragCount,
  sprintDuration,
  reloadTime,
  spawnScoreAway,
  stepSprint,
  addRecoilReturn,
  compensateRecoil,
  recoverRecoil,
  slideState,
  stepSlide,
  slideSpeed,
  landingStrength,
  landingDip,
  reloadPose,
  supportHeight,
  stepFall,
} from "./rules.js";
import { buildMap, rayWorld, rayAabbExit, resolveMove, hasLineOfSight, surfaceNormal, rayGround } from "./map.js";
import { createNav } from "./nav.js";
import { createInput } from "./input.js";
import { createEffects } from "./effects.js";
import { createLights, createSky, disposeScene } from "./visuals.js";
import { createSoldiers } from "./soldiers.js";
import { createViewGun } from "./weapons3d.js";
import {
  cleanLoadout,
  cleanName,
  createHistory,
  createLimits,
  createTimeline,
  packFighter,
  packInput,
  seededRandom,
  teamForGuest,
  unpackFighter,
  unpackInput,
} from "./netcode.js";

const EYE_STAND = 1.62;
const EYE_CROUCH = 1.08;
const RADIUS = 0.34;

// Comandi vuoti: in rete la partita continua anche con il menu di pausa aperto.
const IDLE_INPUT = {
  mouse: { down: false, ads: false },
  touch: { active: false, moveX: 0, moveY: 0, fire: false, ads: false, crouch: false, sprint: false },
  consumeLook: () => ({ dx: 0, dy: 0 }),
  consumeTap: () => false,
  consumeKey: () => false,
  pressed: () => false,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

// net: la stanza (room.js) se si gioca in rete, altrimenti niente. start: messaggio d'inizio, solo per l'ospite.
export function startGame({ canvas, settings, loadout, audio, onEnd, onQuit, net = null, start = null, makeRenderer = null }) {
  const isGuest = net?.role === "guest";
  const isHost = net?.role === "host";
  const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 820;
  const renderer = makeRenderer
    ? makeRenderer()
    : new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  // In rete la mappa la sceglie chi crea la stanza.
  const mapInfo = mapById(isGuest ? start.map : isHost ? net.map : settings.map);
  const defense = isGuest ? start.play === "difesa" : isHost ? net.play === "difesa" : settings.play === "difesa";
  const look = { ...GFX, ...mapInfo.look };
  const sky = createSky(scene, look);

  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 120);
  camera.rotation.order = "YXZ";
  scene.add(camera);

  createLights(scene, look);

  const map = buildMap(scene, { mobile, id: mapInfo.id });
  // Chi è ospite non muove i bot: la strada la calcola solo l'host.
  const nav = isGuest
    ? null
    : createNav({
        colliders: map.move,
        bounds: map.bounds,
        radius: RADIUS,
        height: 1.75,
        stepHeight: MOVE.stepHeight,
        climbHeight: (MOVE.jumpVelocity * MOVE.jumpVelocity) / (2 * MOVE.gravity) + MOVE.mantleHeight - 0.1,
        cell: BOT.cell,
        margin: BOT.margin,
        climbCost: BOT.climbCost,
        start: map.blueSpawns[0],
      });
  const input = createInput(canvas, document.getElementById("touch"));
  const debugOn = new URLSearchParams(window.location.search).get("debug") === "1";
  const debugEl = document.getElementById("debug-stats");
  if (debugEl) debugEl.classList.toggle("hidden", !debugOn);
  const hud = {
    hurt: document.getElementById("hurt"),
    flash: document.getElementById("flashbang"),
    minimap: document.getElementById("minimap"),
    scoreBlue: document.getElementById("score-blue"),
    scoreRed: document.getElementById("score-red"),
    timer: document.getElementById("timer"),
    killfeed: document.getElementById("killfeed"),
    streaks: document.getElementById("streaks"),
    hitmarker: document.getElementById("hitmarker"),
    damageArc: document.getElementById("damage-arc"),
    weapon: document.getElementById("weapon-name"),
    ammo: document.getElementById("ammo-count"),
    nades: document.getElementById("nade-count"),
    health: document.getElementById("healthfill"),
    center: document.getElementById("center-msg"),
    respawn: document.getElementById("respawn"),
    scoreboard: document.getElementById("scoreboard"),
    scoreboardBody: document.getElementById("scoreboard-body"),
  };

  const diff = DIFFICULTY[settings.difficulty] || DIFFICULTY.normal;
  const fighters = [];
  const grenades = [];
  const rockets = [];
  const smokes = [];
  const effects = [];
  let nextId = 1;
  let timeLeft = MATCH_SECONDS;
  let scoreBlue = 0;
  let scoreRed = 0;
  let paused = false;
  let ended = false;
  let countdown = 3;
  let uavBlue = 0;
  let uavRed = 0;
  let heli = null;
  let pendingStreak = null;
  let airstrikes = [];
  let now = 0;
  let last = performance.now();
  let raf = 0;
  let footT = 0;
  let showBoard = false;
  let debugShots = 0;
  let freezeBots = false;
  let holdFx = false;
  let hitmarkerT = 0;
  let hitmarkerKill = false;
  let damageArc = null;
  let gunKick = 0;
  let fpsFrames = 0;
  let fpsTime = 0;
  let fpsValue = 0;
  const muzzleWorld = new THREE.Vector3();
  let lastShotEvent = null;
  let slide = slideState();
  let slideDir = { x: 0, z: 0 };
  let touchSprintBefore = false;
  let routeFrame = -1;
  let stepOffset = 0;
  let viewOffset = 0;

  const playerPerks = {
    tier1: loadout.tier1,
    tier2: loadout.tier2,
    tier3: loadout.tier3,
  };

  function weaponState(id, perks) {
    const def = WEAPONS[id];
    return { id, def, mag: def.mag, reserve: reserveAmmo(def, perks) };
  }

  function arsenal(opts, perks) {
    const weapons = [weaponState(opts.primary, perks), weaponState(opts.secondary, perks)];
    if (perks.tier1 === "rpg") {
      const rpg = weaponState("lancia", perks);
      rpg.reserve = 1;
      weapons.push(rpg);
    }
    return weapons;
  }

  function makeFighter(opts) {
    const perks = opts.perks || { tier1: "ammo", tier2: "stopping", tier3: "conditioning" };
    const weapons = arsenal(opts, perks);
    const f = {
      id: opts.id || nextId++,
      name: opts.name,
      team: opts.team,
      isPlayer: !!opts.isPlayer,
      // human: una persona, qui o su un altro dispositivo. remote: dati dell'ospite, solo sull'host.
      human: !!opts.isPlayer,
      remote: null,
      life: 0,
      kit: { primary: opts.primary, secondary: opts.secondary, tactical: opts.tactical || "flash", perks },
      x: 0, y: 0, z: 0,
      yaw: 0, pitch: 0,
      vy: 0,
      grounded: true,
      landT: 0,
      landAmount: 0,
      running: false,
      stuckT: 0,
      health: maxHealth(perks),
      maxHealth: maxHealth(perks),
      alive: true,
      crouch: false,
      ads: false,
      sprinting: false,
      sprintLeft: sprintDuration(perks),
      sprintExhausted: false,
      sprintLocked: false,
      recoilReturn: 0,
      sinceShot: 99,
      raiseT: 0,
      weapons,
      slot: 0,
      reloadT: 0,
      reloadTotal: 0,
      fireCd: 0,
      kills: 0,
      deaths: 0,
      score: 0,
      streak: 0,
      headshots: 0,
      perks,
      tactical: opts.tactical || "flash",
      frags: fragCount(perks),
      tacs: perks.tier1 === "rpg" ? 0 : 1,
      lastDamage: -99,
      respawnAt: 0,
      protectUntil: 0,
      downed: false,
      downedUntil: 0,
      lastStandUsed: false,
      firedAt: -99,
      mesh: null,
      thinkAt: 0,
      targetId: 0,
      waypoint: null,
      route: null,
      seen: null,
      coverUntil: 0,
      reactionUntil: 0,
      strafe: 1,
      wantCover: false,
      streakReady: [],
    };
    if (!f.isPlayer) {
      // Solo posizione e visibilità: il disegno è a istanze, in createSoldiers.
      f.mesh = new THREE.Object3D();
    }
    return f;
  }

  const ownSeat = isGuest ? start.roster.find((r) => r.id === start.you) : null;
  const player = makeFighter({
    id: ownSeat?.id,
    name: net ? net.name : "Tu",
    team: ownSeat ? ownSeat.team : "blue",
    isPlayer: true,
    primary: loadout.primary,
    secondary: loadout.secondary,
    tactical: loadout.tactical,
    perks: playerPerks,
  });
  fighters.push(player);

  const botClasses = [
    { primary: "tempesta", secondary: "p9", tactical: "flash", perks: { tier1: "ammo", tier2: "stopping", tier3: "conditioning" } },
    { primary: "vespa", secondary: "p9", tactical: "stun", perks: { tier1: "ammo", tier2: "sleight", tier3: "deep" } },
    { primary: "muro", secondary: "p9", tactical: "smoke", perks: { tier1: "ammo", tier2: "juggernaut", tier3: "deep" } },
    { primary: "falco", secondary: "duna", tactical: "flash", perks: { tier1: "frag3", tier2: "stopping", tier3: "martyrdom" } },
    { primary: "lince", secondary: "duna", tactical: "flash", perks: { tier1: "ammo", tier2: "stopping", tier3: "laststand" } },
    { primary: "scirocco", secondary: "p9", tactical: "stun", perks: { tier1: "ammo", tier2: "sleight", tier3: "conditioning" } },
  ];

  if (isGuest) {
    fighters.length = 0;
    for (const seat of start.roster) {
      if (seat.id === player.id) fighters.push(player);
      else fighters.push(makeFighter({ id: seat.id, name: cleanName(seat.name), team: seat.team, ...kitOf(seat.kit) }));
    }
    for (const f of fighters) {
      const seat = start.roster.find((r) => r.id === f.id);
      f.human = !!seat.human;
      if (defense) markDefenseSeat(f, seat);
    }
    if (defense) markDefenseSeat(player, start.roster.find((r) => r.id === player.id) || { seat: 0 });
  } else if (defense) {
    player.team = "blue";
    player.defenseSeat = 0;
    player.human = true;
    for (let i = 1; i < DEFENSE.maxPlayers; i++) {
      const seat = makeFighter({ name: `Posto ${i + 1}`, team: "blue", ...botClasses[i] });
      seat.human = false;
      seat.defenseSeat = i;
      seat.alive = false;
      seat.respawnAt = Infinity;
      if (seat.mesh) seat.mesh.visible = false;
      fighters.push(seat);
    }
    for (let i = 0; i < DEFENSE.enemySlots; i++) {
      const foe = makeFighter({ name: "Nemico", team: "red", ...botClasses[i % botClasses.length] });
      foe.defense = true;
      foe.alive = false;
      foe.respawnAt = Infinity;
      if (foe.mesh) foe.mesh.visible = false;
      fighters.push(foe);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const c = botClasses[i];
      fighters.push(makeFighter({ name: BOT_NAMES[i], team: "blue", ...c }));
    }
    for (let i = 0; i < 6; i++) {
      const c = botClasses[i];
      fighters.push(makeFighter({ name: BOT_NAMES[i + 5], team: "red", ...c }));
    }
  }

  function markDefenseSeat(f, seat) {
    if (f.team === "red") {
      f.defense = true;
      f.defenseKind = seat?.kind || null;
      f.defenseScale = DEFENSE.scale[f.defenseKind] || 1;
    } else {
      f.defenseSeat = Number.isInteger(seat?.seat) ? seat.seat : 0;
    }
  }

  const soldiers = createSoldiers(scene, fighters, net ? Object.values(WEAPONS) : null);
  const gun = createViewGun();
  gun.userData.show(WEAPONS[loadout.primary]);
  camera.add(gun);
  const fx = createEffects(scene, { mobile, playerId: player.id });

  // --- Rete ---
  // L'host raccoglie qui gli eventi (spari, granate, uccisioni...) e li manda a fine fotogramma.
  const inbox = [];
  const timeline = isGuest ? createTimeline() : null;
  const history = isHost ? createHistory() : null;
  const commands = [];
  const later = [];
  let sendT = 0;
  let quietT = 0;
  const r2 = (v) => Math.round(v * 100) / 100;

  function kitOf(raw) {
    const c = cleanLoadout(raw);
    return { primary: c.primary, secondary: c.secondary, tactical: c.tactical, perks: { tier1: c.tier1, tier2: c.tier2, tier3: c.tier3 } };
  }

  function flatKit(kit) {
    return { primary: kit.primary, secondary: kit.secondary, tactical: kit.tactical, ...kit.perks };
  }

  const humans = () => fighters.filter((f) => f.remote);

  // Evento visibile a tutti. L'ospite lo mostra insieme allo stato dello stesso istante.
  function announce(type, data, except = null) {
    if (!isHost) return;
    for (const f of humans()) if (f !== except) f.remote.out.push([type, r2(now), ...data]);
  }

  // Evento per una persona sola, da applicare subito.
  function tell(f, type, ...data) {
    if (f.remote) f.remote.out.push([type, 0, ...data]);
  }

  // Cambia armi e vantaggi di un soldato: serve quando una persona prende il posto di un bot o lo lascia.
  function equip(f, kit) {
    f.kit = kit;
    f.perks = kit.perks;
    f.tactical = kit.tactical;
    f.weapons = arsenal(kit, kit.perks);
    f.slot = 0;
    f.reloadT = 0;
    f.maxHealth = maxHealth(kit.perks);
    f.health = Math.min(f.health, f.maxHealth);
    f.frags = fragCount(kit.perks);
    f.tacs = kit.perks.tier1 === "rpg" ? 0 : 1;
  }

  function roster() {
    return fighters.map((f) => ({
      id: f.id, name: f.name, team: f.team, human: f.human, kit: flatKit(f.kit),
      ...(defense ? { seat: f.defenseSeat, kind: f.defenseKind || null } : {}),
    }));
  }

  function joinGuest(guest) {
    if (ended || humans().some((f) => f.remote.guest === guest)) return;
    const count = (team) => fighters.filter((f) => f.human && f.team === team).length;
    const team = defense ? "blue" : teamForGuest(net.mode, count("blue"), count("red"));
    const seat = defense
      ? fighters.find((f) => f.team === "blue" && !f.human && !f.isPlayer)
      : fighters.find((f) => f.team === team && !f.human);
    if (!seat) return;
    seat.bot = { name: seat.name, kit: seat.kit };
    seat.name = guest.name;
    seat.human = true;
    seat.kills = 0;
    seat.deaths = 0;
    seat.score = 0;
    seat.headshots = 0;
    seat.downed = false;
    seat.targetId = 0;
    seat.running = false;
    equip(seat, kitOf(guest.loadout));
    seat.remote = { guest, out: [], goal: { x: 0, y: 0, z: 0 }, limits: createLimits(Math.max(FX.sprintSpeed, MOVE.slideStartSpeed)) };
    net.send(guest, { k: "start", you: seat.id, map: mapInfo.id, play: defense ? "difesa" : "tdm", roster: roster() });
    if (defense) {
      enterField(seat, defenseSpawn(seat.defenseSeat ?? 0));
      difesa?.setPlayers(fighters.filter((f) => f.human).length);
    } else spawnFighter(seat);
    // Ciò che è già in corso, per chi entra a partita iniziata.
    for (const s of smokes) tell(seat, "sm", s.x, s.z, r2(s.until - now));
    if (heli) tell(seat, "he", heli.team, r2(heli.until - now), r2(heli.angle));
    if (now < uavBlue) tell(seat, "uv", "blue", r2(uavBlue - now));
    if (now < uavRed) tell(seat, "uv", "red", r2(uavRed - now));
    announce("ro", [roster()], seat);
    if (countdown <= 0) feed(`${seat.name} è entrato in partita`);
  }

  function leaveGuest(guest) {
    const seat = humans().find((f) => f.remote.guest === guest);
    if (!seat || ended) return;
    const name = seat.name;
    seat.remote = null;
    seat.human = false;
    if (defense) {
      seat.alive = false;
      seat.respawnAt = Infinity;
      if (seat.mesh) seat.mesh.visible = false;
      difesa?.setPlayers(Math.max(1, fighters.filter((f) => f.human).length));
      announce("ro", [roster()]);
      feed(`${name} è uscito`);
      return;
    }
    seat.name = seat.bot.name;
    seat.waypoint = null;
    seat.streakReady = [];
    seat.ads = false;
    seat.crouch = false;
    seat.sprinting = false;
    equip(seat, seat.bot.kit);
    announce("ro", [roster()]);
    feed(`${name} è uscito: al suo posto un bot`);
  }

  const link = {
    join: joinGuest,
    leave: leaveGuest,
    message: isHost ? (guest, msg) => inbox.push([guest, msg]) : (msg) => inbox.push(msg),
  };

  function eyeHeight(f) {
    if (f.downed) return 0.45;
    return f.crouch ? EYE_CROUCH : EYE_STAND;
  }

  function bodyHeight(f) {
    if (f.downed) return 0.7;
    return f.crouch ? 1.2 : 1.75;
  }

  function currentWeapon(f) {
    return f.weapons[f.slot];
  }

  function feed(text) {
    announce("fd", [text]);
    const row = document.createElement("div");
    row.textContent = text;
    hud.killfeed.prepend(row);
    while (hud.killfeed.children.length > 5) hud.killfeed.lastChild.remove();
    setTimeout(() => row.remove(), 4500);
  }

  function center(text, ms = 1400) {
    hud.center.textContent = text;
    clearTimeout(center._t);
    center._t = setTimeout(() => {
      if (hud.center.textContent === text) hud.center.textContent = "";
    }, ms);
  }

  function spawnFighter(f) {
    const enemies = fighters.filter((o) => o.team !== f.team);
    const spots = f.team === "blue" ? map.blueSpawns : map.redSpawns;
    const mates = fighters.filter((o) => o.team === f.team && o !== f && o.alive);
    let spot = spawnScoreAway(spots, enemies);
    let best = -Infinity;
    for (const candidate of spots) {
      let nearestEnemy = Infinity;
      for (const enemy of enemies) {
        if (!enemy.alive) continue;
        nearestEnemy = Math.min(nearestEnemy, Math.hypot(candidate.x - enemy.x, candidate.z - enemy.z));
      }
      let nearestMate = Infinity;
      for (const mate of mates) {
        nearestMate = Math.min(nearestMate, Math.hypot(candidate.x - mate.x, candidate.z - mate.z));
      }
      const score = nearestEnemy + Math.min(nearestMate, 6) * 2;
      if (score > best) {
        best = score;
        spot = candidate;
      }
    }
    enterField(f, spot);
  }

  // Rimette in campo un soldato in un punto dato: l'ospite lo usa con il punto scelto dall'host.
  function enterField(f, spot) {
    f.life += 1;
    f.x = spot.x;
    f.z = spot.z;
    f.y = 0;
    f.vy = 0;
    f.grounded = true;
    f.landT = 0;
    f.landAmount = 0;
    f.running = false;
    f.stuckT = 0;
    f.waypoint = null;
    f.route = null;
    f.seen = null;
    f.wantCover = false;
    f.yaw = f.team === "blue" ? 0 : Math.PI;
    f.pitch = 0;
    f.alive = true;
    f.downed = false;
    f.lastStandUsed = false;
    f.crouch = false;
    f.health = f.maxHealth;
    f.slot = 0;
    f.reloadT = 0;
    f.fireCd = 0;
    f.streak = 0;
    f.streakReady = [];
    f.protectUntil = now + 2;
    f.lastDamage = -99;
    f.sprintLeft = sprintDuration(f.perks);
    f.sprintExhausted = false;
    f.sprintLocked = false;
    f.sprinting = false;
    f.recoilReturn = 0;
    f.sinceShot = 99;
    f.raiseT = 0;
    for (const w of f.weapons) {
      w.mag = w.def.mag;
      w.reserve = w.def.id === "lancia" ? 1 : reserveAmmo(w.def, f.perks);
    }
    f.frags = fragCount(f.perks);
    f.tacs = f.perks.tier1 === "rpg" ? 0 : 1;
    if (f.mesh) f.mesh.visible = true;
    if (f.remote) {
      f.remote.goal = { x: f.x, y: f.y, z: f.z };
      tell(f, "sp", f.life, f.x, f.z);
    }
    if (f.isPlayer) {
      slide = slideState();
      stepOffset = 0;
      viewOffset = 0;
      hud.respawn.classList.add("hidden");
      gun.visible = true;
    }
  }

  const baseSpot = defense ? defenseBase() : null;
  const defenseGates = defense ? defenseGateList(baseSpot) : [];
  let difesa = null;
  let difesaView = null;
  let difesaSend = 0;
  if (defense) placeDefenseBase(baseSpot);

  if (isGuest) for (const f of fighters) f.alive = false;
  else if (defense) {
    enterField(player, defenseSpawn(player.defenseSeat ?? 0));
    for (const f of fighters) {
      if (f === player || f.team !== "blue") continue;
      f.alive = false;
      if (f.mesh) f.mesh.visible = false;
    }
  } else for (const f of fighters) spawnFighter(f);

  function blockedAt(x, z) {
    const r = 0.45;
    return map.move.some((c) => x + r > c.minx && x - r < c.maxx && z + r > c.minz && z - r < c.maxz && c.maxy > 0.5 && c.miny < 1.4);
  }

  function defenseBase() {
    const spots = map.blueSpawns;
    const x = spots.reduce((s, p) => s + p.x, 0) / spots.length;
    const z = spots.reduce((s, p) => s + p.z, 0) / spots.length;
    if (!blockedAt(x, z)) return { x, z };
    return spots.find((p) => !blockedAt(p.x, p.z)) || spots[0];
  }

  function defenseSpawn(seat = 0) {
    const ring = [
      { x: 0, z: 2.3 },
      { x: -2.3, z: 1.5 },
      { x: 2.3, z: 1.5 },
      { x: 0, z: -2.3 },
    ];
    const start = ((seat % ring.length) + ring.length) % ring.length;
    const spots = [...ring.slice(start), ...ring.slice(0, start), { x: 0, z: 0 }]
      .map((o) => ({ x: baseSpot.x + o.x, z: baseSpot.z + o.z }));
    return spots.find((p) => !blockedAt(p.x, p.z)) || baseSpot;
  }

  function defenseGateList(base) {
    const found = [];
    for (let x = map.bounds.minx + 2; x <= map.bounds.maxx - 2; x += 2) {
      for (let z = map.bounds.minz + 2; z <= map.bounds.maxz - 2; z += 2) {
        const d = Math.hypot(x - base.x, z - base.z);
        if (d < DEFENSE.gateDistance || blockedAt(x, z)) continue;
        if (hasLineOfSight(base.x, 1.6, base.z, x, 1.6, z, map.bullets)) continue;
        found.push({ x, z, d });
      }
    }
    found.sort((a, b) => b.d - a.d);
    const gates = [];
    for (const p of found) {
      if (gates.every((g) => Math.hypot(g.x - p.x, g.z - p.z) > 10)) gates.push(p);
      if (gates.length === 3) break;
    }
    return gates.length === 3 ? gates : map.redSpawns.slice(0, 3);
  }

  function placeDefenseBase(base) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.3), new THREE.MeshLambertMaterial({ color: 0x8a6238 }));
    crate.position.set(base.x, 0.55, base.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), new THREE.MeshLambertMaterial({ color: 0xd8c09a }));
    pole.position.set(base.x, 1.7, base.z);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.04), new THREE.MeshLambertMaterial({ color: 0x3d7ec4 }));
    flag.position.set(base.x + 0.48, 2.5, base.z);
    scene.add(crate, pole, flag);
  }

  function addScore(team, amount) {
    if (team === "blue") scoreBlue += amount;
    else scoreRed += amount;
  }

  function lowerGun() {
    gun.visible = false;
    player.recoilReturn = 0;
    player.raiseT = 0;
    input.exitLock();
  }

  function streakReadyText(kind) {
    return kind === "uav" ? "Ricognitore pronto" : kind === "airstrike" ? "Attacco aereo pronto" : "Elicottero pronto";
  }

  function killFighter(victim, killer, weaponName, head) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.downed = false;
    victim.deaths += 1;
    victim.respawnAt = defense ? (victim.defense ? Infinity : now + RESPAWN) : now + RESPAWN_SECONDS;
    if (defense && !isGuest) {
      if (victim.defense && victim.waveId) difesa?.enemyDied(victim.waveId);
      else if (victim.human || victim.isPlayer) difesa?.playerDied(victim.defenseSeat ?? 0);
    }
    victim.streak = 0;
    victim.streakReady = [];
    if (victim.mesh) victim.mesh.visible = false;
    if (victim.isPlayer) lowerGun();
    if (victim.perks.tier3 === "martyrdom") {
      spawnGrenade(victim, "frag", true);
    }
    if (killer && killer !== victim && killer.team !== victim.team) {
      killer.kills += 1;
      killer.score += SCORE_PER_KILL;
      killer.streak += 1;
      if (head) killer.headshots += 1;
      addScore(killer.team, SCORE_PER_KILL);
      const unlock = streakUnlock(killer.streak);
      if (unlock) {
        killer.streakReady.push(unlock);
        if (killer.isPlayer) {
          audio.streak();
          center(streakReadyText(unlock));
        } else if (killer.human) {
          tell(killer, "st", unlock);
        } else {
          useStreak(killer, unlock, killer.x, killer.z);
          killer.streakReady = killer.streakReady.filter((s) => s !== unlock);
        }
      }
      feed(`${killer.name}  [${weaponName}]  ${victim.name}${head ? "  · testa" : ""}`);
      if (killer.isPlayer) {
        audio.kill();
        hitmarkerKill = true;
        hitmarkerT = FX.hitmarkerKill;
      }
      tell(killer, "kl");
    } else {
      feed(`${victim.name} è caduto`);
    }
  }

  function showHurt(from) {
    audio.hurt();
    hud.hurt.style.opacity = String(clamp(0.25 + (1 - player.health / player.maxHealth) * 0.7, 0.2, 0.9));
    if (from) damageArc = { x: from.x, z: from.z, life: FX.damageArcSeconds };
  }

  function hurt(victim, amount, killer, weaponName, head) {
    if (isGuest || !victim.alive || now < victim.protectUntil) return;
    victim.health -= amount;
    victim.lastDamage = now;
    if (victim.isPlayer) showHurt(killer);
    tell(victim, "hu", Math.round(victim.health), killer ? r2(killer.x) : null, killer ? r2(killer.z) : null);
    if (victim.health <= 0) {
      if (victim.perks.tier3 === "laststand" && !victim.lastStandUsed && !victim.downed) {
        victim.health = 1;
        victim.downed = true;
        victim.downedUntil = now + 7;
        victim.slot = Math.min(1, victim.weapons.length - 1);
        victim.lastStandUsed = true;
        if (victim.isPlayer) center("Ultima resistenza");
        return;
      }
      killFighter(victim, killer, weaponName, head);
    }
  }

  function spawnGrenade(owner, kind, dropped = false) {
    // L'ospite chiede la granata all'host, che la lancia e la mostra a tutti.
    if (isGuest) {
      commands.push([kind === "frag" ? "g" : "t"]);
      return;
    }
    const dir = new THREE.Vector3(-Math.sin(owner.yaw), 0.28, -Math.cos(owner.yaw));
    const g = {
      kind,
      x: owner.x,
      y: owner.y + (dropped ? 0.4 : eyeHeight(owner) - 0.1),
      z: owner.z,
      vx: dropped ? (Math.random() - 0.5) * 1.5 : dir.x * 12,
      vy: dropped ? 2 : 4.2,
      vz: dropped ? (Math.random() - 0.5) * 1.5 : dir.z * 12,
      fuse: dropped ? 1.6 : kind === "frag" ? 2.4 : 1.7,
    };
    addGrenade(g, owner.team, owner.id);
    announce("gr", [kind, r2(g.x), r2(g.y), r2(g.z), r2(g.vx), r2(g.vy), r2(g.vz), g.fuse]);
  }

  function addGrenade(g, team, ownerId) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 8),
      new THREE.MeshLambertMaterial({ color: g.kind === "frag" ? 0x3d4a32 : g.kind === "smoke" ? 0x888888 : 0xd8d2c4 })
    );
    grenades.push({ ...g, team, ownerId, mesh });
    scene.add(mesh);
  }

  function addRocket(r, owner) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshLambertMaterial({ color: 0x333333 }));
    rockets.push({ ...r, owner, mesh });
    scene.add(mesh);
  }

  function showExplosion(x, y, z) {
    audio.explode({ x, y: Math.max(y, 0.5), z });
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.85 })
    );
    flash.position.set(x, y, z);
    scene.add(flash);
    effects.push({ mesh: flash, life: 0.25, grow: 8 });
  }

  function explodeAt(x, y, z, radius, damage, owner, name) {
    if (isGuest) return;
    showExplosion(x, y, z);
    announce("bm", [r2(x), r2(y), r2(z)]);
    for (const f of fighters) {
      if (!f.alive || f.team === owner.team) continue;
      const d = Math.hypot(f.x - x, f.y + 1 - y, f.z - z);
      if (d > radius) continue;
      if (!hasLineOfSight(x, y + 0.2, z, f.x, f.y + 1, f.z, map.bullets)) continue;
      hurt(f, damage * (1 - d / radius), owner, name, false);
    }
  }

  function showSmoke(x, z, seconds) {
    audio.smoke({ x, y: 0.5, z });
    const cloud = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 10, 10),
      new THREE.MeshLambertMaterial({ color: 0xcfc8bc, transparent: true, opacity: 0.55 })
    );
    cloud.position.set(x, 1.2, z);
    scene.add(cloud);
    smokes.push({ mesh: cloud, until: now + seconds, x, z });
  }

  function applyTactical(g) {
    if (isGuest) return;
    for (const f of fighters) {
      if (!f.alive || f.team === g.team) continue;
      const d = Math.hypot(f.x - g.x, f.z - g.z);
      if (d > 9) continue;
      if (g.kind === "flash") {
        const to = Math.atan2(-(g.x - f.x), -(g.z - f.z));
        let diffYaw = Math.abs(Math.atan2(Math.sin(to - f.yaw), Math.cos(to - f.yaw)));
        const facing = diffYaw < 1.2;
        f.flashedUntil = now + (facing ? 2.6 : 0.8);
        tell(f, "fl", facing);
        if (f.isPlayer) {
          hud.flash.style.opacity = facing ? "0.95" : "0.35";
          if (facing) audio.ring();
        }
      } else if (g.kind === "stun") {
        f.stunnedUntil = now + 2.4;
        tell(f, "sn");
      }
    }
    if (g.kind === "smoke") {
      showSmoke(g.x, g.z, 10);
      announce("sm", [r2(g.x), r2(g.z), 10]);
    } else {
      audio.bang({ x: g.x, y: 0.5, z: g.z });
      announce("bg", [r2(g.x), r2(g.z)]);
    }
  }

  function losBlockedBySmoke(ax, az, bx, bz) {
    for (const s of smokes) {
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const t = clamp(((s.x - ax) * dx + (s.z - az) * dz) / (len * len), 0, 1);
      const px = ax + dx * t;
      const pz = az + dz * t;
      if (Math.hypot(px - s.x, pz - s.z) < 2.3) return true;
    }
    return false;
  }

  // random: dispersione ripetibile per gli spari in rete. poseOf: dove colpire ciascuno (di norma dov'è adesso).
  function fireHitscan(shooter, weapon, origin, dir, spread, random = Math.random, poseOf = (f) => f) {
    const pellets = weapon.def.pellets;
    let hitAny = false;
    let killed = false;
    const pelletOut = [];
    for (let p = 0; p < pellets; p++) {
      const sx = dir.x + (random() - 0.5) * spread;
      const sy = dir.y + (random() - 0.5) * spread;
      const sz = dir.z + (random() - 0.5) * spread;
      const len = Math.hypot(sx, sy, sz) || 1;
      let dx = sx / len;
      let dy = sy / len;
      let dz = sz / len;
      let ox = origin.x;
      let oy = origin.y;
      let oz = origin.z;
      let damageScale = 1;
      let pen = penetrationPower(weapon.def.pen, shooter.perks);
      let traveled = 0;
      const impacts = [];
      let end = null;
      for (let step = 0; step < 4; step++) {
        let bestF = null;
        let bestT = 90;
        let head = false;
        for (const f of fighters) {
          if (!f.alive || f.id === shooter.id || f.team === shooter.team) continue;
          const pose = poseOf(f);
          const hx = pose.x;
          const hy = pose.y + (pose.downed ? 0.4 : pose.crouch ? 1.05 : 1.52);
          const hz = pose.z;
          const toHead = raySphere(ox, oy, oz, dx, dy, dz, hx, hy, hz, 0.2);
          const body = rayBody(ox, oy, oz, dx, dy, dz, pose);
          let t = null;
          let isHead = false;
          if (toHead !== null && (body === null || toHead <= body)) {
            t = toHead;
            isHead = true;
          } else if (body !== null) t = body;
          if (t !== null && t < bestT) {
            bestT = t;
            bestF = f;
            head = isHead;
          }
        }
        const world = rayWorld(ox, oy, oz, dx, dy, dz, map.bullets, bestT);
        if (world && (!bestF || world.t < bestT)) {
          traveled += world.t;
          const normal = surfaceNormal(world.collider, world.x, world.y, world.z);
          impacts.push({
            x: world.x,
            y: world.y,
            z: world.z,
            nx: normal.x,
            ny: normal.y,
            nz: normal.z,
            surface: world.collider.surface || "wall",
          });
          if (world.collider.thin && pen > 0) {
            pen -= 1;
            damageScale *= 0.62;
            const exit = rayAabbExit(ox, oy, oz, dx, dy, dz, world.collider);
            const leave = Math.max(world.t + 0.05, exit + 0.04);
            ox += dx * leave;
            oy += dy * leave;
            oz += dz * leave;
            traveled += leave - world.t;
            continue;
          }
          end = { x: world.x, y: world.y, z: world.z };
          break;
        }
        if (bestF) {
          traveled += bestT;
          let dmg = falloffDamage(weapon.def.damage, traveled, weapon.def.rangeStart, weapon.def.rangeEnd, weapon.def.minDamage);
          dmg = headshotDamage(dmg, weapon.def.headMult, head);
          dmg = outgoingDamage(dmg, shooter.perks) * damageScale;
          if (!shooter.human) dmg *= diff.damage;
          const before = bestF.alive;
          hurt(bestF, dmg, shooter, weapon.def.name, head);
          hitAny = true;
          if (before && !bestF.alive) killed = true;
          end = { x: ox + dx * bestT, y: oy + dy * bestT, z: oz + dz * bestT };
          impacts.push({
            x: end.x,
            y: end.y,
            z: end.z,
            nx: -dx,
            ny: -dy,
            nz: -dz,
            surface: "flesh",
          });
        }
        break;
      }
      if (!end) {
        const remain = Math.max(0, FX.tracerRange - traveled);
        end = { x: ox + dx * remain, y: oy + dy * remain, z: oz + dz * remain };
      }
      const groundT = rayGround(origin.y, dy, FX.tracerRange);
      if (groundT !== null) {
        const endDist = Math.hypot(end.x - origin.x, end.y - origin.y, end.z - origin.z);
        if (groundT < endDist - 0.001) {
          end = { x: origin.x + dx * groundT, y: 0, z: origin.z + dz * groundT };
          impacts.push({ x: end.x, y: 0.01, z: end.z, nx: 0, ny: 1, nz: 0, surface: "earth" });
        }
      }
      pelletOut.push({ end, impacts });
    }
    return { hitAny, killed, pellets: pelletOut };
  }

  function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const lx = ox - cx;
    const ly = oy - cy;
    const lz = oz - cz;
    const b = lx * dx + ly * dy + lz * dz;
    const c = lx * lx + ly * ly + lz * lz - r * r;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : null;
  }

  function rayBody(ox, oy, oz, dx, dy, dz, f) {
    const h = bodyHeight(f);
    const box = {
      minx: f.x - 0.28,
      maxx: f.x + 0.28,
      miny: f.y + 0.15,
      maxy: f.y + h - 0.22,
      minz: f.z - 0.22,
      maxz: f.z + 0.22,
    };
    const t = rayAabbLocal(ox, oy, oz, dx, dy, dz, box);
    return t;
  }

  function rayAabbLocal(ox, oy, oz, dx, dy, dz, b) {
    let tmin = 0;
    let tmax = 90;
    const axes = [
      [ox, dx, b.minx, b.maxx],
      [oy, dy, b.miny, b.maxy],
      [oz, dz, b.minz, b.maxz],
    ];
    for (const [o, d, min, max] of axes) {
      if (Math.abs(d) < 1e-8) {
        if (o < min || o > max) return null;
      } else {
        let t1 = (min - o) / d;
        let t2 = (max - o) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    return tmin;
  }

  function tryShoot(f) {
    if (!f.alive || f.reloadT > 0 || f.fireCd > 0) return;
    if (f.flashedUntil && now < f.flashedUntil && !f.human) return;
    const w = currentWeapon(f);
    if (w.mag <= 0) {
      if (f.isPlayer) audio.empty();
      startReload(f);
      return;
    }
    w.mag -= 1;
    f.fireCd = 60 / w.def.rpm;
    f.firedAt = now;
    debugShots += 1;
    const origin = { x: f.x, y: f.y + eyeHeight(f) - (f.isPlayer ? viewOffset : 0), z: f.z };
    const dir = {
      x: -Math.sin(f.yaw) * Math.cos(f.pitch),
      y: Math.sin(f.pitch),
      z: -Math.cos(f.yaw) * Math.cos(f.pitch),
    };
    if (w.def.explosive) {
      if (isGuest) sendShot(f, origin, 0);
      else launchRocket(f, origin, dir);
      if (f.isPlayer) audio.shoot("lancia");
      return;
    }
    const spread = shotSpread(f, w);
    const seed = isGuest ? (Math.random() * 4294967296) >>> 0 : 0;
    if (isGuest) sendShot(f, origin, seed);
    if (f.isPlayer) {
      audio.shoot(w.def.id);
      const rise = w.def.recoil * (f.ads ? 0.55 : 1);
      f.pitch += rise;
      f.yaw += (Math.random() - 0.5) * w.def.recoil * 0.6;
      f.recoilReturn = addRecoilReturn(f.recoilReturn, rise);
      f.sinceShot = 0;
      gunKick = 1;
    } else audio.shoot(w.def.id, mouth(f));
    const result = fireHitscan(f, w, origin, dir, spread, isGuest ? seededRandom(seed) : Math.random);
    publishShot(f, w, result);
    // Per l'ospite il segno del colpo arriva dall'host, che decide.
    if (f.isPlayer && !isGuest && result.hitAny) markHit(result.killed);
  }

  function shotSpread(f, w) {
    let spread = f.ads ? w.def.adsSpread : w.def.spread;
    if (f.crouch) spread *= 0.75;
    if (f.sprinting) spread *= 1.6;
    if (!f.human) spread += diff.spread;
    return spread;
  }

  function launchRocket(f, origin, dir) {
    const r = {
      x: origin.x + dir.x, y: origin.y + dir.y, z: origin.z + dir.z,
      vx: dir.x * 28, vy: dir.y * 28, vz: dir.z * 28,
    };
    addRocket(r, f);
    if (!f.isPlayer) audio.shoot("lancia", mouth(f));
    announce("rk", [f.id, r2(r.x), r2(r.y), r2(r.z), r2(r.vx), r2(r.vy), r2(r.vz)]);
  }

  // Scia, lampo, impatti e suoni di uno sparo già calcolato.
  function publishShot(f, w, result) {
    const muzzle = f.isPlayer ? readPlayerMuzzle() : botMuzzle(f);
    const impacts = [];
    const ends = [];
    for (const pellet of result.pellets) {
      ends.push(pellet.end);
      for (const impact of pellet.impacts) impacts.push(impact);
    }
    if (isHost) {
      const flat = impacts.map((i) => [r2(i.x), r2(i.y), r2(i.z), r2(i.nx), r2(i.ny), r2(i.nz), i.surface]);
      announce("sh", [f.id, w.def.id, ends.map((e) => [r2(e.x), r2(e.y), r2(e.z)]), flat], f);
    }
    showShot({ shooterId: f.id, weaponType: w.def.type, muzzle, ends, impacts });
  }

  function showShot(event) {
    const { impacts } = event;
    lastShotEvent = event;
    fx.playShot(event);
    for (const impact of impacts) audio.impact(impact.surface, impact);
    const shooter = fighters.find((f) => f.id === event.shooterId);
    if (player.alive && shooter && shooter.team !== player.team) for (const end of event.ends) passBy(event.muzzle, end);
  }

  // Un colpo nemico che sfiora la testa si sente fischiare, dal lato in cui passa.
  function passBy(a, b) {
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const long = d.x * d.x + d.y * d.y + d.z * d.z;
    const c = camera.position;
    const k = ((c.x - a.x) * d.x + (c.y - a.y) * d.y + (c.z - a.z) * d.z) / (long || 1);
    if (k < 0.1 || k > 1) return;
    const p = { x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k };
    if (Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < AUDIO.whizDistance) audio.whiz(p);
  }

  const mouth = (f) => ({ x: f.x, y: f.y + 1.3, z: f.z });

  // --- Orecchie del giocatore, passi di tutti, ricarica pezzo per pezzo ---

  // I ripari bassi e sottili non attutiscono; muri e veicoli sì.
  const soundWalls = map.bullets.filter((b) => !b.thin);
  const soundBlocked = (p) => !hasLineOfSight(camera.position.x, camera.position.y, camera.position.z, p.x, p.y, p.z, soundWalls);
  const walked = new Map();
  let indoors = false;
  let roofCheck = 0;
  let reloadDone = 0;
  let rotorT = 0;

  const floorOf = (f) => (f.y > 0.3 ? "wood" : map.floorAt(f.x, f.z));

  function worldSounds(dt) {
    const c = camera.position;
    roofCheck -= dt;
    if (roofCheck <= 0) {
      roofCheck = 0.15;
      indoors = !!rayWorld(c.x, c.y, c.z, 0, 1, 0, map.bullets, 8);
    }
    audio.listen({ x: c.x, y: c.y, z: c.z, yaw: player.yaw, pitch: player.pitch }, indoors, soundBlocked);

    for (const f of fighters) {
      if (f.isPlayer) continue;
      const w = walked.get(f) || { x: f.x, z: f.z, sum: 0 };
      walked.set(f, w);
      const d = Math.hypot(f.x - w.x, f.z - w.z);
      w.x = f.x;
      w.z = f.z;
      // Rientro in campo, salto o fermo: niente passi.
      if (!f.alive || !f.grounded || d > 1 || dt <= 0) continue;
      const run = d / dt > 5;
      w.sum += d;
      if (w.sum < (run || f.running ? AUDIO.runStride : AUDIO.walkStride)) continue;
      w.sum = 0;
      const quiet = (f.team === player.team ? AUDIO.mateSteps : 1) * (f.crouch ? 0.3 : 1);
      audio.foot(floorOf(f), run || f.running, { x: f.x, y: f.y + 0.9, z: f.z }, quiet);
    }

    const part = player.alive && player.reloadT > 0 ? 1 - player.reloadT / player.reloadTotal : 0;
    for (const [at, name] of RELOAD_SOUNDS[currentWeapon(player).def.id] || RELOAD_SOUNDS.mag) {
      if (reloadDone < at && part >= at) audio.reload(name);
    }
    reloadDone = part;

    rotorT -= dt;
    if (heli && rotorT <= 0) {
      rotorT = 0.115;
      audio.rotor(heli.mesh.position);
    }
  }

  function markHit(killed) {
    audio.hit();
    if (killed) {
      hitmarkerKill = true;
      hitmarkerT = FX.hitmarkerKill;
    } else if (!hitmarkerKill || hitmarkerT <= 0) {
      hitmarkerKill = false;
      hitmarkerT = FX.hitmarkerHit;
    }
  }

  function readPlayerMuzzle() {
    camera.updateMatrixWorld(true);
    gun.updateMatrixWorld(true);
    if (!gun.visible) {
      const dirX = -Math.sin(player.yaw) * Math.cos(player.pitch);
      const dirY = Math.sin(player.pitch);
      const dirZ = -Math.cos(player.yaw) * Math.cos(player.pitch);
      return {
        x: camera.position.x + dirX * 0.45,
        y: camera.position.y + dirY * 0.45 - 0.12,
        z: camera.position.z + dirZ * 0.45,
      };
    }
    gun.userData.muzzle.getWorldPosition(muzzleWorld);
    return { x: muzzleWorld.x, y: muzzleWorld.y, z: muzzleWorld.z };
  }

  function botMuzzle(f) {
    return {
      x: f.x - Math.sin(f.yaw) * 0.42,
      y: f.y + eyeHeight(f) - 0.16,
      z: f.z - Math.cos(f.yaw) * 0.42,
    };
  }

  function startReload(f) {
    const w = currentWeapon(f);
    if (f.reloadT > 0 || w.mag >= w.def.mag || w.reserve <= 0) return;
    f.reloadT = reloadTime(w.def.reload, f.perks);
    f.reloadTotal = f.reloadT;
  }

  function finishReload(f) {
    const w = currentWeapon(f);
    const need = w.def.mag - w.mag;
    const take = Math.min(need, w.reserve);
    w.mag += take;
    w.reserve -= take;
    f.reloadT = 0;
  }

  function showHeli(team, owner, seconds, angle) {
    if (heli) {
      scene.remove(heli.mesh);
    }
    const mesh = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.6), new THREE.MeshLambertMaterial({ color: 0x3a4034 }));
    const rotor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 0.12), new THREE.MeshLambertMaterial({ color: 0x222222 }));
    rotor.position.y = 0.35;
    mesh.add(body, rotor);
    scene.add(mesh);
    heli = { team, owner, mesh, rotor, until: now + seconds, fireAt: 0, angle };
  }

  function useStreak(f, kind, x, z) {
    if (kind === "uav") {
      if (f.team === "blue") uavBlue = now + UAV_SECONDS;
      else uavRed = now + UAV_SECONDS;
      feed(`${f.name} ha chiamato un ricognitore`);
      announce("uv", [f.team, UAV_SECONDS]);
      if (player.team === f.team) center("Ricognitore in volo");
    } else if (kind === "airstrike") {
      const tx = x ?? (f.team === "blue" ? 0 : 0);
      const tz = z ?? (Math.random() * 20 - 10);
      airstrikes.push({ team: f.team, owner: f, x: tx, z: tz, at: now + 1.6, left: 5 });
      feed(`${f.name} ha chiamato un attacco aereo`);
    } else if (kind === "heli") {
      showHeli(f.team, f, 36, 0);
      announce("he", [f.team, 36, 0]);
      feed(`${f.name} ha chiamato un elicottero`);
    }
  }

  function activatePlayerStreak() {
    if (!player.streakReady.length) return;
    const kind = player.streakReady[0];
    if (kind === "airstrike") {
      pendingStreak = "airstrike";
      document.getElementById("airstrike").classList.remove("hidden");
      drawStrikeMap();
      input.exitLock();
      paused = true;
      return;
    }
    if (isGuest) {
      commands.push(["k", kind, 0, 0]);
      return;
    }
    player.streakReady.shift();
    useStreak(player, kind);
  }

  function drawStrikeMap() {
    const c = document.getElementById("strike-map");
    const ctx = c.getContext("2d");
    ctx.fillStyle = map.plan.ground;
    ctx.fillRect(0, 0, 280, 280);
    for (const [cx, cz, w, d, color] of map.plan.strike) {
      ctx.fillStyle = color;
      const x = ((cx + 36) / 72) * 280 - (w / 72) * 140;
      const y = ((cz + 36) / 72) * 280 - (d / 72) * 140;
      ctx.fillRect(x, y, (w / 72) * 280, (d / 72) * 280);
    }
  }

  document.getElementById("strike-map").onclick = (e) => {
    if (pendingStreak !== "airstrike") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width;
    const v = (e.clientY - rect.top) / rect.height;
    const x = u * 72 - 36;
    const z = v * 72 - 36;
    if (!isGuest) player.streakReady.shift();
    pendingStreak = null;
    document.getElementById("airstrike").classList.add("hidden");
    paused = false;
    if (isGuest) commands.push(["k", "airstrike", r2(x), r2(z)]);
    else useStreak(player, "airstrike", x, z);
    input.requestLock();
  };
  document.getElementById("btn-strike-cancel").onclick = () => {
    pendingStreak = null;
    document.getElementById("airstrike").classList.add("hidden");
    paused = false;
  };

  // Movimento con collisioni, gradini, bordi, gravità. Vale per giocatore e bot.
  // Restituisce la salita istantanea fatta (gradino o bordo).
  function moveBody(f, dx, dz, dt, height) {
    f.x += dx;
    f.z += dz;
    const reach = f.grounded ? MOVE.stepHeight : MOVE.mantleHeight;
    const up = supportHeight(f.x, f.z, f.y, reach, RADIUS, height, map.move);
    let climbed = 0;
    if (up > f.y + 1e-6) {
      climbed = up - f.y;
      f.y = up;
      f.vy = 0;
      f.grounded = true;
    }
    resolveMove(f, RADIUS, height, map.move, map.bounds);
    const support = supportHeight(f.x, f.z, f.y, 0, RADIUS, height, map.move);
    const fall = stepFall(f, dt, MOVE.gravity, support);
    f.y = fall.y;
    f.vy = fall.vy;
    f.grounded = fall.grounded;
    f.landT = Math.max(0, f.landT - dt);
    const strength = landingStrength(fall.landSpeed, MOVE.landMinSpeed, MOVE.landMaxSpeed);
    if (strength > 0) land(f, strength);
    return climbed;
  }

  function land(f, strength) {
    f.landT = MOVE.landSeconds;
    f.landAmount = strength;
    if (f.isPlayer) audio.land(strength);
    else audio.land(strength, { x: f.x, y: f.y + 0.9, z: f.z });
  }

  function landCurve(f) {
    if (f.landT <= 0) return 0;
    return f.landAmount * landingDip(1 - f.landT / MOVE.landSeconds);
  }

  const realInput = input;
  function updatePlayer(dt) {
    const input = net && paused ? IDLE_INPUT : realInput;
    if (!player.alive) {
      const view = defense ? (difesa ? difesa.snapshot() : difesaView) : null;
      const left = defense
        ? (view?.respawns?.[player.defenseSeat ?? 0] ?? Math.max(0, player.respawnAt - now))
        : Math.max(0, player.respawnAt - now);
      hud.respawn.classList.remove("hidden");
      hud.respawn.textContent = `Rientro tra ${Number(left).toFixed(1)} s`;
      if (!isGuest && !defense && now >= player.respawnAt) spawnFighter(player);
      return;
    }
    if (!isGuest && player.downed && now >= player.downedUntil) {
      killFighter(player, null, "", false);
      return;
    }

    const look = input.consumeLook();
    const sens = (input.touch.active ? settings.touchSensitivity : settings.sensitivity) * (player.ads ? 0.55 : 1);
    const invert = settings.invertY ? -1 : 1;
    const stunned = player.stunnedUntil && now < player.stunnedUntil;
    const pitchBefore = player.pitch;
    player.yaw -= look.dx * 0.0022 * sens * (stunned ? 0.35 : 1);
    player.pitch -= look.dy * 0.0022 * sens * invert * (stunned ? 0.35 : 1);
    player.pitch = clamp(player.pitch, -1.35, 1.35);
    player.recoilReturn = compensateRecoil(player.recoilReturn, player.pitch - pitchBefore);
    player.sinceShot += dt;
    const recovered = recoverRecoil(player.pitch, player.recoilReturn, dt, player.sinceShot, currentWeapon(player).def.rpm);
    player.pitch = clamp(recovered.pitch, -1.35, 1.35);
    player.recoilReturn = recovered.recoilReturn;

    player.ads = !player.downed && (input.mouse.ads || input.touch.ads);
    // Si consumano sempre tutti, così nessun tocco resta in coda.
    const crouchKeys = [input.consumeKey("KeyC"), input.consumeKey("KeyZ"), input.consumeTap("crouchTap")];
    const jumpKeys = [input.consumeTap("jump"), input.consumeKey("Space")];
    const jump = jumpKeys.includes(true);
    const touchSprintPressed = input.touch.sprint && !touchSprintBefore;
    touchSprintBefore = input.touch.sprint;
    const sprintPressed = input.consumeKey("ShiftLeft") || touchSprintPressed;

    let ix = 0;
    let iz = 0;
    if (input.pressed("KeyW")) iz += 1;
    if (input.pressed("KeyS")) iz -= 1;
    if (input.pressed("KeyD")) ix += 1;
    if (input.pressed("KeyA")) ix -= 1;
    ix += input.touch.moveX;
    iz += input.touch.moveY;
    const ilen = Math.hypot(ix, iz);
    if (ilen > 1) {
      ix /= ilen;
      iz /= ilen;
    }

    slide = stepSlide(
      slide,
      {
        pressed: crouchKeys.includes(true),
        held: input.pressed("KeyC") || input.pressed("KeyZ") || input.touch.crouch,
        sprinting: player.sprinting,
        sprintPressed,
        grounded: player.grounded,
        jump,
        downed: player.downed,
      },
      dt,
      { enabled: MOVE.slideEnabled, duration: MOVE.slideSeconds }
    );
    player.crouch = !player.downed && slide.crouch;
    const sliding = slide.slideLeft > 0;
    if (slide.started) {
      const len = Math.hypot(ix, iz) || 1;
      const s = Math.sin(player.yaw);
      const c = Math.cos(player.yaw);
      slideDir = { x: (ix * c - iz * s) / len, z: (-ix * s - iz * c) / len };
      player.sprinting = false;
    }

    const firing = input.mouse.down || input.touch.fire;
    if (firing && player.sprinting) {
      player.sprinting = false;
      player.raiseT = FX.sprintFireDelay;
    }
    if (player.raiseT > 0) player.raiseT = Math.max(0, player.raiseT - dt);
    let wantSprint = !player.ads && !player.crouch && !player.downed && (input.pressed("ShiftLeft") || input.touch.sprint) && iz > 0.4;
    if (firing || player.raiseT > 0) wantSprint = false;
    const sprint = stepSprint(
      { sprintLeft: player.sprintLeft, exhausted: player.sprintExhausted, locked: player.sprintLocked },
      wantSprint,
      dt,
      sprintDuration(player.perks)
    );
    player.sprinting = sprint.sprinting;
    player.sprintLeft = sprint.sprintLeft;
    player.sprintExhausted = sprint.exhausted;
    player.sprintLocked = sprint.locked;

    const w = currentWeapon(player);
    let speed = FX.walkSpeed * w.def.move;
    if (player.crouch) speed = FX.crouchSpeed;
    if (player.ads) speed *= 0.55;
    if (player.sprinting) speed = FX.sprintSpeed;
    if (player.downed) speed = 1.1;
    if (stunned) speed *= 0.45;

    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    let dx = (ix * cos + iz * -sin) * speed * dt;
    let dz = (ix * -sin + iz * -cos) * speed * dt;
    if (sliding) {
      const glide = slideSpeed(slide.slideLeft, MOVE.slideSeconds, MOVE.slideStartSpeed, MOVE.slideEndSpeed) * (stunned ? 0.45 : 1);
      dx = slideDir.x * glide * dt;
      dz = slideDir.z * glide * dt;
    }

    if (jump && player.grounded && !player.crouch && !player.downed) {
      player.vy = MOVE.jumpVelocity;
      player.grounded = false;
    }
    stepOffset += moveBody(player, dx, dz, dt, bodyHeight(player));
    stepOffset *= Math.exp(-MOVE.stepSmoothing * dt);

    if (ilen > 0.2 && player.grounded && !sliding) {
      footT -= dt;
      if (footT <= 0) {
        audio.foot(floorOf(player), player.sprinting, null, player.crouch ? 0.4 : 1);
        footT = player.sprinting ? 0.28 : 0.4;
      }
    }

    if (input.consumeTap("reload") || input.consumeKey("KeyR")) startReload(player);
    if (input.consumeTap("swap") || input.consumeKey("KeyQ") || input.consumeKey("Digit1") || input.consumeKey("Digit2") || input.consumeKey("Digit3")) {
      player.slot = (player.slot + 1) % player.weapons.length;
      player.reloadT = 0;
      player.recoilReturn = 0;
      player.sinceShot = 99;
    }
    if ((input.consumeTap("grenade") || input.consumeKey("KeyG")) && player.frags > 0 && !player.downed) {
      player.frags -= 1;
      spawnGrenade(player, "frag");
    }
    if ((input.consumeTap("tactical") || input.consumeKey("KeyF")) && player.tacs > 0 && !player.downed) {
      player.tacs -= 1;
      spawnGrenade(player, player.tactical);
    }
    if (input.consumeTap("streak") || input.consumeKey("Digit4")) activatePlayerStreak();

    const targetFov = player.ads ? w.def.adsFov : player.sprinting ? FX.sprintFov : FX.baseFov;
    if (player.ads) camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12);
    else {
      const maxStep = ((FX.sprintFov - FX.baseFov) / FX.sprintFovSeconds) * dt;
      camera.fov += clamp(targetFov - camera.fov, -maxStep, maxStep);
    }
    camera.updateProjectionMatrix();
    const dip = landCurve(player);
    viewOffset = stepOffset + dip * MOVE.landCameraDip;
    camera.position.set(player.x, player.y + eyeHeight(player) - viewOffset, player.z);
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
    gunKick = Math.max(0, gunKick - dt / FX.gunKickSeconds);
    const kick = gunKick * (player.ads ? 0.5 : 1);
    const moving = ilen > 0.2;
    const bobAmp = player.ads ? 0.001 : player.sprinting ? 0.03 : moving ? 0.01 : 0.002;
    const bob = Math.sin(now * (player.sprinting ? 14 : 8)) * bobAmp;
    // Vale per cambio arma, rientro e ultima resistenza.
    gun.userData.show(currentWeapon(player).def);
    gun.visible = player.alive;
    if (player.ads) {
      gun.position.set(0, -0.16 - (w.def.adsDrop || 0) + bob, -0.38 + kick * FX.gunKickBack);
      gun.rotation.set(kick * FX.gunKickPitch * 0.5, 0, 0);
    } else if (player.sprinting || player.raiseT > 0) {
      const raise = player.raiseT > 0 ? player.raiseT / FX.sprintFireDelay : 1;
      gun.position.set(0.26 + 0.04 * raise, -0.34 - 0.08 * raise + bob, -0.38 + kick * FX.gunKickBack);
      gun.rotation.set(0.42 * raise + kick * FX.gunKickPitch, 0.05 * raise, 0.55 * raise);
    } else {
      gun.position.set(0.22, -0.2 + bob, -0.45 + kick * FX.gunKickBack);
      gun.rotation.set(kick * FX.gunKickPitch, 0, 0);
    }
    gun.position.y -= dip * MOVE.landGunDip;
    // La corsa ha la precedenza sulla posa di ricarica; il tempo di ricarica scorre comunque.
    if (player.reloadT > 0 && !player.sprinting && player.raiseT <= 0) {
      const k = reloadPose(1 - player.reloadT / player.reloadTotal, MOVE.reloadEaseIn, MOVE.reloadEaseOut);
      gun.position.y -= k * MOVE.reloadGunDrop;
      gun.rotation.x += k * MOVE.reloadGunPitch;
      gun.rotation.z += k * MOVE.reloadGunRoll;
    }

    if (firing && player.raiseT <= 0 && !player.sprinting && (w.def.auto || !player._semiLock)) {
      tryShoot(player);
      if (!w.def.auto) player._semiLock = true;
    }
    if (!firing) player._semiLock = false;

    if (!isGuest) player.health = regenHealth(player.health, player.maxHealth, dt, now - player.lastDamage);
    if (now - player.lastDamage > 1.2) hud.hurt.style.opacity = String(Math.max(0, Number(hud.hurt.style.opacity || 0) - dt * 0.8));
    if (player.flashedUntil && now > player.flashedUntil) hud.flash.style.opacity = "0";
    else if (player.flashedUntil) hud.flash.style.opacity = String(Math.max(0, (player.flashedUntil - now) / 2.6));
  }

  function pickWaypoint(bot) {
    const list = bot.wantCover && map.covers.length ? map.covers : map.waypoints;
    const c = list[(Math.random() * list.length) | 0];
    bot.waypoint = nav.spot(c.x, c.z);
  }

  // Il punto più vicino dove il nemico non lo vede.
  function findCover(bot, enemy) {
    const eye = enemy.y + eyeHeight(enemy);
    const spots = [...map.covers, ...map.waypoints]
      .map((p) => ({ p, d: Math.hypot(p.x - bot.x, p.z - bot.z) }))
      .filter(({ p, d }) => d > 1 && d < BOT.coverRange && Math.hypot(p.x - enemy.x, p.z - enemy.z) > d)
      .sort((a, b) => a.d - b.d);
    for (const { p } of spots.slice(0, 16)) {
      const s = nav.spot(p.x, p.z);
      if (!hasLineOfSight(enemy.x, eye, enemy.z, s.x, EYE_STAND, s.z, map.bullets)) return s;
    }
    return null;
  }

  // Direzione verso la meta girando attorno agli ostacoli. Restituisce null se è arrivato.
  function steer(bot, goal) {
    let r = bot.route;
    const moved = r ? Math.hypot(goal.x - r.goal.x, goal.z - r.goal.z) : Infinity;
    // Un solo calcolo per fotogramma: gli altri bot aspettano il loro turno.
    const finished = r && !r.points.length && moved > 0.05;
    if (routeFrame !== now && (!r || finished || (moved > 0.8 && now - r.at > BOT.repathSeconds) || moved > 8)) {
      routeFrame = now;
      const climb = !bot.targetId && Math.random() < BOT.climbChance;
      r = bot.route = { goal: { x: goal.x, z: goal.z }, at: now, points: nav.path(bot.x, bot.z, goal.x, goal.z, climb) };
    }
    if (!r) return null;
    while (r.points.length && Math.hypot(r.points[0].x - bot.x, r.points[0].z - bot.z) < (r.points.length > 1 ? 0.3 : 0.6)) r.points.shift();
    if (!r.points.length) return null;
    return { x: r.points[0].x - bot.x, z: r.points[0].z - bot.z };
  }

  // Si scosta un po' dai compagni vicini, per non camminare uno dentro l'altro.
  function spread(bot, dir) {
    let { x, z } = dir;
    const len = Math.hypot(x, z) || 1;
    x /= len;
    z /= len;
    for (const f of fighters) {
      if (f === bot || !f.alive || f.team !== bot.team) continue;
      const dx = bot.x - f.x;
      const dz = bot.z - f.z;
      const d = Math.hypot(dx, dz);
      if (d >= BOT.spacing) continue;
      // Uno sopra l'altro: ognuno sceglie un lato diverso.
      const push = 0.7 * (1 - d / BOT.spacing);
      x += (d > 0.05 ? dx / d : Math.cos(bot.id)) * push;
      z += (d > 0.05 ? dz / d : Math.sin(bot.id)) * push;
    }
    return { x, z };
  }

  function updateDefenseBot(bot, dt) {
    if (!bot.alive) return;
    bot.health = regenHealth(bot.health, bot.maxHealth, dt, now - bot.lastDamage);
    const near = fighters
      .filter((f) => f.alive && f.team === "blue" && (f.human || f.isPlayer))
      .map((f) => ({ f, d: Math.hypot(f.x - bot.x, f.z - bot.z) }))
      .filter((o) => o.d <= DEFENSE.nearShot && canSee(bot, o.f))
      .sort((a, b) => a.d - b.d)[0];
    const target = near?.f || null;
    bot.targetId = target ? target.id : 0;
    let goal = baseSpot;
    if (target) {
      aimAt(bot, target, dt);
      if (now >= bot.reactionUntil) tryShoot(bot);
    }
    const atBase = Math.hypot(bot.x - baseSpot.x, bot.z - baseSpot.z) <= DEFENSE.radius;
    let mx = 0;
    let mz = 0;
    if (!atBase || target) {
      const dir = steer(bot, target && !atBase ? baseSpot : goal);
      if (dir && !atBase) {
        mx = dir.x;
        mz = dir.z;
        const turn = Math.atan2(-dir.x, -dir.z) - bot.yaw;
        if (!target) bot.yaw += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -BOT.turnSpeed * dt, BOT.turnSpeed * dt);
      }
    }
    const len = Math.hypot(mx, mz);
    const speed = (bot.running ? MOVE.botRunSpeed : 3.1) * (bot.defenseSpeed || 1);
    let stepX = 0;
    let stepZ = 0;
    if (len > 0.15 && !atBase) {
      stepX = (mx / len) * speed * dt;
      stepZ = (mz / len) * speed * dt;
    }
    bot.running = !atBase && Math.hypot(baseSpot.x - bot.x, baseSpot.z - bot.z) > MOVE.botRunMinDistance;
    const beforeX = bot.x;
    const beforeZ = bot.z;
    moveBody(bot, stepX, stepZ, dt, 1.75);
    botJump(bot, stepX, stepZ, Math.hypot(bot.x - beforeX, bot.z - beforeZ), speed * dt, dt);
    const w = currentWeapon(bot);
    if (w.mag <= 0) startReload(bot);
    syncMesh(bot);
  }

  function updateBot(bot, dt) {
    if (defense && bot.defense) {
      updateDefenseBot(bot, dt);
      return;
    }
    if (defense) return;
    if (!bot.alive) {
      if (now >= bot.respawnAt) spawnFighter(bot);
      return;
    }
    if (bot.downed) {
      bot.running = false;
      moveBody(bot, 0, 0, dt, bodyHeight(bot));
      if (now >= bot.downedUntil) killFighter(bot, null, "", false);
      else {
        const enemy = nearestEnemy(bot);
        if (enemy) {
          aimAt(bot, enemy, dt);
          if (now >= bot.reactionUntil) tryShoot(bot);
        }
      }
      syncMesh(bot);
      return;
    }

    bot.health = regenHealth(bot.health, bot.maxHealth, dt, now - bot.lastDamage);
    if (now >= bot.thinkAt) {
      bot.thinkAt = now + diff.think;
      const enemy = nearestVisibleEnemy(bot);
      if (enemy && bot.targetId !== enemy.id) {
        bot.reactionUntil = now + diff.reaction * (0.7 + Math.random() * 0.6);
      }
      bot.targetId = enemy ? enemy.id : 0;
      if (enemy) {
        const hurtNow = bot.health < bot.maxHealth * 0.45;
        if (hurtNow && !bot.wantCover) {
          const cover = findCover(bot, enemy);
          if (cover) bot.waypoint = cover;
          bot.coverUntil = cover ? now + 6 : 0;
        }
        bot.wantCover = hurtNow && !!bot.waypoint;
        bot.seen = { x: enemy.x, z: enemy.z, until: now + BOT.chaseSeconds };
        if (Math.random() < 0.3) bot.strafe *= -1;
      } else if (bot.seen && !bot.wantCover) {
        // L'ha perso di vista: va a vedere dov'era.
        if (now > bot.seen.until || Math.hypot(bot.seen.x - bot.x, bot.seen.z - bot.z) < 1.1) {
          bot.seen = null;
          bot.waypoint = null;
        } else bot.waypoint = nav.spot(bot.seen.x, bot.seen.z);
      }
      if (!enemy && (!bot.waypoint || Math.hypot(bot.waypoint.x - bot.x, bot.waypoint.z - bot.z) < 1.1)) {
        if (bot.coverUntil > now && bot.health < bot.maxHealth * 0.7) {
          // Al riparo: riprende fiato un momento prima di ripartire.
          bot.coverUntil = Math.min(bot.coverUntil, now + BOT.coverSeconds);
        } else {
          bot.coverUntil = 0;
          bot.seen = null;
          bot.wantCover = Math.random() < 0.35;
          pickWaypoint(bot);
        }
      }
      if (bot.health < bot.maxHealth * 0.4 && Math.random() < 0.2 && bot.frags > 0 && enemy) {
        bot.frags -= 1;
        spawnGrenade(bot, "frag");
      }
    }

    const target = fighters.find((f) => f.id === bot.targetId && f.alive);
    let mx = 0;
    let mz = 0;
    // Dove andare (girando attorno agli ostacoli); senza meta si muove di lato.
    let goal = null;
    if (target) {
      aimAt(bot, target, dt);
      const dist = Math.hypot(target.x - bot.x, target.z - bot.z);
      const visible = canSee(bot, target);
      if (visible && dist < 42 && now >= bot.reactionUntil && !(bot.flashedUntil && now < bot.flashedUntil)) {
        bot.ads = dist > 16;
        tryShoot(bot);
      }
      if (!visible || dist > 10) {
        goal = target;
      } else {
        mx = Math.cos(bot.yaw) * bot.strafe;
        mz = -Math.sin(bot.yaw) * bot.strafe;
      }
      if (bot.wantCover && bot.waypoint) goal = bot.waypoint;
    } else if (bot.waypoint) {
      goal = bot.waypoint;
      bot.ads = false;
    }
    if (goal) {
      const dir = steer(bot, goal);
      if (dir) {
        const free = spread(bot, dir);
        mx = free.x;
        mz = free.z;
        if (!target) {
          const turn = Math.atan2(-dir.x, -dir.z) - bot.yaw;
          bot.yaw += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -BOT.turnSpeed * dt, BOT.turnSpeed * dt);
        }
      }
    }

    const len = Math.hypot(mx, mz);
    const farOff = goal ? Math.hypot(goal.x - bot.x, goal.z - bot.z) : 0;
    bot.running = !target && !bot.wantCover && farOff > MOVE.botRunMinDistance;
    let stepX = 0;
    let stepZ = 0;
    let speed = 0;
    if (len > 0.15) {
      speed = bot.running ? MOVE.botRunSpeed : (target ? 3.5 : 3.1) * (bot.wantCover ? 1.15 : 1);
      stepX = (mx / len) * speed * dt;
      stepZ = (mz / len) * speed * dt;
    }
    const beforeX = bot.x;
    const beforeZ = bot.z;
    moveBody(bot, stepX, stepZ, dt, 1.75);
    botJump(bot, stepX, stepZ, Math.hypot(bot.x - beforeX, bot.z - beforeZ), speed * dt, dt);

    const w = currentWeapon(bot);
    if (w.mag <= 0) startReload(bot);
    syncMesh(bot);
  }

  // --- Host: soldato mosso da una persona su un altro dispositivo ---

  function updateRemote(f, dt) {
    if (!f.alive) {
      if (!defense && now >= f.respawnAt) spawnFighter(f);
      return;
    }
    if (f.downed && now >= f.downedUntil) {
      killFighter(f, null, "", false);
      return;
    }
    f.health = regenHealth(f.health, f.maxHealth, dt, now - f.lastDamage);
    f.remote.limits.step(dt, currentWeapon(f).def.rpm);
    const { goal } = f.remote;
    const far = Math.hypot(goal.x - f.x, goal.y - f.y, goal.z - f.z) > 3;
    const k = far ? 1 : 1 - Math.exp(-NET.followEase * dt);
    f.x += (goal.x - f.x) * k;
    f.y += (goal.y - f.y) * k;
    f.z += (goal.z - f.z) * k;
    syncMesh(f);
  }

  function receiveInput(guest, msg) {
    const f = humans().find((h) => h.remote.guest === guest);
    if (!f || msg.k !== "i" || countdown > 0) return;
    const m = unpackInput(msg, f.weapons.length);
    // Pacchetti partiti prima dell'ultimo rientro: non valgono più.
    if (!m || !f.alive || m.life !== f.life) return;
    const { goal, limits } = f.remote;
    const { minx, maxx, minz, maxz } = map.bounds;
    const x = clamp(m.x, minx, maxx);
    const z = clamp(m.z, minz, maxz);
    if (!limits.move(Math.hypot(x - goal.x, z - goal.z))) {
      tell(f, "fx", r2(goal.x), r2(goal.y), r2(goal.z));
      return;
    }
    f.remote.goal = { x, y: m.y, z };
    f.yaw = m.yaw;
    f.pitch = m.pitch;
    f.crouch = m.crouch && !f.downed;
    f.ads = m.ads;
    f.sprinting = m.sprinting;
    f.grounded = m.grounded;
    if (!f.downed || f.weapons[m.slot].def.slot === "secondary") f.slot = m.slot;
    for (const c of m.commands) runCommand(f, c);
  }

  function runCommand(f, c) {
    if (c[0] === "f") remoteShot(f, c);
    else if (c[0] === "g" && f.frags > 0 && !f.downed) {
      f.frags -= 1;
      spawnGrenade(f, "frag");
    } else if (c[0] === "t" && f.tacs > 0 && !f.downed) {
      f.tacs -= 1;
      spawnGrenade(f, f.tactical);
    } else if (c[0] === "k" && f.streakReady.includes(c[1])) {
      f.streakReady.splice(f.streakReady.indexOf(c[1]), 1);
      const at = (v) => (Number.isFinite(v) ? clamp(v, -36, 36) : 0);
      useStreak(f, c[1], at(c[2]), at(c[3]));
    }
  }

  // Colpo di un ospite: qui si decide se ha preso qualcuno, su ciò che lui vedeva in quel momento.
  function remoteShot(f, [, slot, seed, x, y, z, yaw, pitch, seenAt]) {
    if (slot !== f.slot || ![seed, x, y, z, yaw, pitch].every(Number.isFinite)) return;
    const w = currentWeapon(f);
    if (w.mag + w.reserve <= 0 || !f.remote.limits.shoot()) return;
    // Il momento della ricarica lo tiene l'ospite; qui basta contare i colpi della vita in corso.
    if (w.mag > 0) w.mag -= 1;
    else w.reserve -= 1;
    f.firedAt = now;
    debugShots += 1;
    const { goal } = f.remote;
    const near = Math.hypot(x - goal.x, z - goal.z) < 1.5 && y > goal.y && y < goal.y + 2.2;
    const origin = near ? { x, y, z } : { x: goal.x, y: goal.y + eyeHeight(f), z: goal.z };
    const p = clamp(pitch, -1.6, 1.6);
    const dir = { x: -Math.sin(yaw) * Math.cos(p), y: Math.sin(p), z: -Math.cos(yaw) * Math.cos(p) };
    if (w.def.explosive) {
      launchRocket(f, origin, dir);
      return;
    }
    audio.shoot(w.def.id, mouth(f));
    const result = fireHitscan(f, w, origin, dir, shotSpread(f, w), seededRandom(seed), history.at(seenAt, now));
    publishShot(f, w, result);
    if (result.hitAny) tell(f, "ht", result.killed);
  }

  function hostSend(dt, force = false) {
    if (!isHost) return;
    history.record(now, fighters);
    sendT += dt;
    const full = force || sendT >= 1 / NET.stateRate;
    if (full) sendT = Math.min(sendT - 1 / NET.stateRate, 1 / NET.stateRate);
    const everyone = full && humans().length ? fighters.map(packFighter) : null;
    for (const f of humans()) {
      const { guest, out } = f.remote;
      const state = everyone && (force || net.backlog(guest) < NET.maxBacklog);
      if (!state && !out.length) continue;
      const msg = { k: "s", t: Math.round(now * 1000) / 1000 };
      if (out.length) msg.e = out.splice(0);
      if (state) {
        msg.f = everyone;
        msg.g = [r2(timeLeft), scoreBlue, scoreRed, r2(countdown)];
        if (defense && difesa && (force || difesaSend <= 0)) msg.d = difesa.snapshot();
        msg.m = [
          f.life, f.alive ? 1 : 0, Math.ceil(f.health), f.downed ? 1 : 0, r2(Math.max(0, f.respawnAt - now)),
          f.streak, f.streakReady, f.headshots,
        ];
      }
      net.send(guest, msg);
    }
  }

  // --- Ospite: applica ciò che decide l'host ---

  function sendShot(f, origin, seed) {
    const k = (v) => Math.round(v * 1000) / 1000;
    commands.push(["f", f.slot, seed, k(origin.x), k(origin.y), k(origin.z), f.yaw, f.pitch, k(timeline.time() || 0)]);
  }

  function receiveState(msg) {
    if (msg.k === "end") {
      scoreBlue = msg.blue;
      scoreRed = msg.red;
      if (defense) finish(msg.result === "win" ? "win" : "lose");
      else finish(["blue", "red"].includes(msg.result) ? msg.result : "draw");
      return;
    }
    if (msg.k !== "s") return;
    quietT = 0;
    for (const e of Array.isArray(msg.e) ? msg.e : []) {
      if (e[1] > 0) later.push(e);
      else playEvent(e);
    }
    if (msg.d) difesaView = msg.d;
    if (!msg.f) return;
    const list = msg.f.map(unpackFighter);
    timeline.push(msg.t, list);
    for (const u of list) {
      const f = fighters.find((o) => o.id === u.id);
      if (!f) continue;
      f.kills = u.kills;
      f.deaths = u.deaths;
      f.score = u.score;
    }
    if (countdown > 0 && msg.g[3] <= 0) center("Via", 600);
    [timeLeft, scoreBlue, scoreRed, countdown] = msg.g;
    const [life, alive, health, downed, respawnIn, streak, ready, headshots] = msg.m;
    player.streak = streak;
    player.streakReady = Array.isArray(ready) ? ready : [];
    player.headshots = headshots;
    player.respawnAt = now + respawnIn;
    if (life !== player.life) return;
    player.health = health;
    if (player.alive && !alive) {
      player.alive = false;
      player.downed = false;
      lowerGun();
    } else if (player.alive && downed && !player.downed) {
      player.downed = true;
      player.slot = Math.min(1, player.weapons.length - 1);
      player.reloadT = 0;
      center("Ultima resistenza");
    }
  }

  function playEvent([type, , ...d]) {
    if (type === "sp") {
      enterField(player, { x: d[1], z: d[2] });
      player.life = d[0];
    } else if (type === "fx") {
      [player.x, player.y, player.z] = d;
      player.vy = 0;
    } else if (type === "hu") {
      player.health = d[0];
      player.lastDamage = now;
      showHurt(d[1] === null ? null : { x: d[1], z: d[2] });
    } else if (type === "ht") markHit(d[0]);
    else if (type === "kl") {
      audio.kill();
      hitmarkerKill = true;
      hitmarkerT = FX.hitmarkerKill;
    } else if (type === "st") {
      audio.streak();
      center(streakReadyText(d[0]));
    } else if (type === "fl") {
      player.flashedUntil = now + (d[0] ? 2.6 : 0.8);
      hud.flash.style.opacity = d[0] ? "0.95" : "0.35";
      if (d[0]) audio.ring();
    } else if (type === "sn") player.stunnedUntil = now + 2.4;
    else if (type === "fd") feed(String(d[0]));
    else if (type === "sh") {
      const f = fighters.find((o) => o.id === d[0]);
      const def = WEAPONS[d[1]];
      if (!f || !def || f === player) return;
      f.firedAt = now;
      audio.shoot(def.id, mouth(f));
      showShot({
        shooterId: f.id,
        weaponType: def.type,
        muzzle: botMuzzle(f),
        ends: d[2].map(([x, y, z]) => ({ x, y, z })),
        impacts: d[3].map(([x, y, z, nx, ny, nz, surface]) => ({ x, y, z, nx, ny, nz, surface })),
      });
    } else if (type === "gr") {
      const [kind, x, y, z, vx, vy, vz, fuse] = d;
      addGrenade({ kind, x, y, z, vx, vy, vz, fuse }, "", 0);
    } else if (type === "rk") {
      const [id, x, y, z, vx, vy, vz] = d;
      addRocket({ x, y, z, vx, vy, vz }, fighters.find((o) => o.id === id) || player);
      // Il proprio lancio si è già sentito premendo il grilletto.
      if (id !== player.id) audio.shoot("lancia", { x, y, z });
    } else if (type === "bm") showExplosion(d[0], d[1], d[2]);
    else if (type === "bg") audio.bang({ x: d[0], y: 0.5, z: d[1] });
    else if (type === "sm") showSmoke(d[0], d[1], d[2]);
    else if (type === "he") showHeli(d[0], null, d[1], d[2]);
    else if (type === "uv") {
      if (d[0] === "blue") uavBlue = now + d[1];
      else uavRed = now + d[1];
      if (d[0] === player.team) center("Ricognitore in volo");
    } else if (type === "ro") {
      for (const seat of d[0]) {
        const f = fighters.find((o) => o.id === seat.id);
        if (!f || f === player) continue;
        f.name = cleanName(seat.name);
        f.human = !!seat.human;
        equip(f, kitOf(seat.kit));
        if (defense) markDefenseSeat(f, seat);
      }
    }
  }

  // Tutti gli altri si muovono come dice l'host, con un piccolo ritardo che rende il movimento fluido.
  function guestWorld(dt) {
    timeline.advance(dt);
    while (later.length && later[0][1] <= (timeline.time() ?? -1)) playEvent(later.shift());
    for (const f of fighters) {
      if (f === player) continue;
      const u = timeline.sample(f.id);
      if (!u) continue;
      f.x = u.x;
      f.y = u.y;
      f.z = u.z;
      f.yaw = u.yaw;
      f.pitch = u.pitch;
      f.alive = u.alive;
      f.crouch = u.crouch;
      f.downed = u.downed;
      f.grounded = u.grounded;
      const slot = f.weapons.findIndex((w) => w.def.id === u.weapon);
      if (slot >= 0) f.slot = slot;
      syncMesh(f);
    }
    quietT += dt;
    if (quietT > 2) center("Collegamento lento…", 600);
  }

  function guestSend(dt) {
    if (!isGuest) return;
    sendT += dt;
    if (!player.alive || countdown > 0) {
      commands.length = 0;
      return;
    }
    if (sendT < 1 / NET.inputRate && !commands.length) return;
    sendT = 0;
    net.send(packInput(player, timeline.time(), commands.splice(0)));
  }

  function readNetwork() {
    if (!net) return;
    for (const item of inbox.splice(0)) {
      if (ended) return;
      if (isHost) receiveInput(item[0], item[1]);
      else receiveState(item);
    }
  }

  // Salta solo se è bloccato contro qualcosa di scalabile, e non quando cerca copertura.
  function botJump(bot, stepX, stepZ, moved, wanted, dt) {
    const blocked = wanted > 0 && moved < wanted * 0.35;
    bot.stuckT = blocked ? bot.stuckT + dt : 0;
    if (bot.stuckT > BOT.unstickSeconds) {
      // Niente da scavalcare: cambia lato o ricalcola la strada da qui.
      bot.stuckT = 0;
      bot.strafe *= -1;
      bot.route = null;
      return;
    }
    if (bot.stuckT < MOVE.botJumpDelay || !bot.grounded || bot.wantCover) return;
    const len = Math.hypot(stepX, stepZ);
    const ahead = RADIUS + 0.2;
    const x = bot.x + (stepX / len) * ahead;
    const z = bot.z + (stepZ / len) * ahead;
    const reach = (MOVE.jumpVelocity * MOVE.jumpVelocity) / (2 * MOVE.gravity) + MOVE.mantleHeight - 0.1;
    if (supportHeight(x, z, bot.y, reach, RADIUS, 1.75, map.move) <= bot.y + MOVE.stepHeight) return;
    bot.stuckT = 0;
    bot.vy = MOVE.jumpVelocity;
    bot.grounded = false;
  }

  function nearestEnemy(bot) {
    let best = null;
    let bestD = Infinity;
    for (const f of fighters) {
      if (!f.alive || f.team === bot.team) continue;
      const d = Math.hypot(f.x - bot.x, f.z - bot.z);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  function canSee(a, b) {
    if (losBlockedBySmoke(a.x, a.z, b.x, b.z)) return false;
    return hasLineOfSight(a.x, a.y + eyeHeight(a), a.z, b.x, b.y + eyeHeight(b), b.z, map.bullets);
  }

  function nearestVisibleEnemy(bot) {
    let best = null;
    let bestD = 48;
    for (const f of fighters) {
      if (!f.alive || f.team === bot.team) continue;
      const d = Math.hypot(f.x - bot.x, f.z - bot.z);
      if (d < bestD && canSee(bot, f)) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  function aimAt(bot, target, dt) {
    const dx = target.x - bot.x;
    const dz = target.z - bot.z;
    const dy = target.y + eyeHeight(target) - (bot.y + eyeHeight(bot));
    const wantYaw = Math.atan2(-dx, -dz);
    const wantPitch = Math.atan2(dy, Math.hypot(dx, dz));
    let dyaw = Math.atan2(Math.sin(wantYaw - bot.yaw), Math.cos(wantYaw - bot.yaw));
    bot.yaw += clamp(dyaw, -diff.aimSpeed * dt, diff.aimSpeed * dt);
    bot.pitch += clamp(wantPitch - bot.pitch, -diff.aimSpeed * dt, diff.aimSpeed * dt);
  }

  function syncMesh(bot) {
    if (!bot.mesh) return;
    bot.mesh.position.set(bot.x, bot.y, bot.z);
    bot.mesh.rotation.y = bot.yaw;
    bot.mesh.visible = bot.alive;
    bot.mesh.scale.y = (bot.crouch ? 0.78 : 1) * (1 - landCurve(bot) * MOVE.landBotSquash);
    if (bot.defenseScale) {
      bot.mesh.scale.x = bot.defenseScale;
      bot.mesh.scale.z = bot.defenseScale;
      bot.mesh.scale.y *= bot.defenseScale;
    }
    if (bot.beacon) {
      bot.beacon.visible = !!bot.alive && (bot.defenseKind === "corazziere" || bot.defenseKind === "comandante");
      bot.beacon.position.set(bot.x, bot.y + 2.15 * (bot.defenseScale || 1), bot.z);
    }
  }

  function renderScene(dt) {
    soldiers.update((f) => supportHeight(f.x, f.z, f.y, 0, RADIUS, 1.75, map.move), dt);
    sky.position.copy(camera.position);
    if (net && document.hidden) return;
    renderer.render(scene, camera);
  }

  function updateWorld(dt) {
    for (const f of fighters) {
      f.fireCd = Math.max(0, f.fireCd - dt);
      if (f.reloadT > 0) {
        f.reloadT -= dt;
        if (f.reloadT <= 0) finishReload(f);
      }
    }

    for (let i = grenades.length - 1; i >= 0; i--) {
      const g = grenades[i];
      g.vy -= 14 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      if (g.y < 0.1) {
        g.y = 0.1;
        if (g.vy < -1.6) audio.bounce(g);
        g.vy *= -0.35;
        g.vx *= 0.7;
        g.vz *= 0.7;
      }
      g.mesh.position.set(g.x, g.y, g.z);
      g.fuse -= dt;
      if (g.fuse <= 0) {
        const owner = fighters.find((f) => f.id === g.ownerId) || player;
        if (g.kind === "frag") explodeAt(g.x, g.y, g.z, 5.2, 130, owner, "Frag");
        else applyTactical(g);
        scene.remove(g.mesh);
        grenades.splice(i, 1);
      }
    }

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.mesh.position.set(r.x, r.y, r.z);
      const hit = rayWorld(r.x, r.y, r.z, 0, -1, 0, map.bullets, 0.2) || r.y < 0.1;
      let hitF = false;
      for (const f of fighters) {
        if (!f.alive || f.team === r.owner.team) continue;
        if (Math.hypot(f.x - r.x, f.y + 1 - r.y, f.z - r.z) < 0.7) hitF = true;
      }
      if (hit || hitF || Math.abs(r.x) > 38 || Math.abs(r.z) > 38) {
        explodeAt(r.x, Math.max(0.2, r.y), r.z, 6.5, 170, r.owner, "Lancia");
        scene.remove(r.mesh);
        rockets.splice(i, 1);
      }
    }

    for (let i = smokes.length - 1; i >= 0; i--) {
      if (now > smokes[i].until) {
        scene.remove(smokes[i].mesh);
        smokes.splice(i, 1);
      }
    }

    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      e.life -= dt;
      e.mesh.scale.multiplyScalar(1 + dt * e.grow);
      e.mesh.material.opacity = Math.max(0, e.life * 3);
      if (e.life <= 0) {
        scene.remove(e.mesh);
        effects.splice(i, 1);
      }
    }

    for (let i = airstrikes.length - 1; i >= 0; i--) {
      const a = airstrikes[i];
      if (now >= a.at) {
        explodeAt(a.x + (Math.random() - 0.5) * 4, 0.4, a.z + (Math.random() - 0.5) * 6, 5.5, 120, a.owner, "Attacco aereo");
        a.left -= 1;
        a.at = now + 0.28;
        if (a.left <= 0) airstrikes.splice(i, 1);
      }
    }

    if (heli) {
      if (now > heli.until) {
        scene.remove(heli.mesh);
        heli = null;
      } else {
        heli.angle += dt * 0.7;
        const hx = Math.cos(heli.angle) * 16;
        const hz = Math.sin(heli.angle) * 16;
        heli.mesh.position.set(hx, 9.5, hz);
        heli.rotor.rotation.y += dt * 30;
        if (now >= heli.fireAt) {
          heli.fireAt = now + 0.35;
          let prey = null;
          let best = 40;
          for (const f of fighters) {
            if (!f.alive || f.team === heli.team) continue;
            const d = Math.hypot(f.x - hx, f.z - hz);
            if (d < best) {
              best = d;
              prey = f;
            }
          }
          if (prey) hurt(prey, 18, heli.owner, "Elicottero", false);
        }
      }
    }
  }

  function drawMinimap() {
    const c = hud.minimap;
    const ctx = c.getContext("2d");
    const w = c.width;
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = "rgba(30,24,18,0.7)";
    ctx.fillRect(0, 0, w, w);
    const to = (x, z) => [((x + 36) / 72) * w, ((z + 36) / 72) * w];
    for (const b of map.plan.radar) {
      ctx.fillStyle = b[4];
      const [x, y] = to(b[0] - b[2] / 2, b[1] - b[3] / 2);
      ctx.fillRect(x, y, (b[2] / 72) * w, (b[3] / 72) * w);
    }
    const uav = player.team === "blue" ? now < uavBlue : now < uavRed;
    for (const f of fighters) {
      if (!f.alive) continue;
      const [x, y] = to(f.x, f.z);
      if (f.team === player.team) {
        ctx.fillStyle = f.isPlayer ? "#f0e2c0" : "#7eb0e0";
        ctx.beginPath();
        ctx.arc(x, y, f.isPlayer ? 3.4 : 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const revealed = uav || (now - f.firedAt < 3.2 && !currentWeapon(f).def.suppressed);
        if (!revealed) continue;
        ctx.fillStyle = "#e07060";
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (player.alive) {
      const [x, y] = to(player.x, player.z);
      ctx.strokeStyle = "#fff4dc";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.sin(player.yaw) * 8, y - Math.cos(player.yaw) * 8);
      ctx.stroke();
    }
  }

  function renderHud() {
    const defenseHud = document.getElementById("difesa-hud");
    const scoreline = document.getElementById("scoreline");
    if (defenseHud && scoreline) {
      defenseHud.classList.toggle("hidden", !defense);
      scoreline.classList.toggle("hidden", defense);
    }
    if (defense && defenseHud) {
      const view = difesa ? difesa.snapshot() : difesaView;
      if (view) {
        document.getElementById("difesa-wave").textContent = `Ondata ${view.wave}/${view.waves}`;
        document.getElementById("difesa-left").textContent = `Nemici ${view.left}`;
        const mine = view.respawns?.[player.defenseSeat ?? 0];
        document.getElementById("difesa-timer").textContent = mine
          ? `Rientro tra ${mine} s`
          : view.phase === "break"
            ? `Prossima ondata tra ${view.timer} s`
            : "";
        document.getElementById("difesa-base-fill").style.width = `${Math.max(0, (view.hp / view.maxHp) * 100)}%`;
      }
    }
    hud.scoreBlue.textContent = String(scoreBlue);
    hud.scoreRed.textContent = String(scoreRed);
    const m = Math.max(0, Math.floor(timeLeft / 60));
    const s = Math.max(0, Math.floor(timeLeft % 60));
    hud.timer.textContent = `${m}:${String(s).padStart(2, "0")}`;
    const w = currentWeapon(player);
    hud.weapon.textContent = w.def.name;
    hud.ammo.textContent = player.reloadT > 0 ? "Ricarica..." : `${w.mag} / ${w.reserve}`;
    hud.nades.textContent = `Frag ${player.frags} · ${player.tacs ? labelTac(player.tactical) : "—"} ${player.tacs}`;
    hud.health.style.width = `${clamp((player.health / player.maxHealth) * 100, 0, 100)}%`;
    const ready = player.streakReady[0];
    hud.streaks.textContent = `Serie ${player.streak}${ready ? " · " + (ready === "uav" ? "Ricognitore" : ready === "airstrike" ? "Attacco aereo" : "Elicottero") + " pronto (4)" : ""}`;
    const streakBtn = document.getElementById("btn-streak");
    streakBtn.classList.toggle("hidden", !ready);
    streakBtn.textContent = ready === "airstrike" ? "Aereo" : ready === "heli" ? "Elico" : "UAV";
    drawMinimap();
    if (showBoard || input.pressed("Tab") || input.touch.score) {
      hud.scoreboard.classList.remove("hidden");
      fillBoard();
    } else hud.scoreboard.classList.add("hidden");
    input.touch.score = false;
  }

  function labelTac(id) {
    return id === "stun" ? "Stordente" : id === "smoke" ? "Fumo" : "Accecante";
  }

  function fillBoard() {
    const col = (team, title) => {
      const rows = fighters
        .filter((f) => f.team === team && (!defense || f.human || f.isPlayer || (f.defense && f.waveId)))
        .sort((a, b) => b.score - a.score)
        .map((f) => `<div><span>${f.name}${net && f === player ? " (tu)" : ""}</span><span>${f.kills}/${f.deaths} · ${f.score}</span></div>`)
        .join("");
      return `<div><h3>${title}</h3>${rows}</div>`;
    };
    hud.scoreboardBody.innerHTML = col("blue", "Blu") + col("red", "Rosso");
  }

  function finish(result) {
    if (ended) return;
    ended = true;
    input.exitLock();
    if (isHost) {
      hostSend(0, true);
      net.broadcast({ k: "end", result, blue: scoreBlue, red: scoreRed });
    }
    const win = defense ? result === "win" : result === player.team;
    const view = difesa ? difesa.snapshot() : difesaView;
    onEnd({
      result,
      win,
      mode: defense ? "difesa" : "tdm",
      wavesCleared: defense ? Math.max(0, (view?.wave || 1) - (result === "win" ? 0 : 1)) : 0,
      scoreBlue,
      scoreRed,
      kills: defense ? (view?.kills ?? player.kills) : player.kills,
      deaths: player.deaths,
      headshots: player.headshots,
      score: player.score,
    });
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  window.addEventListener("resize", resize);

  // I suoni si preparano durante il conto alla rovescia.
  audio.prepare();
  audio.ambience(mapInfo.ambience);

  const pauseNote = document.getElementById("pause-note");
  if (pauseNote) {
    pauseNote.classList.toggle("hidden", !net);
    if (isGuest) pauseNote.textContent = "Esci dalla stanza: gli altri restano in partita.";
    else if (isHost) pauseNote.textContent = "Se esci, la stanza si chiude e la partita finisce anche per gli altri.";
  }

  function setPaused(value) {
    paused = value;
    document.getElementById("pause-screen").classList.toggle("hidden", !paused || pendingStreak);
    if (paused) input.exitLock();
  }

  document.getElementById("btn-resume").onclick = () => {
    setPaused(false);
    input.requestLock();
  };
  document.getElementById("btn-quit").onclick = () => {
    dispose();
    onQuit();
  };
  document.getElementById("btn-pause-desk").onclick = () => setPaused(true);

  canvas.addEventListener("click", () => {
    if (!paused && !ended) input.requestLock();
  });
  // Su PC Esc toglie il mouse catturato: il menu di uscita deve aprirsi lo stesso.
  const onLockChange = () => {
    if (!document.pointerLockElement && !paused && !ended && !pendingStreak && !input.touch.active) setPaused(true);
  };
  document.addEventListener?.("pointerlockchange", onLockChange);

  function frame(t) {
    raf = requestAnimationFrame(frame);
    step(t);
  }

  function step(t) {
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    now += dt;
    readNetwork();
    // L'host ha appena chiuso la partita: qui è già stato liberato tutto.
    if (isGuest && ended) return;

    if (input.consumeTap("pause")) setPaused(true);
    if (input.consumeKey("Escape")) setPaused(!paused);
    // In rete il menu di pausa ferma solo i propri comandi, non la partita.
    if (net && paused && !ended) input.consumeLook();
    if ((paused && !net) || ended) {
      renderScene(0);
      input.endFrame();
      return;
    }
    fpsFrames += 1;
    fpsTime += dt;
    if (fpsTime >= 0.4) {
      fpsValue = fpsFrames / fpsTime;
      fpsFrames = 0;
      fpsTime = 0;
    }

    if (countdown > 0) {
      countdown -= dt;
      hud.center.textContent = countdown > 0 ? String(Math.ceil(countdown)) : "Via";
      // «Via» resta un attimo e poi sparisce.
      if (countdown <= 0) center("Via", 600);
      const look = input.consumeLook();
      player.yaw -= look.dx * 0.0022 * settings.sensitivity;
      player.pitch -= look.dy * 0.0022 * settings.sensitivity * (settings.invertY ? -1 : 1);
      player.pitch = clamp(player.pitch, -1.35, 1.35);
      camera.position.set(player.x, player.y + eyeHeight(player), player.z);
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch;
      if (isGuest) guestWorld(dt);
      else for (const f of fighters) if (!f.isPlayer) syncMesh(f);
      hostSend(dt);
      guestSend(dt);
      renderHud();
      renderScene(dt);
      input.endFrame();
      return;
    }

    timeLeft -= dt;
    if (isGuest) guestWorld(dt);
    updatePlayer(dt);
    if (!isGuest) {
      for (const f of fighters) {
        if (f.remote) updateRemote(f, dt);
        else if (!f.isPlayer && !freezeBots) updateBot(f, dt);
      }
      if (freezeBots) for (const f of fighters) if (!f.isPlayer) syncMesh(f);
    }
    updateWorld(dt);
    worldSounds(dt);
    hostSend(dt);
    guestSend(dt);
    if (!holdFx) fx.update(dt, camera);
    if (map.glow && fx.light) {
      map.glow.at.value.copy(fx.light.position);
      map.glow.color.value.copy(fx.light.color).multiplyScalar(fx.light.intensity * GFX.glowStrength);
    }
    updateHudTimers(dt);
    renderHud();
    renderScene(dt);
    if (debugOn && debugEl) {
      const fxStats = fx.stats();
      debugEl.textContent = `FPS ${fpsValue.toFixed(0)} · draw ${renderer.info.render.calls} · effetti ${fxStats.tracers + fxStats.particles + fxStats.holes + fxStats.flashes}${pingText()}`;
    }
    input.endFrame();

    if (isGuest) return;
    if (defense) {
      stepDefense(dt);
      return;
    }
    const result = matchResult(scoreBlue, scoreRed, timeLeft);
    if (result) finish(result);
  }

  function stepDefense(dt) {
    if (!difesa) {
      difesa = createDefense({ players: Math.max(1, fighters.filter((f) => f.human || f.isPlayer).length) });
      center("Difendi la base", 1600);
    }
    difesaSend -= dt;
    if (difesaSend <= 0) difesaSend = 0.2;
    const atBase = fighters
      .filter((f) => f.defense && f.alive && f.waveId && Math.hypot(f.x - baseSpot.x, f.z - baseSpot.z) <= DEFENSE.radius)
      .map((f) => f.waveId);
    for (const event of difesa.update(dt, atBase)) handleDefenseEvent(event);
  }

  function handleDefenseEvent(event) {
    if (event.type === "spawn") spawnWaveEnemy(event);
    else if (event.type === "wave") center(`Ondata ${event.wave}`, 1800);
    else if (event.type === "wave-cleared") center(`Ondata ${event.wave} respinta`, 1800);
    else if (event.type === "victory") finish("win");
    else if (event.type === "defeat") finish("lose");
    else if (event.type === "respawn") {
      const seat = fighters.find((f) => (f.human || f.isPlayer) && (f.defenseSeat ?? 0) === event.seat);
      if (seat && !seat.alive) {
        seat.respawnAt = now;
        enterField(seat, defenseSpawn(seat.defenseSeat ?? 0));
      }
    }
  }

  function spawnWaveEnemy(event) {
    const foe = fighters.find((f) => f.defense && !f.alive);
    if (!foe) return;
    const gate = defenseGates[event.gate] || defenseGates[0] || baseSpot;
    foe.waveId = event.id;
    foe.defenseKind = event.kind;
    foe.defenseScale = DEFENSE.scale[event.kind] || 1;
    foe.defenseSpeed = event.speed;
    foe.name = KINDS[event.kind]?.label || "Nemico";
    foe.maxHealth = Math.round(maxHealth(foe.perks) * event.hp);
    enterField(foe, gate);
    foe.health = foe.maxHealth;
    foe.respawnAt = Infinity;
    if (!foe.beacon && foe.mesh) {
      foe.beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 6),
        new THREE.MeshBasicMaterial({ color: event.kind === "comandante" ? 0xf0d24a : 0x7a4ad0 })
      );
      scene.add(foe.beacon);
    }
    if (foe.beacon) foe.beacon.material.color.set(event.kind === "comandante" ? 0xf0d24a : 0x7a4ad0);
    announce("ro", [roster()]);
  }

  function pingText() {
    if (!net) return "";
    return ` · ping ${isGuest ? net.ping : net.guests().map((g) => g.ping).join("/") || "-"} ms`;
  }

  // Con la scheda nascosta il browser ferma i fotogrammi: se gioca anche qualcun altro la partita deve continuare.
  const ticker = net ? backgroundTicker(() => document.hidden && !ended && step(performance.now())) : null;

  function dispose() {
    ended = true;
    audio.ambience();
    net?.detach(link);
    ticker?.stop();
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    document.removeEventListener?.("pointerlockchange", onLockChange);
    input.exitLock();
    fx.dispose();
    disposeScene(scene);
    renderer.dispose();
    document.getElementById("pause-screen").classList.add("hidden");
    if (debugEl) debugEl.classList.add("hidden");
    document.getElementById("airstrike").classList.add("hidden");
    hud.scoreboard.classList.add("hidden");
  }

  window.__LDF__ = {
    snapshot() {
      return {
        map: mapInfo.id,
        play: defense ? "difesa" : "tdm",
        difesa: defense ? (difesa ? difesa.snapshot() : difesaView) : null,
        base: baseSpot,
        gates: defenseGates,
        timeLeft,
        scoreBlue,
        scoreRed,
        countdown,
        now,
        player: {
          alive: player.alive,
          health: player.health,
          kills: player.kills,
          streak: player.streak,
          score: player.score,
          x: player.x,
          z: player.z,
          yaw: player.yaw,
          frags: player.frags,
          perks: player.perks,
          streakReady: [...player.streakReady],
          mag: currentWeapon(player).mag,
        },
        fighters: fighters.map((f) => ({
          id: f.id,
          name: f.name,
          team: f.team,
          human: f.human,
          weapon: currentWeapon(f).def.id,
          alive: f.alive,
          kills: f.kills,
          health: f.health,
          x: f.x,
          z: f.z,
          targetId: f.targetId,
          mag: currentWeapon(f).mag,
        })),
        net: net ? { role: net.role, you: player.id, team: player.team, name: player.name, humans: fighters.filter((f) => f.human).length } : null,
        uavBlue: now < uavBlue,
        heli: !!heli,
        shots: debugShots,
        sprinting: player.sprinting,
        sprintLeft: player.sprintLeft,
        recoilReturn: player.recoilReturn,
        pitch: player.pitch,
        fov: camera.fov,
        crouch: player.crouch,
        y: player.y,
        grounded: player.grounded,
        sliding: slide.slideLeft > 0,
        reloadT: player.reloadT,
        gunShape: gun.userData.shown(),
        cameraY: camera.position.y,
        gun: { y: gun.position.y, roll: gun.rotation.z },
        bots: fighters.filter((f) => !f.isPlayer).map((f) => ({ x: f.x, y: f.y, z: f.z, running: f.running, alive: f.alive })),
        effects: fx.stats(),
        drawCalls: renderer.info.render.calls,
        sceneObjects: countSceneObjects(),
      };
    },
    sceneObjects() {
      return countSceneObjects();
    },
    shootAhead() {
      tryShoot(player);
    },
    aimNearest() {
      let best = null;
      let bestD = Infinity;
      let fallback = null;
      let fallbackD = Infinity;
      for (const f of fighters) {
        if (!f.alive || f.team === player.team) continue;
        const d = Math.hypot(f.x - player.x, f.z - player.z);
        if (d < fallbackD) {
          fallbackD = d;
          fallback = f;
        }
        if (canSee(player, f) && d < bestD) {
          bestD = d;
          best = f;
        }
      }
      if (!best) {
        best = fallback;
        bestD = fallbackD;
      }
      if (!best) return null;
      const dx = best.x - player.x;
      const dz = best.z - player.z;
      const dy = best.y + eyeHeight(best) - (player.y + eyeHeight(player));
      player.yaw = Math.atan2(-dx, -dz);
      player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      return { name: best.name, dist: bestD, visible: canSee(player, best) };
    },
    activateStreak() {
      activatePlayerStreak();
    },
    grantKill() {
      const enemy = fighters.find((f) => f.team === "red" && f.alive);
      if (!enemy) return;
      killFighter(enemy, player, currentWeapon(player).def.name, false);
    },
    hurtPlayer(amount) {
      hurt(player, amount, fighters.find((f) => f.team === "red"), "Test", false);
    },
    hurtFighter(id, amount) {
      const victim = fighters.find((f) => f.id === id);
      victim.protectUntil = 0;
      hurt(victim, amount, fighters.find((f) => f.team !== victim.team), "Test", false);
    },
    respawnNow(id) {
      fighters.find((f) => f.id === id).respawnAt = now;
    },
    forceEnd() {
      timeLeft = 0;
    },
    callStrike(x, z) {
      useStreak(player, "airstrike", x, z);
    },
    freeze(value) {
      freezeBots = !!value;
    },
    holdFx(value) {
      holdFx = !!value;
    },
    placeCoverShot() {
      freezeBots = true;
      player.x = -6;
      player.z = -7.2;
      player.yaw = 0;
      player.pitch = 0;
      player.health = player.maxHealth;
      player.alive = true;
      const enemy = fighters.find((f) => f.team === "red");
      enemy.alive = true;
      enemy.health = 100;
      enemy.maxHealth = 100;
      enemy.x = -6;
      enemy.z = -12.8;
      enemy.protectUntil = 0;
      if (enemy.mesh) enemy.mesh.visible = true;
      for (const f of fighters) {
        if (f !== player && f !== enemy) {
          f.alive = false;
          f.respawnAt = now + 999;
          if (f.mesh) f.mesh.visible = false;
        }
      }
      return { visible: canSee(player, enemy), hp: enemy.health };
    },
    shootLow() {
      player.pitch = -0.08;
      const origin = { x: player.x, y: player.y + eyeHeight(player), z: player.z };
      const dir = {
        x: -Math.sin(player.yaw) * Math.cos(player.pitch),
        y: Math.sin(player.pitch),
        z: -Math.cos(player.yaw) * Math.cos(player.pitch),
      };
      const world = rayWorld(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, map.bullets, 20);
      tryShoot(player);
      return {
        origin,
        dir,
        world: world && { t: world.t, thin: world.collider.thin, y: world.y, z: world.z },
      };
    },
    standAt(x, z, yaw = 0) {
      freezeBots = true;
      player.x = x;
      player.z = z;
      player.yaw = yaw;
      player.pitch = 0;
      player.alive = true;
    },
    placeDuel() {
      freezeBots = true;
      player.x = 0;
      player.z = 14;
      player.y = 0;
      player.yaw = 0;
      player.pitch = 0;
      player.health = player.maxHealth;
      player.alive = true;
      player.protectUntil = 0;
      const enemy = fighters.find((f) => f.team === "red");
      enemy.alive = true;
      enemy.health = enemy.maxHealth;
      enemy.x = 0;
      enemy.z = 8;
      enemy.y = 0;
      enemy.protectUntil = 0;
      if (enemy.mesh) enemy.mesh.visible = true;
      for (const f of fighters) {
        if (f !== player && f !== enemy) {
          f.alive = false;
          if (f.mesh) f.mesh.visible = false;
          f.respawnAt = now + 999;
        }
      }
      return { enemy: enemy.name, visible: canSee(player, enemy), hp: enemy.health };
    },
    throwFrag() {
      if (player.frags > 0) {
        player.frags -= 1;
        spawnGrenade(player, "frag");
      }
    },
    skipCountdown() {
      countdown = 0;
      hud.center.textContent = "";
    },
    lastShot() {
      return lastShotEvent;
    },
    setWeapon(id) {
      const next = weaponState(id, player.perks);
      player.weapons[0] = next;
      player.slot = 0;
      player.reloadT = 0;
    },
    lookAt(pitch) {
      player.pitch = pitch;
    },
  };

  function countSceneObjects() {
    let count = 0;
    scene.traverse(() => {
      count += 1;
    });
    return count;
  }

  function updateHudTimers(dt) {
    if (hitmarkerT > 0) {
      hitmarkerT = Math.max(0, hitmarkerT - dt);
      hud.hitmarker.style.opacity = hitmarkerT > 0 ? "1" : "0";
      hud.hitmarker.classList.toggle("kill", hitmarkerKill && hitmarkerT > 0);
      if (hitmarkerT <= 0) hitmarkerKill = false;
    }
    if (damageArc && hud.damageArc) {
      damageArc.life -= dt;
      if (damageArc.life <= 0 || !player.alive) {
        hud.damageArc.style.opacity = "0";
        damageArc = null;
      } else {
        const dx = damageArc.x - player.x;
        const dz = damageArc.z - player.z;
        const worldYaw = Math.atan2(-dx, -dz);
        const rel = Math.atan2(Math.sin(worldYaw - player.yaw), Math.cos(worldYaw - player.yaw));
        hud.damageArc.style.opacity = String(Math.min(1, damageArc.life * 1.6));
        hud.damageArc.style.transform = `translate(-50%, -50%) rotate(${rel}rad)`;
      }
    }
  }

  const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 820;
  document.body.classList.toggle("touch-ui", coarse || input.wantsTouchUi());
  window.addEventListener("touchstart", () => document.body.classList.add("touch-ui"), { once: true, passive: true });
  document.getElementById("hud").classList.remove("hidden");
  raf = requestAnimationFrame(frame);
  if (net) {
    net.attach(link);
    if (isHost) for (const guest of net.guests()) joinGuest(guest);
  }

  return { dispose };
}

// Un timer in un worker: a differenza degli altri non rallenta quando la scheda è nascosta.
function backgroundTicker(tick) {
  if (typeof Worker === "undefined") return null;
  try {
    const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 33);"], { type: "text/javascript" }));
    const worker = new Worker(url);
    worker.onmessage = tick;
    return {
      stop() {
        worker.terminate();
        URL.revokeObjectURL(url);
      },
    };
  } catch {
    return null;
  }
}
