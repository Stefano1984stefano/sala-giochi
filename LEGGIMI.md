# Sala Giochi — codice sorgente

Questo archivio contiene la home della Sala Giochi, il sorgente di ogni gioco oggi online (senza Nascondino) e il sorgente di Linea di Fuoco. Non ci sono `node_modules`, `dist` e `.git`.

Serve Node.js. Dalla cartella principale:

```bash
npm ci
npm run build
```

`npm run build` installa, prova e compila ogni gioco, poi compila la home. La cartella da pubblicare è `dist/`.

## Giochi e versioni

| Gioco | Versione | Cartella sorgente | Dove finisce nel sito |
| --- | --- | --- | --- |
| Sala Giochi (home) | 1.0.0 | radice, `index.html` e `src/` | `/` |
| Linea di Fuoco | 1.0.0 | `linea-di-fuoco/` | sito a parte, oggi `https://linea-di-fuoco.apps.grok.bot` |
| Corsa Pazza | 4.0.1 | `games/corsa-pazza/` | `/corsa-pazza/` |
| Bombe nel Labirinto | 2.1.1 | `games/bombe/` | `/bombe/` |
| Disegna e Indovina | 2.1.1 | `games/disegna/` | `/disegna/` |
| Difendi la Torta | 2.2.1 | `games/torta/` | `/torta/` |
| Sfide da Divano | 1.0.1 | `games/sfide/` | `/sfide/` |
| Cucina nel Caos | 1.0.1 | `games/cucina/` | `/cucina/` |
| Pirati all'arrembaggio | 1.0.1 | `games/pirati/` | `/pirati/` |
| Castello stregato | 1.0.1 | `games/castello/` | `/castello/` |
| Negozio di Carte | 1.0.2 | `games/negozio/` | `/negozio/` |
| Cordoli Roventi | 1.12.0 | `games/cordoli/` | `/cordoli/` |

Nascondino in casa non è incluso: non è più online.

## Come si compila ogni gioco

Ogni gioco della Sala si compila da solo così:

```bash
cd games/cordoli
npm ci
npm test
npm run build
```

L'output del gioco è `games/cordoli/dist/`. Stesso schema per gli altri: cambia solo il nome della cartella (`corsa-pazza`, `bombe`, `disegna`, `torta`, `sfide`, `cucina`, `pirati`, `castello`, `negozio`, `cordoli`).

Pirati e Castello, nello script del sito, usano `npm install` invece di `npm ci`. Con il lockfile presente va bene anche `npm ci`.

Linea di Fuoco si compila a parte:

```bash
cd linea-di-fuoco
npm ci
npm test
npm run build
```

L'output è `linea-di-fuoco/dist/`. In `linea-di-fuoco/vite.config.js` il base è già `./`.

## Come si assembla il sito

`npm run build` fa questo, per ogni gioco:

1. Compila il gioco.
2. Copia `games/<gioco>/dist/` in `public/<sottopercorso>/`.
3. Lo script `scripts/fix-<gioco>-base.mjs` riscrive i file del gioco con percorsi assoluti, così `/cordoli` e `/cordoli/?stanza=ABCD` aprono la stessa pagina.
4. Alla fine Vite copia `public/` dentro `dist/` e compila la home.

Sottopercorsi:

- `public/corsa-pazza/` → `/corsa-pazza/`
- `public/bombe/` → `/bombe/`
- `public/disegna/` → `/disegna/`
- `public/torta/` → `/torta/`
- `public/sfide/` → `/sfide/`
- `public/cucina/` → `/cucina/`
- `public/pirati/` → `/pirati/`
- `public/castello/` → `/castello/`
- `public/negozio/` → `/negozio/`
- `public/cordoli/` → `/cordoli/`

Le copertine stanno in `public/copertine/` e nel sito finiscono in `/copertine/`.

Pubblica il contenuto di `dist/`, non la cartella sorgente. La home è `dist/index.html`.

Linea di Fuoco oggi non sta dentro `dist/` della Sala: la scheda in home apre il sito separato. Se lo vuoi nello stesso sito GitHub Pages, copia `linea-di-fuoco/dist/` in una sottocartella, per esempio `dist/linea-di-fuoco/`, e cambia il link in `src/games.js`.

## Cosa cambiare per GitHub Pages

Il sito, così com'è, usa percorsi che partono dalla radice: `/cordoli/`, `/copertine/...`, `/favicon.svg`, `/src/main.js`. Funziona se GitHub Pages serve il sito dalla radice, cioè un repo `TUO-UTENTE.github.io`.

Se il repo è un progetto, l'indirizzo diventa `https://TUO-UTENTE.github.io/NOME-REPO/`. In quel caso i percorsi che iniziano con `/` vanno spostati sotto `/NOME-REPO/`:

- in `vite.config.js` della home imposta `base: '/NOME-REPO/'`
- in `index.html` aggiorna favicon, foglio di stile, script e i redirect senza slash (`/cordoli` deve diventare `/NOME-REPO/cordoli/`)
- in `src/games.js` aggiorna `href`, `cover` e `icon`
- in `src/main.js` il controllo delle copertine accetta solo percorsi che iniziano con `/copertine/`: va allargato a `/NOME-REPO/copertine/`
- in ogni `scripts/fix-*-base.mjs` i percorsi `/cordoli/assets/` e simili devono diventare `/NOME-REPO/cordoli/assets/`
- in `index.html` anche `og:image` punta a `/og.jpg`

I giochi hanno già `base: './'` in `vite.config.js`. Quello può restare: gli script di fix sono quelli che rendono i percorsi assoluti.

I giochi hanno il link «← Sala Giochi» verso `https://sala-giochi.apps.grok.bot`. Linea di Fuoco ha lo stesso link, e la home apre Linea di Fuoco su `https://linea-di-fuoco.apps.grok.bot`. Se sposti i siti, cambia questi indirizzi.

Metti un file vuoto `.nojekyll` dentro la cartella pubblicata, così GitHub Pages non passa il sito da Jekyll.

## CSP e intestazioni

Nel codice non c'è una Content-Security-Policy. Il sito attuale risponde solo con `frame-ancestors 'self'`.

GitHub Pages non permette di impostare intestazioni personalizzate. Se aggiungi una CSP, per il multiplayer in `connect-src` servono:

```text
https://0.peerjs.com wss://0.peerjs.com wss://broker.hivemq.com:8884 wss://broker.emqx.io:8084
```

`frame-ancestors` non si può impostare con un tag meta: su GitHub Pages quella regola non c'è.
