# Bombe nel Labirinto

Gioco in italiano per 2-4 giocatori, da computer e telefono, con robot per i posti liberi.
Vince il round chi resta in piedi; la partita va a chi ne vince 3. Dopo 90 secondi cadono i muri.

Comandi: WASD o frecce e spazio; su telefono levetta e BOMBA.

    npm install
    npm test
    npm run build   # sito statico in dist/

Multigiocatore WebRTC con PeerJS (server pubblico). Chi crea la stanza arbitra la partita e
deve tenere la pagina in primo piano. Nessuna chat, nessun dato raccolto.

Versione 2.0: spareggio dopo un pareggio, gli eliminati lanciano dal bordo, croce direzionale a scelta,
bonus calcio, scudo e telecomando, arene Ghiaccio, Portali e Nastri, invito con QR, rientro, schermo acceso.

## Novità 2.1.0
- Musica di sottofondo originale ed effetti sonori generati dal codice (src/sound.js, tunes.js).
- Tasto audio in menu e partita; la scelta viene ricordata. Su iPhone l’audio parte al primo tocco.

## Novità 2.1.1

- Collegamento tra dispositivi: i ripetitori TURN di PeerJS non esistono più. Se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (src/**/relay.js: HiveMQ, di riserva EMQX).
- Per provare il ripetitore: aprire con ?ripetitore=1 chi entra.
