import { startApp, $ } from './comune/app.js';
import { sfx, unlockAudio, toggleMute, setTune } from './comune/audio.js';
import { Game } from './kitchen.js';
import { LEVELS, RECIPES, SIZE } from './levels.js';
import { loadStars, saveStars, starText } from './record.js';
import { createRenderer, drawOrder } from './draw.js';

setTune('cucina');
const renderer = createRenderer($('canvas'));
const canvas = $('canvas');
let view = null, tapped = null, tappedAt = 0, cardKey = '', saved = false;

const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

function levelOptions() {
  const stars = loadStars(localStorage);
  for (const id of ['level', 'solo-level']) {
    const select = $(id), keep = select.value || '0';
    select.replaceChildren(...LEVELS.map((l, i) => {
      const o = el('option', `${i + 1}. ${l.name} ${starText(stars[i])}`);
      o.value = i;
      return o;
    }));
    select.value = keep;
  }
}
levelOptions();

const orderCards = new Map();
function orders(v) {
  const list = $('orders');
  for (const [n, li] of orderCards) if (!v.orders.some((o) => o[0] === n)) { li.remove(); orderCards.delete(n); }
  for (const [n, id, left] of v.orders) {
    let li = orderCards.get(n);
    if (!li) {
      li = el('li');
      const pic = el('canvas');
      pic.width = 180; pic.height = 130;
      drawOrder(pic, id);
      li.append(pic, el('span', RECIPES[id].name), el('i'));
      orderCards.set(n, li);
      list.append(li);
    }
    const timer = li.lastChild;
    timer.style.width = `${left * 100}%`;
    timer.style.background = left > 0.5 ? '#35b56a' : left > 0.25 ? '#ffb000' : '#ff3b3b';
  }
}

const NAMES = { 'lattuga:raw': 'lattuga: portala sul tagliere', 'lattuga:chopped': 'lattuga tagliata: nel piatto', 'pomodoro:raw': 'pomodoro: portalo sul tagliere',
  'pomodoro:chopped': 'pomodoro tagliato: nel piatto o sul fornello', 'pomodoro:cooked': 'sugo pronto: nel piatto', 'pomodoro:burnt': 'bruciato: nel cestino',
  'carne:raw': 'carne: portala sul tagliere', 'carne:chopped': 'carne macinata: sul fornello', 'carne:cooked': 'carne cotta: nel piatto', 'carne:burnt': 'bruciato: nel cestino',
  'pane:raw': 'pane: nel piatto', 'pasta:raw': 'pasta: sul fornello', 'pasta:cooked': 'pasta cotta: nel piatto', 'pasta:burnt': 'bruciato: nel cestino' };
function hint(v) {
  const hand = v.cooks[v.seat]?.hand;
  if (!hand) return 'Mani libere: tocca una cassa o un piatto pronto';
  if (hand.k === 'piatto') return hand.c.length ? 'Piatto in mano: aggiungi il resto o consegnalo alla finestra verde' : 'Piatto vuoto: tocca i pezzi pronti';
  return `In mano: ${NAMES[`${hand.k}:${hand.s}`] ?? hand.k}`;
}

function card(v) {
  const show = v.phase !== 'play';
  $('card').hidden = !show;
  if (!show) { cardKey = ''; return; }
  const k = JSON.stringify([v.phase, v.left, v.points]);
  if (k === cardKey) return;
  cardKey = k;
  const def = LEVELS[v.level], parts = [];
  if (v.phase === 'intro') {
    parts.push(el('p', `Cucina ${v.level + 1} di ${LEVELS.length}`), el('h2', def.name),
      el('p', `Piatti di oggi:\n${def.recipes.map((id) => RECIPES[id].name).join(', ')}`),
      el('p', 'Sotto ogni ordine: coltello = da tagliare, fiamma = da cuocere (la carne prima si taglia).'),
      el('p', `★ ${v.goals[0]}   ★★ ${v.goals[1]}   ★★★ ${v.goals[2]} punti`), el('b', String(v.left), 'big'));
  } else {
    parts.push(el('h2', v.stars ? 'Che squadra! 👨‍🍳' : 'Che confusione! 🙈'), el('b', starText(v.stars), 'stars'),
      el('p', `${v.points} punti\nPiatti serviti: ${v.served} · Ordini persi: ${v.lost}`));
    if (v.stars < 3) parts.push(el('p', `Per ${'★'.repeat(v.stars + 1)} servono ${v.goals[v.stars]} punti`));
    if (!app.isHost()) parts.push(el('p', 'Chi ha creato la stanza sceglie la prossima cucina.'));
  }
  $('card').replaceChildren(...parts);
}

function reset() { view = null; tapped = null; cardKey = ''; saved = false; renderer.reset(); orderCards.clear(); $('orders').replaceChildren(); }

const app = startApp({
  key: 'cucina', minPlayers: 1,
  createGame: (players) => new Game(players, Math.random, { level: +$('level').value, robots: $('robots').value }),
  unlock: unlockAudio,
  onRoom() { $('options').hidden = !app.isHost(); },
  onStart() { reset(); $('end').hidden = true; $('card').hidden = true; },
  onStop() { reset(); levelOptions(); },
  onView(v) {
    if (view && v.phase === 'intro' && v.left !== view.left && v.left <= 3 && v.left > 0) sfx.tick();
    view = v;
    if (v.phase === 'end' && !saved) { saved = true; saveStars(v.level, v.stars, localStorage); }
    $('points').textContent = `⭐ ${v.points}`;
    $('clock').textContent = v.phase === 'play' ? `⏱ ${Math.floor(v.left / 60)}:${String(v.left % 60).padStart(2, '0')}` : '';
    orders(v);
    $('hint').textContent = v.phase === 'play' ? hint(v) : '';
    card(v);
    const over = v.phase === 'end' && app.isHost();
    $('end').hidden = !over;
    $('next').hidden = !(over && v.stars > 0 && v.level + 1 < LEVELS.length);
  },
  onMessage(m) { if (m.type === 'sound') sfx[m.name]?.(); },
  tick() {},
});

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (view?.phase !== 'play') return;
  const r = canvas.getBoundingClientRect();
  const x = Math.min(SIZE - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * SIZE)));
  const y = Math.min(SIZE - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * SIZE)));
  tapped = { x, y };
  tappedAt = performance.now();
  app.act({ type: 'go', x, y });
});
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
addEventListener('keydown', (e) => {
  if (view?.phase !== 'play' || !ARROWS[e.code] || e.target instanceof HTMLInputElement) return;
  e.preventDefault();
  const [dx, dy] = ARROWS[e.code];
  app.act({ type: 'dir', dx, dy });
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (view) renderer.draw(view, dt, now - tappedAt < 350 ? tapped : null);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$('again').onclick = () => { $('level').value = view.level; app.again(); };
$('next').onclick = () => { $('level').value = view.level + 1; app.again(); };
$('to-lobby').onclick = () => app.lobby();
$('solo-level').onchange = () => { $('level').value = $('solo-level').value; };
$('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
