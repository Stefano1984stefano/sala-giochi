# Cucina nel Caos

Cooperativo in cucina vista dall'alto, in italiano, da 1 a 4 cuochi, ognuno sul suo telefono o computer.
Si prendono gli ingredienti, si tagliano, si cuociono, si impiatta e si serve alla finestra verde.
Cinque cucine, ricette diverse, ordini sempre più fitti, da 1 a 3 stelle per cucina.

Comandi: si tocca (o si clicca) un banco e il cuoco ci va e fa la mossa giusta. Sul computer anche frecce/WASD.
I robot aiutano se si è in pochi.

    npm install
    npm test
    npm run build   # sito statico in dist/

Percorso di pubblicazione: /cucina/ (base relativa). Multigiocatore WebRTC con PeerJS (server pubblico).
Chi crea la stanza fa da arbitro. Si entra con codice, link (?stanza=ABCD) o QR.

Valori da tarare: cucine e ricette in `src/levels.js`, punti per le stelle (`GOALS`) in `src/kitchen.js`.
Grafica, musica ed effetti sono originali e generati dal codice.

## Novità 1.0.1

- Collegamento tra dispositivi: i ripetitori TURN di PeerJS non esistono più. Se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (src/**/relay.js: HiveMQ, di riserva EMQX).
- Per provare il ripetitore: aprire con ?ripetitore=1 chi entra.
