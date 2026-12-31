// Menu, sala d'attesa e collegamento: uguali per tutti i giochi.
import { COLORS, cleanName, normalizeCode } from './protocol.js';
import { Host, Client } from './room.js';
import { createRoom, joinRoom } from './peer.js';
import { keepAwake, showQr, rejoinButton } from './extra.js';

export const $ = (id) => document.getElementById(id);
const store = (area, key, value) => {
  try {
    if (value === undefined) return window[area].getItem(key);
    window[area].setItem(key, value);
  } catch { /* memoria non disponibile */ }
  return null;
};

/** game: {key, createGame, minPlayers, soloLabel?, onView, onMessage, onStart, onRoom, onStop, tick} */
export function startApp(game) {
  let myId = store('sessionStorage', `${game.key}-id`);
  if (!myId) { myId = Math.random().toString(36).slice(2, 12); store('sessionStorage', `${game.key}-id`, myId); }
  let mode = null, host = null, client = null, net = null, code = '', room = null, attempt = 0;
  let color = Number(store('localStorage', 'sala-colore') ?? 0) % COLORS.length;

  $('name').value = store('localStorage', 'sala-nome') ?? '';
  $('code').value = normalizeCode(new URLSearchParams(location.search).get('stanza'));
  // Il nome si salva appena scritto: la volta dopo è già lì.
  $('name').addEventListener('change', () => { if ($('name').value.trim()) store('localStorage', 'sala-nome', cleanName($('name').value)); });
  COLORS.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.style.background = c; b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', ['Rosso', 'Azzurro', 'Giallo', 'Verde', 'Viola'][i]);
    b.setAttribute('aria-checked', String(i === color));
    b.onclick = () => {
      color = i; store('localStorage', 'sala-colore', String(i));
      [...$('colors').children].forEach((x, j) => x.setAttribute('aria-checked', String(j === i)));
    };
    $('colors').append(b);
  });
  const myName = () => { const n = cleanName($('name').value); store('localStorage', 'sala-nome', n); return n; };
  const me = () => room?.players.findIndex((p) => p.id === myId) ?? -1;

  const back = rejoinButton(game.key, (c, id) => { myId = id; store('sessionStorage', `${game.key}-id`, id); join(c); });
  const invite = () => `${location.origin}${location.pathname}?stanza=${code}`;
  const show = (screen) => {
    keepAwake(screen !== 'menu');
    if (screen === 'menu') back.refresh();
    for (const id of ['menu', 'lobby', 'game']) $(id).hidden = id !== screen;
    document.body.classList.toggle('playing', screen === 'game');
    if (screen === 'game') document.activeElement?.blur();
  };
  const busy = (on, message = '') => {
    for (const id of ['create', 'join', 'solo']) if ($(id)) $(id).disabled = on;
    $('error').textContent = message;
  };
  function toMenu(message = '') {
    attempt++;
    const old = net;
    mode = null; host = null; client = null; net = null; room = null;
    old?.destroy();
    game.onStop();
    busy(false, message);
    show('menu');
  }
  function onRoom(r) {
    const was = room?.phase;
    room = r;
    game.onRoom(r, me());
    if (mode === 'client') back.remember(code, myId);
    if (r.phase === 'lobby') {
      game.onStop();
      $('room-code').textContent = code;
      showQr($('qr'), invite());
      $('players').replaceChildren(...r.players.map((p) => {
        const li = document.createElement('li');
        li.style.borderColor = COLORS[p.color];
        li.textContent = `${p.name}${p.id === myId ? ' (tu)' : ''}`;
        return li;
      }));
      const boss = mode === 'host';
      $('start').hidden = !boss;
      $('start').disabled = r.players.length < game.minPlayers;
      $('wait').hidden = boss;
      $('wait').textContent = 'Aspetta che inizi la partita…';
      show('lobby');
    } else if (was !== 'game' || $('game').hidden) {
      show('game');
      game.onStart(r, me());
    }
  }
  const handlers = (mine) => ({
    onView: (v) => mine() && room && game.onView(v),
    onMessage: (m) => mine() && game.onMessage(m),
  });
  const newHost = () => {
    const mine = ++attempt;
    const h = new Host({
      id: myId, name: myName(), color, createGame: game.createGame, minPlayers: game.minPlayers,
      onRoom: (r) => host === h && onRoom(r), ...handlers(() => mine === attempt),
    });
    host = h; mode = 'host';
    return [h, mine];
  };
  async function create() {
    game.unlock();
    const [h, mine] = newHost();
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
    game.unlock();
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
        onRoom: (r) => mine === attempt && onRoom(r), ...handlers(() => mine === attempt),
        onRefused: (why) => toMenu(why === 'piena' ? 'La gara è al completo (5 piloti).' : 'Non riesco a entrare: riprova tra poco.'),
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
  $('create').onclick = create;
  $('join').onclick = () => join($('code').value);
  $('code').addEventListener('keydown', (e) => e.key === 'Enter' && join($('code').value));
  if ($('solo')) $('solo').onclick = () => { game.unlock(); const [h] = newHost(); h.start(); };
  $('start').onclick = () => host?.start();
  $('leave').onclick = $('quit').onclick = () => toMenu();
  $('share').onclick = async () => {
    const url = invite();
    try { await navigator.clipboard.writeText(url); $('share').textContent = 'Link copiato!'; }
    catch { $('share').textContent = url; }
    setTimeout(() => { $('share').textContent = 'Copia link di invito'; }, 3000);
  };

  let before = performance.now();
  setInterval(() => {
    const now = performance.now();
    const dt = (now - before) / 1000;
    before = now;
    if (mode && room?.phase === 'game') game.tick(dt);
    if (host) { host.tick(dt); host.publish(); }
  }, 1000 / 30);

  show('menu');
  return {
    act: (a) => (mode === 'host' ? host.act(a) : client?.act(a)),
    isHost: () => mode === 'host',
    again: () => host?.start(),
    lobby: () => (code ? host?.toLobby() : toMenu()),
    seat: me,
    code: () => code,
    restart: () => host?.restart(),
    players: () => room?.players ?? [],
  };
}
