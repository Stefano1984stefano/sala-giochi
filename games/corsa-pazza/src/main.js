import { createPlayer, respawn, stepPlayer, usePower, slip, bump, solid, progress, STEP } from './game/physics.js';
import { COURSES } from './game/course.js';
import { POWERS, choosePower, assist } from './game/powers.js';
import { loadRecord, saveRecord, sample, ghostAt } from './game/record.js';
import { keepAwake, showQr, rejoinButton } from './extra.js';
import { COLORS, cleanName, normalizeCode } from './net/protocol.js';
import { Host, Client, COUNTDOWN_MS, TOURNAMENT_ROUNDS, addBots } from './net/session.js';
import { createBot } from './game/bot.js';
import { createRoom, joinRoom } from './net/peer.js';
import { createView } from './render/scene.js';
import { createInput } from './input.js';
import { sfx, unlockAudio, toggleMute } from './audio.js';

const $ = (id) => document.getElementById(id);
const store = (area, key, value) => {
  try {
    if (value === undefined) return area().getItem(key);
    area().setItem(key, value);
  } catch { /* memoria non disponibile */ }
  return null;
};
const local = () => localStorage, session = () => sessionStorage;

// Identità per rientrare nella stessa gara dopo una disconnessione (vale per la scheda).
let myId = store(session, 'corsa-id');
if (!myId) { myId = Math.random().toString(36).slice(2, 12); store(session, 'corsa-id', myId); }

let view;
try { view = createView($('scene')); } catch {
  $('error').textContent = 'Questo dispositivo non riesce a mostrare la grafica 3D.';
}
const input = createInput({ stickZone: $('stick-zone'), stick: $('stick'), knob: $('knob'), jumpButton: $('jump'), powerButton: $('power') });
const TEAMS = ['Sole', 'Luna'];
let bananas = [];
const isTouch = matchMedia('(pointer: coarse)').matches;

let mode = null; // null | 'solo' | 'host' | 'client'
let host = null, client = null, net = null;
let room = null, code = '';
let me = createPlayer(0);
let color = Number(store(local, 'corsa-color') ?? 0) % 4;
let race = null; // { startAt, sent, time, lastCount }
const remotes = new Map(); // id -> [{at, s}]
let attempt = 0; // annulla connessioni rimaste in volo

$('name').value = store(local, 'corsa-name') ?? '';
const invited = normalizeCode(new URLSearchParams(location.search).get('stanza'));
if (invited) $('code').value = invited;

COLORS.forEach((c, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.style.background = c; b.setAttribute('role', 'radio');
  b.setAttribute('aria-label', ['Rosso', 'Azzurro', 'Giallo', 'Verde'][i]);
  b.setAttribute('aria-checked', String(i === color));
  b.onclick = () => {
    color = i; store(local, 'corsa-color', String(i));
    [...$('colors').children].forEach((x, j) => x.setAttribute('aria-checked', String(j === i)));
  };
  $('colors').append(b);
});

const myName = () => {
  const n = cleanName($('name').value);
  store(local, 'corsa-name', n);
  return n;
};

const back = rejoinButton('corsa', (c, id) => { myId = id; store(session, 'corsa-id', id); join(c); });
const invite = () => `${location.origin}${location.pathname}?stanza=${code}`;

// Comandi del telefono: sensibilità e corsa automatica, ricordate sul dispositivo.
$('steer').value = store(local, 'corsa-sterzo') ?? 'media';
$('autorun').checked = store(local, 'corsa-auto') === '1';
const applyControls = () => {
  store(local, 'corsa-sterzo', $('steer').value);
  store(local, 'corsa-auto', $('autorun').checked ? '1' : '0');
  input.configure($('steer').value, $('autorun').checked);
};
$('steer').onchange = $('autorun').onchange = applyControls;
applyControls();

function show(screen) {
  keepAwake(screen !== 'menu');
  if (screen === 'menu') { back.refresh(); showRecord(); }
  if (screen !== 'results') $('confetti').replaceChildren();
  for (const id of ['menu', 'lobby', 'results']) $(id).hidden = id !== screen;
  const playing = screen === null;
  $('hud').hidden = !playing;
  $('touch').hidden = !(playing && isTouch);
  document.body.classList.toggle('playing', playing);
  if (!playing) input.reset();
  if (playing) document.activeElement?.blur();
}

function toMenu(message = '') {
  attempt++;
  const old = net;
  mode = null; host = null; client = null; net = null; room = null; race = null; bots = [];
  old?.destroy();
  remotes.clear(); view?.clear(); bananas = [];
  me = createPlayer(0);
  busy(false);
  $('error').textContent = message;
  show('menu');
}

function busy(on, text = '') {
  for (const id of ['create', 'join', 'solo']) $(id).disabled = on;
  $('error').textContent = text;
}

// I robot li muove chi ha creato la stanza (o il proprio dispositivo, se ci si allena).
let bots = [];
function makeBots(course) {
  if (mode === 'client') return [];
  const level = host ? host.settings.robots : $('solo-robots').value;
  return (room?.players ?? []).filter((p) => p.bot).map((p) => ({ id: p.id, brain: createBot(p.slot, course, level), time: null, use: 0 }));
}
function dropBanana(owner, p) {
  const at = { x: p.x, y: Math.max(0, p.y), z: p.z - 1.2 };
  if (client) client.banana(at);
  else if (host) host.addBanana(owner, at);
  else bananas = [...bananas.slice(-5), { id: `${owner}-${race.simulated}`, owner, ...at }], view?.setBananas(bananas);
}
function eatBanana(id) {
  if (client) client.eat(id);
  else if (host) host.eatBanana(id);
  else { bananas = bananas.filter((b) => b.id !== id); view?.setBananas(bananas); }
}

// Gli altri robottini che si possono urtare (quelli appena ripartiti o arrivati no).
function obstacles(self) {
  const list = [];
  if (self !== myId && solid(me)) list.push(me);
  for (const b of bots) if (b.id !== self && solid(b.brain.player)) list.push(b.brain.player);
  if (mode === 'solo') return list;
  const at = performance.now() - 60;
  for (const [id, history] of remotes) {
    if (id === self || bots.some((b) => b.id === id)) continue;
    const s = interpolate(history, at);
    if (!((s.fx ?? 0) & 8)) list.push(s);
  }
  return list;
}

function simulateBots(elapsed) {
  if (!bots.length || elapsed < 0) return;
  const target = Math.floor(elapsed / 1000 / STEP);
  if (target - race.botSteps > 120) race.botSteps = target - 120;
  while (race.botSteps < target) {
    race.botSteps++;
    const t = race.botSteps * STEP;
    for (const bot of bots) {
      const p = bot.brain.player;
      if (p.finished) continue;
      const rivals = [me.z, ...bots.filter((b) => b !== bot).map((b) => b.brain.player.z)];
      p.assist = bot.brain.pace + assist(p.z, rivals);
      bot.brain.step(t);
      bump(p, obstacles(bot.id));
      if (p.events.includes('pickup')) { p.power = choosePower(p.z, rivals); bot.use = t + 1 + Math.random() * 3; }
      if (p.power && t > bot.use) { const kind = usePower(p); if (kind === 'banana') dropBanana(bot.id, p); }
      for (const b of bananas) {
        if (b.owner === bot.id || Math.hypot(b.x - p.x, b.z - p.z) >= 1 || Math.abs(b.y - p.y) >= 0.8) continue;
        if (slip(p)) { eatBanana(b.id); break; }
      }
      if (p.events.includes('finish')) {
        bot.time = Math.round(t * 1000);
        if (host) host.finish(bot.id, bot.time);
        else { const row = room.players.find((q) => q.id === bot.id); if (row) row.time = bot.time; }
      }
    }
  }
}

function beginRace(startAt, course) {
  const slot = client ? client.slot : 0;
  me = createPlayer(slot, course);
  view?.load(course);
  race = { startAt, sent: false, time: null, lastCount: null, simulated: 0, eaten: new Set(), course, path: [],
    botSteps: 0, lap: 0, lastBump: 0, best: mode === 'solo' ? loadRecord(course, localStorage) : null };
  bots = makeBots(course);
  remotes.clear(); view?.clear(); input.reset(); bananas = [];
  $('held').textContent = '';
  $('big').textContent = ''; $('toast').textContent = '';
  // Rientro a gara in corso: riparto dall'ultimo checkpoint salvato.
  const saved = JSON.parse(store(local, 'corsa-save') ?? 'null');
  if (client && saved && saved.code === code && Math.abs(saved.hostStart - (startAt + client.offset)) < 500) {
    me.checkpoint = saved.checkpoint;
    respawn(me);
  }
  // Rientro di chi era già arrivato: resta al traguardo.
  const mine = room?.players.find((p) => p.id === myId);
  if (mine && mine.time !== null) {
    Object.assign(me, { finished: true, x: 0, y: COURSES[course].finishY, z: COURSES[course].finishZ + 3 });
    Object.assign(race, { time: mine.time, sent: true });
  }
  show(null);
}

const addRemoteStates = (states, list = []) => {
  bananas = list;
  view?.setBananas(list);
  const at = performance.now();
  for (const [id, s] of Object.entries(states)) {
    const list = remotes.get(id) ?? [];
    list.push({ at, s });
    if (list.length > 20) list.shift();
    remotes.set(id, list);
  }
};

function onRoom(r) {
  room = r;
  if (mode === 'client') back.remember(code, myId);
  if (r.phase === 'lobby') {
    race = null; bots = []; view?.clear(); view?.load(r.settings.course); me = createPlayer(0, r.settings.course);
    renderLobby(); show('lobby');
  }
  if (r.phase === 'results') { renderResults(); show('results'); }
}

const line = (p, text) => {
  const li = document.createElement('li');
  li.style.borderColor = COLORS[p.color];
  li.textContent = text;
  return li;
};

const teamOf = (id) => room?.players.find((p) => p.id === id)?.team;
const teammate = (id) => !!room?.settings?.teams && teamOf(id) === teamOf(myId);

function renderLobby() {
  const { settings, players } = room;
  const isHost = mode === 'host';
  $('room-code').textContent = code;
  showQr($('qr'), invite());
  $('players').replaceChildren(...players.map((p) => {
    const li = line(p, `${p.bot ? '🤖 ' : ''}${p.name}${p.id === myId ? ' (tu)' : ''}${settings.teams ? ` · ${TEAMS[p.team]}` : ''}`);
    if (isHost && settings.teams) {
      li.className = 'pick'; li.tabIndex = 0;
      li.onclick = () => host?.switchTeam(p.id);
      li.onkeydown = (e) => e.key === 'Enter' && host?.switchTeam(p.id);
    }
    return li;
  }));
  $('options').hidden = !isHost;
  $('course').value = String(settings.course);
  $('tournament').checked = settings.tournament;
  $('teams').checked = settings.teams;
  $('robots').value = settings.robots;
  $('course-info').textContent = COURSES[settings.course].info;
  $('summary').textContent = isHost ? (host.canStart() ? '' : 'Serve almeno un giocatore per squadra.')
    : `${COURSES[settings.course].name}${settings.tournament ? ' · torneo in 5 gare' : ''}${settings.teams ? ' · a squadre' : ''}`;
  $('start').hidden = !isHost;
  $('start').disabled = isHost && !host.canStart();
  $('wait').hidden = isHost;
}

const fmt = (ms) => `${(ms / 1000).toFixed(1)} s`;
function renderResults() {
  const { settings = {}, round = 1, players } = room;
  const series = !!settings.tournament;
  const final = series && round >= TOURNAMENT_ROUNDS;
  const byTime = (a, b) => (a.time ?? Infinity) - (b.time ?? Infinity);
  const sorted = [...players].sort(final ? (a, b) => b.points - a.points || byTime(a, b) : byTime);
  $('results-title').textContent = final ? 'Fine del torneo!' : series ? `Gara ${round} di ${TOURNAMENT_ROUNDS}` : 'Classifica';
  $('ranking').replaceChildren(...sorted.map((p) => {
    const time = p.time === null ? 'non arrivato' : fmt(p.time);
    const extra = series || settings.teams ? ` · ${p.points} punti` : '';
    const medal = p.time === null && !final ? '' : `${['🥇', '🥈', '🥉'][sorted.indexOf(p)] ?? ''} `;
    return line(p, `${medal}${p.bot ? '🤖 ' : ''}${p.name}${settings.teams ? ` (${TEAMS[p.team]})` : ''}: ${time}${extra}`);
  }));
  confetti(sorted[0] ? COLORS[sorted[0].color] : '#ffd23f');
  if (settings.teams) {
    const [a, b] = [0, 1].map((t) => players.filter((p) => p.team === t).reduce((n, p) => n + p.points, 0));
    const verdict = a === b ? 'Pareggio!' : `${final || !series ? 'Vince' : 'In testa'} la squadra ${TEAMS[a > b ? 0 : 1]}!`;
    $('team-score').textContent = `${TEAMS[0]} ${a} – ${b} ${TEAMS[1]}. ${verdict}`;
  } else {
    const best = Math.max(...players.map((p) => p.points ?? 0));
    const champions = players.filter((p) => p.points === best).map((p) => p.name).join(' e ');
    $('team-score').textContent = final ? `Campione: ${champions}!` : '';
  }
  const boss = mode !== 'client';
  $('again').hidden = !boss;
  $('again').textContent = series && !final ? 'Prossima gara' : 'Rivincita';
  $('to-lobby').hidden = mode !== 'host';
  $('wait-again').hidden = boss;
}

for (const id of ['course', 'solo-course']) {
  COURSES.forEach((c, i) => $(id).add(new Option(c.name, String(i))));
}
const readOptions = () => host?.setSettings({
  course: Number($('course').value), tournament: $('tournament').checked, teams: $('teams').checked, robots: $('robots').value,
});
$('robots').value = $('solo-robots').value = store(local, 'corsa-robot') ?? 'normale';
$('course').onchange = $('tournament').onchange = $('teams').onchange = readOptions;
$('robots').onchange = () => { store(local, 'corsa-robot', $('robots').value); $('solo-robots').value = $('robots').value; readOptions(); };
$('solo-robots').onchange = () => store(local, 'corsa-robot', $('solo-robots').value);
$('solo-course').onchange = () => { view?.load(Number($('solo-course').value)); showRecord(); };
function showRecord() {
  const best = loadRecord(Number($('solo-course').value) || 0, localStorage);
  $('record').textContent = best ? `🏆 Il tuo record: ${fmt(best.time)} (sfida il fantasma)` : '';
}
function confetti(color) {
  if ($('confetti').childElementCount) return;
  if (mode !== 'solo') sfx.win();
  const tones = [color, '#ffd23f', '#2ec4ff', '#5fe08a', '#ff5a5f'];
  $('confetti').replaceChildren(...Array.from({ length: 70 }, (_, i) => {
    const bit = document.createElement('i');
    bit.style.left = `${Math.random() * 100}%`;
    bit.style.background = tones[i % tones.length];
    bit.style.animationDelay = `${Math.random() * 1.2}s`;
    bit.style.animationDuration = `${2 + Math.random() * 2}s`;
    return bit;
  }));
}
$('to-lobby').onclick = () => host?.toLobby();

$('create').onclick = async () => {
  unlockAudio(); busy(true, 'Creo la stanza…');
  const mine = ++attempt;
  const h = new Host({ id: myId, name: myName(), color, onChange: (r) => host === h && onRoom(r),
    onStart: (at, course) => beginRace(at, course), onStates: addRemoteStates });
  try {
    const r = await createRoom((conn) => (host === h ? h.accept(conn) : conn.close()));
    if (mine !== attempt) return r.destroy();
    net = r; code = r.code; host = h; mode = 'host';
    busy(false);
    h.setSettings({ robots: $('solo-robots').value });
    onRoom(h.snapshot());
  } catch {
    if (mine === attempt) busy(false, 'Non riesco a collegarmi. Controlla internet e riprova.');
  }
};

async function join(wanted, rejoin = 0) {
  unlockAudio();
  const c = normalizeCode(wanted);
  if (c.length !== 4) { $('error').textContent = 'Il codice ha 4 lettere.'; return; }
  busy(true, 'Mi collego…');
  const mine = ++attempt;
  try {
    const link = await joinRoom(c);
    if (mine !== attempt) return link.destroy();
    net = link; code = c; mode = 'client';
    client = new Client({
      conn: link.conn, id: myId, name: myName(), color,
      onChange: onRoom,
      // Aspetto un attimo il primo scambio di orari.
      onStart: (at, course) => { if (mine === attempt) beginRace(at, course); },
      onStates: addRemoteStates,
      onRefused: (why) => toMenu(why === 'piena' ? 'La stanza è piena (massimo 4).' : 'Gara in corso: riprova alla prossima.'),
      onClose: () => {
        if (mine !== attempt) return;
        // Provo a rientrare una volta; se l'host non c'è più torno al menu.
        const again = code;
        toMenu('Collegamento perso.');
        if (rejoin < 2) setTimeout(() => mode === null && join(again, rejoin + 1), 800);
      },
    });
    busy(false);
  } catch (e) {
    if (mine === attempt) {
      if (rejoin) toMenu('Collegamento perso: la stanza è stata chiusa o la rete non va.');
      else toMenu(e.message === 'non-trovata' ? 'Stanza non trovata. Controlla il codice.' : 'Non riesco a collegarmi. Riprova.');
    }
  }
}
$('join').onclick = () => join($('code').value);
$('code').addEventListener('keydown', (e) => e.key === 'Enter' && join($('code').value));

const startSolo = () => {
  mode = 'solo'; code = '';
  room = { phase: 'race', players: [{ id: myId, name: myName(), color, slot: 0, time: null, online: true, points: 0, team: 0 }] };
  if ($('solo-robots').value !== 'no') addBots(room.players);
  beginRace(Date.now() + COUNTDOWN_MS, Number($('solo-course').value));
};
$('solo').onclick = () => { unlockAudio(); startSolo(); };
$('start').onclick = () => host?.start();
$('again').onclick = () => (mode === 'solo' ? startSolo() : host?.start());
$('leave').onclick = $('home').onclick = $('quit').onclick = () => toMenu();
$('mute').onclick = (e) => { e.currentTarget.textContent = toggleMute() ? 'Audio no' : 'Audio sì'; e.currentTarget.blur(); };
$('share').onclick = async () => {
  const url = invite();
  try { await navigator.clipboard.writeText(url); $('share').textContent = 'Link copiato!'; }
  catch { $('share').textContent = url; }
  setTimeout(() => { $('share').textContent = 'Copia link di invito'; }, 3000);
};

let toastTimer = 0;
const toast = (text) => {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 1600);
};

// Rete: 15 invii al secondo. setInterval continua anche se l'host cambia scheda.
let netTicks = 0;
setInterval(() => {
  netTicks++;
  const s = race ? snapshotMe() : null;
  // I robot vanno avanti anche se la scheda di chi ospita è in secondo piano.
  if (race) simulateBots(Date.now() - race.startAt);
  if (host) {
    for (const b of bots) if (host.phase === 'race') host.states[b.id] = snapshot(b.brain.player);
    host.tick(s);
  }
  if (client) {
    if (s && room?.phase === 'race') client.state(s);
    if (netTicks % 30 === 0 || netTicks < 10) client.ping();
  }
}, 1000 / 15);
const fxOf = (p) => (p.shield > 0 ? 1 : 0) | (p.boost > 0 ? 2 : 0) | (p.stun > 0 ? 4 : 0) | (solid(p) ? 0 : 8);
const snapshot = (p) => ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, vx: p.vx, vz: p.vz, fx: fxOf(p) });
const snapshotMe = () => snapshot(me);

// Posizione degli altri con 100 ms di ritardo, per un movimento fluido.
function interpolate(list, at) {
  let i = list.length - 1;
  while (i > 0 && list[i].at > at) i--;
  const a = list[i], b = list[i + 1] ?? a;
  const k = b.at > a.at ? Math.max(0, Math.min(1, (at - a.at) / (b.at - a.at))) : 0;
  if (Math.abs(b.s.z - a.s.z) > 8) return b.s; // ripartenza dopo una caduta
  const mix = (u, v) => u + (v - u) * k;
  return { x: mix(a.s.x, b.s.x), y: mix(a.s.y, b.s.y), z: mix(a.s.z, b.s.z), yaw: b.s.yaw, fx: b.s.fx, vx: b.s.vx, vz: b.s.vz };
}

const rivalPositions = () => (mode === 'solo' ? bots.map((b) => b.brain.player.z)
  : [...remotes].filter(([id]) => !teammate(id)).map(([, list]) => list.at(-1).s.z));
function givePower() {
  const rivals = rivalPositions();
  me.power = choosePower(me.z, rivals);
  toast(`Hai preso: ${POWERS[me.power].label}`);
}

function firePower() {
  const kind = usePower(me);
  if (!kind) return;
  sfx[kind === 'super' ? 'turbo' : kind]();
  if (kind === 'banana') dropBanana(myId, me);
}

function simulate(elapsed) {
  // Passi fissi agganciati all'orologio di gara: uguali su ogni dispositivo.
  const target = Math.floor(elapsed / 1000 / STEP);
  if (target - race.simulated > 30) race.simulated = target - 30;
  while (race.simulated < target) {
    race.simulated++;
    const active = !me.finished;
    const move = active ? input.read() : { x: 0, z: 0 };
    me.assist = assist(me.z, rivalPositions());
    stepPlayer(me, { ...move, jump: active && input.takeJump() }, race.simulated * STEP);
    bump(me, obstacles(myId));
    if (mode === 'solo' && active) sample(race.path, race.simulated * STEP * 1000, me);
    if (active && input.takePower()) firePower();
    for (const b of bananas) {
      if (b.owner === myId || teammate(b.owner) || race.eaten.has(b.id)) continue;
      if (Math.hypot(b.x - me.x, b.z - me.z) < 1 && Math.abs(b.y - me.y) < 0.8) {
        race.eaten.add(b.id);
        if (slip(me)) { sfx.hit(); toast('Sei scivolato!'); }
        eatBanana(b.id);
      }
    }
    for (const ev of me.events) {
      if (ev === 'pickup') givePower();
      if (ev !== 'bump') sfx[ev]?.();
      else if (race.simulated - race.lastBump > 15) {
        race.lastBump = race.simulated;
        sfx.bump(); view?.squash(myId); view?.stars(me);
      }
      if (ev === 'checkpoint') {
        const course = COURSES[me.course];
        const lap = course.laps > 1 ? Math.floor((me.z + 6) / course.track.length) : 0;
        if (lap > race.lap && lap < course.laps) { race.lap = lap; toast(lap === course.laps - 1 ? 'Ultimo giro!' : `Giro ${lap + 1} di ${course.laps}`); }
        else toast('Checkpoint!');
        if (client) {
          store(local, 'corsa-save', JSON.stringify({ code, checkpoint: me.checkpoint, hostStart: race.startAt + client.offset }));
        }
      }
      if (ev === 'fall') toast('Riparti dal checkpoint');
      if (ev === 'finish') { race.time = elapsed; toast('Arrivato! Aspetta gli altri…'); }
    }
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  let t = now / 1000;
  if (race) {
    const elapsed = Date.now() - race.startAt;
    t = Math.max(0, elapsed / 1000);
    const playing = !$('hud').hidden;
    if (elapsed < 0) {
      const n = Math.ceil(elapsed / -1000);
      $('big').textContent = n > 3 ? 'Pronti?' : String(n);
      if (n !== race.lastCount && n <= 3) sfx.beep();
      race.lastCount = n;
      input.takeJump(); input.takePower();
    } else {
      if (race.lastCount !== 0) { sfx.go(); race.lastCount = 0; }
      $('big').textContent = elapsed < 800 ? 'VIA!' : '';
      if (playing) simulate(elapsed);
      simulateBots(elapsed);
    }
    $('timer').textContent = fmt(race.time ?? Math.max(0, elapsed)) ;
    if (race.time !== null && !race.sent) {
      race.sent = true;
      if (client) client.finish(race.time);
      else if (host) host.finish(myId, race.time);
      else {
        const fresh = saveRecord(race.course, race.time, race.path, localStorage);
        if (fresh) toast('Nuovo record! 🏆');
        else if (race.best) toast(`Record da battere: ${fmt(race.best.time)}`);
        room.players[0].time = Math.round(race.time);
        setTimeout(() => {
          if (mode !== 'solo' || !race?.sent) return;
          room = { phase: 'results', settings: {}, players: room.players };
          renderResults(); show('results');
        }, 1500);
      }
    }
  }
  if (!view) return;
  const at = performance.now() - 100;
  const ids = new Set();
  const dots = [];
  const gaps = [];
  if (race && room) {
    for (const p of room.players) {
      const self = p.id === myId;
      const bot = bots.find((b) => b.id === p.id);
      const list = remotes.get(p.id);
      if (!self && !bot && (!p.online || !list)) continue;
      const s = self ? me : bot ? { ...snapshot(bot.brain.player) } : interpolate(list, at);
      // L'urto si vede anche sull'altro.
      if (!self && Math.hypot(s.x - me.x, s.z - me.z) < 1.25 && race.simulated - race.lastBump < 3) view.squash(p.id);
      ids.add(p.id);
      view.setPlayer(p.id, s, { color: p.color, name: p.name, self, dt, hideTag: !self && s.z < me.z - 2 });
      dots.push({ color: COLORS[p.color], at: progress(s.z, me.course), self, name: p.name });
      if (!self) gaps.push({ name: p.name, color: COLORS[p.color], meters: Math.round(s.z - me.z) });
    }
    const ghost = race.best && ghostAt(race.best.path, Math.max(0, Date.now() - race.startAt));
    if (ghost) {
      ids.add('fantasma');
      view.setPlayer('fantasma', ghost, { color: 1, name: 'Record', self: false, dt, ghost: true, hideTag: ghost.z < me.z - 2 });
      dots.push({ color: '#ffffff88', at: progress(ghost.z, me.course), name: '👻' });
      gaps.push({ name: 'Record', color: '#ffffff', meters: Math.round(ghost.z - me.z) });
    }
  }
  view.keep(ids);
  const held = race && me.power ? POWERS[me.power].label : '';
  if ($('power').textContent !== held) {
    $('power').textContent = held;
    $('power').hidden = !held;
    $('held').hidden = !held;
    $('held').textContent = held ? `${held} · premi E` : '';
  }
  while ($('bar').children.length < dots.length) $('bar').append(document.createElement('i'));
  [...$('bar').children].forEach((el, i) => {
    el.hidden = !dots[i];
    if (dots[i]) {
      el.style.left = `${dots[i].at * 100}%`; el.style.background = dots[i].color;
      el.textContent = [...dots[i].name][0]?.toUpperCase() ?? '';
      el.classList.toggle('me', !!dots[i].self);
    }
  });
  const text = gaps.map((g) => `${g.color}|${g.meters > 2 ? '▲' : g.meters < -2 ? '▼' : '●'} ${g.name} ${Math.abs(g.meters)} m`);
  if ($('gaps').dataset.text !== text.join()) {
    $('gaps').dataset.text = text.join();
    $('gaps').replaceChildren(...text.map((line_) => {
      const [c, label] = line_.split('|');
      const el = document.createElement('span');
      el.style.color = c; el.textContent = label;
      return el;
    }));
  }
  view.render(t, race ? me : { x: 0, y: 0, z: 4 }, race ? me.cooldown : {});
}
requestAnimationFrame(frame);
show('menu');
