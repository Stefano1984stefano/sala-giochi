import { startApp, $ } from './comune/app.js';
import { COLORS } from './comune/protocol.js';
import { sfx, unlockAudio, toggleMute, setTune } from './comune/audio.js';
import { Game, WAVES, HEROES, UPGRADES, LEVELS, bossList } from './game.js';
import { cleared, saveRecord, recordText } from './record.js';
import { createRenderer } from './draw.js';
import { createInput } from './input.js';

setTune('torta');

const renderer = createRenderer($('canvas'));
const input = createInput({ stickZone: $('play'), stick: $('stick'), knob: $('knob'), jumpButton: $('shout') });
let newRecord = false;
const showRecord = () => {
  const text = recordText(localStorage);
  $('record').textContent = text ? `🏆 Record Infinita: ${text}` : '';
};
showRecord();
let view = null, sent = '', sentAt = 0, last = performance.now();

let cardsKey = '';
/** Carte da toccare: eroi prima della partita, premi tra le ondate. */
function cards(v, me) {
  const choosing = !v.over && v.pause > 0;
  const list = !choosing ? [] : v.wave === 0
    ? Object.entries(HEROES).map(([id, h]) => ({ id, icon: h.face, title: h.name, text: h.text, on: v.heroes[me]?.[9] && v.heroes[me][7] === id, act: { type: 'hero', kind: id } }))
    : v.offer.map((id, i) => ({ id, icon: UPGRADES[id].icon, title: UPGRADES[id].label, text: v.votes[i] ? `voti: ${v.votes[i]}` : '', on: v.myVote === id, act: { type: 'vote', upgrade: id } }));
  const key = JSON.stringify(list);
  if (key === cardsKey) return;
  cardsKey = key;
  $('cards').replaceChildren(...list.map((c) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-pressed', String(!!c.on));
    for (const [tag, text] of [['i', c.icon], ['b', c.title], ['small', c.text]]) {
      const el = document.createElement(tag); el.textContent = text; b.append(el);
    }
    b.onpointerdown = (e) => e.stopPropagation();
    b.onclick = () => app.act(c.act);
    return b;
  }));
}

const app = startApp({
  key: 'torta', minPlayers: 1,
  createGame: (players) => new Game(players, Math.random, $('level').value),
  unlock: unlockAudio,
  onRoom() { $('level-box').hidden = !app.isHost(); },
  onStart() { newRecord = false; view = null; sent = ''; input.reset(); renderer.reset(); $('end').hidden = true; $('banner').hidden = true; $('cards').replaceChildren(); cardsKey = ''; },
  onStop() { view = null; input.reset(); showRecord(); },
  onView(v) {
    view = v;
    const players = app.players(), me = app.seat();
    const endless = v.level === 'infinita';
    if (endless && saveRecord(players.length, cleared(v), localStorage)) newRecord = true;
    $('wave').textContent = `Ondata ${v.wave}${endless ? ' ♾️' : `/${WAVES}`}`;
    $('cake').textContent = `🍰 ${v.slices}/${v.max}  ·  ${LEVELS[v.level].label}`;
    $('scores').replaceChildren(...players.map((p, i) => {
      const el = document.createElement('span');
      el.style.color = COLORS[p.color];
      el.textContent = `${p.name} ${v.heroes[i]?.[3] ?? 0}`;
      return el;
    }));
    const wait = v.heroes[me]?.[2] ?? 0;
    const kind = v.heroes[me]?.[7] ?? 'bimbo';
    $('shout').firstChild.textContent = HEROES[kind].special;
    $('shout').classList.toggle('wait', wait > 0);
    cards(v, me);
    $('shout').querySelector('small').textContent = wait || '';
    let text = '';
    if (v.over) {
      const best = Math.max(...v.heroes.map((h) => h[3]));
      const champion = players.filter((_, i) => v.heroes[i]?.[3] === best).map((p) => p.name).join(' e ');
      text = `${v.won ? 'La torta è salva! 🎉' : 'Si sono mangiati la torta! 😭'}\nCampione di ciabatte: ${champion} (${best})`;
      if (endless) text += `\nOndate respinte: ${cleared(v)}${newRecord ? ' · Nuovo record! 🏆' : ''}`;
      if (!app.isHost()) text += '\nChi ha creato la stanza può ricominciare.';
    } else if (v.pause) {
      text = v.wave === 0 ? `Scegli il tuo eroe! ${v.pause}` : `Ondata ${v.wave} respinta! +1 🍰\nScegliete un premio (${v.pause})`;
      const bosses = bossList(v.wave + 1, v.level);
      const cats = bosses.filter((k) => k === 4).length;
      if (cats) text += cats > 1 ? `\n⚠️ Arrivano ${cats} Gatti Giganti` : '\n⚠️ Arriva il Gatto Gigante';
      if (bosses.includes(5)) text += '\n⚠️ Arriva lo Zio Affamato';
    }
    if (!v.over && !v.pause && v.heroes[me]?.[8]) text = 'Sei impastellato! 🆘\nAspetta un compagno';
    $('banner').textContent = text;
    $('banner').hidden = !text;
    $('cards').hidden = !$('cards').childElementCount;
    $('end').hidden = !(v.over && app.isHost());
  },
  onMessage(m) {
    if (m.type === 'sound') sfx[m.name]?.();
    if (m.type === 'shout') { renderer.shout(m.seat, m.range, m.kind); sfx.shout(); }
    if (m.type === 'swing') { renderer.shout(m.seat, m.range, 'swing'); sfx.swing(); }
    if (m.type === 'prize') { sfx.prize(); $('prize').textContent = `${UPGRADES[m.prize].icon} ${UPGRADES[m.prize].label}!`; setTimeout(() => { $('prize').textContent = ''; }, 2500); }
  },
  tick() {
    const move = input.read();
    const text = `${move.x.toFixed(2)},${move.z.toFixed(2)}`;
    const now = performance.now();
    if (text !== sent || now - sentAt > 500) {
      sent = text; sentAt = now;
      app.act({ type: 'move', x: +move.x.toFixed(2), y: -+move.z.toFixed(2) });
    }
    if (input.takeJump()) app.act({ type: 'shout' });
  },
});

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (view) renderer.draw(view, app.players(), app.seat(), dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$('again').onclick = () => app.again();
$('to-lobby').onclick = () => app.lobby();
$('mute').onclick = (e) => { e.currentTarget.textContent = toggleMute() ? 'Audio no' : 'Audio sì'; e.currentTarget.blur(); };
$('solo-level').onchange = () => { $('level').value = $('solo-level').value; };
