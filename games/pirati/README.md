# Pirati all'arrembaggio

Da 1 a 4 giocatori, ognuno sul suo telefono o computer, in italiano. 2 minuti e mezzo: si raccolgono monete,
si portano al proprio porto, si affondano le navi avversarie. Tesoro d'oro, potenziamenti, robot.

    npm ci
    npm test
    npm run build   # sito statico in dist/

Percorso di pubblicazione: /pirati/. Multigiocatore WebRTC con PeerJS (server pubblico): codice, link (?stanza=ABCD) o QR.
Regole in `src/game.js`. Grafica, musica ed effetti sono originali e generati dal codice.

## Novità 1.0.1

- Collegamento tra dispositivi: i ripetitori TURN di PeerJS non esistono più. Se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (src/**/relay.js: HiveMQ, di riserva EMQX).
- Per provare il ripetitore: aprire con ?ripetitore=1 chi entra.
