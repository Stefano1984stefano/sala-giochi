# Disegna e Indovina

Da 2 a 4 giocatori, in italiano, da computer e telefono. A turno uno disegna e gli altri scrivono
la risposta; chi indovina prima prende più punti. Due turni di disegno a testa.

Versione 2.0: parole per tema e difficoltà (★★★ vale doppio), parole di famiglia, secchiello,
galleria finale con voto, invito con QR, rientro nella stanza, schermo sempre acceso.

    npm install
    npm test
    npm run build   # sito statico in dist/

Multigiocatore WebRTC con PeerJS (server pubblico). Chi crea la stanza arbitra la partita e deve
tenere la pagina in primo piano. I tentativi restano nella stanza; nessun dato raccolto.

## Novità 2.1.0
- Musica di sottofondo originale ed effetti sonori generati dal codice (src/comune/sound.js, tunes.js).
- Tasto audio in menu e partita; la scelta viene ricordata. Su iPhone l’audio parte al primo tocco.

## Novità 2.1.1

- Collegamento tra dispositivi: i ripetitori TURN di PeerJS non esistono più. Se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (src/**/relay.js: HiveMQ, di riserva EMQX).
- Per provare il ripetitore: aprire con ?ripetitore=1 chi entra.
