import { startApp, $ } from './comune/app.js';
import { sfx, unlockAudio, toggleMute, setTune } from './comune/audio.js';
import { joystick, toast, ranking, el, loop, COLORS } from './comune/play.js';
import { Game, DURATION } from './game.js';
import { createRenderer } from './draw.js';

setTune('pirati');
const renderer = createRenderer($('canvas'));
let view = null, cardKey = '';

function card(v) {
  const show = v.phase !== 'play';
  $('card').hidden = !show;
  if (!show) { cardKey = ''; return; }
  const key = `${v.phase}${v.left}`;
  if (key === cardKey) return;
  cardKey = key;
  const parts = [];
  if (v.phase === 'intro') {
    parts.push(el('h2', '🏴‍☠️ All’arrembaggio!'), el('p', 'Trascina il dito per navigare, premi FUOCO per sparare.\nRaccogli monete e portale nel tuo porto: lì sono al sicuro.\nSe ti affondano perdi metà delle monete a bordo!'), el('b', String(v.left), 'big'));
  } else {
    const best = Math.max(...v.ships.map((s) => s.score));
    parts.push(el('h2', `🏆 Vince ${v.ships.filter((s) => s.score === best).map((s) => s.name).join(' e ')}!`), ranking(v.ships, '🪙', true));
    if (!app.isHost()) parts.push(el('p', 'Chi ha creato la stanza può ricominciare.'));
  }
  $('card').replaceChildren(...parts);
}

const stick = joystick($('play'), (x, y) => app.act({ type: 'steer', x, y }));
function reset() { view = null; cardKey = ''; renderer.reset(); stick.reset(); $('toast').hidden = true; }

const app = startApp({
  key: 'pirati', minPlayers: 1,
  createGame: (players) => new Game(players, Math.random, { robots: $('robots').value, level: $('level').value }),
  unlock: unlockAudio,
  onRoom() { $('options').hidden = !app.isHost(); },
  onStart() { reset(); $('end').hidden = true; $('card').hidden = true; },
  onStop() { reset(); },
  onView(v) {
    if (view && v.left !== view.left && v.left <= 10 && v.left > 0 && v.phase === 'play') sfx.tick();
    view = v;
    const me = v.ships[v.seat];
    const t = v.phase === 'play' ? v.left : v.phase === 'intro' ? DURATION : 0;
    $('info').textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}   🪙 a bordo: ${me.coins}${me.dead ? `   ⚓ nuova nave tra ${me.dead}` : ''}`;
    $('scores').replaceChildren(...v.ships.map((s) => {
      const span = el('span', `${s.name} ${s.score}`);
      span.style.color = COLORS[s.color];
      return span;
    }));
    $('action').hidden = v.phase !== 'play';
    card(v);
    $('end').hidden = !(v.phase === 'final' && app.isHost());
  },
  onMessage(m) {
    if (m.type === 'sound') sfx[m.name]?.();
    if (m.type === 'say') toast($('toast'), m.text);
  },
  tick() {},
});

let firing = false;
const fire = (on) => { if (firing !== on) { firing = on; app.act({ type: 'fire', on }); } };
$('action').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); $('action').setPointerCapture(e.pointerId); fire(true); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('action').addEventListener(type, () => fire(false));
addEventListener('keydown', (e) => { if (e.code === 'Space' && view && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); fire(true); } });
addEventListener('keyup', (e) => { if (e.code === 'Space') fire(false); });
addEventListener('blur', () => fire(false));

loop($('canvas'), (dt) => { if (view) renderer.draw(view, dt); });

$('again').onclick = () => app.again();
$('to-lobby').onclick = () => app.lobby();
$('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
