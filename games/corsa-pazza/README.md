# Corsa Pazza

Corsa a ostacoli 3D per 1-4 giocatori, in italiano, da computer e telefono.
Sette percorsi (due ad anello), urti tra robottini, robot avversari, poteri (turbo, scudo, banana), torneo in 5 gare e squadre.

## Comandi
- Computer: WASD o frecce per muoversi, spazio per saltare.
- Telefono (in verticale o in orizzontale): levetta a sinistra, SALTA e potere a destra. Potere su computer: E o Maiusc.

## Sviluppo
    npm install
    npm test
    npm run build   # sito statico in dist/

## Multigiocatore
WebRTC con PeerJS e il suo server di segnalazione pubblico. Chi crea la stanza fa da
arbitro: se chiude la pagina la stanza finisce. Chi perde il collegamento può rientrare
con lo stesso codice dalla stessa scheda. Nessun dato salvato su server, niente chat.
ID stanza: prefisso `salagiochi-corsapazza-v2-` + 4 lettere.

## Struttura
- `src/game/`  percorso (`course.js`) e fisica (`physics.js`), poteri (`powers.js`)
- `src/net/`   stanze (`session.js`, indipendente da PeerJS) e adattatore (`peer.js`)
- `src/render/scene.js`  grafica Three.js
- `tests/`     fisica, stanze e un pilota automatico che completa il percorso

## Novità 3.0.0
- Schermo sempre acceso durante la partita, rientro con un tocco (30 minuti), invito con codice QR.
- Scia di rimonta: chi è molto indietro corre fino al 14% più veloce e trova più spesso il super turbo.
- Telefono: sensibilità della levetta e corsa automatica (menu «Comandi sul telefono»).
- Barra del percorso con le iniziali, distanza e freccia verso gli avversari.
- Scia del turbo, polvere all'atterraggio, medaglie e coriandoli a fine gara.
- Allenamento: record per percorso con il «fantasma» del giro migliore.

## Novità 3.1.0
- Musica di sottofondo originale ed effetti sonori generati dal codice (src/sound.js, tunes.js).
- Tasto audio in menu e partita; la scelta viene ricordata. Su iPhone l’audio parte al primo tocco.

## Novità 4.0.0
- Urti con rimbalzo tra tutti i robottini (non appena ripartiti, al traguardo o con lo scudo).
- Robot avversari nei posti vuoti: nessuno, facili, normali, forti.
- Quattro percorsi nuovi: Giostra e Stadio (anelli a giri), Serpentone e Grande Traversata (lunghi).
  Trampolini, strisce turbo, ponti e bivi con scorciatoia. La forma delle piste è in `src/game/track.js`.

## Novità 4.0.1

- Collegamento tra dispositivi: i ripetitori TURN di PeerJS non esistono più. Se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (src/**/relay.js: HiveMQ, di riserva EMQX).
- Per provare il ripetitore: aprire con ?ripetitore=1 chi entra.
