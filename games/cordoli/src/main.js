import { startApp, $ } from './comune/app.js';
import { sfx, unlockAudio, toggleMute, setTune, engine } from './comune/audio.js';
import { Game, LAPS, MAX_CARS, CUPS, POINTS } from './game.js';
import { CARS, LEVELS, MENU } from './physics.js';
import { N, at, TRACKS, setTrack } from './track.js';
import { Predictor, ahead } from './predict.js';
import { Renderer, trackThumb } from './render.js';
import { preview, PAINT } from './art.js';

setTune('corsa');
const motor = engine();
const canvas = $('track');
const renderer = new Renderer(canvas);
const predictor = new Predictor();
const pref = {
  get: (k, d) => { try { return localStorage.getItem(`cordoli-${k}`) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(`cordoli-${k}`, v); } catch { /* memoria non disponibile */ } },
};
let autoGas = pref.get('gas', 'auto') === 'auto';
let spin = pref.get('vista', 'fissa') === 'gira';
let hostGame = null, quality = 1.5, slow = 0;
let raceMenu = false; // il menu di chi ha creato la gara, a gara in corso
let view = null, seat = -1, running = false, cam = null, lastBump = 0, lastSkid = 0;
const now = () => performance.now() / 1000;

const time = (s) => (s > 0 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : '–');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const act = (a) => app.act(a);

// ---- comandi ----
const keys = new Set();
const touch = new Map(); // dito -> tasto
let sent = '', sentAt = 0;
function command() {
  const has = (...k) => k.some((x) => keys.has(x) || [...touch.values()].includes(x));
  const s = (has('ArrowRight', 'd', 'right') ? 1 : 0) - (has('ArrowLeft', 'a', 'left') ? 1 : 0);
  const b = has('ArrowDown', 's', ' ', 'brake') ? 1 : 0;
  const g = !b && (autoGas || has('ArrowUp', 'w', 'gas')) ? 1 : 0;
  return { s, g, b };
}
function sendInput() {
  if (!running) return;
  const c = command(), text = `${c.s}${c.g}${c.b}`, t = now();
  if (text === sent && t - sentAt < 0.25) return;
  sent = text; sentAt = t;
  act({ type: 'in', ...c, n: predictor.input(c, t) });
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || !running) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
  keys.add(k); sendInput();
});
addEventListener('keyup', (e) => { keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); sendInput(); });
addEventListener('blur', () => { keys.clear(); touch.clear(); paintPad(); sendInput(); });
const pad = $('pad');
const keyAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-key]')?.dataset.key;
function paintPad() { for (const b of pad.querySelectorAll('[data-key]')) b.classList.toggle('down', [...touch.values()].includes(b.dataset.key)); }
function finger(e, on) {
  const key = on && keyAt(e);
  if (key) touch.set(e.pointerId, key); else touch.delete(e.pointerId);
  paintPad(); sendInput();
}
pad.addEventListener('pointerdown', (e) => { e.preventDefault(); pad.setPointerCapture?.(e.pointerId); finger(e, true); });
// Il pollice può scivolare da una freccia all'altra senza staccarsi.
pad.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') finger(e, true); });
for (const type of ['pointerup', 'pointercancel']) pad.addEventListener(type, (e) => finger(e, false));
$('game').addEventListener('contextmenu', (e) => e.preventDefault());

// ---- scelta dell'auto e classifica ----
function panel(html) {
  const el = $('screen');
  el.hidden = !html;
  if (el.dataset.html === html) return;
  el.dataset.html = html; el.innerHTML = html;
  for (const c of el.querySelectorAll('canvas[data-kind]')) preview(c, +c.dataset.kind, +c.dataset.color);
  for (const c of el.querySelectorAll('canvas[data-track]')) trackThumb(c, c.dataset.track);
}
const opt = (a, label, on, extra = '') => `<button type="button" data-a='${JSON.stringify(a)}' class="${on ? 'on' : ''}" ${extra}>${label}</button>`;

const stars = (n) => '★'.repeat(n) + '☆'.repeat(4 - n);
function choiceHtml() {
  const boss = app.isHost(), me = view.players[seat];
  if (!me) return '';
  const cars = MENU.map((i) => opt({ type: 'class', kind: i }, `<canvas width="180" height="84" data-kind="${i}" data-color="${me.color}"></canvas><b>${CARS[i].name}</b>`, view.kind === i, boss ? '' : 'disabled')).join('');
  const tracks = Object.entries(TRACKS).map(([id, t]) => opt({ type: 'track', id }, `<canvas width="180" height="120" data-track="${id}"></canvas><b>${t.name}</b>`, view.track === id, boss ? '' : 'disabled')).join('');
  const car = CARS[view.kind];
  const about = `<p class="sub">${TRACKS[view.track].note}</p>`;
  const cup = view.cups;
  const stats = `<p class="sub"><b>${car.name}:</b> ${car.note}<br><span class="stat">Velocità ${stars(car.stars[0])} · Curve ${stars(car.stars[1])} · Freni ${stars(car.stars[2])}</span></p>`;
  const people = view.players.length, bots = view.grid.length - people;
  const grid = view.grid.map((e) => `<li style="border-color:${PAINT[e.color]}">${esc(e.name)}${view.players[e.seat] ? '' : ' 🤖'}</li>`).join('');
  const host = boss ? `<div class="opts"><span>Giri</span>${LAPS.map((n) => opt({ type: 'laps', n }, n, view.laps === n)).join('')}</div>
      <div class="opts"><span>Soste ai box</span>${opt({ type: 'pits', on: true }, 'Sì', view.pits)}${opt({ type: 'pits', on: false }, 'No', !view.pits)}</div>
      ${view.pits ? '<p class="sub">Gomme e benzina si consumano. Un pieno basta per circa 4 giri: la corsia dei box è a sinistra sul rettilineo.</p>' : ''}
      <div class="opts"><span>Auto del computer</span>${Array.from({ length: MAX_CARS - people + 1 }, (_, n) => opt({ type: 'bots', n }, n || 'Nessuna', bots === n)).join('')}</div>
      <p class="sub">In pista: ${view.grid.length} auto su ${MAX_CARS}.</p>
      ${bots ? `<div class="opts"><span>Bravura</span>${LEVELS.map((l, n) => opt({ type: 'level', n }, l.name, view.level === n)).join('')}</div>` : ''}`
    : `<p class="sub">${view.laps} ${view.laps > 1 ? 'giri' : 'giro'} · ${view.pits ? 'con soste ai box' : 'senza soste'} · ${bots ? `${bots} auto del computer (${LEVELS[view.level].name})` : 'senza auto del computer'}</p>`;
  return `<div class="card"><h2>${boss ? 'Prepara la gara' : cup ? '🏆 Campionato' : `${TRACKS[view.track].name} · ${car.name}`}</h2>
    ${boss ? `<div class="opts"><span>🏆 Campionato (gare)</span>${[0, ...CUPS].map((n) => opt({ type: 'cup', n }, n || 'No', cup === n)).join('')}</div>` : ''}
    ${cup ? `<p class="sub">${cup} gare: a ogni gara pista e auto a caso, uguali per tutti. Punti: ${POINTS.join(', ')}. A pari punti vince chi ha meno secondi di distacco.</p>`
    : `<div class="cars tracks">${tracks}</div>${about}
    <div class="cars">${cars}</div>${stats}`}
    <div class="opts"><span>Acceleratore</span>${opt({ local: 'gas', v: 'auto' }, 'Automatico', autoGas)}${opt({ local: 'gas', v: 'mano' }, 'A mano', !autoGas)}</div>
    ${host}<ul>${grid}</ul>
    ${boss ? '<button type="button" class="go" data-a=\'{"type":"go"}\'>🏁 Via!</button>' : '<p class="sub">Aspetta il via di chi ha creato la gara…</p>'}</div>`;
}

const medal = (k) => ['🥇', '🥈', '🥉', '4°', '5°'][k];
/** Classifica del campionato: dopo ogni gara, e alla fine il podio con la coppa. */
function cupHtml() {
  const { races, done, next, table } = view.cup, boss = app.isHost();
  const you = (e) => (e.seat === seat ? ' (tu)' : '');
  const race = view.results.map((r, k) => `<li style="border-color:${PAINT[r.color]}"><b>${medal(k)}</b> ${esc(r.name)}<span>+${POINTS[k]}<small>${k ? `${r.time ? '' : 'circa '}${r.gap.toFixed(1)} s dal primo` : r.time ? time(r.time) : ''}</small></span></li>`).join('');
  const rows = table.map((e, k) => `<li style="border-color:${PAINT[e.color]}"><b>${medal(k)}</b> ${esc(e.name)}${you(e)}<span>${e.points} ${e.points === 1 ? 'punto' : 'punti'}<small>distacco totale ${e.gap.toFixed(1)} s${e.wins ? ` · ${e.wins} ${e.wins > 1 ? 'vittorie' : 'vittoria'}` : ''}</small></span></li>`).join('');
  if (!next) {
    const podium = [1, 0, 2].filter((k) => table[k]).map((k) => `<div class="p${k + 1}"><i>${k ? medal(k) : '🏆'}</i><b>${esc(table[k].name)}</b><em style="background:${PAINT[table[k].color]}">${k + 1}</em></div>`).join('');
    return `<div class="card"><h2>${table[0].seat === seat ? 'Hai vinto il campionato!' : `${esc(table[0].name)} vince il campionato!`}</h2>
      <div class="podium">${podium}</div><h3>Classifica finale</h3><ul class="res">${rows}</ul><h3>Ultima gara</h3><ul class="res">${race}</ul>
      ${boss ? '<button type="button" class="go" data-a=\'{"type":"next"}\'>Nuovo campionato</button><button type="button" class="other" data-a=\'{"type":"again"}\'>Cambia gara</button>' : '<p class="sub">Aspetta chi ha creato la gara…</p>'}</div>`;
  }
  return `<div class="card"><h2>Gara ${done} di ${races}</h2><p class="sub">${TRACKS[view.track].name} · ${CARS[view.kind].name}</p><ul class="res">${race}</ul>
    <h3>🏆 Classifica del campionato</h3><ul class="res">${rows}</ul>
    <p class="sub">Prossima gara: <b>${TRACKS[next.track].name}</b> con <b>${CARS[next.kind].name}</b></p>
    ${boss ? `<button type="button" class="go" data-a='{"type":"next"}'>Gara ${done + 1} di ${races}</button><button type="button" class="other" data-a='{"type":"again"}'>Interrompi il campionato</button>` : '<p class="sub">Aspetta il via di chi ha creato la gara…</p>'}</div>`;
}
function resultsHtml() {
  if (view.cup) return cupHtml();
  const rows = view.results.map((r, k) => `<li style="border-color:${PAINT[r.color]}"><b>${['🥇', '🥈', '🥉', '4°', '5°'][k]}</b> ${esc(r.name)}<span>${r.time ? time(r.time) : 'non arrivato'}<small>${k && r.time && view.results[0].time ? `distacco ${(r.time - view.results[0].time).toFixed(1)} s · ` : ''}giro migliore ${time(r.best)}</small></span></li>`).join('');
  const record = +pref.get(`record-${view.track}-${view.kind}`, 0);
  return `<div class="card"><h2>🏁 Classifica</h2><ul class="res">${rows}</ul>${record ? `<p class="sub">Il tuo record sul giro (${TRACKS[view.track].name}, ${CARS[view.kind].name}): ${time(record)}</p>` : ''}
    ${app.isHost() ? '<button type="button" class="go" data-a=\'{"type":"restart"}\'>Rivincita</button><button type="button" class="other" data-a=\'{"type":"again"}\'>Cambia gara</button>' : '<p class="sub">Aspetta la rivincita…</p>'}</div>`;
}
function raceMenuHtml() {
  const friends = view.players.length > 1 ? '<p class="sub">Gli amici restano collegati.</p>' : '';
  return `<div class="card menu"><h2>Gara</h2>${friends}
    <button type="button" class="go" data-a='{"type":"restart"}'>Ricomincia la gara</button>
    <button type="button" class="other" data-a='{"type":"again"}'>${view.cup ? 'Interrompi il campionato' : 'Cambia gara'}</button>
    <button type="button" class="other" data-a='{"local":"chiudi"}'>Continua a correre</button></div>`;
}
$('gara').onclick = (e) => { raceMenu = !raceMenu; e.currentTarget.blur(); refresh(); };
$('screen').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  sfx.tap();
  const a = JSON.parse(b.dataset.a);
  raceMenu = false;
  if (a.local === 'chiudi') refresh();
  else if (a.local) { autoGas = a.v === 'auto'; pref.set('gas', a.v); refresh(); } else act(a);
});

function refresh() {
  if (!view) return;
  setTrack(view.track); renderer.use();
  const phase = view.phase;
  running = phase === 'semaforo' || phase === 'gara' || phase === 'fine';
  const driving = (phase === 'semaforo' || phase === 'gara') && !!view.cars[seat];
  pad.hidden = !driving;
  pad.classList.toggle('manual', !autoGas);
  $('hud').hidden = !running;
  const racing = phase === 'semaforo' || phase === 'gara';
  $('gara').hidden = !(racing && app.isHost());
  if (!racing) raceMenu = false;
  panel(phase === 'scelta' ? choiceHtml() : phase === 'fine' && view.results ? resultsHtml() : raceMenu ? raceMenuHtml() : '');
}

// ---- disegno ----
function fit() {
  const d = Math.min(quality, devicePixelRatio || 1);
  canvas.width = Math.round(canvas.clientWidth * d); canvas.height = Math.round(canvas.clientHeight * d);
  cam = null;
}
addEventListener('resize', fit);

const baseScale = () => Math.max(Math.min(canvas.width, canvas.height) / 700, Math.max(canvas.width, canvas.height) / 1500);
function camera(dt, cars) {
  const me = cars[seat] ?? cars[view.order[0]];
  const w = canvas.width, h = canvas.height;
  const base = baseScale();
  if (!me) return { x: 2100, y: 1500, scale: Math.min(w / 4300, h / 3050), rot: 0, cy: 0.5 };
  const x = me.x + me.ox, y = me.y + me.oy;
  // Si allarga un po' quando le altre auto sono vicine e quando si va forte.
  let far = 0;
  for (const c of cars) { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d > far && d < 700) far = d; }
  const speed = Math.hypot(me.vx, me.vy);
  const lead = spin ? 0.08 : 0.26;
  const target = {
    lx: me.vx * lead, ly: me.vy * lead,
    scale: base * (1 - (far / 700) * 0.12 - Math.min(1, speed / 800) * 0.14),
    rot: spin ? -(me.a + me.oa) - Math.PI / 2 : 0,
  };
  if (!cam || Math.hypot(cam.x - x, cam.y - y) > 900) cam = { ...target };
  // L'auto resta ferma sullo schermo: si ammorbidisce solo lo sguardo in avanti, mai la posizione.
  const k = 1 - Math.exp(-dt * 3), z = 1 - Math.exp(-dt * 1.5);
  cam.lx += (target.lx - cam.lx) * k; cam.ly += (target.ly - cam.ly) * k;
  cam.scale += (target.scale - cam.scale) * z;
  cam.rot += Math.atan2(Math.sin(target.rot - cam.rot), Math.cos(target.rot - cam.rot)) * (1 - Math.exp(-dt * 5));
  cam.x = x + cam.lx; cam.y = y + cam.ly;
  cam.cy = spin ? 0.62 : h > w ? 0.45 : 0.5;
  return cam;
}

function gauges(c) {
  const on = !!c?.pits && !c.done;
  $('gauges').hidden = !on;
  if (!on) { note(c, ''); return; }
  for (const [id, v] of [['fuel', c.fuel], ['tyres', 1 - c.wear]]) {
    $(id).style.width = `${Math.round(v * 100)}%`;
    $(id).style.background = v > 0.45 ? '#4fe07c' : v > 0.2 ? '#ffd23f' : '#ff4d5e';
  }
  note(c, c.service > 0 ? `🔧 Pit stop… ${Math.ceil(c.service)}` : c.fuel <= 0 ? '⛽ Sei a secco: ai box!' : c.fuel < 0.25 ? '⛽ Poca benzina: ai box!' : c.wear > 0.75 ? '🛞 Gomme finite: ai box!' : '');
}

let wrongSince = 0;
function note(c, text) {
  const p = c && !c.done && view.phase === 'gara' ? at(c.i) : null;
  if (p && c.vx * p.tx + c.vy * p.ty < -60) wrongSince ||= now(); else wrongSince = 0;
  const trouble = c?.crash > 0 ? (c.rolled ? '💥 Ribaltato!' : '🌀 Testacoda!') : c?.stress > 0.3 || (CARS[c?.kind]?.trailer && Math.abs(Math.sin((c.a - c.ta) / 2)) > 0.47 && Math.hypot(c.vx, c.vy) > 170) ? '⚠️ Rallenta, sbanda!' : '';
  put('note', trouble || (wrongSince && now() - wrongSince > 0.8 ? '⚠️ Contromano!' : text)
    || (view.cup && view.phase === 'semaforo' ? `Gara ${view.cup.done + 1} di ${view.cup.races}<br>${TRACKS[view.track].name} · ${CARS[view.kind].name}` : ''));
}
const put = (id, html) => { const el = $(id); if (el.dataset.v !== html) { el.dataset.v = html; el.innerHTML = html; } };

const gapText = (g) => (!g ? '' : g.laps ? `${g.laps} ${g.laps > 1 ? 'giri' : 'giro'}` : `${g.s.toFixed(1)} s`);
/** Distacco dall'auto davanti e da quella dietro. */
function gaps() {
  const rank = view.order.indexOf(seat);
  if (rank < 0 || view.phase !== 'gara') return '';
  const line = (i, g, arrow, color) => (g ? `<div style="color:${color}">${arrow} ${gapText(g)} <small>${esc(view.cars[i].name)}</small></div>` : '');
  const ahead = view.order[rank - 1], behind = view.order[rank + 1];
  return (rank > 0 ? line(ahead, view.cars[seat].gap, '▲', '#ff9d9d') : '') + (behind === undefined ? '' : line(behind, view.cars[behind].gap, '▼', '#8ff0ad'));
}
function hud() {
  const c = view.cars[seat];
  const order = view.order;
  gauges(c);
  put('lights', String(view.phase === 'semaforo' ? (view.countdown > 3 ? 'Pronti…' : view.countdown) : view.phase === 'gara' && view.clock < 1 ? 'VIA!' : ''));
  if (!c) { put('pos', 'Guardi la gara'); put('lap', ''); put('times', ''); put('gap', ''); return; }
  put('pos', `<b>${order.indexOf(seat) + 1}°</b>/${view.cars.length}`);
  put('lap', c.done ? 'Arrivato!' : `Giro ${Math.min(view.laps, Math.max(1, Math.floor(c.prog / N) + 1))}/${view.laps}`);
  const current = view.phase === 'gara' && !c.done ? view.clock - c.lapStart : c.last;
  put('gap', gaps());
  put('times', `⏱ ${time(current)}<small>migliore ${time(c.best)}</small>`);
}

let before = now();
function frame(stamp) {
  requestAnimationFrame(frame);
  const t = stamp / 1000, raw = t - before, dt = Math.max(0, Math.min(0.05, raw));
  before = t;
  if (!view || $('game').hidden) return motor.stop();
  setTrack(view.track); renderer.use();
  // Se il telefono non ce la fa, si disegna un po' meno fitto.
  slow = raw > 0.026 && raw < 0.2 ? slow + 1 : Math.max(0, slow - 0.25);
  if (slow > 45 && quality > 1) { quality = quality > 1.25 ? 1.25 : 1; slow = 0; fit(); }
  sendInput();
  const mine = running && view.phase !== 'semaforo' && view.cars[seat] && !view.cars[seat].done ? command() : null;
  // Chi arbitra disegna la gara vera, portata avanti fino a questo istante; gli altri la loro previsione.
  const real = app.isHost() && hostGame?.cars.length ? hostGame.cars : null;
  let cars;
  if (real) {
    const lead = running && view.phase !== 'semaforo' ? Math.max(0, Math.min(0.08, (stamp - hostGame.stamp) / 1000 + hostGame.rest)) : 0;
    cars = real.map((c) => ahead(c, lead));
  } else {
    predictor.advance(dt, mine);
    cars = predictor.shown();
  }
  renderer.effects(cars, dt);
  const lights = view.phase === 'semaforo' ? Math.max(0, 4 - view.countdown) : view.phase === 'gara' && view.clock < 2 ? -1 : 0;
  renderer.draw(camera(dt, cars), cars, { time: t, lights, me: seat, base: baseScale() });
  if (running) renderer.map($('map'), cars, seat);
  const me = cars[seat];
  if (me && (view.phase === 'gara' || view.phase === 'semaforo') && !view.cars[seat].done) {
    const T = CARS[me.kind], speed = Math.hypot(me.vx, me.vy);
    motor.set(view.phase === 'semaforo' ? (command().g && !autoGas ? 0.25 : 0.05) : Math.min(0.99, speed / T.vmax), !!mine?.g, T.pitch);
    const source = real ? real[seat] : predictor.cars[seat];
    if (source.hit && t - lastBump > 0.35) { lastBump = t; sfx.bump(); navigator.vibrate?.(25); }
    source.hit = 0;
    if ((me.slip > 0.25 || me.surf === 'ghiaia') && speed > 150 && t - lastSkid > 0.13) { lastSkid = t; (me.surf === 'ghiaia' ? sfx.gravel : sfx.skid)(); }
  } else motor.stop();
}
requestAnimationFrame(frame);

function reset() {
  view = null; running = false; raceMenu = false; $('gara').hidden = true; cam = null; sent = ''; keys.clear(); touch.clear();
  predictor.reset(); renderer.clear(); motor.stop(); panel(''); $('pad').hidden = true; $('hud').hidden = true;
}
const vistaLabel = () => { $('vista').textContent = spin ? 'Visuale: gira' : 'Visuale: fissa'; };
$('vista').onclick = (e) => { spin = !spin; pref.set('vista', spin ? 'gira' : 'fissa'); vistaLabel(); e.currentTarget.blur(); };
$('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
vistaLabel();

const app = startApp({
  key: 'cordoli', minPlayers: 1,
  createGame: (players) => (hostGame = new Game(players)),
  unlock: unlockAudio,
  onRoom(_, me) { seat = me; },
  onStart(_, me) { reset(); seat = me; fit(); },
  onStop() { reset(); hostGame = null; },
  onView(v) {
    const was = view?.race, ended = v.phase === 'fine' && view?.phase === 'gara' && v.cup && !v.cup.next;
    view = v;
    if (v.phase === 'semaforo' && was !== v.race) { keys.clear(); touch.clear(); paintPad(); renderer.clear(); predictor.reset(); cam = null; sent = ''; }
    if (v.cars.length && !app.isHost()) predictor.snapshot(v, seat, now()); else if (!v.cars.length) predictor.reset();
    refresh(); hud();
    if (ended) { sfx.finish(); const c = v.cars[v.cup.table[0].seat]; if (c) renderer.party(c.x, c.y); }
  },
  onMessage(m) {
    if (m.type === 'light') sfx.light();
    else if (m.type === 'go') sfx.go();
    else if (m.type === 'lap' || m.type === 'finish') {
      const key = `record-${view?.track}-${view?.kind}`, record = +pref.get(key, 0);
      if (m.time > 0 && (!record || m.time < record)) pref.set(key, String(m.time));
      if (m.type === 'lap') sfx.lap();
      else { sfx.finish(); const c = app.isHost() ? hostGame?.cars[seat] : predictor.cars[seat]; if (c) renderer.party(c.x, c.y); }
    }
  },
  tick() {},
});
