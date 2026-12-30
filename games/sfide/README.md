# Sfide da Divano

Minigiochi da 30 secondi in italiano, da 1 a 4 giocatori, ognuno sul suo telefono o computer.
Coppe a ogni sfida (3, 2, 1, 0) e classifica finale. I posti vuoti li riempiono i robot.

Sfide: Tocca per primo, Mini hockey, Tiro alla fune, Acchiappa la talpa, Pioggia di stelle,
Torre di panini, Conta gli animaletti.

    npm install
    npm test
    npm run build   # sito statico in dist/

Percorso di pubblicazione: /sfide/ (base relativa, va bene in qualsiasi cartella).
Multigiocatore WebRTC con PeerJS (server pubblico). Chi crea la stanza fa da arbitro.
Si entra con il codice, il link (?stanza=ABCD) o il QR.

Valori da tarare: durata e robot in `src/game.js` (PLAY, LEVELS), hockey in `src/hockey.js`.
Musica ed effetti sono generati dal codice (src/comune/sound.js, tunes.js).

## Novità 1.0.1

- Collegamento tra dispositivi: i ripetitori TURN di PeerJS non esistono più. Se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (src/**/relay.js: HiveMQ, di riserva EMQX).
- Per provare il ripetitore: aprire con ?ripetitore=1 chi entra.
