# Castello stregato

Da 1 a 4 giocatori in squadra, ognuno sul suo telefono o computer, in italiano. Tre chiavi da trovare
(candele nell'ordine del quadro, due piastre insieme, una chiave con le gambe), un fantasma che chiude
in una bolla, e il portone da attraversare prima che scada il tempo. Robot nei posti vuoti.

    npm ci
    npm test
    npm run build   # sito statico in dist/

Percorso di pubblicazione: /castello/. Multigiocatore WebRTC con PeerJS (server pubblico): codice, link (?stanza=ABCD) o QR.
Regole in `src/game.js`, mappa in `src/map.js`. Grafica, musica ed effetti sono originali e generati dal codice.

## Novità 1.0.1

- Collegamento tra dispositivi: i ripetitori TURN di PeerJS non esistono più. Se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (src/**/relay.js: HiveMQ, di riserva EMQX).
- Per provare il ripetitore: aprire con ?ripetitore=1 chi entra.
