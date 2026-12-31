import { startApp, $ } from './comune/app.js';
import { sfx, unlockAudio, toggleMute, setTune, engine } from './comune/audio.js';
import { Game, LAPS, MAX_CARS, CUPS, POINTS } from './game.js';
import { CARS, LEVELS, MENU, TYRES, badTyre, gearsOf } from './physics.js';
import { drawDial } from './dial.js';
import { ITEMS } from './pazzi.js';
import { N, at, TRACKS, setTrack, surprise } from './track.js';
import { Predictor, ahead } from './predict.js';
import { Renderer, trackThumb } from './render.js';
import { preview, PAINT } from './art.js';
import { loadProfile, saveLap, saveRace, saveProfile, saveGhost, loadGhost, ghostAt } from './profilo.js';
import { GARAGE, PARTS, priceOf, dress } from './garage.js';
import { cleanName } from './comune/protocol.js';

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
let handShift = pref.get('cambio') === 'mano', shifter = 1; // cambio automatico o a mano
let uses = 0, held = false; // oggetti lanciati in questa gara
let tyreChoice = 0; // le gomme scelte per il prossimo pit stop (0: quelle adatte al tempo)
let spin = pref.get('vista', 'fissa') === 'gira';
let shadow = pref.get('fantasma', 'si') === 'si', more = false; // il fantasma, e le opzioni in più nella scelta
let tape = [], lastTape = [], tapeLap = -1, ghost = null, ghostId = '', viewAt = 0;
let hostGame = null, quality = 1.5, slow = 0;
let gain = 0, lookSent = 0; // monete dell'ultima gara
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
  const t = has('Shift', 't', 'x', 'turbo') ? 1 : 0;
  const p = !b && has('ArrowUp', 'w', 'gas') ? 1 : 0; // il gas premuto davvero: serve alla partenza
  const g = !b && (autoGas || t || p) ? 1 : 0;
  const m = handShift && view && gearsOf(view.kind) > 1 ? shifter : 0;
  // Nei Kart Pazzi il tasto del turbo lancia l'oggetto: conta ogni pressione.
  if (t && !held && view?.mad) uses++;
  held = !!t;
  return { s, g, b, t, m, p, k: tyreChoice, u: uses };
}
function pickTyre(k) { tyreChoice = k; sendInput(); hud(); }
$('pick').innerHTML = TYRES.slice(1).map((t, n) => `<button type="button" data-tyre="${n + 1}" style="--c:${t.color}" aria-label="Gomme ${t.name}">${t.mark}</button>`).join('');
$('pick').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-tyre]'); if (b) { e.preventDefault(); pickTyre(+b.dataset.tyre); } });
/** Cambio a mano: su o giù di una marcia. */
function shift(d) {
  if (!view || !handShift) return;
  shifter = Math.max(1, Math.min(gearsOf(view.kind), shifter + d));
  sendInput();
}
function sendInput() {
  if (!running) return;
  const c = command(), text = `${c.s}${c.g}${c.b}${c.t}${c.m}${c.p}${c.k}-${c.u}`, t = now();
  if (text === sent && t - sentAt < 0.25) return;
  sent = text; sentAt = t;
  act({ type: 'in', ...c, n: predictor.input(c, t) });
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || !running) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
  if (!e.repeat && (k === 'e' || k === 'q')) shift(k === 'e' ? 1 : -1);
  if (view?.pits && k >= '1' && k <= '5' && k.length === 1) pickTyre(+k);
  keys.add(k); sendInput();
});
addEventListener('keyup', (e) => { keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); sendInput(); });
addEventListener('blur', () => { keys.clear(); touch.clear(); paintPad(); sendInput(); });
const pad = $('pad');
const keyAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-key]')?.dataset.key;
function paintPad() { for (const b of pad.querySelectorAll('[data-key]')) b.classList.toggle('down', [...touch.values()].includes(b.dataset.key)); }
function finger(e, on) {
  const key = on && keyAt(e);
  if (key && key !== touch.get(e.pointerId) && (key === 'up' || key === 'down')) shift(key === 'up' ? 1 : -1);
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
  for (const c of el.querySelectorAll('canvas[data-kind]')) preview(c, +c.dataset.kind, +c.dataset.color, JSON.parse(c.dataset.look || '[0,0,0]'));
  for (const c of el.querySelectorAll('canvas[data-track]')) trackThumb(c, c.dataset.track);
}
const opt = (a, label, on, extra = '') => `<button type="button" data-a='${JSON.stringify(a)}' class="${on ? 'on' : ''}" ${extra}>${label}</button>`;

const METEO = ['☀️ Sole', '🌧️ Pioggia', '🎲 A caso', '🌦️ Variabile'];
const TEAM = ['', '🔵', '🟠'], TEAMS = ['', 'Squadra blu', 'Squadra arancio'];
const stars = (n) => '★'.repeat(n) + '☆'.repeat(4 - n);
function choiceHtml() {
  const boss = app.isHost(), me = view.players[seat];
  if (!me) return '';
  const cars = MENU.map((i) => opt({ type: 'class', kind: i }, `<canvas width="180" height="84" data-kind="${i}" data-color="${me.color}" data-look="${JSON.stringify(me.look ?? [0, 0, 0])}"></canvas><b>${CARS[i].name}</b>`, view.kind === i, boss ? '' : 'disabled')).join('');
  const tracks = Object.entries(TRACKS).map(([id, t]) => opt({ type: 'track', id }, `<canvas width="180" height="120" data-track="${id}"></canvas><b>${t.name}</b>`, view.track === id, boss ? '' : 'disabled')).join('');
  const car = CARS[view.kind];
  const about = `<p class="sub">${TRACKS[view.track].note}</p>`;
  const cup = view.cups;
  const yes = (type, label, on) => `<div class="opts"><span>${label}</span>${opt({ type, on: true }, 'Sì', on)}${opt({ type, on: false }, 'No', !on)}</div>`;
  const local = `<div class="opts"><span>Acceleratore</span>${opt({ local: 'gas', v: 'auto' }, 'Automatico', autoGas)}${opt({ local: 'gas', v: 'mano' }, 'A mano', !autoGas)}</div>
    <div class="opts"><span>Cambio</span>${opt({ local: 'cambio', v: 'auto' }, 'Automatico', !handShift)}${opt({ local: 'cambio', v: 'mano' }, 'A mano', handShift)}</div>
    ${handShift ? '<p class="sub">Le marce si cambiano con ▲ e ▼ (tasti E e Q). Nella marcia giusta vai un po\' più forte che in automatico. Il kart ha una marcia sola.</p>' : ''}
    <div class="opts"><span>👻 Fantasma del tuo record</span>${opt({ local: 'fantasma', v: 'si' }, 'Sì', shadow)}${opt({ local: 'fantasma', v: 'no' }, 'No', !shadow)}</div>`;
  const stats = `<p class="sub"><b>${car.name}:</b> ${car.note}<br><span class="stat">Velocità ${stars(car.stars[0])} · Curve ${stars(car.stars[1])} · Freni ${stars(car.stars[2])}</span></p>`;
  const people = view.players.length, bots = view.grid.length - people;
  const grid = view.grid.map((e) => `<li style="border-color:${PAINT[e.color]}">${view.teams ? `${TEAM[e.team]} ` : ''}${esc(e.name)}${view.players[e.seat] ? '' : ' 🤖'}</li>`).join('');
  const host = boss ? `${view.elim ? '' : `<div class="opts"><span>Giri</span>${LAPS.map((n) => opt({ type: 'laps', n }, n, view.laps === n)).join('')}</div>`}
      <div class="opts"><span>Meteo</span>${METEO.map((t, n) => opt({ type: 'meteo', n }, t, view.meteo === n)).join('')}</div>
      ${view.teams ? `<div class="opts"><span>Compagno di ${esc(view.players[0].name)}</span>${view.grid.slice(1).map((e) => opt({ type: 'mate', n: e.seat }, esc(e.name), e.team === 1)).join('')}</div>` : `<div class="opts"><span>Auto del computer</span>${Array.from({ length: MAX_CARS - people + 1 }, (_, n) => opt({ type: 'bots', n }, n || 'Nessuna', bots === n)).join('')}</div>`}
      <p class="sub">In pista: ${view.grid.length} auto su ${MAX_CARS}.</p>
      ${bots ? `<div class="opts"><span>Bravura</span>${LEVELS.map((l, n) => opt({ type: 'level', n }, l.name, view.level === n)).join('')}</div>` : ''}
      <button type="button" class="other more" data-a='{"local":"altro"}'>${more ? 'Meno opzioni ▲' : 'Altre opzioni ▼'}</button>
      ${more ? `${yes('qualify', '⏱ Qualifica', view.qualify)}${view.qualify ? '<p class="sub">Prima un giro contro il tempo: chi è più veloce parte davanti.</p>' : ''}
      ${yes('aero', '💨 Scia', view.aero)}${view.aero ? '<p class="sub">Dietro a un\'altra auto vai più forte.</p>' : ''}
      ${view.mad ? '' : yes('drs', '📡 DRS', view.drs)}${view.drs && !view.mad ? '<p class="sub">Come in F1: a meno di un secondo da chi ti sta davanti vai più veloce, anche oltre la scia.</p>' : ''}
      ${view.mad ? '' : yes('nitro', '🚀 Turbo', view.nitro)}${view.nitro && !view.mad ? '<p class="sub">Una spinta una volta a giro: pulsante TURBO, o tasto T.</p>' : ''}
      ${yes('night', '🌙 Gara di notte', view.night)}${view.night ? '<p class="sub">Si vede bene solo dove arrivano i fari.</p>' : ''}
      ${view.mad ? '' : yes('damage', '🔧 Danni', view.damage)}${view.damage && !view.mad ? '<p class="sub">Troppi colpi e l\'auto rallenta: per ripararla passa ai box, a sinistra sul rettilineo.</p>' : ''}
      ${view.mad ? '' : yes('safety', '🚨 Safety car', view.safety)}${view.safety && !view.mad ? '<p class="sub">Dopo un incidente grosso tutti in fila dietro alla safety car, poi si riparte.</p>' : ''}
      ${view.mad ? '' : yes('pits', '⛽ Soste ai box', view.pits)}${view.pits && !view.mad ? '<p class="sub">Gomme e benzina si consumano (un pieno: circa 4 giri), quindi conviene correre almeno 5 giri. In gara scegli le gomme del prossimo pit stop: <b>S</b> soft rosse, <b>M</b> medie gialle, <b>H</b> hard bianche, <b>I</b> intermedie verdi, <b>W</b> full wet blu (tasti 1-5). La corsia dei box è a sinistra sul rettilineo.</p>' : ''}
      ${local}` : ''}`
    : `<p class="sub">${view.mad ? 'Kart Pazzi · ' : ''}${view.elim ? 'Eliminazione' : `${view.teams ? 'A squadre · ' : ''}${view.laps} ${view.laps > 1 ? 'giri' : 'giro'}`} · ${METEO[view.meteo]}${view.qualify ? ' · con qualifica' : ''}${view.aero ? ' · scia' : ''}${view.drs ? ' · DRS' : ''}${view.nitro ? ' · turbo' : ''}${view.night ? ' · di notte' : ''}${view.damage ? ' · danni' : ''}${view.safety ? ' · safety car' : ''} · ${view.pits ? 'con soste ai box' : 'senza soste'} · ${bots ? `${bots} auto del computer (${LEVELS[view.level].name})` : 'senza auto del computer'}</p>`;
  return `<div class="card"><h2>${boss ? 'Prepara la gara' : cup ? '🏆 Campionato' : `${TRACKS[view.track].name} · ${car.name}`}</h2>
    ${boss ? `<div class="opts modes">${opt({ type: 'cup', n: 0 }, '🏁 Gara', !cup && !view.elim && !view.teams && !view.mad)}${opt({ type: 'cup', n: cup || CUPS[0] }, '🏆 Campionato', !!cup)}${opt({ type: 'elim' }, '❌ Eliminazione', view.elim)}${opt({ type: 'teams' }, '👥 Squadre', view.teams)}${opt({ type: 'mad' }, '🎉 Kart Pazzi', view.mad)}</div>` : ''}
    ${view.mad ? `<p class="sub"><b>Kart Pazzi:</b> passa sulle casse <b>?</b> e lancia quello che trovi col tasto in alto a destra (o T): ${ITEMS.razzo} razzo, ${ITEMS.peperoncino} peperoncino per scattare, ${ITEMS.scudo} scudo, ${ITEMS.olio} olio dietro di te. Tieni una curva a lungo e quando raddrizzi parte il turbo: scintille azzurre, arancio, viola.</p>` : ''}
    ${boss && cup ? `<div class="opts"><span>Gare del campionato</span>${CUPS.map((n) => opt({ type: 'cup', n, x: 1 }, n, cup === n)).join('')}</div>` : ''}
    ${view.teams ? `<p class="sub">Due contro due: si sommano i punti dei due compagni (${POINTS.slice(0, 4).join(', ')}).${view.grid.length > 4 ? ' In cinque contano i due migliori di ogni squadra.' : ''}</p>` : ''}
    ${view.elim ? `<p class="sub">A ogni giro l'ultimo è fuori: vince chi resta. ${view.grid.length > 1 ? `Con ${view.grid.length} auto dura al massimo ${view.grid.length - 1} giri.` : 'Servono almeno 2 auto: aggiungi un\'auto del computer.'}</p>` : ''}
    ${cup ? `<p class="sub">${cup} gare: a ogni gara pista e auto a caso, uguali per tutti. Punti: ${POINTS.join(', ')}. A pari punti vince chi ha meno secondi di distacco.</p>`
    : `<div class="cars tracks">${tracks}</div>${about}
    ${view.mad ? '' : `<div class="cars">${cars}</div>${stats}`}`}
    <button type="button" class="other more" data-a='{"local":"garage"}'>🔧 Il tuo garage · 🪙 ${loadProfile(me.name).monete}</button>
    ${boss ? '' : local}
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
  if (view.quali) {
    const rows = view.results.map((r, k) => `<li style="border-color:${PAINT[r.color]}"><b>${k + 1}°</b> ${esc(r.name)}${r.i === seat ? ' (tu)' : ''}<span>${r.time ? time(r.time) : 'giro non finito'}${k && r.time ? `<small>+${r.gap.toFixed(1)} s</small>` : ''}</span></li>`).join('');
    return `<div class="card"><h2>⏱ Griglia di partenza</h2><p class="sub">${TRACKS[view.track].name} · ${CARS[view.kind].name}</p><ul class="res">${rows}</ul>
      ${app.isHost() ? '<button type="button" class="go" data-a=\'{"type":"next"}\'>🏁 Alla gara!</button><button type="button" class="other" data-a=\'{"type":"again"}\'>Cambia gara</button>' : '<p class="sub">Aspetta il via di chi ha creato la gara…</p>'}</div>`;
  }
  if (view.cup) return cupHtml();
  const rows = view.results.map((r, k) => `<li style="border-color:${PAINT[r.color]}"><b>${['🥇', '🥈', '🥉', '4°', '5°'][k]}</b> ${view.sides ? `${TEAM[r.team]} ` : ''}${esc(r.name)}<span>${view.sides ? `+${POINTS[k]} · ` : ''}${r.out ? `fuori al giro ${r.out}` : r.time ? time(r.time) : view.knock ? 'ancora in gara' : 'non arrivato'}<small>${k && r.time && !view.knock && view.results[0].time ? `distacco ${(r.time - view.results[0].time).toFixed(1)} s · ` : ''}giro migliore ${time(r.best)}</small></span></li>`).join('');
  const record = loadProfile(view.players[seat]?.name).record[`${view.track}-${view.kind}`];
  const win = view.sides?.[0].team, sides = view.sides ? `<p class="sides">${view.sides.map((e) => `${TEAM[e.team]} ${TEAMS[e.team]} <b>${e.points}</b>`).join(' &nbsp; ')}</p>` : '';
  return `<div class="card"><h2>${win ? (view.cars[seat]?.team === win ? '🏆 Ha vinto la tua squadra!' : `🏆 Vince la ${TEAMS[win].toLowerCase()}!`) : view.knock ? (view.results[0].i === seat ? '🏆 Hai resistito fino alla fine!' : `🏆 Vince ${esc(view.results[0].name)}!`) : '🏁 Classifica'}</h2>${sides}<ul class="res">${rows}</ul>${record ? `<p class="sub">Il tuo record sul giro (${TRACKS[view.track].name}, ${CARS[view.kind].name}): ${time(record)}</p>` : ''}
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
  else if (a.local === 'garage') openGarage();
  else if (a.local === 'altro') { more = !more; refresh(); }
  else if (a.local === 'cambio') { handShift = a.v === 'mano'; pref.set('cambio', a.v); refresh(); }
  else if (a.local === 'fantasma') { shadow = a.v === 'si'; pref.set('fantasma', a.v); refresh(); }
  else if (a.local) { autoGas = a.v === 'auto'; pref.set('gas', a.v); refresh(); } else act(a);
});

function refresh() {
  if (!view) return;
  setTrack(view.track); renderer.use();
  const phase = view.phase;
  running = phase === 'semaforo' || phase === 'gara' || phase === 'fine';
  const driving = (phase === 'semaforo' || phase === 'gara') && !!view.cars[seat] && !view.cars[seat].out;
  pad.hidden = !driving;
  pad.classList.toggle('manual', !autoGas || phase === 'semaforo'); // in partenza il GAS c'è sempre
  $('shift').hidden = !handShift || gearsOf(view.kind) < 2;
  const mine = view.cars[seat], mad = !!mine?.mad;
  $('turbo').hidden = !view.nitro && !mad; $('turbo').classList.toggle('empty', mad ? !mine.item : !mine?.charge);
  $('turbo').classList.toggle('item', mad && !!mine.item);
  $('turbo').textContent = mad ? ITEMS[mine.item] ?? '?' : 'TURBO';
  $('hud').hidden = !running;
  const racing = phase === 'semaforo' || phase === 'gara';
  $('gara').hidden = !(racing && app.isHost());
  if (!racing) raceMenu = false;
  const won = gain && !view.quali ? `<p class="sub coins">Hai vinto <b>🪙 ${gain}</b> da spendere nel garage</p>` : '';
  panel(phase === 'scelta' ? choiceHtml() : phase === 'fine' && view.results ? resultsHtml().replace('</ul>', `</ul>${won}`) : raceMenu ? raceMenuHtml() : '');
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
  const me = cars[seat] && !cars[seat].out ? cars[seat] : cars[view.order[0]]; // chi è fuori guarda il primo
  const w = canvas.width, h = canvas.height;
  const base = baseScale();
  if (!me) return { x: 2100, y: 1500, scale: Math.min(w / 4300, h / 3050), rot: 0, cy: 0.5 };
  const x = me.x + me.ox, y = me.y + me.oy;
  // Si allarga un po' quando le altre auto sono vicine e quando si va forte.
  let far = 0;
  for (const c of cars) { if (c.out) continue; const d = Math.hypot(c.x - me.x, c.y - me.y); if (d > far && d < 700) far = d; }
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
  const on = !!(c?.pits || c?.dmg) && !c.done;
  $('gauges').hidden = !on;
  if (!on) { note(c, ''); return; }
  for (const [id, v, show] of [['fuel', c.fuel, c.pits], ['tyres', 1 - c.wear, c.pits], ['body', 1 - c.hurt, c.dmg]]) {
    $(id).closest('div').hidden = !show;
    $(id).style.width = `${Math.round(v * 100)}%`;
    $(id).style.background = v > 0.45 ? '#4fe07c' : v > 0.2 ? '#ffd23f' : '#ff4d5e';
  }
  if (view.phase === 'gara' && view.clock < 1.2 && c.turbo > 0 && launched !== view.race) { launched = view.race; flash = { text: '🚀 Partenza lampo!', until: now() + 1.5 }; }
  else if (view.phase === 'gara' && view.clock < 0.5 && c.stall > 0 && launched !== view.race) { launched = view.race; flash = { text: '💨 Gas troppo presto: le ruote pattinano', until: now() + 1.8 }; }
  const picking = view.pits && !view.mad && !c.done && !c.out && (view.phase === 'semaforo' || view.phase === 'gara');
  $('pick').hidden = !picking;
  if (picking) for (const b of $('pick').children) {
    b.classList.toggle('on', +b.dataset.tyre === c.next);
    b.classList.toggle('fitted', +b.dataset.tyre === c.tyre);
  }
  note(c, c.service > 0 ? `🔧 Pit stop… ${Math.ceil(c.service)}` : c.hurt > 0.55 ? '🔧 Auto danneggiata: ai box!' : c.fuel <= 0 ? '⛽ Sei a secco: ai box!' : c.fuel < 0.25 ? '⛽ Poca benzina: ai box!' : c.wear > 0.75 ? '🛞 Gomme finite: ai box!' : view.pits && !view.mad && view.phase === 'gara' && badTyre(c) ? `🛞 Gomme sbagliate: ai box per le ${c.wet > 0.75 ? 'full wet' : c.wet > 0.3 ? 'intermedie' : 'slick'}!` : '');
}

let boosting = false, launched = 0;
let wrongSince = 0, flash = null;
function note(c, text) {
  const p = c && !c.done && !c.out && view.phase === 'gara' ? at(c.i) : null;
  if (p && c.vx * p.tx + c.vy * p.ty < -60) wrongSince ||= now(); else wrongSince = 0;
  const trouble = c?.crash > 0 ? (c.rolled ? '💥 Ribaltato!' : '🌀 Testacoda!') : c?.stress > 0.3 || (CARS[c?.kind]?.trailer && Math.abs(Math.sin((c.a - c.ta) / 2)) > 0.47 && Math.hypot(c.vx, c.vy) > 170) ? '⚠️ Rallenta, sbanda!' : '';
  const last = view.knock && view.phase === 'gara' && c && !c.out && !c.done && view.order.filter((i) => !view.cars[i].out).at(-1) === seat;
  put('note', (flash && now() < flash.until ? flash.text : '') || trouble || (view.pace ? '🚨 Safety car: in fila, piano' : '') || (wrongSince && now() - wrongSince > 0.8 ? '⚠️ Contromano!' : text)
    || (view.phase === 'semaforo' && view.countdown <= 3 && !view.cup ? '<small>Dai GAS all\'ultimo momento per scattare</small>' : '')
    || (view.cup && view.phase === 'semaforo' ? `Gara ${view.cup.done + 1} di ${view.cup.races}<br>${TRACKS[view.track].name} · ${CARS[view.kind].name}` : '') || (last && view.clock > 5 ? '⚠️ Sei ultimo: rischi di uscire!' : ''));
}
const put = (id, html) => { const el = $(id); if (el.dataset.v !== html) { el.dataset.v = html; el.innerHTML = html; } };

const gapText = (g) => (!g ? '' : g.laps ? `${g.laps} ${g.laps > 1 ? 'giri' : 'giro'}` : `${g.s.toFixed(1)} s`);
/** Distacco dall'auto davanti e da quella dietro. */
function gaps() {
  const rank = view.order.indexOf(seat);
  if (rank < 0 || view.phase !== 'gara' || view.quali) return '';
  const line = (i, g, arrow, color) => (g ? `<div style="color:${color}">${arrow} ${gapText(g)} <small>${esc(view.cars[i].name)}</small></div>` : '');
  if (view.cars[seat].out) return '';
  const ahead = view.order[rank - 1], next = view.order[rank + 1], behind = view.cars[next]?.out ? undefined : next;
  return (rank > 0 ? line(ahead, view.cars[seat].gap, '▲', '#ff9d9d') : '') + (behind === undefined ? '' : line(behind, view.cars[behind].gap, '▼', '#8ff0ad'));
}
function hud() {
  const c = view.cars[seat];
  const order = view.order;
  gauges(c);
  put('lights', String(view.phase === 'semaforo' ? (view.countdown > 3 ? 'Pronti…' : view.countdown) : view.phase === 'gara' && view.clock < 1 ? 'VIA!' : ''));
  if (!c) $('pick').hidden = true;
  if (!c) { put('pos', 'Guardi la gara'); put('lap', ''); put('times', ''); put('gap', ''); return; }
  put('pos', view.quali ? '⏱ Qualifica' : `<b>${order.indexOf(seat) + 1}°</b>/${view.cars.length}`);
  put('lap', c.out ? 'Eliminato' : c.done ? 'Arrivato!' : `Giro ${Math.min(view.laps, Math.max(1, Math.floor(c.prog / N) + 1))}/${view.laps}`);
  const current = view.phase === 'gara' && !c.done ? view.clock - c.lapStart : c.last;
  put('gap', gaps());
  put('times', `⏱ ${time(current)}<small>migliore ${time(c.best)}</small>`);
}

/** Registra il giro in corso e dice dov'è il fantasma del record. */
function ghostNow(cars, t) {
  const me = cars[seat], c = view.cars[seat];
  if (view.phase !== 'gara' || !me || !c || c.done || c.out) return null;
  const clock = view.clock + Math.min(0.2, t - viewAt) - c.lapStart, name = view.players[seat].name;
  if (tapeLap !== `${view.race}-${c.lap}`) { tapeLap = `${view.race}-${c.lap}`; lastTape = tape; tape = []; }
  while (tape.length <= clock * 10) tape.push([Math.round(me.x), Math.round(me.y), Math.round(me.a * 100)]);
  if (!shadow || view.track === 'sorpresa') return null;
  const id = `${view.race}-${c.lap}-${name}-${view.track}-${view.kind}`;
  if (ghostId !== id) { ghostId = id; ghost = loadGhost(name, view.track, view.kind); }
  const at = ghostAt(ghost, clock);
  return at && { ...at, kind: view.kind, color: view.cars[seat].color, look: view.cars[seat].look };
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
  const mine = running && view.phase !== 'semaforo' && view.cars[seat] && !view.cars[seat].done && !view.cars[seat].out ? command() : null;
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
  const spook = ghostNow(cars, t);
  const lights = view.phase === 'semaforo' ? Math.max(0, 4 - view.countdown) : view.phase === 'gara' && view.clock < 2 ? -1 : 0;
  renderer.draw(camera(dt, cars), cars, { time: t, lights, me: seat, base: baseScale(), rain: running && view.rain, ghost: spook,
    pazzi: running && view.pazzi && { ...view.pazzi, age: Math.min(0.2, t - viewAt) },
    night: running && view.night, pace: view.pace && { p: view.pace.p + view.pace.v * Math.min(0.3, t - viewAt) } });
  if (running) renderer.map($('map'), cars, seat);
  const car = cars[seat];
  $('dial').hidden = !running || !car;
  if (running && car) {
    const forward = car.vx * Math.cos(car.a) + car.vy * Math.sin(car.a);
    drawDial($('dial'), Math.hypot(car.vx, car.vy), car.gear, gearsOf(car.kind), forward < -20, view.cars[seat]?.drs, ITEMS[view.cars[seat]?.item]);
  }
  const me = cars[seat];
  if (me && (view.phase === 'gara' || view.phase === 'semaforo') && !view.cars[seat].done && !view.cars[seat].out) {
    const T = CARS[me.kind], speed = Math.hypot(me.vx, me.vy);
    motor.set(view.phase === 'semaforo' ? (command().g && !autoGas ? 0.25 : 0.05) : Math.min(0.99, speed / T.vmax), !!mine?.g, T.pitch);
    const source = real ? real[seat] : predictor.cars[seat];
    if (source.hit && t - lastBump > 0.35) { lastBump = t; sfx.bump(); navigator.vibrate?.(25); }
    source.hit = 0;
    if (source.turbo > 0 && !boosting) sfx.turbo();
    boosting = source.turbo > 0;
    if ((me.slip > 0.25 || me.surf === 'ghiaia') && speed > 150 && t - lastSkid > 0.13) { lastSkid = t; (me.surf === 'ghiaia' ? sfx.gravel : sfx.skid)(); }
  } else motor.stop();
}
requestAnimationFrame(frame);

function reset() {
  view = null; flash = null; running = false; raceMenu = false; $('gara').hidden = true; cam = null; sent = ''; keys.clear(); touch.clear();
  predictor.reset(); renderer.clear(); motor.stop(); panel(''); $('pad').hidden = true; $('hud').hidden = true;
}
// ---- la bacheca ----
function boardHtml() {
  const name = cleanName($('name').value), p = loadProfile(name);
  const stat = (n, label) => `<div><b>${n}</b>${label}</div>`;
  const records = Object.keys(TRACKS).map((id) => {
    const best = Object.entries(p.record).filter(([k]) => k.slice(0, k.lastIndexOf('-')) === id).sort((a, b) => a[1] - b[1])[0];
    return best ? `<li>${TRACKS[id].name}<span>${time(best[1])}<small>${CARS[best[0].slice(best[0].lastIndexOf('-') + 1)]?.name ?? ''}</small></span></li>` : '';
  }).join('');
  const friends = Object.entries(p.amici).sort((a, b) => b[1].v + b[1].s - a[1].v - a[1].s).slice(0, 12).map(([n, f]) => `<li>${esc(n)}<span>${f.v} – ${f.s}<small>davanti – dietro</small></span></li>`).join('');
  const cups = p.trofei.map((t) => `<li>🏆 Campionato di ${t.gare} gare<span>${t.punti} punti<small>${t.data.split('-').reverse().join('/')}</small></span></li>`).join('');
  return `<h2>Bacheca di ${esc(name)}</h2>
    <div class="stats">${stat(p.coppe, '🏆 coppe')}${stat(p.vittorie, 'vittorie')}${stat(p.podi, 'podi')}${stat(p.eliminazioni, 'eliminazioni vinte')}${stat(p.squadre, 'vinte a squadre')}${stat(p.gare, 'gare')}</div>
    ${cups ? `<h3>Coppe</h3><ul class="res">${cups}</ul>` : ''}
    ${friends ? `<h3>Contro gli amici</h3><ul class="res">${friends}</ul>` : ''}
    <h3>Giri record</h3>${records ? `<ul class="res">${records}</ul>` : '<p class="sub">Ancora nessun giro: corri una gara!</p>'}
    <p class="sub">Tutto è salvato su questo telefono, sotto il nome ${esc(name)}.</p>
    <button type="button" class="go">Chiudi</button>`;
}
$('bacheca').onclick = () => { $('trofei').innerHTML = boardHtml(); $('trofei').showModal(); };
$('trofei').addEventListener('click', (e) => { if (e.target === $('trofei') || e.target.closest('.go')) $('trofei').close(); });
// ---- il garage ----
let trying = [0, 0, 0]; // quello che si sta provando addosso all'auto
const myName = () => view?.players[seat]?.name ?? cleanName($('name').value);
const myColor = () => view?.players[seat]?.color ?? Math.max(0, [...$('colors').children].findIndex((b) => b.getAttribute('aria-checked') === 'true'));
function garageHtml() {
  const p = loadProfile(myName()), cost = priceOf(p, trying), same = JSON.stringify(trying) === JSON.stringify(p.garage.look);
  const titles = { vernici: 'Vernice', adesivi: 'Adesivo', caschi: 'Casco' };
  const sections = PARTS.map((part, k) => `<h3>${titles[part]}</h3><div class="shop">${GARAGE[part].map((it, n) => {
    const mine = !n || p.garage.miei.includes(`${part}-${n}`);
    const icon = it.mark ? `<i>${it.mark}</i>` : it.main ? `<i class="dot" style="background:linear-gradient(90deg,${it.side ?? it.main} 0 33%,${it.main} 33% 45%,${it.band} 45% 66%,${it.main} 66%)"></i>` : it.hex ? `<i class="dot" style="background:${it.rainbow ? 'linear-gradient(90deg,#ff4d5e,#ffe14a,#3ed37a,#27b7ff,#a970ff)' : it.metal ? `linear-gradient(135deg,${it.hex},#fff 45%,${it.hex})` : it.hex}"></i>` : '<i>–</i>';
    return `<button type="button" data-part="${k}" data-n="${n}" class="${trying[k] === n ? 'on' : ''}">${icon}${it.name}<small>${mine ? 'tuo' : `🪙 ${it.price}`}</small></button>`;
  }).join('')}</div>`).join('');
  const buy = same ? '' : cost > p.monete ? `<p class="sub">Ti mancano 🪙 ${cost - p.monete}: corri ancora!</p>` : `<button type="button" class="buy">${cost ? `Compra e monta · 🪙 ${cost}` : 'Monta'}</button>`;
  return `<h2>Garage di ${esc(myName())}</h2><p class="coins">🪙 <b>${p.monete}</b></p>
    <div class="row show">${[7, view?.kind === 7 || view?.kind === undefined ? 1 : view.kind].map((kind) => `<canvas width="360" height="168" data-kind="${kind}"></canvas>`).join('')}</div>
    <div class="deal">${buy}</div>${sections}
    <p class="sub">Le monete si vincono correndo: 5 a gara, più un premio per il posto in classifica, per le gare da 3 giri in su e per le coppe. In classifica e sulla mappa resta il colore scelto all'inizio.</p>
    <button type="button" class="go">Chiudi</button>`;
}
function paintGarage() {
  $('trofei').innerHTML = garageHtml();
  for (const c of $('trofei').querySelectorAll('canvas')) preview(c, +c.dataset.kind, myColor(), trying);
}
function openGarage() { trying = [...loadProfile(myName()).garage.look]; paintGarage(); $('trofei').showModal(); $('trofei').scrollTop = 0; }
$('garage').onclick = openGarage;
$('trofei').addEventListener('click', (e) => {
  const b = e.target.closest('[data-part]');
  if (b) { trying[+b.dataset.part] = +b.dataset.n; sfx.tap(); paintGarage(); }
  else if (e.target.closest('.buy')) {
    const p = loadProfile(myName());
    if (dress(p, trying)) { saveProfile(myName(), p); sfx.lap(); wearLook(true); paintGarage(); if (view) refresh(); }
  }
});
/** Dice a chi arbitra come è fatta la mia auto (anche quando si rientra). */
function wearLook(force = false) {
  const me = view?.players[seat];
  if (!me || (!force && now() - lookSent < 2)) return;
  const look = loadProfile(me.name).garage.look;
  if (JSON.stringify(look) === JSON.stringify(me.look ?? [0, 0, 0])) return;
  lookSent = now(); act({ type: 'look', look });
}
navigator.storage?.persist?.().catch(() => {}); // si chiede al telefono di non cancellare coppe e record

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
    if (view?.phase === 'gara' && v.phase === 'fine') gain = saveRace(v, seat)?.guadagno ?? 0;
    surprise(v.seed);
    view = v; viewAt = now();
    if (v.phase === 'semaforo' && was !== v.race) { shifter = 1; tyreChoice = 0; uses = 0; keys.clear(); touch.clear(); paintPad(); renderer.clear(); predictor.reset(); cam = null; sent = ''; }
    if (v.cars.length && !app.isHost()) predictor.snapshot(v, seat, now()); else if (!v.cars.length) predictor.reset();
    refresh(); hud(); wearLook();
    if (ended) { sfx.finish(); const c = v.cars[v.cup.table[0].seat]; if (c) renderer.party(c.x, c.y); }
  },
  onMessage(m) {
    if (m.type === 'light') sfx.light();
    else if (m.type === 'go') sfx.go();
    else if (m.type === 'weather') flash = { text: m.up ? (m.to === 1 ? '⛈️ Arriva il diluvio!' : '🌦️ Comincia a piovere') : (m.to === 0 ? '☀️ Smette: la pista si asciuga' : '🌤️ Piove di meno'), until: now() + 3 };
    else if (m.type === 'safety') { if (m.on) sfx.siren(); else { sfx.go(); flash = { text: '🟢 Pista libera, gas!', until: now() + 1.8 }; } }
    else if (m.type === 'out') { sfx.out(); flash = { text: m.seat === seat ? '❌ Sei fuori! Guarda come finisce' : `❌ ${esc(m.name)} è fuori`, until: now() + 2.5 }; }
    else if (m.type === 'lap' || m.type === 'finish') {
      const name = view?.players[seat]?.name;
      if (name && view.track !== 'sorpresa' && saveLap(name, view.track, view.kind, m.time)) {
        // La notizia del giro può arrivare appena prima o appena dopo l'inizio di quello nuovo.
        const best = [tape, lastTape].find((x) => Math.abs(x.length / 10 - m.time) < 1);
        if (best) { saveGhost(name, view.track, view.kind, best); ghostId = ''; }
      }
      if (m.type === 'lap') sfx.lap();
      else { sfx.finish(); const c = app.isHost() ? hostGame?.cars[seat] : predictor.cars[seat]; if (c) renderer.party(c.x, c.y); }
    }
  },
  tick() {},
});
