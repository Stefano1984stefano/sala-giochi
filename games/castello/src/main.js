import { startApp, $ } from './comune/app.js';
import { sfx, unlockAudio, toggleMute, setTune } from './comune/audio.js';
import { joystick, toast, el, loop, COLORS } from './comune/play.js';
import { Game } from './game.js';
import { cells } from './map.js';
import { createRenderer } from './draw.js';

setTune('castello');
const renderer = createRenderer($('canvas'));
const painting = cells('Q')[0];
const DOTS = ['🔴', '🔵', '🟢', '🟡'];
let view = null, cardKey = '';

const clockText = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function record(used) {
  let best = 0;
  try { best = Number(localStorage.getItem('castello-record')) || 0; } catch { /* non disponibile */ }
  if (!best || used < best) { try { localStorage.setItem('castello-record', String(used)); } catch { /* pazienza */ } return { best: used, fresh: true }; }
  return { best, fresh: false };
}

function card(v) {
  const show = v.phase !== 'play';
  $('card').hidden = !show;
  if (!show) { cardKey = ''; return; }
  const key = v.phase === 'intro' ? `intro${v.left}` : 'final';
  if (key === cardKey) return;
  cardKey = key;
  const parts = [];
  if (v.phase === 'intro') {
    parts.push(el('h2', '🏰 Il castello stregato'), el('p', 'Trovate 3 chiavi e scappate insieme dal portone in alto.\n🕯️ Candele: accendetele nell’ordine scritto nel quadro.\n🟨 Piastre: vanno premute insieme.\n🗝️ Una chiave ha le gambe: circondatela!\n👻 Se il fantasma vi mette in una bolla, un amico può toccarvi. LUCE! lo ferma.'), el('b', String(v.left), 'big'));
  } else {
    parts.push(el('h2', v.won ? '🎉 Ce l’avete fatta!' : '👻 Peccato! Il tempo è finito'));
    if (v.won) {
      const r = record(v.used);
      parts.push(el('p', `Tempo: ${clockText(v.used)}\n${r.fresh ? '🏆 Nuovo record!' : `Record: ${clockText(r.best)}`}`));
    } else parts.push(el('p', `Chiavi trovate: ${v.keys.filter((k) => k.state === 'got').length} su 3. Riprovate!`));
    const list = el('ol');
    list.append(...v.heroes.map((h) => {
      const li = el('li');
      li.style.borderColor = COLORS[h.color];
      li.append(el('span', `${h.bot ? '🤖 ' : ''}${h.name}`), el('span', `${h.out ? '🚪 ' : ''}⭐ ${h.freed}`));
      return li;
    }));
    parts.push(list, el('p', '⭐ = chiavi prese e amici liberati'));
    if (!app.isHost()) parts.push(el('p', 'Chi ha creato la stanza può ricominciare.'));
  }
  $('card').replaceChildren(...parts);
}

const stick = joystick($('play'), (x, y) => app.act({ type: 'steer', x, y }));
function reset() { view = null; cardKey = ''; renderer.reset(); stick.reset(); $('toast').hidden = true; }

const app = startApp({
  key: 'castello', minPlayers: 1,
  createGame: (players) => new Game(players, Math.random, { robots: $('robots').value, level: $('level').value }),
  unlock: unlockAudio,
  onRoom() { $('options').hidden = !app.isHost(); },
  onStart() { reset(); $('end').hidden = true; $('card').hidden = true; },
  onStop() { reset(); },
  onView(v) {
    if (view && v.left !== view.left && v.left <= 20 && v.left > 0 && v.phase === 'play') sfx.tick();
    view = v;
    const me = v.heroes[v.seat];
    const got = v.keys.filter((k) => k.state === 'got').length;
    const near = Math.hypot(me.x - painting.x, me.y - painting.y) < 160;
    $('info').textContent = v.phase !== 'play' ? '' : near
      ? `Il quadro dice: ${v.order.map((c) => DOTS[c]).join(' → ')}`
      : `⏱ ${clockText(v.left)}   🗝️ ${got}/3${me.frozen ? '   🫧 chiedi aiuto!' : me.out ? '   🎉 sei fuori!' : ''}`;
    $('scores').replaceChildren(...v.heroes.map((h) => {
      const span = el('span', `${h.out ? '🚪' : h.frozen ? '🫧' : ''}${h.name}`);
      span.style.color = COLORS[h.color];
      return span;
    }));
    const button = $('action');
    button.hidden = v.phase !== 'play' || me.out;
    button.disabled = me.cool > 0 || me.frozen > 0;
    button.textContent = me.cool > 0 ? `⏳ ${me.cool}` : '🔦 LUCE!';
    card(v);
    $('end').hidden = !(v.phase === 'final' && app.isHost());
  },
  onMessage(m) {
    if (m.type === 'sound') sfx[m.name]?.();
    if (m.type === 'say') toast($('toast'), m.text);
  },
  tick() {},
});

const light = () => { if (view && !$('action').disabled) app.act({ type: 'light' }); };
$('action').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); light(); });
addEventListener('keydown', (e) => { if (e.code === 'Space' && view && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); light(); } });

loop($('canvas'), (dt) => { if (view) renderer.draw(view, dt); });

$('again').onclick = () => app.again();
$('to-lobby').onclick = () => app.lobby();
$('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
