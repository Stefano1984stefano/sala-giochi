// Il robot aiutante: guarda gli ordini e fa la cosa più utile che manca.
import { RECIPES, INGREDIENTS } from './levels.js';
import { isPlate, isReady, canChop, canCook, keyOf, fits, mergeable, sameDish, adjacent, path } from './kitchen.js';

/** Cosa può ancora diventare un pezzo. */
export function reach(item) {
  if (!item || isPlate(item) || item.s === 'burnt') return [];
  if (item.s === 'cooked' || item.k === 'pane') return [keyOf(item)];
  if (item.k === 'pasta') return ['pasta:cooked'];
  if (item.k === 'carne') return ['carne:cooked'];
  if (item.k === 'lattuga') return ['lattuga:chopped'];
  return item.s === 'raw' ? ['pomodoro:chopped', 'pomodoro:cooked'] : ['pomodoro:chopped', 'pomodoro:cooked'];
}

/** Pezzi richiesti dai primi ordini che nessuno ha ancora in lavorazione. */
export function missing(game) {
  const need = game.orders.slice(0, 3).flatMap((o) => RECIPES[o.id].need);
  const world = [...game.cooks.map((c) => c.hand), ...game.tiles.map((t) => t.item)].filter(Boolean);
  for (const item of world) {
    const list = isPlate(item) ? item.c : reach(item);
    for (const key of list) {
      const i = need.indexOf(key);
      if (i < 0) continue;
      need.splice(i, 1);
      if (!isPlate(item)) break;
    }
  }
  return need;
}

/** Il prossimo passo per un pezzo che deve diventare `key`: 'T', 'F' o null (pronto o inutile). */
function station(item, key) {
  if (keyOf(item) === key) return null;
  if (canChop(item)) return 'T';
  if (canCook(item) && key.endsWith('cooked')) return 'F';
  return null;
}

export function think(game, c, dt) {
  if (c.path.length) return;
  c.wait -= dt;
  if (c.wait > 0) return;
  c.wait = 0.45;

  const recipes = game.def.recipes;
  const busy = new Set(game.cooks.filter((o) => o !== c && o.target).map((o) => `${o.target.x},${o.target.y}`));
  const usable = (t) => !busy.has(`${t.x},${t.y}`) && path(game.tiles, { x: Math.round(c.x), y: Math.round(c.y) }, (n) => adjacent(n, t)) !== null;
  const near = (list) => list.filter(usable).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  const where = (test) => near(game.tiles.filter(test));
  const free = (ch) => where((t) => t.ch === ch && !t.item);
  const go = (t) => (t ? game.go(c, t.x, t.y) : false);
  const orders = game.orders;
  const wanted = orders.flatMap((o) => RECIPES[o.id].need);
  /** Un pezzo pronto, sul banco, tagliere o fornello, che completa questo piatto per un ordine. */
  const partFor = (content) => {
    for (const o of orders) {
      const left = [...RECIPES[o.id].need];
      if (!content.every((k) => { const i = left.indexOf(k); if (i < 0) return false; left.splice(i, 1); return true; })) continue;
      for (const k of left) {
        const t = where((x) => x.item && !isPlate(x.item) && keyOf(x.item) === k && !(x.ch === 'T' && canChop(x.item)));
        if (t) return t;
        const other = where((x) => isPlate(x.item) && x.item.c.includes(k) && mergeable(content, x.item.c, recipes));
        if (other) return other;
        if (k === 'pane:raw') { const b = where((x) => x.ch === 'B'); if (b) return b; }
      }
    }
    return null;
  };

  const h = c.hand;
  if (c.toss) {
    if (h) return go(where((t) => t.ch === 'X'));
    c.toss = false;
  }
  if (isPlate(h)) {
    if (orders.some((o) => sameDish(h.c, RECIPES[o.id].need))) return go(where((t) => t.ch === 'S'));
    const part = partFor(h.c);
    if (part) return go(part);
    if (!h.c.length) return go(where((t) => t.ch === 'P'));
    if (!orders.some((o) => h.c.every((k) => RECIPES[o.id].need.includes(k)))) return go(where((t) => t.ch === 'X'));
    return go(free('#'));
  }
  if (h) {
    if (h.s === 'burnt') return go(where((t) => t.ch === 'X'));
    const goals = reach(h);
    const key = missingFor(game, c, goals) ?? goals.find((k) => wanted.includes(k));
    if (!key) return go(free('#') ?? where((t) => t.ch === 'X'));
    const next = station(h, key);
    if (next) return go(free(next) ?? free('#'));
    const plate = where((t) => isPlate(t.item) && fits(t.item.c, keyOf(h), recipes));
    if (plate) return go(plate);
    return go(free('#') ?? where((t) => t.ch === 'P'));
  }

  // Mani vuote.
  const burnt = where((t) => t.item?.s === 'burnt');
  if (burnt) return go(burnt);
  const done = where((t) => isPlate(t.item) && orders.some((o) => sameDish(t.item.c, RECIPES[o.id].need)));
  if (done) return go(done);
  const hot = where((t) => t.ch === 'F' && t.item?.s === 'cooked');
  if (hot) return go(hot);
  const chopping = where((t) => t.ch === 'T' && canChop(t.item)
    && !game.cooks.some((o) => o !== c && !o.hand && adjacent({ x: Math.round(o.x), y: Math.round(o.y) }, t)));
  if (chopping) {
    if (adjacent({ x: Math.round(c.x), y: Math.round(c.y) }, chopping)) return false;
    return go(chopping);
  }
  // Un piatto già iniziato a cui si può aggiungere qualcosa.
  const started = where((t) => isPlate(t.item) && partFor(t.item.c));
  if (started) return go(started);
  const plates = game.tiles.filter((t) => isPlate(t.item)).length + game.cooks.filter((o) => isPlate(o.hand)).length;
  const readyPart = where((t) => t.item && isReady(t.item) && wanted.includes(keyOf(t.item)) && !(t.ch === 'T' && canChop(t.item)));
  if (readyPart && plates < 2) return go(where((t) => t.ch === 'P'));
  // Un pezzo a metà lasciato in giro.
  const half = where((t) => t.ch !== 'F' && t.item && !isPlate(t.item) && reach(t.item).some((k) => wanted.includes(k) && station(t.item, k))
    && !(t.ch === 'T' && canChop(t.item)) && free(station(t.item, reach(t.item).find((k) => wanted.includes(k)))));
  if (half) return go(half);
  // Prendere dalla cassa quello che manca.
  for (const key of missing(game)) {
    const letter = Object.keys(INGREDIENTS).find((l) => INGREDIENTS[l] === key.split(':')[0]);
    const needsStove = key.endsWith('cooked');
    if (needsStove && !free('F')) continue;
    if (key !== 'pane:raw' && key !== 'pasta:cooked' && !free('T')) continue;
    const crate = where((t) => t.ch === letter);
    if (crate) return go(crate);
  }
  // Un tagliere occupato da roba già pronta va liberato.
  const stale = where((t) => t.ch === 'T' && t.item && !canChop(t.item));
  if (stale && free('#')) return go(stale);
  // Fermi da troppo senza consegne: si fa pulizia.
  if (game.lastServe - game.time > 22) {
    const any = where((t) => t.item && !(t.ch === 'F' && t.item.s === 'raw'));
    if (any) { game.lastServe = game.time + 6; c.toss = true; return go(any); }
  }
  // Banchi intasati: butta quello che non serve.
  if (game.tiles.filter((t) => t.ch === '#' && !t.item).length < 6) {
    const junk = where((t) => t.item && !reach(t.item).some((k) => wanted.includes(k)) && !(isPlate(t.item) && partFor(t.item.c)));
    if (junk) return go(junk);
  }
  return false;
}

function missingFor(game, c, goals) {
  const hand = c.hand;
  c.hand = null;
  const need = missing(game);
  c.hand = hand;
  return goals.find((k) => need.includes(k)) ?? null;
}
