/**
 * Catalogo dei giochi di Sala Giochi.
 *
 * Per aggiungere un gioco nuovo, copia una voce e cambia i campi.
 * La pagina iniziale si aggiorna da sola: non serve toccare altro.
 *
 * Campi:
 * - id: identificativo breve, senza spazi
 * - title: titolo sulla scheda
 * - description: una o due frasi
 * - players: testo sul numero di giocatori, es. "1–5"
 * - preview: quale anteprima disegnata usare se manca la copertina
 *     "linea-di-fuoco" | "corsa-pazza" | "bombe" | "disegna" | "torta" | "coming-soon-a" | "coming-soon-b" | "default"
 * - cover: copertina 16:9 della scheda, es. "/copertine/corsa-pazza.svg"
 * - icon: icona quadrata accanto al titolo, es. "/copertine/corsa-pazza-icona.svg"
 * - maps: elenco facoltativo di mappe, mostrato sotto la descrizione
 * - status: "available" oppure "coming-soon"
 * - href: indirizzo del gioco (https oppure percorso interno, es. "/corsa-pazza/")
 */
export const games = [
  {
    id: "linea-di-fuoco",
    title: "Linea di Fuoco",
    description:
      "Sparatutto in prima persona nel browser. Contro i bot, oppure insieme fino a 5 giocatori con un codice stanza.",
    players: "1–5",
    preview: "linea-di-fuoco",
    cover: "/copertine/linea-di-fuoco.svg",
    icon: "/copertine/linea-di-fuoco-icona.svg",
    maps: ["Città nel deserto", "La via di notte"],
    status: "available",
    href: "/linea-di-fuoco/",
  },
  {
    id: "corsa-pazza",
    title: "Corsa Pazza",
    description: "Urtatevi e sorpassate su 7 piste, anche ad anello, da 1 a 4 robottini",
    players: "1–4",
    preview: "corsa-pazza",
    cover: "/copertine/corsa-pazza.svg",
    icon: "/copertine/corsa-pazza-icona.svg",
    status: "available",
    href: "/corsa-pazza/",
  },
  {
    id: "bombe-nel-labirinto",
    title: "Bombe nel Labirinto",
    description: "Bombe di colore per 2-4 giocatori, con robot",
    players: "2–4",
    preview: "bombe",
    cover: "/copertine/bombe-nel-labirinto.svg",
    icon: "/copertine/bombe-nel-labirinto-icona.svg",
    status: "available",
    href: "/bombe/",
  },
  {
    id: "disegna-e-indovina",
    title: "Disegna e Indovina",
    description: "Uno disegna, gli altri indovinano. 2-4 giocatori",
    players: "2–4",
    preview: "disegna",
    cover: "/copertine/disegna-e-indovina.svg",
    icon: "/copertine/disegna-e-indovina-icona.svg",
    status: "available",
    href: "/disegna/",
  },
  {
    id: "difendi-la-torta",
    title: "Difendi la Torta",
    description: "Ciabatte contro i golosi. 1-4 giocatori",
    players: "1–4",
    preview: "torta",
    cover: "/copertine/difendi-la-torta.svg",
    icon: "/copertine/difendi-la-torta-icona.svg",
    status: "available",
    href: "/torta/",
  },
  {
    id: "sfide-da-divano",
    title: "Sfide da Divano",
    description: "Minigiochi da 30 secondi. 1-4 giocatori, ognuno sul suo telefono",
    players: "1–4",
    preview: "default",
    cover: "/copertine/sfide-da-divano.svg",
    icon: "/copertine/sfide-da-divano-icona.svg",
    status: "available",
    href: "/sfide/",
  },
  {
    id: "cucina-nel-caos",
    title: "Cucina nel Caos",
    description: "Cucina cooperativa. 1-4 cuochi, ognuno sul suo telefono",
    players: "1–4",
    preview: "default",
    cover: "/copertine/cucina-nel-caos.svg",
    icon: "/copertine/cucina-nel-caos-icona.svg",
    status: "available",
    href: "/cucina/",
  },
  {
    id: "pirati-all-arrembaggio",
    title: "Pirati all’arrembaggio",
    description: "Raccogli tesori, spara cannonate e porta l’oro al tuo porto, da 1 a 4 capitani",
    players: "1–4",
    preview: "default",
    cover: "/copertine/pirati-all-arrembaggio.svg",
    icon: "/copertine/pirati-all-arrembaggio-icona.svg",
    status: "available",
    href: "/pirati/",
  },
  {
    id: "castello-stregato",
    title: "Castello stregato",
    description: "Trovate le tre chiavi e scappate insieme dal fantasma pasticcione, da 1 a 4 eroi",
    players: "1–4",
    preview: "default",
    cover: "/copertine/castello-stregato.svg",
    icon: "/copertine/castello-stregato-icona.svg",
    status: "available",
    href: "/castello/",
  },
  {
    id: "negozio-di-carte",
    title: "Negozio di Carte",
    description: "Apri il tuo negozio: spacchetta, riempi gli scaffali e servi i clienti.",
    players: "1-2",
    preview: "default",
    cover: "/copertine/negozio-di-carte.svg",
    icon: "/copertine/negozio-di-carte-icona.svg",
    status: "available",
    href: "/negozio/",
  },
  {
    id: "cordoli-roventi",
    title: "Cordoli Roventi",
    description: "Gare in pista viste dall'alto: derapa, fermati ai box e taglia il traguardo per primo.",
    players: "1-5",
    preview: "default",
    cover: "/copertine/cordoli-roventi.svg",
    icon: "/copertine/cordoli-roventi-icona.svg",
    status: "available",
    href: "/cordoli/",
  },
  {
    id: "ondate",
    title: "Ondate",
    description: "Sparatutto a ondate di nemici",
    players: "1",
    preview: "default",
    cover: "/copertine/ondate.jpg",
    icon: "/copertine/ondate-icona.jpg",
    status: "available",
    href: "/ondate/",
  },
  {
    id: "palline",
    title: "Palline nel cerchio",
    description: "Le palline rimbalzano e guadagni soldi",
    players: "1",
    preview: "default",
    status: "available",
    href: "/palline/",
  },
];
