import { COLORS, cleanName, normalizeCode } from './protocol.js';
import { Host, Client } from './session.js';
import { createRoom, joinRoom } from './peer.js';
import { createView } from './draw.js';
import { createInput } from './input.js';
import { keepAwake, showQr, rejoinButton } from './extra.js';
import { sfx, unlockAudio, toggleMute } from './audio.js';

const $ = (id) => document.getElementById(id);
const store = (area, key, value) => {
  try {
    if (value === undefined) return window[area].getItem(key);
    window[area].setItem(key, value);
  } catch { /* memoria non disponibile */ }
  return null;
};
let myId = store('sessionStorage', 'bombe-id');
if (!myId) { myId = Math.random().toString(36).slice(2, 12); store('sessionStorage', 'bombe-id', myId); }

const view = createView($('canvas'));
const input = createInput({ stickZone: $('stick-zone'), stick: $('stick'), knob: $('knob'), jumpButton: $('bomb'), boomButton: $('boom'), pad: $('pad') });
const kind = $('controls-kind');
kind.value = store('localStorage', 'bombe-comandi') === 'cross' ? 'cross' : 'stick';
const applyKind = () => { document.body.classList.toggle('cross', kind.value === 'cross'); store('localStorage', 'bombe-comandi', kind.value); };
kind.onchange = applyKind;

let mode = null; // null | 'host' | 'client'
let solo = false, host = null, client = null, net = null, code = '';
let room = null, state = null, attempt = 0;
let color = Number(store('localStorage', 'bombe-color') ?? 0) % 4;

$('name').value = store('localStorage', 'bombe-name') ?? '';
$('code').value = normalizeCode(new URLSearchParams(location.search).get('stanza'));
COLORS.forEach((c, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.style.background = c; b.setAttribute('role', 'radio');
  b.setAttribute('aria-label', ['Rosso', 'Azzurro', 'Giallo', 'Verde'][i]);
  b.setAttribute('aria-checked', String(i === color));
  b.onclick = () => {
    color = i; store('localStorage', 'bombe-color', String(i));
    [...$('colors').children].forEach((x, j) => x.setAttribute('aria-checked', String(j === i)));
  };
  $('colors').append(b);
});
const myName = () => { const n = cleanName($('name').value); store('localStorage', 'bombe-name', n); return n; };

const back = rejoinButton('bombe', (c, id) => { myId = id; store('sessionStorage', 'bombe-id', id); join(c); });
const invite = () => `${location.origin}${location.pathname}?stanza=${code}`;

function show(screen) {
  keepAwake(screen !== 'menu');
  if (screen === 'menu') back.refresh();
  for (const id of ['menu', 'lobby', 'game']) $(id).hidden = id !== screen;
  document.body.classList.toggle('playing', screen === 'game');
  if (screen !== 'game') input.reset();
  else { document.activeElement?.blur(); view.resize(); }
}

function busy(on, message = '') {
  for (const id of ['create', 'join', 'solo']) $(id).disabled = on;
  $('error').textContent = message;
}

function toMenu(message = '') {
  attempt++;
  const old = net;
  mode = null; solo = false; host = null; client = null; net = null; room = null; state = null;
  old?.destroy();
  view.reset();
  busy(false, message);
  show('menu');
}

function onRoom(r) {
  const was = room?.phase;
  room = r;
  if (mode === 'client') back.remember(code, myId);
  if (r.phase === 'lobby') { state = null; renderLobby(); show('lobby'); }
  else if (was !== 'game' || $('game').hidden) { state = null; view.reset(); show('game'); }
}

function renderLobby() {
  const boss = mode === 'host';
  $('room-code').textContent = code;
  showQr($('qr'), invite());
  $('arena-box').hidden = !boss;
  $('arena').value = room.arena;
  $('players').replaceChildren(...room.seats.map((s) => {
    const li = document.createElement('li');
    li.style.borderColor = COLORS[s.color];
    li.textContent = `${s.name}${s.id === myId ? ' (tu)' : ''}${s.robot ? ' · robot' : ''}`;
    return li;
  }));
  $('robots-box').hidden = !boss;
  $('robots').value = String(room.robots);
  $('start').hidden = !boss;
  $('start').disabled = room.seats.length < 2;
  $('wait').hidden = boss;
}

const myIndex = () => room?.seats.findIndex((s) => s.id === myId) ?? -1;

let alarmed = false, ended = false;
function onState(s, events = []) {
  state = s;
  for (const e of events) sfx[e]?.();
  if (s.phase === 'play' && s.time > s.death && !alarmed) { alarmed = true; sfx.alarm(); }
  if (s.phase !== 'play') alarmed = false;
  if (s.phase === 'matchEnd' && !ended) sfx[s.winner === myIndex() ? 'win' : 'lose']();
  ended = s.phase === 'matchEnd';
  const nameOf = (i) => (i === myIndex() ? 'Hai' : `${room.seats[i]?.name} ha`);
  let big = '';
  const places = { classica: 'Classica', ghiaccio: 'Ghiaccio ❄️', portali: 'Portali 🌀', nastri: 'Nastri ⏩' };
  if (s.phase === 'countdown') big = s.timer > 2 ? (s.tiebreak ? 'SPAREGGIO!' : `Round ${s.round} · ${places[s.arena]}`) : String(Math.ceil(s.timer));
  if (s.phase === 'play' && s.time < 0.8) big = 'VIA!';
  if (s.phase === 'play' && s.time > s.death && s.time < s.death + 2) big = 'Arrivano i muri!';
  const mine = s.players[myIndex()];
  if (s.phase === 'play' && mine && !mine.alive) big = mine.ghost ? (mine.ghost.ready ? '' : 'Sei fuori! Tira dal bordo') : 'Sei fuori!';
  $('boom').hidden = !(mine?.alive && mine.remote);
  if (s.phase === 'roundEnd') big = s.winner === null ? 'Pareggio!' : `${nameOf(s.winner)} vinto il round!`;
  if (s.phase === 'matchEnd') big = `${nameOf(s.winner)} vinto la partita! 🏆`;
  if ($('big').textContent !== big) $('big').textContent = big;
  const scores = room.seats.map((seat, i) => `${seat.name}${seat.online ? '' : ' (assente)'} ${s.scores[i]}`);
  if ($('scores').dataset.text !== scores.join()) {
    $('scores').dataset.text = scores.join();
    $('scores').replaceChildren(...scores.map((t, i) => {
      const el = document.createElement('span');
      el.style.color = COLORS[room.seats[i].color];
      el.textContent = t;
      return el;
    }));
  }
  const over = s.phase === 'matchEnd';
  $('end').hidden = !(over && mode === 'host');
  if (over) input.reset();
}

async function create(alone = false) {
  unlockAudio();
  const mine = ++attempt;
  const h = new Host({ id: myId, name: myName(), color, onRoom: (r) => host === h && onRoom(r), onState });
  host = h; mode = 'host'; solo = alone;
  if (alone) { h.robots = 3; h.start(); return; }
  busy(true, 'Creo la stanza…');
  try {
    const r = await createRoom((conn) => (host === h ? h.accept(conn) : conn.close()));
    if (mine !== attempt) return r.destroy();
    net = r; code = r.code;
    busy(false);
    onRoom(h.room());
  } catch {
    if (mine === attempt) toMenu('Non riesco a collegarmi. Controlla internet e riprova.');
  }
}

async function join(wanted, again = 0) {
  unlockAudio();
  const c = normalizeCode(wanted);
  if (c.length !== 4) { $('error').textContent = 'Il codice ha 4 lettere.'; return; }
  const mine = ++attempt;
  busy(true, 'Mi collego…');
  try {
    const link = await joinRoom(c);
    if (mine !== attempt) return link.destroy();
    net = link; code = c; mode = 'client';
    client = new Client({
      conn: link.conn, id: myId, name: myName(), color,
      onRoom: (r) => mine === attempt && onRoom(r),
      onState: (s, ev) => mine === attempt && room && onState(s, ev),
      onRefused: (why) => toMenu(why === 'piena' ? 'La stanza è piena (massimo 4).' : 'Partita in corso: riprova tra poco.'),
      onClose: () => {
        if (mine !== attempt) return;
        toMenu('Collegamento perso.');
        if (again < 2) setTimeout(() => mode === null && join(c, again + 1), 800);
      },
    });
    busy(false);
  } catch (e) {
    if (mine !== attempt) return;
    if (again) toMenu('Collegamento perso: la stanza è stata chiusa o la rete non va.');
    else toMenu(e.message === 'non-trovata' ? 'Stanza non trovata. Controlla il codice.' : 'Non riesco a collegarmi. Riprova.');
  }
}

$('create').onclick = () => create(false);
$('solo').onclick = () => create(true);
$('join').onclick = () => join($('code').value);
$('code').addEventListener('keydown', (e) => e.key === 'Enter' && join($('code').value));
$('robots').onchange = () => host?.setRobots(Number($('robots').value));
$('start').onclick = () => host?.start();
$('arena').onchange = () => host?.setArena($('arena').value);
$('again').onclick = () => { view.reset(); host?.start(); };
$('to-lobby').onclick = () => (solo ? toMenu() : host?.toLobby());
$('leave').onclick = $('quit').onclick = () => toMenu();
$('mute').onclick = (e) => { e.currentTarget.textContent = toggleMute() ? 'Audio no' : 'Audio sì'; e.currentTarget.blur(); };
$('share').onclick = async () => {
  const url = invite();
  try { await navigator.clipboard.writeText(url); $('share').textContent = 'Link copiato!'; }
  catch { $('share').textContent = url; }
  setTimeout(() => { $('share').textContent = 'Copia link di invito'; }, 3000);
};

// Comandi letti spesso, inviati subito se cambiano (e comunque ogni tanto).
let lastSent = '', sinceSent = 0, before = performance.now(), sincePublish = 0;
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(1, (now - before) / 1000);
  before = now;
  if (mode && room?.phase === 'game') {
    const move = input.read();
    const msg = { x: move.x, y: -move.z, bomb: input.takeJump(), boom: input.takeBoom() };
    const key = `${msg.x.toFixed(1)},${msg.y.toFixed(1)}`;
    sinceSent += dt;
    if (mode === 'host') host.input(myId, msg);
    else if (msg.bomb || msg.boom || key !== lastSent || sinceSent > 0.2) { client.input(msg); lastSent = key; sinceSent = 0; }
  }
  if (host) {
    host.tick(dt);
    sincePublish += dt;
    if (sincePublish >= 0.045) { sincePublish = 0; host.publish(); }
  }
}, 1000 / 60);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state && room && !$('game').hidden) view.draw(state, room.seats, myIndex(), dt, now / 1000);
}
requestAnimationFrame(frame);
new ResizeObserver(() => view.resize()).observe($('board'));
applyKind();
show('menu');
