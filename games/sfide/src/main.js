import { startApp, $ } from './comune/app.js';
import { COLORS } from './comune/protocol.js';
import { sfx, unlockAudio, toggleMute, setTune } from './comune/audio.js';
import { Game, MINIS } from './game.js';
import { LOCAL, createLocal } from './local.js';
import { TURN, SIDES, clampPaddle } from './hockey.js';
import { createRenderer } from './draw.js';

setTune('sfide');
const renderer = createRenderer($('canvas'));
const canvas = $('canvas');
let view = null, local = null, key = '', cardKey = '', sentScore = -1;
let turn = null;           // Tocca per primo: {n, start, delay, state, mine}
let drag = null, aim = null, aimSent = '';
const keys = new Set();

const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
function row(p, right) {
  const li = el('li');
  li.style.borderColor = COLORS[p.color];
  li.append(el('span', `${p.bot ? '🤖 ' : ''}${p.name}`), el('span', right));
  return li;
}

/** Cartello sopra il campo: presentazione, risultati, classifica finale. */
function card(v) {
  const show = v.phase !== 'play';
  $('card').hidden = !show;
  if (!show) { cardKey = ''; return; }
  const k = JSON.stringify([v.phase, v.round, v.left, v.cups, v.scores, v.roster]);
  if (k === cardKey) return;
  cardKey = k;
  const m = MINIS[v.id], parts = [];
  if (v.phase === 'intro') {
    parts.push(el('p', `Sfida ${v.round + 1} di ${v.total}`), el('i', m.icon), el('h2', m.name), el('p', m.how));
    if (v.id === 'fune') {
      const team = (t) => v.roster.filter((_, i) => i % 2 === t).map((p) => p.name).join(' + ');
      parts.push(el('p', `${team(0)}  contro  ${team(1)}`));
    }
    parts.push(el('b', String(v.left), 'big'));
  } else {
    const final = v.phase === 'final';
    const order = v.roster.map((_, i) => i).sort((a, b) => (final ? v.cups[b] - v.cups[a] : v.scores[b] - v.scores[a]));
    const best = Math.max(...v.cups);
    if (final) {
      const champions = v.roster.filter((_, i) => v.cups[i] === best).map((p) => p.name).join(' e ');
      parts.push(el('i', '🏆'), el('h2', `Vince ${champions}!`));
    } else parts.push(el('h2', `${m.icon} ${m.name}`));
    const list = el('ol');
    const medals = ['🥇', '🥈', '🥉', '🎈'];
    list.append(...order.map((i) => {
      const place = v.cups.filter((c) => c > v.cups[i]).length;
      return row(v.roster[i], final ? `${medals[place]} ${v.cups[i]} 🏆` : `${v.id === 'fune' ? '' : `${v.scores[i]} punti · `}+${v.gained[i]} 🏆`);
    }));
    parts.push(list);
    if (final && !app.isHost()) parts.push(el('p', 'Chi ha creato la stanza può ricominciare.'));
    if (!final) parts.push(el('p', v.round + 1 < v.total ? `Prossima sfida tra ${v.left}` : `Classifica finale tra ${v.left}`));
  }
  $('card').replaceChildren(...parts);
}

const app = startApp({
  key: 'sfide', minPlayers: 1,
  createGame: (players) => new Game(players, Math.random, { robots: $('robots').value, level: $('level').value, rounds: +$('rounds').value }),
  unlock: unlockAudio,
  onRoom() { $('options').hidden = !app.isHost(); },
  onStart() { reset(); $('end').hidden = true; $('card').hidden = true; },
  onStop() { reset(); },
  onView(v) {
    const before = view;
    view = v;
    const now = performance.now();
    if (v.phase === 'intro' && before && v.left !== before.left && v.left <= 3 && v.left > 0) sfx.tick();
    if (v.phase === 'play') {
      const k = `${v.round}-${v.seed}`;
      if (k !== key) {
        key = k; turn = null; aim = null; drag = null; sentScore = -1;
        local = LOCAL[v.id] ? createLocal(v.id, v.seed, v.scores[v.seat]) : null;
        if (local) local.born = now - (30 - v.left) * 1000;
      }
      if (v.id === 'tocca' && turn?.n !== v.turn) turn = { n: v.turn, start: now, delay: v.delay, state: v.answers[v.seat] ? 'presto' : 'aspetta', mine: 0 };
    } else { local = null; key = ''; }
    $('title').textContent = `${MINIS[v.id].icon} ${MINIS[v.id].name}`;
    $('clock').textContent = v.phase === 'play' ? `⏱ ${v.left}` : `${v.round + 1}/${v.total}`;
    $('scores').replaceChildren(...v.roster.map((p, i) => {
      const s = el('span', `${p.name} ${v.cups[i]}🏆`);
      s.style.color = COLORS[p.color];
      return s;
    }));
    card(v);
    $('end').hidden = !(v.phase === 'final' && app.isHost());
  },
  onMessage(m) { if (m.type === 'sound') sfx[m.name]?.(); },
  tick() {
    if (!view || view.phase !== 'play') return;
    if (view.id === 'hockey') keyboardPaddle();
    if (view.id === 'hockey' && aim) {
      const text = `${Math.round(aim[0])},${Math.round(aim[1])}`;
      if (text !== aimSent) { aimSent = text; app.act({ type: 'paddle', x: Math.round(aim[0]), y: Math.round(aim[1]) }); }
    }
    if (local && local.score !== sentScore) { sentScore = local.score; app.act({ type: 'score', round: view.round, v: local.score }); }
  },
});

function reset() { view = null; local = null; key = ''; cardKey = ''; turn = null; aim = null; drag = null; keys.clear(); }

const play = (name) => name && sfx[name]?.();

/** Coordinate del tocco nel quadrato 1000x1000. */
function point(e) {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000];
}
/** Nel hockey ognuno vede la sua porta in basso: rimetto il dito nelle coordinate del campo. */
function toField(x, y) {
  const a = -TURN[SIDES[view.seat]], dx = x - 500, dy = y - 500;
  return clampPaddle(SIDES[view.seat], 500 + dx * Math.cos(a) - dy * Math.sin(a), 500 + dx * Math.sin(a) + dy * Math.cos(a));
}

function tapReact() {
  if (!turn || turn.state !== 'aspetta' && turn.state !== 'verde') return;
  const ms = Math.round(performance.now() - turn.start - turn.delay);
  if (turn.state === 'aspetta' || ms < 80) { turn.state = 'presto'; play('wrong'); app.act({ type: 'react', turn: turn.n, early: true }); }
  else { turn.state = 'fatto'; turn.mine = ms; play('ok'); app.act({ type: 'react', turn: turn.n, ms }); }
}
const pull = () => { play('pull'); app.act({ type: 'pull' }); };

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!view || view.phase !== 'play') return;
  const [x, y] = point(e);
  try { canvas.setPointerCapture(e.pointerId); } catch { /* dito già alzato */ }
  if (view.id === 'tocca') tapReact();
  else if (view.id === 'fune') { drag = { id: e.pointerId, y, top: y }; pull(); }
  else if (view.id === 'hockey') { drag = { id: e.pointerId }; aim = toField(x, y); }
  else if (view.id === 'stelle') { drag = { id: e.pointerId }; local.move(x); }
  else if (local) play(local.tap(x, y));
});
canvas.addEventListener('pointermove', (e) => {
  if (!view || view.phase !== 'play') return;
  const [x, y] = point(e);
  if (view.id === 'stelle' && local && (drag?.id === e.pointerId || e.pointerType === 'mouse')) local.move(x);
  if (view.id === 'hockey' && (drag?.id === e.pointerId || e.pointerType === 'mouse')) aim = toField(x, y);
  if (view.id === 'fune' && drag?.id === e.pointerId) {
    // Ogni trascinata verso il basso di un buon tratto conta come uno strattone.
    if (y < drag.y) drag.top = y;
    else if (y - drag.top > 160) { pull(); drag.top = y; }
    drag.y = y;
  }
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; });

addEventListener('keydown', (e) => {
  if (!view || view.phase !== 'play' || e.target instanceof HTMLInputElement) return;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
  if (e.code !== 'Space' || e.repeat) return;
  if (view.id === 'tocca') tapReact();
  else if (view.id === 'fune') pull();
  else if (view.id === 'torre' && local) play(local.tap());
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const axis = (minus, plus) => (keys.has(plus) ? 1 : 0) - (keys.has(minus) ? 1 : 0);
function keyboardPaddle() {
  const x = axis('ArrowLeft', 'ArrowRight'), y = axis('ArrowUp', 'ArrowDown');
  if (!x && !y) return;
  const a = TURN[SIDES[view.seat]];
  const [px, py] = view.paddles[view.seat];
  // Le frecce seguono lo schermo (ruotato), non il campo.
  const sx = 500 + (px - 500) * Math.cos(a) - (py - 500) * Math.sin(a);
  const sy = 500 + (px - 500) * Math.sin(a) + (py - 500) * Math.cos(a);
  aim = toField(sx + x * 110, sy + y * 110);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (view?.phase === 'play') {
    if (turn && view.id === 'tocca' && turn.state === 'aspetta' && now - turn.start >= turn.delay) { turn.state = 'verde'; play('go'); }
    if (local) {
      local.t = Math.max(0, Math.min(30, (now - local.born) / 1000));
      if (view.id === 'stelle') {
        const k = axis('ArrowLeft', 'ArrowRight');
        if (k) local.move(local.x + k * 150);
      }
      if (local.t < 30) play(local.step?.(dt));
    }
    if (view.id === 'tocca') renderer.draw(view, turn);
    else if (view.id === 'hockey' && aim) {
      // Il proprio dischetto si muove subito, senza aspettare la rete.
      const paddles = view.paddles.map((p, i) => (i === view.seat ? aim : p));
      renderer.draw({ ...view, paddles }, local);
    } else renderer.draw(view, local);
  } else renderer.idle();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$('again').onclick = () => app.again();
$('to-lobby').onclick = () => app.lobby();
$('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
