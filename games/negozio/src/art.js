// Disegni originali generati dal codice (SVG): mostriciattoli, clienti, prodotti, carte.
import { MONSTERS, ELEMENTS, RARITY, PRODUCTS, BRAND } from './data.js';
import { parseCard } from './game.js';

const INK = '#2a2140';
const svg = (inner, cls = '', box = '0 0 100 100') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${inner}</svg>`;
const eyes = (y, gap, r) => [-gap, gap].map((dx) =>
  `<ellipse cx="${50 + dx}" cy="${y}" rx="${r}" ry="${r * 1.2}" fill="${INK}"/><circle cx="${50 + dx + r * 0.35}" cy="${y - r * 0.45}" r="${r * 0.38}" fill="#fff"/>`).join('');

export function monster(id, cls = 'mon') {
  const m = MONSTERS[id], e = ELEMENTS[m.el], c = e.color, l = e.light;
  const s = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
  const shape = (id * 7) % 4, big = m.rarity >= 2;
  const bodies = [
    `<path d="M22 66C20 40 34 26 50 26s30 14 28 40c-1 17-13 24-28 24s-27-7-28-24z" fill="${c}" ${s}/>`,
    `<ellipse cx="50" cy="60" rx="31" ry="28" fill="${c}" ${s}/>`,
    `<path d="M50 24c16 12 30 27 30 43 0 15-13 23-30 23s-30-8-30-23c0-16 14-31 30-43z" fill="${c}" ${s}/>`,
    `<rect x="23" y="30" width="54" height="60" rx="24" fill="${c}" ${s}/>`,
  ];
  const tops = {
    fuoco: `<path d="M38 30C34 18 44 16 42 6c10 6 8 12 12 14 0-6 4-9 8-10-2 8 6 10 0 20z" fill="#ffd23f" ${s}/>`,
    acqua: `<path d="M50 6c7 9 12 14 12 20a12 12 0 01-24 0c0-6 5-11 12-20z" fill="${l}" ${s}/>`,
    bosco: `<path d="M50 30C46 12 62 6 74 8c-1 14-12 22-24 22zM50 30C47 20 38 15 28 17c3 10 12 14 22 13z" fill="#8be07a" ${s}/>`,
    lampo: `<path d="M24 40L18 12l20 18zM76 40l6-28-20 18z" fill="${c}" ${s}/><path d="M54 6L42 22h9l-4 12 14-18h-9z" fill="#fff6a8" ${s}/>`,
    sogno: `<path d="M30 40C16 30 18 10 24 6c10 6 18 18 16 28zM70 40c14-10 12-30 6-34-10 6-18 18-16 28z" fill="${l}" ${s}/>`,
    roccia: `<path d="M28 40l2-22 14 14 6-20 8 20 13-14 1 24z" fill="${l}" ${s}/>`,
  };
  const wings = m.rarity === 3 ? `<path d="M26 58C2 48 2 26 4 20c8 10 14 8 16 16 6-4 12 4 12 12zM74 58c24-10 24-32 22-38-8 10-14 8-16 16-6-4-12 4-12 12z" fill="${l}" ${s}/>` : '';
  const tail = id % 3 === 0 ? `<path d="M74 74c18 2 22-12 18-20 -2 8-10 8-16 6z" fill="${c}" ${s}/>` : '';
  const belly = `<ellipse cx="50" cy="72" rx="17" ry="14" fill="${l}" opacity=".85"/>`;
  const feet = `<ellipse cx="36" cy="90" rx="9" ry="6" fill="${c}" ${s}/><ellipse cx="64" cy="90" rx="9" ry="6" fill="${c}" ${s}/>`;
  const mouths = [
    `<path d="M43 66q7 8 14 0" fill="none" ${s}/>`,
    `<path d="M42 65q8 12 16 0z" fill="#ff7b9c" ${s}/>`,
    `<path d="M43 67q3.500 4 7 0q3.500 4 7 0" fill="none" ${s}/>`,
    `<ellipse cx="50" cy="68" rx="4" ry="5" fill="${INK}"/>`,
  ];
  const cheeks = `<circle cx="28" cy="63" r="5" fill="#ff7b9c" opacity=".55"/><circle cx="72" cy="63" r="5" fill="#ff7b9c" opacity=".55"/>`;
  const brows = big ? `<path d="M31 43l12 5M69 43l-12 5" ${s}/>` : '';
  const gem = big ? `<path d="M50 34l6 7-6 8-6-8z" fill="${m.rarity === 3 ? '#fff' : '#ffd23f'}" ${s}/>` : '';
  return svg(`${wings}${tail}${feet}${tops[m.el]}${bodies[shape]}${belly}${gem}${eyes(54, big ? 12 : 14, 5 + (id % 3))}${brows}${mouths[(id * 5 + 1) % 4]}${cheeks}`, cls);
}

/** Carta grande (con scritte) o piccola. */
export function card(key, { small = false } = {}) {
  const c = parseCard(key);
  if (!c) return '';
  const m = c.monster, e = ELEMENTS[m.el], r = RARITY[m.rarity], L = c.lang;
  const grade = c.grade ? `<span class="grade">${c.grade}</span>` : '';
  return `<div class="tcg r${m.rarity}${c.foil ? ' foil' : ''}${small ? ' small' : ''}" lang="${L}" style="--c:${e.color};--l:${e.light}">
    <div class="tcg-top"><b>${m.name[L]}</b><i>HP ${m.hp}</i></div>
    <div class="tcg-art">${monster(m.id)}<em>${e[L]}</em></div>
    ${small ? '' : `<div class="tcg-move"><b>${m.move[L]}</b><i>${m.power}</i></div><p>${m.desc[L]}</p>`}
    <div class="tcg-foot"><span>${r.mark} ${small ? '' : r[L]}</span><span>${L === 'ja' ? '日本' : 'IT'} ${String(m.id + 1).padStart(2, '0')}/24</span></div>${grade}</div>`;
}

export const cardBack = (lang) => `<div class="tcg back" lang="${lang}"><div>${monster(22)}<b>${BRAND[lang]}</b></div></div>`;

export function product(sku, cls = 'prod') {
  const p = PRODUCTS[sku], ja = p.lang === 'ja';
  const main = ja ? '#e8486b' : '#4a6cf0';
  const s = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
  const text = (t, x, y, size, fill = '#fff') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="900" text-anchor="middle" fill="${fill}" font-family="system-ui,sans-serif">${t}</text>`;
  const mini = (id, x, y, w) => monster(id, '').replace('<svg class=""', `<svg x="${x}" y="${y}" width="${w}" height="${w}"`);
  const art = {
    pack: () => `<path d="M24 8l6 5 7-5 7 5 6-5 7 5 7-5 6 5 6-5v84l-6-5-6 5-7-5-7 5-6-5-7 5-7-5-6 5z" fill="${main}" ${s}/>${mini(ja ? 12 : 0, 29, 28, 42)}${text(ja ? 'ルミニ' : 'LUMINI', 50, 26, ja ? 14 : 13)}${text(ja ? '拡張パック' : '5 CARTE', 50, 82, 9)}`,
    box: () => `<path d="M14 30l12-14h60v58l-12 14H14z" fill="${main}" ${s}/><path d="M14 30h60v58M74 30l12-14" fill="none" ${s}/>${mini(ja ? 18 : 22, 24, 46, 40)}${text(ja ? 'ルミニBOX' : 'LUMINI BOX', 44, 43, 9)}`,
    sleeves: () => `<rect x="30" y="12" width="46" height="66" rx="5" fill="#8fd8ff" ${s}/><rect x="20" y="22" width="46" height="66" rx="5" fill="#dff4ff" ${s}/>${text('✦', 43, 62, 24, '#3aa8ff')}`,
    surprise: () => `<rect x="14" y="24" width="72" height="54" rx="6" fill="#ffb340" ${s}/><path d="M14 28l36 26 36-26" fill="none" ${s}/>${text('?', 50, 74, 30)}`,
    binder: () => `<rect x="22" y="12" width="58" height="76" rx="7" fill="#7a5cf0" ${s}/><path d="M34 12v76" ${s}/>${[26, 46, 66].map((y) => `<circle cx="28" cy="${y}" r="3.5" fill="#fff"/>`).join('')}${mini(16, 37, 30, 40)}`,
    figure: () => `<ellipse cx="50" cy="86" rx="30" ry="8" fill="#6b6488" ${s}/>${mini(3, 14, 8, 72)}`,
    plush: () => `${mini(4, 6, 6, 88)}<path d="M38 76l12 8 12-8v14l-12-7-12 7z" fill="#e8486b" ${s}/>`,
    tin: () => `<path d="M18 26v50c0 8 14 13 32 13s32-5 32-13V26" fill="#2fbf9b" ${s}/><ellipse cx="50" cy="26" rx="32" ry="13" fill="#bff3e4" ${s}/>${mini(13, 30, 40, 40)}`,
    statue: () => `<rect x="20" y="8" width="60" height="84" rx="4" fill="#d8f0ff" ${s}/><rect x="20" y="76" width="60" height="16" fill="#2a2140"/>${mini(18, 24, 18, 52)}${text('★', 50, 89, 13, '#ffd23f')}`,
  };
  return svg(art[p.kind](), cls);
}

export function person(look, cls = 'person') {
  const skin = ['#ffd3b0', '#eab087', '#c4835a', '#8d5a3b'][look % 4];
  const shirt = ['#ff6b8b', '#4aa8ff', '#57c785', '#ffb340', '#9b6dff', '#2fc5c5'][look % 6];
  const hair = ['#2a2140', '#6b3f24', '#d99a2b', '#b8b8c8', '#c2452d'][look % 5];
  const s = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
  const styles = [
    `<path d="M24 36C22 12 78 12 76 36c-8-6-14-12-18-14-8 8-22 12-34 14z" fill="${hair}" ${s}/>`,
    `<path d="M22 56C14 4 86 4 78 56l-10-4V30c-10 4-26 4-36 0v22z" fill="${hair}" ${s}/>`,
    `<path d="M24 34c0-24 52-24 52 0z" fill="${shirt}" ${s}/><path d="M24 34h60" ${s}/>`,
  ];
  return svg(`<path d="M18 120V92c0-20 14-28 32-28s32 8 32 28v28z" fill="${shirt}" ${s}/><circle cx="50" cy="40" r="26" fill="${skin}" ${s}/>${styles[look % 3]}<circle cx="41" cy="42" r="3.4" fill="${INK}"/><circle cx="59" cy="42" r="3.4" fill="${INK}"/><path d="M42 53q8 7 16 0" fill="none" ${s} stroke-linecap="round"/>`, cls, '0 0 100 120');
}
