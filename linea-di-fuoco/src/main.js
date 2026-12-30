import { DEFAULT_CLASSES, MAPS, PERKS, PRIMARIES, SECONDARIES, STORAGE, TACTICALS, WEAPONS, defaultProgress, defaultSettings, mapById } from "./config.js";
import { createAudio } from "./audio.js";
import { levelFromXp, xpForMatch } from "./rules.js";
import { startGame } from "./game.js";
import { cleanName } from "./netcode.js";
import { createRoom, joinRoom } from "./room.js";
import { peerTransport } from "./transport.js";

const canvas = document.getElementById("view");

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

let settings = load(STORAGE.settings, defaultSettings());
let progress = load(STORAGE.progress, defaultProgress());
let loadout = load(STORAGE.loadout, DEFAULT_CLASSES[0]);
const audio = createAudio(() => settings.volume);
let match = null;
// La stanza in cui si gioca insieme, se ce n'è una.
let room = null;
let classBack = null;

const menu = document.getElementById("menu");
const classScreen = document.getElementById("class-screen");
const settingsScreen = document.getElementById("settings-screen");
const endScreen = document.getElementById("end-screen");
const roomScreen = document.getElementById("room-screen");

function show(el) {
  for (const node of [menu, classScreen, settingsScreen, endScreen, roomScreen]) node.classList.add("hidden");
  el.classList.remove("hidden");
}

function refreshProgress() {
  const info = levelFromXp(progress.xp);
  document.getElementById("menu-progress").textContent =
    `Livello ${info.level} · ${progress.xp} PE · ${progress.wins} vittorie su ${progress.matches} partite`;
}

function fillSelect(id, options, value) {
  const sel = document.getElementById(id);
  sel.innerHTML = options.map((o) => `<option value="${o.id}">${o.name}</option>`).join("");
  sel.value = value;
}

function openClass() {
  const presets = document.getElementById("class-presets");
  presets.innerHTML = "";
  for (const preset of DEFAULT_CLASSES) {
    const b = document.createElement("button");
    b.textContent = preset.name;
    b.className = loadout.id === preset.id ? "active" : "";
    b.onclick = () => {
      loadout = { ...preset };
      openClass();
    };
    presets.appendChild(b);
  }
  fillSelect("sel-primary", PRIMARIES.map((id) => ({ id, name: `${WEAPONS[id].name} · ${WEAPONS[id].type}` })), loadout.primary);
  fillSelect("sel-secondary", SECONDARIES.map((id) => ({ id, name: WEAPONS[id].name })), loadout.secondary);
  fillSelect("sel-tactical", TACTICALS, loadout.tactical);
  fillSelect("sel-tier1", PERKS.tier1, loadout.tier1);
  fillSelect("sel-tier2", PERKS.tier2, loadout.tier2);
  fillSelect("sel-tier3", PERKS.tier3, loadout.tier3);
  show(classScreen);
}

function closeClass() {
  if (classBack) classBack();
  else show(menu);
}

function readClassForm() {
  loadout = {
    ...loadout,
    id: loadout.id || "custom",
    name: loadout.name || "Personale",
    primary: document.getElementById("sel-primary").value,
    secondary: document.getElementById("sel-secondary").value,
    tactical: document.getElementById("sel-tactical").value,
    tier1: document.getElementById("sel-tier1").value,
    tier2: document.getElementById("sel-tier2").value,
    tier3: document.getElementById("sel-tier3").value,
    lethal: "frag",
  };
  save(STORAGE.loadout, loadout);
}

function openSettings() {
  document.getElementById("set-sens").value = settings.sensitivity;
  document.getElementById("set-touch").value = settings.touchSensitivity;
  document.getElementById("set-vol").value = settings.volume;
  document.getElementById("set-diff").value = settings.difficulty;
  document.getElementById("set-invert").checked = settings.invertY;
  show(settingsScreen);
}

function setStatus(text) {
  document.getElementById("room-status").textContent = text;
}

function refreshRoom() {
  const host = room?.role === "host";
  document.getElementById("room-choose").classList.toggle("hidden", !!room);
  document.getElementById("room-inside").classList.toggle("hidden", !room);
  document.getElementById("btn-room-start").classList.toggle("hidden", !host);
  document.getElementById("btn-room-back").textContent = !room ? "Indietro" : host ? "Chiudi stanza" : "Esci dalla stanza";
  if (!room) return;
  document.getElementById("room-big-code").textContent = room.code;
  const people = host ? [room.name, ...room.guests().map((g) => g.name)] : room.people;
  const list = document.getElementById("room-people");
  list.replaceChildren(
    ...people.map((name, i) => {
      const row = document.createElement("li");
      row.textContent = `${name}${i === 0 ? " · ha creato la stanza" : ""}${name === room.name ? " (tu)" : ""}`;
      return row;
    })
  );
  const play = document.getElementById("room-play");
  play.value = room.play === "difesa" ? "difesa" : "tdm";
  play.disabled = !host;
  const mode = document.getElementById("room-mode");
  mode.value = room.mode;
  mode.disabled = !host || room.play === "difesa";
  document.getElementById("room-mode-row").classList.toggle("hidden", room.play === "difesa");
  const map = document.getElementById("room-map");
  map.value = room.map;
  map.disabled = !host;
  document.getElementById("room-wait").textContent = host
    ? room.play === "difesa"
      ? "Tutti nella stessa squadra, da 1 a 4. I nemici arrivano a ondate."
      : people.length > 1
        ? "I bot completano le squadre."
        : "Di' il codice agli altri. Puoi anche iniziare: chi entra dopo prende il posto di un bot."
    : `Aspetta che ${people[0] || "l'altro giocatore"} inizi la partita.`;
}

function openRoom() {
  if (!room) document.getElementById("room-name").value = localStorage.getItem(STORAGE.name) || "";
  refreshRoom();
  show(roomScreen);
}

function leaveRoom() {
  room?.close();
  room = null;
  setStatus("");
}

// Crea o cerca la stanza, tenendo fermi i pulsanti finché non c'è una risposta.
async function enterRoom(text, connect) {
  audio.unlock();
  audio.ui();
  const name = cleanName(document.getElementById("room-name").value);
  localStorage.setItem(STORAGE.name, name);
  const buttons = ["btn-room-create", "btn-room-join", "btn-room-class", "btn-room-back"].map((id) => document.getElementById(id));
  buttons.forEach((b) => (b.disabled = true));
  setStatus(text);
  try {
    room = await connect(name);
    room.onChange = refreshRoom;
    setStatus("");
    refreshRoom();
    return true;
  } catch (err) {
    setStatus(err.message);
    return false;
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}

async function createMyRoom() {
  await enterRoom("Creo la stanza…", (name) => createRoom({ transport: peerTransport, name, loadout, map: settings.map, play: settings.play }));
}

async function joinTheirRoom() {
  const code = document.getElementById("room-code").value;
  const ok = await enterRoom("Mi collego…", (name) => joinRoom({ transport: peerTransport, code, name, loadout }));
  if (!ok) return;
  room.onStart = (start) => beginMatch(start);
  room.onLost = (why) => {
    room = null;
    if (match) {
      match.dispose();
      match = null;
      document.getElementById("hud").classList.add("hidden");
    }
    openRoom();
    setStatus(why);
  };
  room.ready();
}

function beginMatch(start = null) {
  audio.unlock();
  audio.ui();
  menu.classList.add("hidden");
  classScreen.classList.add("hidden");
  settingsScreen.classList.add("hidden");
  endScreen.classList.add("hidden");
  roomScreen.classList.add("hidden");
  if (match) match.dispose();
  try {
    match = startGame({
    canvas,
    settings,
    loadout,
    audio,
    net: room,
    start,
    onQuit() {
      match = null;
      leaveRoom();
      document.getElementById("hud").classList.add("hidden");
      show(menu);
      refreshProgress();
    },
    onEnd(stats) {
      const gained = xpForMatch({
        kills: stats.kills,
        deaths: stats.deaths,
        headshots: stats.headshots,
        win: stats.win,
        score: stats.score,
      });
      const before = levelFromXp(progress.xp).level;
      progress.xp += gained;
      progress.matches += 1;
      progress.kills += stats.kills;
      if (stats.win) progress.wins += 1;
      save(STORAGE.progress, progress);
      const after = levelFromXp(progress.xp);
      document.getElementById("end-title").textContent =
        stats.mode === "difesa"
          ? stats.win ? "Base difesa" : "Base perduta"
          : stats.result === "draw" ? "Pareggio" : stats.win ? "Vittoria" : "Sconfitta";
      document.getElementById("end-score").textContent = stats.mode === "difesa"
        ? `Ondate superate ${stats.wavesCleared} · Nemici abbattuti ${stats.kills}`
        : `Blu ${stats.scoreBlue} — Rosso ${stats.scoreRed} · Uccisioni ${stats.kills} · Morti ${stats.deaths}`;
      document.getElementById("end-xp").textContent = `Hai guadagnato ${gained} PE.`;
      document.getElementById("end-level").textContent =
        after.level > before ? `Sei salito al livello ${after.level}.` : `Livello ${after.level} · ${after.into}/${after.need} PE`;
      document.getElementById("hud").classList.add("hidden");
      match?.dispose();
      match = null;
      document.getElementById("btn-again").textContent = room ? "Torna alla stanza" : stats.mode === "difesa" ? "Riprova" : "Gioca ancora";
      show(endScreen);
    },
    });
  } catch (err) {
    console.error(err);
    document.getElementById("hud").classList.add("hidden");
    show(menu);
    document.getElementById("menu-progress").textContent = "Impossibile avviare la partita su questo dispositivo.";
  }
}

document.getElementById("btn-play").onclick = () => {
  settings = { ...settings, play: "tdm" };
  save(STORAGE.settings, settings);
  beginMatch();
};
document.getElementById("btn-defense").onclick = () => {
  settings = { ...settings, play: "difesa" };
  save(STORAGE.settings, settings);
  beginMatch();
};
document.getElementById("btn-online").onclick = () => {
  audio.unlock();
  setStatus("");
  openRoom();
};
document.getElementById("btn-room-create").onclick = createMyRoom;
document.getElementById("btn-room-join").onclick = joinTheirRoom;
document.getElementById("room-code").onkeydown = (e) => {
  if (e.key === "Enter") joinTheirRoom();
};
document.getElementById("room-mode").onchange = (e) => {
  if (room?.role === "host") room.setMode(e.target.value);
};
function chooseMap(id) {
  settings = { ...settings, map: id };
  save(STORAGE.settings, settings);
  document.getElementById("sel-map").value = id;
}
document.getElementById("sel-map").onchange = (e) => chooseMap(e.target.value);
document.getElementById("room-map").onchange = (e) => {
  if (room?.role !== "host") return;
  chooseMap(e.target.value);
  room.setMap(e.target.value);
};
document.getElementById("room-play").onchange = (e) => {
  if (room?.role !== "host") return;
  settings = { ...settings, play: e.target.value === "difesa" ? "difesa" : "tdm" };
  save(STORAGE.settings, settings);
  room.setPlay(settings.play);
};
document.getElementById("btn-room-start").onclick = () => beginMatch();
document.getElementById("btn-room-class").onclick = () => {
  classBack = openRoom;
  openClass();
};
document.getElementById("btn-room-back").onclick = () => {
  if (room) {
    leaveRoom();
    refreshRoom();
  } else show(menu);
};
document.getElementById("btn-class").onclick = () => {
  classBack = null;
  audio.unlock();
  openClass();
};
document.getElementById("btn-settings").onclick = () => {
  audio.unlock();
  openSettings();
};
document.getElementById("btn-class-save").onclick = () => {
  readClassForm();
  if (room?.role === "guest") room.setLoadout(loadout);
  closeClass();
};
document.getElementById("btn-class-back").onclick = closeClass;
document.getElementById("btn-settings-indietro").onclick = () => show(menu);
document.getElementById("btn-settings-back").onclick = () => {
  settings = {
    ...settings,
    sensitivity: Number(document.getElementById("set-sens").value),
    touchSensitivity: Number(document.getElementById("set-touch").value),
    volume: Number(document.getElementById("set-vol").value),
    difficulty: document.getElementById("set-diff").value,
    invertY: document.getElementById("set-invert").checked,
  };
  save(STORAGE.settings, settings);
  audio.setVolume(settings.volume);
  show(menu);
};
document.getElementById("btn-again").onclick = () => (room ? openRoom() : beginMatch());
document.getElementById("btn-end-menu").onclick = () => {
  leaveRoom();
  show(menu);
  refreshProgress();
};

settings.map = mapById(settings.map).id;
for (const id of ["sel-map", "room-map"]) fillSelect(id, MAPS, settings.map);
refreshProgress();
show(menu);
