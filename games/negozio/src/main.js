import { startApp, $ } from './comune/app.js';
import { sfx, unlockAudio, toggleMute, setTune } from './comune/audio.js';
import { Game, parseCard, cardValue, UPGRADES, SLOT_SIZE, NOTES } from './game.js';
import { PRODUCTS, MONSTERS, ELEMENTS, LEVELS } from './data.js';
import { card, cardBack, product, person, monster } from './art.js';
import { morph } from './dom.js';
import { AUTO, BEFORE, SLOTS, read, write, restore, describe, when } from './saves.js';

setTune('negozio');
const load = () => read(AUTO)?.state ?? null;
let game = null; // solo sul telefono di chi ha creato il negozio
const save = () => { if (game) write(AUTO, game.save()); };
setInterval(save, 2000);
addEventListener('pagehide', save);

let view = null;
const ui = { tab: 'shop', modal: null, album: 'it', scanned: [], change: [], typed: '', reveal: null };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const btn = (act, label, attrs = '', cls = '') => `<button type="button" class="${cls}" data-act="${act}" ${attrs}>${label}</button>`;
const send = (type, extra = {}) => app.act({ type, ...extra });
const cardName = (key) => { const c = parseCard(key); return `${c.monster.name[c.lang]}${c.foil ? ' ✨' : ''}${c.grade ? ` · voto ${c.grade}` : ''}`; };
const itemName = (it) => (it.kind === 'p' ? PRODUCTS[it.id].name : `Carta ${cardName(it.id)}`);
const itemIcon = (it) => (it.kind === 'p' ? product(it.id) : card(it.id, { small: true }));
const trendText = (t) => (t.kind === 'element' ? `le carte ${ELEMENTS[t.id].it}` : PRODUCTS[t.id].name);
const owned = () => Object.entries(view.cards).filter(([, n]) => n > 0).sort((a, b) => cardValue(b[0]) - cardValue(a[0]) || a[0].localeCompare(b[0]));
const badge = () => ({
  stock: view.orders.filter((o) => o.t <= 0).length,
  // Con il cassiere al lavoro si segnala solo chi vuole vendere una carta.
  shop: view.customers.filter((c) => c.state === 'queue' && c.by === null && (c.offer || !view.till || view.till.paused)).length,
});

// ---- schede ----
function shopTab() {
  const queue = view.customers.filter((c) => c.state === 'queue');
  const others = view.customers.filter((c) => c.state !== 'queue');
  const shelves = view.shelves.map((x, i) => `<div class="slot" data-k="s${i}">${x && x.n ? `${product(x.sku)}<b>×${x.n}</b><span>€${view.prices[x.sku]}</span>` : '<em>vuoto</em>'}</div>`).join('');
  const vetrina = view.showcase.map((x, i) => `<div class="slot glass" data-k="v${i}">${x ? `${card(x.key, { small: true })}<span>€${x.price}</span>` : '<em>vuoto</em>'}</div>`).join('');
  const report = view.report && `<div class="box report" data-k="report"><h3>🌙 Fine del giorno ${view.report.day}</h3>
    <p>Incasso <b>€ ${view.report.earned}</b> · Spese € ${view.report.spent}${view.report.rent ? ` · Affitto € ${view.report.rent}` : ''}</p>
    <p>Clienti serviti <b>${view.report.served}</b> · delusi ${view.report.lost}</p>
    ${view.report.gift ? `<p>👴 Il nonno ti presta € ${view.report.gift} per ripartire.</p>` : ''}</div>`;
  return `<div class="trend" data-k="trend">🔥 Oggi vanno di moda: <b>${trendText(view.trend)}</b></div>
    ${report || ''}
    ${!view.open && !view.customers.length ? `<div class="box" data-k="open">${btn('day', view.report ? '☀️ Apri il giorno dopo' : '🏪 Apri il negozio', '', 'big')}<p>Prima controlla scaffali e prezzi: i clienti comprano quello che trovano.</p></div>` : ''}
    <div class="shop" data-k="shop">
      <div class="sign">🏮 カードショップ · NEGOZIO DI CARTE 🏮</div>
      <div class="counter" data-k="counter"><h4>💳 Cassa ${view.cashier && !view.till ? '· con cassiere' : ''}</h4>
        ${view.till ? `<div class="teller" data-k="teller">${view.till.paused ? '<span>Alla cassa ci sei tu.</span>' : `${person(7, 'face')}<span>Il cassiere lavora per te.</span>`}
          ${btn('till', view.till.paused ? 'Richiama il cassiere' : 'Faccio io', view.till.paused ? 'data-on="1"' : '')}</div>` : ''}
        ${queue.length ? queue.map((c) => {
          const busy = c.by !== null && c.by !== view.seat;
          const what = c.offer ? 'vuole venderti una carta' : `${c.items.length} ${c.items.length === 1 ? 'articolo' : 'articoli'} · € ${c.total}`;
          const atTill = view.till?.id === c.id;
          const step = !atTill ? '' : view.till.done < c.items.length
            ? `🧑‍💼 passa gli articoli ${view.till.done}/${c.items.length}`
            : `🧑‍💼 ${c.method === 'card' ? 'incassa con la carta' : `dà il resto: € ${c.paid - c.total}`}`;
          return `<div class="line" data-k="q${c.id}">${person(c.look, 'face')}<div><b>${esc(c.name)}</b><small>${what}</small><small class="h${c.hurry}">${step || (c.by !== null ? `lo serve ${esc(view.players[c.by]?.name ?? '')}` : '⏳'.repeat(Math.max(1, c.hurry)))}</small></div>
            ${btn('serve', c.offer ? 'Guarda' : atTill ? 'Servo io' : 'Servi', `data-id="${c.id}" ${busy ? 'disabled' : ''}`)}</div>`;
        }).join('') : '<p class="quiet">Nessuno in fila.</p>'}
      </div>
      <h4>Scaffali</h4><div class="grid">${shelves}</div>
      <h4>Vetrina</h4><div class="grid">${vetrina}</div>
      <div class="floor" data-k="floor">
        ${others.map((c) => `<div class="guest ${c.state}" data-k="c${c.id}">${c.say ? `<q>${c.face} ${esc(c.say)}</q>` : '<q class="think">👀</q>'}${person(c.look)}<small>${esc(c.name)}</small></div>`).join('')}
        ${view.tables ? `<div class="tables" data-k="tables">${'🎲'.repeat(view.tables)}<small>tavoli da gioco</small></div>` : ''}
      </div>
    </div>`;
}

function shelvesTab() {
  const stored = Object.entries(view.storage);
  const rows = view.shelves.map((x, i) => `<div class="row-card" data-k="s${i}">
    ${x ? `${product(x.sku)}<div><b>${PRODUCTS[x.sku].name}</b><small>${x.n}/${SLOT_SIZE} sullo scaffale · mercato € ${view.market[x.sku]}</small>
      <div class="price">${btn('price', '−', `data-sku="${x.sku}" data-d="-1"`)}<b class="${view.prices[x.sku] > view.market[x.sku] * 1.25 ? 'dear' : ''}">€ ${view.prices[x.sku]}</b>${btn('price', '+', `data-sku="${x.sku}" data-d="1"`)}</div></div>
      <div class="col">${btn('shelve', 'Riempi', `data-slot="${i}" data-sku="${x.sku}" ${view.storage[x.sku] && x.n < SLOT_SIZE ? '' : 'disabled'}`)}${btn('clear', 'Togli', `data-slot="${i}"`, 'ghost')}</div>`
    : `<div class="empty-slot">Scaffale ${i + 1}: vuoto</div>${btn('pick', 'Metti…', `data-slot="${i}" ${stored.length ? '' : 'disabled'}`)}`}
  </div>`).join('');
  return `<h3>🗄️ Scaffali</h3><p class="hint">Prezzo giusto: poco sopra quello di mercato. Troppo caro e il cliente rinuncia.</p>${rows}
    <h3>📦 Magazzino</h3>${stored.length ? stored.map(([sku, n]) => `<div class="row-card" data-k="m${sku}">${product(sku)}<div><b>${PRODUCTS[sku].name}</b><small>${n} in magazzino</small></div>
      ${PRODUCTS[sku].kind === 'box' ? btn('openBox', 'Apri box', `data-sku="${sku}"`) : PRODUCTS[sku].kind === 'pack' ? btn('openPack', 'Spacchetta', `data-sku="${sku}"`) : ''}</div>`).join('') : '<p class="quiet">Vuoto: ordina dai fornitori.</p>'}`;
}

function supplierTab() {
  const orders = view.orders.map((o) => `<div class="row-card delivery" data-k="o${o.id}">${product(o.sku)}<div><b>${PRODUCTS[o.sku].name} ×${o.n}</b><small>${o.t > 0 ? `🚚 in arrivo tra ${o.t} s` : '📦 Il pacco è davanti alla porta'}</small></div>
    ${o.t > 0 ? '' : btn('unpack', 'Scarica', `data-id="${o.id}"`)}</div>`).join('');
  const goods = Object.entries(PRODUCTS).map(([sku, p]) => {
    const locked = p.level > view.level;
    return `<div class="row-card${locked ? ' locked' : ''}" data-k="f${sku}">${product(sku)}<div><b>${p.name}</b><small>${locked ? `🔒 dal livello ${p.level}` : `€ ${p.cost} l’uno · si vende a circa € ${view.market[sku]}`}</small></div>
      ${locked ? '' : btn('order', `${p.order > 1 ? `×${p.order}` : '×1'}<small>€ ${p.cost * p.order}</small>`, `data-sku="${sku}" ${view.money < p.cost * p.order ? 'disabled' : ''}`)}</div>`;
  }).join('');
  return `${orders ? `<h3>🚚 Consegne</h3>${orders}` : ''}<h3>🏭 Fornitori</h3>${goods}`;
}

function cardsTab() {
  const packs = ['pack_it', 'pack_ja'].map((sku) => btn('openPack', `${product(sku)}<span>${sku === 'pack_it' ? 'Italiana' : '日本語'} ×${view.storage[sku] ?? 0}</span>`, `data-sku="${sku}" ${view.storage[sku] ? '' : 'disabled'}`, 'packbtn')).join('');
  const mine = owned();
  const vetrina = view.showcase.map((x, i) => `<div class="row-card" data-k="v${i}">${x
    ? `${card(x.key, { small: true })}<div><b>${esc(cardName(x.key))}</b><small>valore € ${cardValue(x.key)}</small><div class="price">${btn('cardPrice', '−', `data-slot="${i}" data-d="-1"`)}<b>€ ${x.price}</b>${btn('cardPrice', '+', `data-slot="${i}" data-d="1"`)}</div></div>${btn('unshow', 'Togli', `data-slot="${i}"`, 'ghost')}`
    : `<div class="empty-slot">Vetrina ${i + 1}: libera</div><small>tocca una carta sotto</small>`}</div>`).join('');
  const have = new Set(mine.map(([k]) => k.split(':').slice(0, 2).join(':')));
  const album = MONSTERS.map((m) => {
    const id = `${ui.album}:${m.id}`;
    return `<div class="page${have.has(id) ? '' : ' missing'}" data-k="a${id}">${have.has(id) ? card(`${id}:0`, { small: true }) : `${monster(m.id)}<small>${m.id + 1}</small>`}</div>`;
  }).join('');
  return `<h3>✨ Spacchetta</h3><div class="packs">${packs}</div>
    <h3>🪟 Vetrina</h3>${vetrina}
    <h3>🎴 Le tue carte</h3>
    <div class="cards">${mine.length ? mine.map(([key, n]) => btn('card', `${card(key, { small: true })}<span>×${n} · € ${cardValue(key)}</span>`, `data-key="${key}" data-k="${key}"`, 'cardbtn')).join('') : '<p class="quiet">Nessuna carta: apri una bustina!</p>'}</div>
    ${btn('doubles', 'Vendi i doppioni comuni al grossista', '', 'ghost')}
    ${view.grading.length ? `<p class="hint">🔍 In perizia: ${view.grading.map((g) => `${esc(cardName(g.key))} (${g.t} s)`).join(', ')}</p>` : ''}
    <h3>📖 Album (${[...have].filter((k) => k.startsWith(ui.album)).length}/24)</h3>
    <div class="switch">${btn('album', 'Italiane', 'data-l="it"', ui.album === 'it' ? 'on' : '')}${btn('album', '日本語', 'data-l="ja"', ui.album === 'ja' ? 'on' : '')}</div>
    <div class="album">${album}</div>`;
}

function upgradeTab() {
  const next = LEVELS[view.level];
  const info = {
    shelf: ['🗄️', 'Nuovo scaffale', 'Più merce in vendita.', view.shelves.length],
    showcase: ['🪟', 'Posto in vetrina', 'Più carte singole in mostra.', view.showcase.length],
    table: ['🎲', 'Tavolo da gioco', 'I giocatori pagano € 3 ogni tanto.', view.tables],
    cashier: ['🧑‍💼', 'Assumi un cassiere', 'Serve chi aspetta troppo.', view.cashier],
  };
  return `<h3>⭐ Livello ${view.level}</h3>
    <div class="bar" data-k="bar"><i style="width:${next ? Math.round(((view.xp - LEVELS[view.level - 1]) / (next - LEVELS[view.level - 1])) * 100) : 100}%"></i></div>
    <p class="hint">${next ? `Ancora ${next - view.xp} punti (si guadagnano servendo i clienti e aprendo bustine).` : 'Livello massimo!'}</p>
    ${Object.entries(info).map(([what, [icon, title, text, n]]) => {
      const u = UPGRADES[what], free = what === 'cashier' && !!view.till;
      const full = free || n >= u.max, locked = !free && view.level < u.level;
      return `<div class="row-card${locked ? ' locked' : ''}" data-k="u${what}"><span class="icon">${icon}</span><div><b>${title}</b><small>${locked ? `🔒 dal livello ${u.level}` : free ? 'Da soli è già alla cassa, gratis.' : text}</small></div>
        ${full ? '<em>✔</em>' : locked ? '' : btn('upgrade', `€ ${u.cost(n)}`, `data-what="${what}" ${view.money < u.cost(n) ? 'disabled' : ''}`)}</div>`;
    }).join('')}`;
}

// ---- finestre ----
function register(c) {
  if (c.offer) {
    const k = c.offer.key;
    return `<h3>${esc(c.name)} ti vuole vendere</h3><div class="big-card">${card(k)}</div>
      <p>Chiede <b>€ ${c.offer.ask}</b> · valore di mercato circa € ${cardValue(k)}</p>
      <div class="choice">${btn('offer', `Compra (€ ${c.offer.ask})`, `data-id="${c.id}" data-yes="1" ${view.money < c.offer.ask ? 'disabled' : ''}`)}${btn('offer', 'No, grazie', `data-id="${c.id}"`, 'ghost')}</div>`;
  }
  const scanned = c.items.filter((_, i) => ui.scanned[i]);
  const partial = scanned.reduce((n, it) => n + it.price, 0);
  const ready = scanned.length === c.items.length;
  const items = c.items.map((it, i) => btn('scan', `${itemIcon(it)}<span>${esc(itemName(it))}</span><b>${ui.scanned[i] ? `€ ${it.price}` : '📷'}</b>`, `data-i="${i}" data-k="i${i}"`, `scan${ui.scanned[i] ? ' done' : ''}`)).join('');
  let pay = '<p class="hint">Tocca ogni articolo per passarlo al lettore.</p>';
  if (ready && c.method === 'card') {
    pay = `<p>💳 Paga con la carta. Digita il totale sul POS.</p><div class="screen">€ ${ui.typed || '0'}</div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => btn('key', n, `data-n="${n}"`)).join('')}${btn('erase', '⌫', '', 'ghost')}${btn('key', 0, 'data-n="0"')}${btn('checkout', 'OK ✔', `data-id="${c.id}"`, 'ok')}</div>`;
  } else if (ready) {
    const given = ui.change.reduce((a, b) => a + b, 0);
    pay = `<p>💶 Ti dà <b class="paid">€ ${c.paid}</b>. ${c.paid === c.total ? 'Sono giusti: nessun resto.' : 'Prepara il resto.'}</p>
      <div class="screen">Resto: € ${given}</div>
      <div class="money">${NOTES.map((n) => btn('note', `€${n}`, `data-n="${n}"`, n >= 5 ? 'note' : 'coin')).join('')}${btn('erase', '⌫', '', 'ghost')}</div>
      ${btn('checkout', 'Dai il resto ✔', `data-id="${c.id}"`, 'big ok')}`;
  }
  return `<h3>Cassa · ${esc(c.name)}</h3>${items}<div class="total">Totale: <b>€ ${partial}</b></div>${pay}`;
}

function modalHtml() {
  const m = ui.modal;
  if (!m) return '';
  let body = '';
  if (m.kind === 'register') {
    const c = view.customers.find((x) => x.id === m.id && x.state === 'queue' && x.by === view.seat);
    // Il cliente se n'è andato (o non è ancora arrivata la conferma dell'arbitro).
    if (!c) return Date.now() - m.at < 4000 ? '<div class="sheet"><p>Un attimo…</p></div>' : '';
    m.at = 0;
    body = register(c);
  } else if (m.kind === 'pick') {
    body = `<h3>Cosa metto sullo scaffale ${m.slot + 1}?</h3>${Object.entries(view.storage).map(([sku, n]) => btn('shelve', `${product(sku)}<span>${PRODUCTS[sku].name}</span><b>×${n}</b>`, `data-slot="${m.slot}" data-sku="${sku}" data-k="${sku}"`, 'scan')).join('')}`;
  } else if (m.kind === 'card') {
    const n = view.cards[m.key] ?? 0;
    if (!n) return '';
    const free = view.showcase.findIndex((x) => !x), c = parseCard(m.key);
    body = `<div class="big-card">${card(m.key)}</div><p>Ne hai ${n} · valore € ${cardValue(m.key)}</p>
      <div class="choice">${btn('show', '🪟 Metti in vetrina', `data-slot="${free}" data-key="${m.key}" ${free < 0 ? 'disabled' : ''}`)}
      ${c.grade ? '' : btn('grade', '🔍 Perizia (€ 8)', `data-key="${m.key}" ${view.money < 8 || view.grading.length >= 3 ? 'disabled' : ''}`, 'ghost')}</div>`;
  }
  return `<div class="sheet">${body}${btn('close', 'Chiudi', '', 'ghost')}</div>`;
}

function revealHtml() {
  const r = ui.reveal;
  if (!r) return '';
  const c = r.cards[r.i];
  if (r.i < 0) return `<div class="sheet reveal" data-k="pack">${product(`pack_${r.lang}`, 'prod huge')}${btn('next', '✂️ Strappa la bustina', '', 'big')}</div>`;
  const rare = parseCard(c.key);
  return `<div class="sheet reveal${rare.monster.rarity >= 2 || rare.foil ? ' shine' : ''}" data-k="r${r.i}"><p>Carta ${r.i + 1} di ${r.cards.length}${c.isNew ? ' · <b class="new">NUOVA!</b>' : ''}</p>
    <div class="big-card flip">${card(c.key)}</div>${btn('next', r.i + 1 < r.cards.length ? 'Avanti ▶' : 'Fatto ✔', '', 'big')}</div>`;
}

const TABS = [['shop', '🏪', 'Negozio', shopTab], ['stock', '🗄️', 'Scaffali', shelvesTab], ['buy', '🚚', 'Fornitori', supplierTab], ['cards', '🎴', 'Carte', cardsTab], ['up', '⭐', 'Migliora', upgradeTab]];

function render() {
  if (!view) return;
  const b = badge();
  b.buy = b.stock; b.stock = 0;
  $('info').innerHTML = `<b class="money-top">€ ${view.money}</b><span>Giorno ${view.day}${view.open ? ` · 🕐 ${view.time > 0 ? `${view.time} s` : 'ultimi clienti'}` : ' · chiuso'}</span><span>${'★'.repeat(Math.floor(view.stars))}${view.stars % 1 ? '½' : ''}</span>`;
  $('savebar').hidden = !app.isHost(); // salva e carica chi ha creato il negozio
  const code = app.code();
  $('players-line').textContent = `${view.players.filter((p) => p.online).map((p) => p.name).join(' + ')}${code && view.players.filter((p) => p.online).length < 2 ? ` · per giocare in due: codice ${code}` : ''}`;
  morph($('view'), TABS.find((t) => t[0] === ui.tab)[3]());
  morph($('tabs'), TABS.map(([id, icon, label]) => btn('tab', `<i>${icon}</i>${label}${b[id] ? `<em>${b[id]}</em>` : ''}`, `data-tab="${id}" data-k="${id}"`, ui.tab === id ? 'on' : '')).join(''));
  const overlay = revealHtml() || modalHtml();
  if (!overlay) ui.modal = null;
  $('modal').hidden = !overlay;
  morph($('modal'), overlay);
}

// ---- tocchi ----
const CLICK = {
  tab: (d) => { ui.tab = d.tab; $('view').scrollTop = 0; },
  day: () => send('day'),
  till: (d) => send('till', { on: !!d.on }),
  serve: (d) => { ui.modal = { kind: 'register', id: +d.id, at: Date.now() }; ui.scanned = []; ui.change = []; ui.typed = ''; send('serve', { id: +d.id }); },
  scan: (d) => { if (!ui.scanned[+d.i]) sfx.beep(); ui.scanned[+d.i] = true; },
  key: (d) => { if (ui.typed.length < 4) ui.typed = String(Number(ui.typed + d.n)); },
  note: (d) => ui.change.push(+d.n),
  erase: () => { ui.typed = ''; ui.change = []; },
  checkout: (d) => {
    const c = view.customers.find((x) => x.id === +d.id);
    if (c) send('checkout', { id: c.id, amount: c.method === 'card' ? Number(ui.typed || 0) : ui.change.reduce((a, b) => a + b, 0) });
    ui.typed = ''; ui.change = [];
  },
  offer: (d) => { send('offer', { id: +d.id, accept: !!d.yes }); ui.modal = null; },
  price: (d) => send('price', { sku: d.sku, delta: +d.d }),
  cardPrice: (d) => send('cardPrice', { slot: +d.slot, delta: +d.d }),
  shelve: (d) => { ui.modal = null; send('shelve', { slot: +d.slot, sku: d.sku }); },
  clear: (d) => send('clear', { slot: +d.slot }),
  pick: (d) => { ui.modal = { kind: 'pick', slot: +d.slot }; },
  order: (d) => send('order', { sku: d.sku }),
  unpack: (d) => send('unpack', { id: +d.id }),
  openBox: (d) => send('openBox', { sku: d.sku }),
  openPack: (d) => send('openPack', { sku: d.sku }),
  unshow: (d) => send('unshow', { slot: +d.slot }),
  card: (d) => { ui.modal = { kind: 'card', key: d.key }; },
  show: (d) => { send('show', { slot: +d.slot, key: d.key }); ui.modal = null; },
  grade: (d) => { send('grade', { key: d.key }); ui.modal = null; },
  doubles: () => send('doubles'),
  upgrade: (d) => send('upgrade', { what: d.what }),
  album: (d) => { ui.album = d.l; },
  close: () => { if (ui.modal?.kind === 'register') send('release'); ui.modal = null; },
  next: () => {
    const r = ui.reveal;
    if (!r) return;
    if (r.i < 0) sfx.rip();
    r.i++;
    if (r.i >= r.cards.length) { ui.reveal = null; return; }
    const c = parseCard(r.cards[r.i].key);
    if (c.monster.rarity >= 2 || c.foil) sfx.rare(); else sfx.card();
  },
};
$('game').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled || !view) return;
  if (b.dataset.act !== 'scan' && b.dataset.act !== 'next') sfx.tap();
  CLICK[b.dataset.act]?.(b.dataset);
  render();
});

let toastTimer = null;
function toast(text) {
  $('toast').textContent = text; $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2800);
}
function reset() { view = null; Object.assign(ui, { tab: 'shop', modal: null, scanned: [], change: [], typed: '', reveal: null }); $('toast').hidden = true; $('modal').hidden = true; $('view').replaceChildren(); $('modal').replaceChildren(); }

// ---- menu ----
function menuInfo() {
  const s = load();
  $('saved').textContent = s ? `Il tuo negozio salvato: giorno ${s.day}, € ${s.money}.` : '';
  $('wipe').hidden = !s;
  $('wipe').textContent = 'Ricomincia da capo';
}

// ---- salva e carica ----
const slots = { mode: null, armed: null, note: '' };
function slotsHtml() {
  if (!slots.mode) return '';
  const saving = slots.mode === 'save';
  const keys = saving ? SLOTS : [AUTO, ...SLOTS, BEFORE];
  const rows = keys.map((key) => {
    const e = read(key);
    const n = SLOTS.indexOf(key) + 1;
    if (!e && (key === AUTO || key === BEFORE)) return '';
    const title = key === AUTO ? 'Salvataggio automatico' : key === BEFORE ? 'Prima dell’ultimo caricamento' : `Slot ${n}`;
    const label = slots.armed === key ? 'Tocca ancora' : saving ? (e ? 'Sovrascrivi' : 'Salva qui') : 'Carica';
    return `<div class="row-card" data-k="${key}"><div><b>${title}</b><small>${e ? describe(e) : 'vuoto'}</small>${e ? `<small>🕐 ${when(e)}</small>` : ''}</div>
      ${e || saving ? `<button type="button" data-slot="${key}" class="${slots.armed === key ? 'ok' : ''}">${label}</button>` : ''}</div>`;
  }).join('');
  return `<div class="sheet"><h3>${saving ? '💾 Salva partita' : '📂 Carica partita'}</h3>
    ${slots.note ? `<p class="note">${slots.note}</p>` : ''}${rows}<button type="button" class="ghost" data-slot="close">Chiudi</button></div>`;
}
function renderSlots() {
  $('slots').hidden = !slots.mode;
  morph($('slots'), slotsHtml());
}
function openSlots(mode) {
  if (game) save(); // l'automatico mostrato è quello di adesso
  Object.assign(slots, { mode, armed: null, note: '' });
  renderSlots();
}
function closeSlots() { slots.mode = null; renderSlots(); }
$('slots').addEventListener('click', (e) => {
  const key = e.target.closest('[data-slot]')?.dataset.slot;
  if (!key) return;
  if (key === 'close') return closeSlots();
  const saving = slots.mode === 'save';
  // Sovrascrivere o caricare chiede un secondo tocco.
  if ((!saving || read(key)) && slots.armed !== key) { slots.armed = key; return renderSlots(); }
  slots.armed = null;
  if (saving) {
    const ok = game && write(key, game.save());
    slots.note = ok ? '✅ Partita salvata.' : '⚠️ Non riesco a salvare: la memoria del telefono è piena o bloccata.';
    if (ok) sfx.card();
    return renderSlots();
  }
  if (!restore(key, game?.save())) { slots.note = '⚠️ Non riesco a caricare questo salvataggio.'; return renderSlots(); }
  closeSlots();
  if (game) {
    reset();
    app.restart(); // crea il negozio dal salvataggio appena scelto
    game.say(null, '📂 Partita caricata: il negozio è chiuso, apri quando vuoi.', 'level');
  } else {
    menuInfo();
    $('saved').textContent = `✅ Caricata (giorno ${load().day}, € ${load().money}). Ora tocca «Gioca da solo» o «Apri in due».`;
  }
});
$('save-btn').onclick = () => openSlots('save');
$('load-btn').onclick = () => openSlots('load');
$('menu-load').onclick = () => openSlots('load');
let wipeArmed = false;
$('wipe').onclick = () => {
  if (!wipeArmed) { wipeArmed = true; $('wipe').textContent = 'Tocca ancora per cancellare il negozio'; return; }
  wipeArmed = false;
  try { localStorage.removeItem(AUTO); } catch { /* niente */ }
  menuInfo();
};

const app = startApp({
  key: 'negozio', minPlayers: 1,
  createGame: (players) => (game = new Game(players, Math.random, { saved: load() })),
  unlock: unlockAudio,
  onRoom() {},
  onStart() { closeSlots(); reset(); },
  onStop() { save(); game = null; closeSlots(); reset(); wipeArmed = false; menuInfo(); },
  onView(v) { view = v; render(); },
  onMessage(m) {
    if (m.type === 'say') {
      if (m.text) toast(m.text);
      sfx[m.sound]?.();
    }
    if (m.type === 'pack') { ui.reveal = { lang: m.lang, cards: m.cards, i: -1 }; render(); }
  },
  tick() {},
});

menuInfo();
$('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
