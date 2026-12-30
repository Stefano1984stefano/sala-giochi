# Sala Giochi

Sito pubblico in italiano per scegliere e aprire i giochi di famiglia. Pubblicato con GitHub Pages: https://stefano1984stefano.github.io/sala-giochi/

## Come aggiungere un gioco

Apri `src/games.js` e aggiungi una voce all'elenco `games`.

Esempio di gioco disponibile:

```js
{
  id: "nuovo-gioco",
  title: "Nuovo Gioco",
  description: "Breve descrizione del gioco.",
  players: "1–4",
  preview: "default",
  cover: "/copertine/nuovo-gioco.svg",
  icon: "/copertine/nuovo-gioco-icona.svg",
  status: "available",
  href: "https://esempio.apps.grok.bot",
}
```

Esempio di scheda in arrivo:

```js
{
  id: "in-arrivo-nuovo",
  title: "In arrivo",
  description: "Presto un nuovo gioco.",
  players: "Presto",
  preview: "coming-soon-a",
  status: "coming-soon",
}
```

Anteprime disponibili: `linea-di-fuoco`, `corsa-pazza`, `bombe`, `disegna`, `torta`, `coming-soon-a`, `coming-soon-b`, `default`.

Le schede usano le copertine SVG in `public/copertine/`. Sono più leggere delle PNG e restano nitide anche sul telefono.

Il pulsante Gioca apre il link nella stessa scheda del browser.

Corsa Pazza è un sito statico servito in `/corsa-pazza/`. Il codice sta in `games/corsa-pazza/`. `npm run build` esegue test e build del gioco e copia `dist` in `public/corsa-pazza/`. I file del gioco usano percorsi assoluti così `/corsa-pazza` e `/corsa-pazza/?stanza=ABCD` aprono la stessa pagina.

Bombe nel Labirinto è un sito statico servito in `/bombe/`. Il codice sta in `games/bombe/`. `npm run build` esegue test e build del gioco e copia `dist` in `public/bombe/`. I file del gioco usano percorsi assoluti così `/bombe` e `/bombe/?stanza=ABCD` aprono la stessa pagina.

Disegna e Indovina è servito in `/disegna/` e Difendi la Torta in `/torta/`. Il codice sta in `games/disegna/` e `games/torta/`. Anche questi due giochi si aprono senza slash finale e conservano `?stanza=ABCD`.

Sfide da Divano è servito in `/sfide/` e Cucina nel Caos in `/cucina/`. Il codice sta in `games/sfide/` e `games/cucina/`. Anche questi due giochi si aprono senza slash finale e conservano `?stanza=ABCD`.

Pirati all'arrembaggio è un sito statico servito in `/pirati/`. Il codice sta in `games/pirati/`. `npm run build` installa, esegue test e build del gioco e copia `dist` in `public/pirati/`. I file del gioco usano percorsi assoluti così `/pirati` e `/pirati/?stanza=ABCD` aprono la stessa pagina.

Castello stregato è un sito statico servito in `/castello/`. Il codice sta in `games/castello/`. `npm run build` installa, esegue test e build del gioco e copia `dist` in `public/castello/`. I file del gioco usano percorsi assoluti così `/castello` e `/castello/?stanza=ABCD` aprono la stessa pagina.

Negozio di Carte è un sito statico servito in `/negozio/`. Il codice sta in `games/negozio/`. `npm run build` esegue test e build del gioco e copia `dist` in `public/negozio/`. I file del gioco usano percorsi assoluti così `/negozio` e `/negozio/?stanza=ABCD` aprono la stessa pagina.

Cordoli Roventi è un sito statico servito in `/cordoli/`. Il codice sta in `games/cordoli/`. `npm run build` esegue test e build del gioco e copia `dist` in `public/cordoli/`. I file del gioco usano percorsi assoluti così `/cordoli` e `/cordoli/?stanza=ABCD` aprono la stessa pagina.

## Avvio locale

```bash
npm install
npm run dev
```
