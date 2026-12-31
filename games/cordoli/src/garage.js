// Il garage: vernici, adesivi e caschi che si comprano con le monete vinte in gara.
// L'ordine conta: nei salvataggi c'è il numero. Le cose nuove si aggiungono in fondo.
export const GARAGE = {
  vernici: [
    { name: 'Di serie', price: 0 },
    { name: 'Nero', price: 40, hex: '#30343f' }, { name: 'Bianco', price: 40, hex: '#eef1fa' },
    { name: 'Rosa', price: 50, hex: '#ff6ac1' }, { name: 'Lime', price: 50, hex: '#a9e22f' },
    { name: 'Blu notte', price: 50, hex: '#2a49c4' }, { name: 'Turchese', price: 60, hex: '#17c3ae' },
    { name: 'Rame', price: 90, hex: '#c46f38' }, { name: 'Argento', price: 120, hex: '#b9c3d4', metal: true },
    { name: 'Oro', price: 200, hex: '#e8ae12', metal: true }, { name: 'Arcobaleno', price: 300, hex: '#8a5cff', rainbow: true },
  ],
  adesivi: [
    { name: 'Nessuno', price: 0 },
    { name: 'Stella', price: 30, mark: '⭐' }, { name: 'Cuore', price: 30, mark: '❤️' }, { name: 'Quadrifoglio', price: 30, mark: '🍀' },
    { name: 'Fulmine', price: 40, mark: '⚡' }, { name: 'Fiamma', price: 40, mark: '🔥' }, { name: 'Zampa', price: 50, mark: '🐾' },
    { name: 'Teschio', price: 60, mark: '💀' }, { name: 'Squalo', price: 80, mark: '🦈' }, { name: 'Razzo', price: 80, mark: '🚀' }, { name: 'Corona', price: 120, mark: '👑' },
  ],
  caschi: [
    { name: 'Di serie', price: 0 },
    { name: 'Rosso', price: 30, main: '#e8344a', band: '#fff' }, { name: 'Blu', price: 30, main: '#2f7bff', band: '#fff' },
    { name: 'Nero e lime', price: 40, main: '#23262f', band: '#b6f23c' }, { name: 'Rosa e viola', price: 40, main: '#ff8fd0', band: '#7a3cff' },
    { name: 'Tricolore', price: 60, main: '#fff', band: '#ce2b37', side: '#009246' }, { name: 'Fuoco', price: 60, main: '#ff7a1f', band: '#ffe14a', side: '#c91f1f' },
    { name: 'Argento', price: 100, main: '#ccd4e2', band: '#5a6377' }, { name: 'Oro', price: 150, main: '#f5c02b', band: '#8d5b00' },
  ],
};
export const PARTS = Object.keys(GARAGE); // vernici, adesivi, caschi: in quest'ordine nel `look`
export const PRIZES = { gara: 5, posti: [10, 7, 5, 3, 1], lunga: 5, squadra: 5, eliminazione: 5, coppa: 30 };

/** Accetta solo tre numeri che esistono: arriva anche dagli altri telefoni. */
export const cleanLook = (look) => PARTS.map((part, k) => (Number.isInteger(look?.[k]) && GARAGE[part][look[k]] ? look[k] : 0));

/** Quanto manca da pagare per avere tutto quello che c'è in `look`. */
export const priceOf = (p, look) => PARTS.reduce((n, part, k) => n + (look[k] && !p.garage.miei.includes(`${part}-${look[k]}`) ? GARAGE[part][look[k]].price : 0), 0);

/** Compra quello che manca e lo monta. Falso se le monete non bastano: allora non cambia nulla. */
export function dress(p, look) {
  const cost = priceOf(p, look = cleanLook(look));
  if (cost > p.monete) return false;
  p.monete -= cost;
  PARTS.forEach((part, k) => { const id = `${part}-${look[k]}`; if (look[k] && !p.garage.miei.includes(id)) p.garage.miei.push(id); });
  p.garage.look = look;
  return true;
}
