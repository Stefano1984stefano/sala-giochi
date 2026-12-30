// Tutto inventato: il gioco di carte «Lumini», i mostriciattoli e i prodotti.
export const BRAND = { it: 'Lumini', ja: 'ルミニ' };

export const ELEMENTS = {
  fuoco: { it: 'Fuoco', ja: '炎', color: '#ff7a45', light: '#ffd9c2' },
  acqua: { it: 'Acqua', ja: '水', color: '#3aa8ff', light: '#cfe9ff' },
  bosco: { it: 'Bosco', ja: '森', color: '#4cc46a', light: '#d4f4da' },
  lampo: { it: 'Lampo', ja: '雷', color: '#ffc61a', light: '#fff0b8' },
  sogno: { it: 'Sogno', ja: '夢', color: '#b779ff', light: '#eadbff' },
  roccia: { it: 'Roccia', ja: '岩', color: '#b08968', light: '#ecdccb' },
};

export const RARITY = [
  { it: 'Comune', ja: 'コモン', mark: '●', value: 1 },
  { it: 'Non comune', ja: 'アンコモン', mark: '◆', value: 2 },
  { it: 'Rara', ja: 'レア', mark: '★', value: 5 },
  { it: 'Leggendaria', ja: 'でんせつ', mark: '✪', value: 22 },
];

// [nome it, nome ja, elemento, rarità, mossa it, mossa ja, descrizione it, descrizione ja]
const M = [
  ['Braciolino', 'ホノマル', 'fuoco', 0, 'Scintilla', 'ひばな', 'Starnutisce piccole fiammelle.', '小さな火でくしゃみをする。'],
  ['Gocciotto', 'ポチャン', 'acqua', 0, 'Spruzzo', 'みずでっぽう', 'Salta nelle pozzanghere.', '水たまりで飛びはねる。'],
  ['Fogliotto', 'ハッパン', 'bosco', 0, 'Fruscio', 'はっぱまい', 'Dorme dentro una foglia.', '葉っぱの中で眠る。'],
  ['Zappino', 'ピリッポ', 'lampo', 0, 'Scossetta', 'ぴりぴり', 'Ha il pelo sempre dritto.', 'いつも毛が立っている。'],
  ['Nuvolino', 'モクモン太', 'sogno', 0, 'Sbadiglio', 'あくび', 'Fa venire sonno a tutti.', 'みんなを眠くさせる。'],
  ['Sassetto', 'コロゴロ', 'roccia', 0, 'Rotolata', 'ころがり', 'Rotola invece di camminare.', '歩かずに転がる。'],
  ['Tizzolo', 'メラリン', 'fuoco', 0, 'Caldino', 'ぽかぽか', 'Scalda le mani d’inverno.', '冬に手を温めてくれる。'],
  ['Bollicino', 'アワワ', 'acqua', 0, 'Bolle', 'あわあわ', 'Vive in mezzo alla schiuma.', 'あわの中で暮らす。'],
  ['Funghetto', 'キノポン', 'bosco', 0, 'Spore', 'ほうし', 'Spunta dopo la pioggia.', '雨のあとに顔を出す。'],
  ['Lampino', 'チカピカ', 'lampo', 0, 'Lucina', 'ひかる', 'Si accende quando è felice.', 'うれしいと光る。'],
  ['Stellino', 'ユメポシ', 'sogno', 0, 'Desiderio', 'ねがいごと', 'Cade dal cielo di notte.', '夜空から落ちてくる。'],
  ['Zollino', 'ドロンコ', 'roccia', 0, 'Fango', 'どろあそび', 'Gli piace sporcarsi.', '泥んこが大好き。'],
  ['Vulpiro', 'ヒノキツネ', 'fuoco', 1, 'Codafuoco', 'ひのしっぽ', 'La coda brilla nel buio.', 'しっぽが暗闇で光る。'],
  ['Ondarello', 'ナミッコ', 'acqua', 1, 'Ondata', 'おおなみ', 'Fa surf senza tavola.', '板なしで波に乗る。'],
  ['Muschione', 'コケダルマ', 'bosco', 1, 'Abbraccio', 'だきしめる', 'Morbido come un prato.', '草原のようにやわらかい。'],
  ['Saettone', 'ライタチ', 'lampo', 1, 'Scatto', 'でんこう', 'Corre più veloce del tuono.', '雷より速く走る。'],
  ['Lunarino', 'ツキウサ', 'sogno', 1, 'Chiaro di luna', 'つきあかり', 'Salta fin sulla luna.', '月まで飛びはねる。'],
  ['Macignone', 'イワグマ', 'roccia', 1, 'Frana', 'いわなだれ', 'Gentile ma molto pesante.', 'やさしいが、とても重い。'],
  ['Pirodrago', 'エンリュウ', 'fuoco', 2, 'Fiammata', 'かえんほう', 'Custodisce il vulcano.', '火山を守っている。'],
  ['Marabalena', 'ウミクジラ', 'acqua', 2, 'Maremoto', 'うみなり', 'Canta canzoni sott’acqua.', '海の中で歌をうたう。'],
  ['Quercione', 'モリオウ', 'bosco', 2, 'Radici', 'ねっこしばり', 'È vecchio di mille anni.', '千年生きている。'],
  ['Fulmigrifo', 'ライオウドリ', 'lampo', 2, 'Tempesta', 'あらし', 'Vola dentro i temporali.', '嵐の中を飛ぶ。'],
  ['Aurorix', 'ニジリュウ', 'sogno', 3, 'Arcobaleno', 'にじのはね', 'Si vede solo una volta nella vita.', '一生に一度だけ出会える。'],
  ['Titanorso', 'ダイチノヌシ', 'roccia', 3, 'Terremoto', 'だいじしん', 'Porta le montagne sulla schiena.', '背中に山を乗せている。'],
];
export const MONSTERS = M.map(([it, ja, el, rarity, moveIt, moveJa, descIt, descJa], id) => ({
  id, el, rarity, name: { it, ja }, move: { it: moveIt, ja: moveJa }, desc: { it: descIt, ja: descJa },
  hp: 40 + rarity * 30 + (id % 4) * 10, power: 10 + rarity * 20 + (id % 3) * 10,
}));

// cost = prezzo del fornitore, market = prezzo di mercato
export const PRODUCTS = {
  pack_it: { name: 'Bustina Lumini', ja: null, lang: 'it', cost: 3, market: 5, level: 1, kind: 'pack', order: 5 },
  pack_ja: { name: 'Bustina giapponese', lang: 'ja', cost: 4, market: 7, level: 1, kind: 'pack', order: 5 },
  sleeves: { name: 'Bustine protettive', cost: 2, market: 4, level: 1, kind: 'sleeves', order: 5 },
  box_it: { name: 'Box 10 bustine', lang: 'it', cost: 27, market: 42, level: 2, kind: 'box', order: 1 },
  surprise: { name: 'Busta sorpresa', cost: 4, market: 7, level: 2, kind: 'surprise', order: 5 },
  binder: { name: 'Raccoglitore', cost: 7, market: 12, level: 2, kind: 'binder', order: 3 },
  box_ja: { name: 'Box giapponese', lang: 'ja', cost: 36, market: 58, level: 3, kind: 'box', order: 1 },
  figure: { name: 'Statuetta', cost: 12, market: 21, level: 3, kind: 'figure', order: 2 },
  plush: { name: 'Peluche', cost: 9, market: 16, level: 3, kind: 'plush', order: 2 },
  tin: { name: 'Scatola di latta', cost: 16, market: 27, level: 4, kind: 'tin', order: 2 },
  statue: { name: 'Figure da collezione', cost: 34, market: 58, level: 4, kind: 'statue', order: 1 },
};

export const LEVELS = [0, 40, 140, 320, 600]; // esperienza per i livelli 1..5
export const GRADES = { 7: 1, 8: 1.5, 9: 2.5, 10: 5 };
