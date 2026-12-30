export const WEAPONS = {
  tempesta: {
    id: "tempesta",
    name: "Tempesta",
    type: "Fucile d'assalto",
    slot: "primary",
    damage: 30,
    headMult: 1.5,
    rpm: 750,
    mag: 30,
    reserve: 90,
    reload: 2.2,
    recoil: 0.018,
    spread: 0.018,
    adsSpread: 0.004,
    rangeStart: 24,
    rangeEnd: 52,
    minDamage: 18,
    pen: 1,
    auto: true,
    pellets: 1,
    adsFov: 55,
    move: 0.95,
    suppressed: false,
    color: 0x3a3f36,
  },
  falco: {
    id: "falco",
    name: "Falco",
    type: "Fucile d'assalto",
    slot: "primary",
    damage: 40,
    headMult: 1.5,
    rpm: 600,
    mag: 30,
    reserve: 90,
    reload: 2.4,
    recoil: 0.026,
    spread: 0.02,
    adsSpread: 0.005,
    rangeStart: 28,
    rangeEnd: 58,
    minDamage: 24,
    pen: 1,
    auto: true,
    pellets: 1,
    adsFov: 55,
    move: 0.92,
    suppressed: false,
    color: 0x4a3b2a,
  },
  vespa: {
    id: "vespa",
    name: "Vespa",
    type: "Mitraglietta",
    slot: "primary",
    damage: 28,
    headMult: 1.4,
    rpm: 860,
    mag: 30,
    reserve: 120,
    reload: 1.9,
    recoil: 0.014,
    spread: 0.028,
    adsSpread: 0.01,
    rangeStart: 12,
    rangeEnd: 30,
    minDamage: 16,
    pen: 1,
    auto: true,
    pellets: 1,
    adsFov: 60,
    move: 1.05,
    suppressed: false,
    color: 0x2f3330,
  },
  scirocco: {
    id: "scirocco",
    name: "Scirocco",
    type: "Mitraglietta",
    slot: "primary",
    damage: 32,
    headMult: 1.4,
    rpm: 720,
    mag: 32,
    reserve: 128,
    reload: 2.0,
    recoil: 0.016,
    spread: 0.024,
    adsSpread: 0.008,
    rangeStart: 14,
    rangeEnd: 34,
    minDamage: 18,
    pen: 1,
    auto: true,
    pellets: 1,
    adsFov: 60,
    move: 1.02,
    suppressed: false,
    color: 0x3d342c,
  },
  muro: {
    id: "muro",
    name: "Muro",
    type: "Mitragliatrice",
    slot: "primary",
    damage: 40,
    headMult: 1.5,
    rpm: 650,
    mag: 100,
    reserve: 200,
    reload: 4.6,
    recoil: 0.03,
    spread: 0.026,
    adsSpread: 0.01,
    rangeStart: 32,
    rangeEnd: 64,
    minDamage: 28,
    pen: 2,
    auto: true,
    pellets: 1,
    adsFov: 58,
    move: 0.78,
    suppressed: false,
    color: 0x2c3128,
  },
  tuono: {
    id: "tuono",
    name: "Tuono",
    type: "Fucile a pompa",
    slot: "primary",
    damage: 16,
    headMult: 1.25,
    rpm: 68,
    mag: 7,
    reserve: 28,
    reload: 3.2,
    recoil: 0.05,
    spread: 0.08,
    adsSpread: 0.05,
    rangeStart: 7,
    rangeEnd: 18,
    minDamage: 4,
    pen: 0,
    auto: false,
    pellets: 8,
    adsFov: 62,
    move: 0.96,
    suppressed: false,
    color: 0x3a2e24,
  },
  lince: {
    id: "lince",
    name: "Lince",
    type: "Fucile di precisione",
    slot: "primary",
    damage: 80,
    headMult: 1.5,
    rpm: 48,
    mag: 5,
    reserve: 25,
    reload: 2.8,
    recoil: 0.06,
    spread: 0.04,
    // Mirando, l'arma scende un po': l'ottica non copre la zona sotto il mirino.
    adsDrop: 0.065,
    adsSpread: 0.0008,
    rangeStart: 70,
    rangeEnd: 120,
    minDamage: 60,
    pen: 2,
    auto: false,
    pellets: 1,
    adsFov: 28,
    move: 0.86,
    suppressed: false,
    color: 0x2a3328,
  },
  p9: {
    id: "p9",
    name: "P9",
    type: "Pistola",
    slot: "secondary",
    damage: 30,
    headMult: 1.5,
    rpm: 400,
    mag: 12,
    reserve: 48,
    reload: 1.6,
    recoil: 0.02,
    spread: 0.02,
    adsSpread: 0.008,
    rangeStart: 14,
    rangeEnd: 32,
    minDamage: 16,
    pen: 0,
    auto: false,
    pellets: 1,
    adsFov: 62,
    move: 1.08,
    suppressed: false,
    color: 0x333333,
  },
  duna: {
    id: "duna",
    name: "Duna",
    type: "Pistola",
    slot: "secondary",
    damage: 48,
    headMult: 1.5,
    rpm: 240,
    mag: 7,
    reserve: 28,
    reload: 1.9,
    recoil: 0.04,
    spread: 0.022,
    adsSpread: 0.007,
    rangeStart: 18,
    rangeEnd: 38,
    minDamage: 28,
    pen: 0,
    auto: false,
    pellets: 1,
    adsFov: 60,
    move: 1.04,
    suppressed: false,
    color: 0x5a4632,
  },
  lancia: {
    id: "lancia",
    name: "Lancia",
    type: "Lanciarazzi",
    slot: "special",
    damage: 160,
    headMult: 1,
    rpm: 30,
    mag: 1,
    reserve: 1,
    reload: 3.4,
    recoil: 0.08,
    spread: 0.01,
    adsSpread: 0.004,
    rangeStart: 80,
    rangeEnd: 90,
    minDamage: 160,
    pen: 0,
    auto: false,
    pellets: 1,
    adsFov: 60,
    move: 0.84,
    suppressed: false,
    explosive: true,
    color: 0x3d4a32,
  },
};

export const PRIMARIES = ["tempesta", "falco", "vespa", "scirocco", "muro", "tuono", "lince"];
export const SECONDARIES = ["p9", "duna"];

export const PERKS = {
  tier1: [
    { id: "ammo", name: "Munizioni extra", desc: "Più caricatori di riserva." },
    { id: "frag3", name: "Frag x3", desc: "Parti con tre granate a frammentazione." },
    { id: "rpg", name: "Lanciarazzi", desc: "Porti un lanciarazzi con due razzi." },
  ],
  tier2: [
    { id: "stopping", name: "Potenza d'arresto", desc: "I proiettili infliggono più danno." },
    { id: "juggernaut", name: "Corazzato", desc: "Hai più salute massima." },
    { id: "sleight", name: "Mano lesta", desc: "Ricarichi molto più in fretta." },
  ],
  tier3: [
    { id: "deep", name: "Impatto profondo", desc: "I colpi attraversano meglio le coperture sottili." },
    { id: "conditioning", name: "Fiato lungo", desc: "Puoi scattare più a lungo." },
    { id: "martyrdom", name: "Martirio", desc: "Alla morte lasci cadere una granata innescata." },
    { id: "laststand", name: "Ultima resistenza", desc: "Se colpito a morte, puoi ancora sparare con la pistola." },
  ],
};

export const TACTICALS = [
  { id: "flash", name: "Accecante" },
  { id: "stun", name: "Stordente" },
  { id: "smoke", name: "Fumogena" },
];

export const DEFAULT_CLASSES = [
  {
    id: "assault",
    name: "Assalto",
    primary: "tempesta",
    secondary: "p9",
    lethal: "frag",
    tactical: "flash",
    tier1: "ammo",
    tier2: "stopping",
    tier3: "conditioning",
  },
  {
    id: "specops",
    name: "Operazioni speciali",
    primary: "vespa",
    secondary: "p9",
    lethal: "frag",
    tactical: "stun",
    tier1: "ammo",
    tier2: "sleight",
    tier3: "deep",
  },
  {
    id: "gunner",
    name: "Mitragliere",
    primary: "muro",
    secondary: "p9",
    lethal: "frag",
    tactical: "smoke",
    tier1: "ammo",
    tier2: "juggernaut",
    tier3: "deep",
  },
  {
    id: "demo",
    name: "Demolizioni",
    primary: "tuono",
    secondary: "duna",
    lethal: "frag",
    tactical: "flash",
    tier1: "rpg",
    tier2: "sleight",
    tier3: "martyrdom",
  },
  {
    id: "sniper",
    name: "Cecchino",
    primary: "lince",
    secondary: "duna",
    lethal: "frag",
    tactical: "flash",
    tier1: "frag3",
    tier2: "stopping",
    tier3: "laststand",
  },
];

export const BOT_NAMES = [
  "Lupo", "Falco", "Orso", "Nibbio", "Daino", "Volpe",
  "Tasso", "Corvo", "Lince", "Ghiro", "Airone", "Sciacallo",
];

export const DIFFICULTY = {
  easy: { reaction: 0.72, spread: 0.09, aimSpeed: 2.2, damage: 0.72, aggression: 0.45, think: 0.35 },
  normal: { reaction: 0.4, spread: 0.045, aimSpeed: 3.6, damage: 1, aggression: 0.7, think: 0.22 },
  hard: { reaction: 0.2, spread: 0.022, aimSpeed: 5.4, damage: 1.08, aggression: 0.9, think: 0.14 },
};

export const STORAGE = {
  settings: "ldf_settings",
  loadout: "ldf_loadout",
  progress: "ldf_progress",
  name: "ldf_name",
};

export function defaultSettings() {
  return {
    sensitivity: 1,
    touchSensitivity: 1,
    volume: 0.7,
    difficulty: "normal",
    invertY: false,
    map: MAPS[0].id,
    play: "tdm",
  };
}

// «Difendi la base»: misure della zona e dei nemici. Le regole delle ondate stanno in difesa-base.js.
export const DEFENSE = {
  radius: 4,
  nearShot: 14,
  maxPlayers: 4,
  enemySlots: 12,
  gateDistance: 26,
  scale: { corazziere: 1.18, comandante: 1.38 },
};

export function defaultProgress() {
  return { xp: 0, matches: 0, wins: 0, kills: 0 };
}

export const FX = {
  tracerColor: 0xffe08a,
  tracerSpeed: 300,
  tracerMaxLength: 8,
  tracerMinVisible: 0.05,
  tracerRange: 90,
  tracerPixels: 1.15,
  tracerPixelsShotgun: 0.7,
  tracerDistanceGrow: 0.012,
  muzzleSeconds: 0.05,
  muzzleLight: 2.4,
  particleLife: 0.4,
  particlesPc: 7,
  particlesPhone: 4,
  holeSize: 0.07,
  holeOffset: 0.01,
  holesPc: 60,
  holesPhone: 20,
  hitmarkerHit: 0.1,
  hitmarkerKill: 0.25,
  damageArcSeconds: 1,
  recoilReturn: 0.6,
  recoilDelayCap: 0.15,
  recoilDelayExtra: 0.04,
  recoilRecover: 10,
  gunKickSeconds: 0.12,
  gunKickBack: 0.045,
  gunKickPitch: 0.08,
  sprintFov: 83,
  baseFov: 75,
  sprintFovSeconds: 0.2,
  sprintResume: 1,
  sprintRecover: 0.55,
  sprintSpeed: 6.7,
  sprintFireDelay: 0.2,
  walkSpeed: 4.6,
  crouchSpeed: 2.3,
  tracersPc: 48,
  tracersPhone: 32,
  particlesMaxPc: 96,
  particlesMaxPhone: 48,
  flashesPc: 16,
  flashesPhone: 10,
};

export const MOVE = {
  // Scivolata: in corsa premi Abbassa. Metti slideEnabled a false per disattivarla.
  slideEnabled: true,
  slideSeconds: 0.7,
  // La velocità cala da slideStartSpeed a slideEndSpeed durante la scivolata.
  slideStartSpeed: FX.sprintSpeed,
  slideEndSpeed: FX.crouchSpeed,

  // Salto, gradini e appoggio (metri e secondi).
  jumpVelocity: 5.4,
  gravity: 16,
  stepHeight: 0.4,
  // In aria ci si aggrappa a un bordo fino a questa altezza sopra i piedi.
  // Il salto arriva a circa 0,9 m: con 0,65 si sale sulle casse (1,42 m).
  mantleHeight: 0.70,
  // Quanto in fretta la camera recupera dopo un gradino o un bordo.
  stepSmoothing: 14,

  // Atterraggio: nullo sotto landMinSpeed, massimo a landMaxSpeed.
  landMinSpeed: 3,
  landMaxSpeed: 10,
  landSeconds: 0.28,
  landCameraDip: 0.16,
  landGunDip: 0.07,
  landBotSquash: 0.08,

  // Ricarica in vista: di quanto si abbassa e ruota l'arma.
  reloadGunDrop: 0.07,
  reloadGunPitch: -0.3,
  reloadGunRoll: 0.7,
  reloadEaseIn: 0.2,
  reloadEaseOut: 0.25,

  // Bot: corsa solo in pattuglia (senza bersaglio) e lontano dalla meta.
  botRunSpeed: 4.6,
  botRunMinDistance: 8,
  // Secondi bloccati contro un ostacolo basso prima di saltare.
  botJumpDelay: 0.25,
};

// Movimento dei bot. Mira, reazione, danni e velocità non dipendono da questi valori.
export const BOT = {
  // Griglia dei passaggi: lato in metri e distanza dai muri oltre al raggio del soldato.
  cell: 0.35,
  margin: 0.08,
  // Quante volte su cento un bot in pattuglia sceglie di scavalcare casse e muretti, e quanto gli "costa".
  climbChance: 0.25,
  climbCost: 0.5,
  // Ogni quanto può ricalcolare la strada verso un nemico che si sposta (secondi).
  repathSeconds: 0.7,
  // Secondi contro un ostacolo prima di cambiare strada (o lato, in combattimento).
  unstickSeconds: 0.6,
  // Perso di vista un nemico, va a controllare dove l'ha visto l'ultima volta.
  chaseSeconds: 5,
  // Ferito: cerca un riparo entro questa distanza e ci resta al massimo per questi secondi.
  coverRange: 18,
  coverSeconds: 2.5,
  // Distanza che cerca di tenere dai compagni e velocità con cui si gira in pattuglia (radianti al secondo).
  spacing: 1.1,
  turnSpeed: 7,
};

// Divise. Le due squadre devono restare diverse anche per luminosità, non solo per tinta.
export const TEAM_LOOK = {
  blue: {
    cloth: 0x3f9bf0, vest: 0x2a5f9e, pants: 0x9fb6cc, head: 0x6fbcff, band: 0xffffff,
    pack: 0x35628f, accent: 0x35628f, boots: 0x33404d, face: 0xc4a07a,
  },
  red: {
    cloth: 0xc4180f, vest: 0x1d1716, pants: 0x211b1a, head: 0xd21d12, band: 0xffb01f,
    pack: 0x1d1716, accent: 0xc4180f, boots: 0x14100f, face: 0x171313,
  },
};

export const GFX = {
  // Luci. Il sole decide anche la direzione delle ombre.
  sunDirection: [18, 28, 10],
  sunColor: 0xffe3b8,
  sunIntensity: 3.1,
  skyLight: 0xcfe0f2,
  groundLight: 0xb08a5c,
  ambientIntensity: 1.7,

  // Cielo e foschia (distanze di visibilità invariate).
  zenithColor: 0x3f7fb8,
  hazeColor: 0xc3cfd0,
  fogNear: 28,
  fogFar: 78,

  // Ombre della mappa, calcolate al caricamento: in gioco non costano nulla.
  mapShadows: true,
  // Passo in metri con cui si campiona la luce sui muri.
  bakeStep: 0.4,
  // Risoluzione della mappa di luce del terreno.
  groundLightPc: 2048,
  groundLightPhone: 1024,
  // Luce ambiente rimasta sotto i tetti.
  indoorAmbient: 0.8,
  // Lampo dello sparo su muri e terreno (solo PC, come prima).
  glowRange: 7,
  glowStrength: 0.35,

  // Ombre morbide: base dei muri, terreno attorno agli oggetti, sotto i soldati.
  baseShade: 0.62,
  baseShadeHeight: 0.45,
  contactShade: 0.75,
  contactWidth: 0.8,
  soldierShade: 0.5,

  // Luce minima delle divise, per riconoscerle anche in controluce.
  soldierLift: 0.22,

  // Passo dei soldati: metri per ciclo, ampiezza (radianti), velocità a cui è massima, prontezza.
  strideLength: 1.7,
  strideSwing: 0.62,
  strideFullSpeed: 3.6,
  strideEase: 10,

  // Texture disegnate dal codice (lato in pixel) e metri per ripetizione.
  // mapTextures: false toglie i disegni e alleggerisce molto i PC senza scheda grafica.
  mapTextures: true,
  texturePc: 512,
  texturePhone: 256,
  anisotropyPc: 4,
  anisotropyPhone: 1,
  sandTile: 6,
  // L'intonaco è un disegno largo il triplo: le macchie di mattoni non si ripetono lungo un edificio.
  plasterTile: [15.9, 5.3],
  bagTile: [1.4, 0.72],
  metalTile: [2, 2],
};

export const SURFACES = {
  wall: "wall",
  wood: "wood",
  metal: "metal",
  earth: "earth",
  flesh: "flesh",
};

// Partita in rete: chi crea la stanza è l'host e decide bot, colpi e punteggio.
// Suoni. Volumi tra 0 e 1, distanze in metri oltre le quali non si sente più nulla.
export const AUDIO = {
  ownShot: 0.55,
  shots: 1,
  shotRange: 75,
  ownSteps: 0.22,
  // Passi degli altri: quelli dei compagni sono più bassi, per riconoscere i nemici.
  steps: 0.9,
  mateSteps: 0.4,
  stepRange: 17,
  // Metri tra un passo e l'altro, camminando e correndo.
  walkStride: 1.55,
  runStride: 2,
  reload: 0.55,
  impacts: 0.6,
  impactRange: 18,
  whiz: 0.8,
  // Quanto vicino alla testa deve passare un colpo nemico per sentirlo fischiare.
  whizDistance: 1.8,
  blasts: 1.6,
  blastRange: 110,
  rotor: 0.9,
  ring: 0.5,
  ambience: 0.1,
  // Suoni dietro un muro: volume e taglio degli acuti (Hz).
  wallGain: 0.55,
  wallCutoff: 850,
  // Eco al chiuso: forza e durata in secondi.
  echo: 1.3,
  echoSeconds: 0.75,
  // Suoni contemporanei.
  voicesPc: 32,
  voicesPhone: 16,
};

// Pezzi della ricarica: [a che punto, suono]. Le armi non elencate usano "mag".
export const RELOAD_SOUNDS = {
  mag: [[0.1, "mag-out"], [0.58, "mag-in"], [0.84, "bolt"]],
  tuono: [[0.12, "shell"], [0.3, "shell"], [0.48, "shell"], [0.66, "shell"], [0.86, "bolt"]],
  lancia: [[0.15, "mag-out"], [0.7, "mag-in"]],
};

// Mappe da scegliere nel menu. look cambia luci e cielo rispetto a GFX.
export const MAPS = [
  { id: "deserto", name: "Città nel deserto", ambience: "wind", look: {} },
  {
    id: "via",
    name: "La via di notte",
    ambience: "night",
    look: {
      // Luna, cielo e foschia.
      sunDirection: [-16, 26, 9],
      sunColor: 0xa9c0ee,
      sunIntensity: 0.75,
      skyLight: 0x8ea6d8,
      groundLight: 0x6a6670,
      ambientIntensity: 1.1,
      zenithColor: 0x0b1530,
      hazeColor: 0x26324c,
      fogNear: 30,
      fogFar: 95,
      // Luce sui soldati: più chiara della strada, per distinguere le squadre.
      soldiers: { skyLight: 0xdfe6f5, groundLight: 0x9a8f85, ambientIntensity: 1.9, sunIntensity: 1.3 },
      // Lampade: colore, portata in metri e forza.
      streetLamp: { color: 0xffdca8, range: 17, power: 1.15 },
      roomLamp: { color: 0xffe2b8, range: 8.5, power: 0.75 },
      porchLamp: { color: 0xffc27a, range: 8, power: 0.9 },
    },
  },
];

export const mapById = (id) => MAPS.find((m) => m.id === id) || MAPS[0];

export const NET = {
  // Cambiare version quando cambiano i messaggi o le mappe: versioni diverse non giocano insieme.
  version: 4,
  prefix: "linea-di-fuoco-",
  codeLength: 5,
  // Persone oltre all'host. Ognuna prende il posto di un bot.
  maxGuests: 4,
  nameLength: 12,

  // Messaggi al secondo: stato dall'host, posizione dall'ospite.
  stateRate: 20,
  inputRate: 30,
  // Ritardo con cui si mostrano gli altri, per movimenti fluidi (secondi).
  playDelay: 0.11,
  // Quanto indietro nel tempo l'host può verificare un colpo dell'ospite.
  maxRewind: 0.5,
  // Oltre questa coda (byte) si saltano gli stati per non accumulare ritardo.
  maxBacklog: 48000,

  // Controllo dei movimenti dell'ospite: margine sulla velocità e metri di tolleranza.
  speedSlack: 1.35,
  moveSlack: 7,
  // Prontezza con cui il soldato di una persona raggiunge la posizione ricevuta.
  followEase: 25,

  // Segnale di presenza, silenzio massimo, attesa del collegamento (secondi).
  pingEvery: 2,
  timeout: 12,
  connectTimeout: 20,

  // Opzioni passate a PeerJS. Vuoto = server pubblico di PeerJS.
  peer: {},
};
