import { startApp, $ } from './comune/app.js';
import { COLORS } from './comune/protocol.js';
import { sfx, unlockAudio, toggleMute, setTune } from './comune/audio.js';
import { Game, INKS, WIDTH, HEIGHT } from './game.js';
import { segment, redraw as paint, floodFill } from './paint.js';
import { parseFamily } from './words.js';

setTune('disegna');

const ctx = $('canvas').getContext('2d', { willReadFrequently: true });
let view = null, ops = [], color = 0, size = 1, stroke = null, lastFx = 0, seenFeed = 0;

const redraw = () => paint(ctx, ops);
let gallery = [], shownGallery = false, tool = 'pen', allColors = false;

const family = $('family');
try { family.value = localStorage.getItem('disegna-famiglia') ?? ''; } catch { /* niente */ }
family.oninput = () => { try { localStorage.setItem('disegna-famiglia', family.value); } catch { /* niente */ } };

function thumbnail(item) {
  const c = document.createElement('canvas');
  c.width = WIDTH; c.height = HEIGHT;
  paint(c.getContext('2d', { willReadFrequently: true }), item.ops);
  return c;
}

function showGallery() {
  const players = app.players();
  $('pictures').replaceChildren(...gallery.map((item, i) => {
    const card = document.createElement('figure');
    const img = thumbnail(item);
    const caption = document.createElement('figcaption');
    caption.textContent = `«${item.word}» di ${players[item.drawer]?.name ?? '?'}`;
    const vote = document.createElement('button');
    vote.type = 'button'; vote.className = 'vote';
    vote.disabled = item.drawer === app.seat();
    vote.onclick = () => app.act({ type: 'vote', i });
    const save = document.createElement('button');
    save.type = 'button'; save.textContent = 'Salva';
    save.onclick = () => {
      const a = document.createElement('a');
      a.href = img.toDataURL('image/png');
      a.download = `disegno-${item.word.replace(/\W+/g, '-')}.png`;
      a.click();
    };
    const row = document.createElement('div');
    row.append(vote, save);
    card.append(img, caption, row);
    return card;
  }));
  $('gallery').hidden = !gallery.length;
  paintVotes();
}

function paintVotes() {
  const votes = view?.votes;
  if (!votes) return;
  const best = Math.max(0, ...votes);
  [...$('pictures').children].forEach((card, i) => {
    card.classList.toggle('best', best > 0 && votes[i] === best);
    card.querySelector('.vote').textContent = `${view.myVote === i ? '✓ ' : ''}😂 ${votes[i] ?? 0}`;
  });
}

const app = startApp({
  key: 'disegna', minPlayers: 2,
  createGame: (players) => new Game(players, Math.random, parseFamily(family.value)),
  unlock: unlockAudio,
  onRoom() { $('family-box').hidden = !app.isHost(); },
  onStart() {
    view = null; ops = []; redraw(); gallery = []; shownGallery = false; $('gallery').hidden = true;
    $('feed').replaceChildren(); $('end').hidden = true; $('overlay').hidden = true;
  },
  onStop() { view = null; stroke = null; },
  onView(v) {
    const mine = app.seat();
    const drawer = v.drawer === mine;
    const players = app.players();
    if (v.fx !== lastFx) { lastFx = v.fx; sfx[v.sound]?.(); }
    if (v.phase === 'draw' && v.time <= 5 && v.time > 0 && v.time !== view?.time) sfx.tick();
    if (v.phase !== view?.phase) { stroke = null; if (v.phase === 'choose' && tool === 'fill') { tool = 'pen'; pick(color); } }
    view = v;
    $('turn').textContent = v.phase === 'end' ? 'Fine' : `Turno ${v.turn}/${v.turns}`;
    $('hint').textContent = v.phase === 'draw' && !v.hint.includes('_') ? v.hint : v.phase === 'draw' ? `${v.hint}  (${v.letters})` : v.phase === 'reveal' ? v.hint : '';
    $('theme').textContent = v.phase === 'draw' ? `${v.theme} ${'★'.repeat(v.level)}` : '';
    $('time').textContent = v.phase === 'end' ? '' : v.time;
    $('scores').replaceChildren(...players.map((p, i) => {
      const el = document.createElement('span');
      el.style.color = COLORS[p.color];
      const mark = v.phase !== 'end' && i === v.drawer ? '✏️ ' : v.guessed.includes(i) ? '✓ ' : '';
      el.textContent = `${mark}${p.name}${v.online[i] ? '' : ' (assente)'} ${v.scores[i]}`;
      return el;
    }));
    const who = players[v.drawer]?.name ?? '';
    let message = '';
    if (v.phase === 'choose') message = drawer ? 'Tocca a te! Cosa disegni?' : `${who} sta scegliendo la parola…`;
    if (v.phase === 'wait') message = `Aspettiamo chi è uscito…\n${v.time} secondi per rientrare`;
    if (v.phase === 'reveal') message = `La parola era\n${v.hint || '—'}`;
    if (v.phase === 'end') {
      const best = Math.max(...v.scores);
      message = `Partita finita! 🏆\nVince ${players.filter((_, i) => v.scores[i] === best).map((p) => p.name).join(' e ')}`;
    }
    $('overlay').hidden = !message;
    $('message').textContent = message;
    $('choices').replaceChildren(...(v.options ?? []).map((w, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${w.w} ${w.theme === 'famiglia' ? '💛' : '★'.repeat(w.level)}`;
      b.onclick = () => app.act({ type: 'choose', i });
      return b;
    }));
    $('tools').hidden = !(drawer && v.phase === 'draw');
    const canGuess = !drawer && v.phase === 'draw' && !v.guessed.includes(mine);
    $('guess-form').hidden = drawer || v.phase === 'end';
    $('guess').disabled = !canGuess;
    $('guess').placeholder = canGuess ? 'Scrivi la tua risposta' : v.guessed.includes(mine) ? 'Indovinato!' : 'Aspetta…';
    $('end').hidden = !(v.phase === 'end' && app.isHost());
    if (v.phase === 'end') { $('open-gallery').hidden = !gallery.length; paintVotes(); }
    else $('open-gallery').hidden = true;
  },
  onMessage(m) {
    if (m.type === 'gallery') { gallery = m.items; if (!shownGallery) { shownGallery = true; showGallery(); } }
    else if (m.type === 'fill') { ops.push(m); floodFill(ctx, m.pts[0], m.pts[1], INKS[m.color]); }
    else if (m.type === 'canvas') { ops = m.ops.map((o) => ({ ...o, pts: [...o.pts] })); redraw(); }
    else if (m.type === 'stroke') {
      let op = ops.at(-1);
      if (!op || op.id !== m.id) { op = { id: m.id, color: m.color, size: m.size, pts: [] }; ops.push(op); }
      const from = op.pts.length;
      op.pts.push(...m.pts);
      segment(ctx, op, from);
    } else if (m.type === 'feed') {
      const li = document.createElement('li');
      li.textContent = m.text;
      li.style.color = m.seat === null ? '#ffd23f' : COLORS[app.players()[m.seat]?.color ?? 0];
      $('feed').append(li);
      if (++seenFeed > 60) $('feed').firstChild?.remove();
      $('feed').scrollTop = $('feed').scrollHeight;
    }
  },
  tick() { flush(); },
});

// Disegno: il mio tratto compare subito, poi parte a pacchetti verso l'arbitro.
let pending = [];
const point = (e) => {
  const r = $('canvas').getBoundingClientRect();
  const scale = Math.min(r.width / WIDTH, r.height / HEIGHT);
  const clamp = (v, max) => Math.round(Math.max(0, Math.min(max, v)));
  return [clamp((e.clientX - r.left - (r.width - WIDTH * scale) / 2) / scale, WIDTH),
    clamp((e.clientY - r.top - (r.height - HEIGHT * scale) / 2) / scale, HEIGHT)];
};
const canDraw = () => view && view.phase === 'draw' && view.drawer === app.seat();
function add(pts) {
  const from = stroke.op.pts.length;
  stroke.op.pts.push(...pts);
  pending.push(...pts);
  segment(ctx, stroke.op, from);
}
function flush() {
  if (!stroke || !pending.length) return;
  app.act({ type: 'stroke', id: stroke.op.id, color: stroke.op.color, size: stroke.op.size, pts: pending.splice(0, 400) });
}
$('canvas').addEventListener('pointerdown', (e) => {
  if (!canDraw() || stroke) return;
  e.preventDefault();
  if (tool === 'fill') {
    const [x, y] = point(e).map((v, i) => Math.min(v, (i ? HEIGHT : WIDTH) - 1));
    const op = { id: Math.floor(Math.random() * 1e9), fill: true, color, size: 0, pts: [x, y] };
    ops.push(op);
    floodFill(ctx, x, y, INKS[color]);
    app.act({ type: 'fill', id: op.id, color, x, y });
    sfx.fill();
    return;
  }
  $('canvas').setPointerCapture(e.pointerId);
  stroke = { pointer: e.pointerId, op: { id: Math.floor(Math.random() * 1e9), color, size, pts: [] } };
  ops.push(stroke.op);
  const p = point(e);
  add([...p, ...p]);
});
$('canvas').addEventListener('pointermove', (e) => {
  if (stroke?.pointer === e.pointerId && canDraw()) add(point(e));
});
const lift = (e) => {
  if (stroke?.pointer !== e.pointerId) return;
  while (pending.length) flush();
  stroke = null;
};
$('canvas').addEventListener('pointerup', lift);
$('canvas').addEventListener('pointercancel', lift);

const button = (label, onclick, title, style = {}) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label; b.title = title; b.setAttribute('aria-label', title);
  Object.assign(b.style, { background: '#232a4d', color: '#fff' }, style); b.onclick = onclick;
  $('tools').append(b);
  return b;
};
// In vista pochi colori: gli altri si aprono con la tavolozza.
const MAIN = [0, 2, 4, 5, 6];
const NAMES = ['Nero', 'Bianco (gomma)', 'Rosso', 'Arancione', 'Giallo', 'Verde', 'Blu', 'Viola', 'Marrone', 'Rosa'];
const inkButtons = INKS.map((c, i) => button('', () => pick(i), NAMES[i], { background: c }));
const palette = button('🎨', () => { allColors = !allColors; pick(color); }, 'Altri colori');
const bucket = button('🪣', () => { tool = tool === 'fill' ? 'pen' : 'fill'; pick(color); }, 'Riempi');
const sizeButtons = [0, 1, 2].map((i) => button(['•', '●', '⬤'][i], () => { size = i; tool = 'pen'; pick(color); }, `Pennello ${i + 1}`));
button('↶', () => { stroke = null; pending = []; app.act({ type: 'undo' }); }, 'Annulla');
button('🗑', () => { stroke = null; pending = []; app.act({ type: 'clear' }); }, 'Pulisci');
function pick(c) {
  color = c;
  inkButtons.forEach((b, i) => {
    b.setAttribute('aria-pressed', String(i === color));
    b.hidden = !(allColors || MAIN.includes(i) || i === color);
  });
  sizeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(tool === 'pen' && i === size)));
  bucket.setAttribute('aria-pressed', String(tool === 'fill'));
  palette.setAttribute('aria-pressed', String(allColors));
}
pick(0);
$('open-gallery').onclick = () => { showGallery(); };
$('close-gallery').onclick = () => { $('gallery').hidden = true; };

$('guess-form').onsubmit = (e) => {
  e.preventDefault();
  const text = $('guess').value.trim();
  if (text) app.act({ type: 'guess', text });
  $('guess').value = '';
};
$('again').onclick = () => app.again();
$('to-lobby').onclick = () => app.lobby();
$('mute').onclick = (e) => { e.currentTarget.textContent = toggleMute() ? 'Audio no' : 'Audio sì'; e.currentTarget.blur(); };
// La tastiera del telefono riduce lo spazio visibile: la pagina si adatta.
const fit = () => document.documentElement.style.setProperty('--height', `${visualViewport.height}px`);
if (window.visualViewport) { visualViewport.addEventListener('resize', () => { fit(); scrollTo(0, 0); }); fit(); }
redraw();
