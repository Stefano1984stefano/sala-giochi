# Difendi la Torta

Cooperativo da 1 a 4 giocatori, in italiano, per computer e telefono. Dieci ondate di golosi
(formiche, topolini, piccioni, nonni) con due boss: il Gatto Gigante e lo Zio Affamato.
Le ciabatte partono da sole, il tasto URLO spinge via chi è vicino.

    npm install
    npm test
    npm run build   # sito statico in dist/

Multigiocatore WebRTC con PeerJS (server pubblico). Chi crea la stanza fa girare la partita.

Versione 2.0: tre difficoltà, quattro eroi, premio votato tra le ondate, salvataggio dei compagni
impastellati, golosi animati, invito con QR, rientro nella stanza, schermo sempre acceso.

## Novità 2.1.0
- Musica di sottofondo originale ed effetti sonori generati dal codice (src/comune/sound.js, tunes.js).
- Tasto audio in menu e partita; la scelta viene ricordata. Su iPhone l’audio parte al primo tocco.

## Novità 2.2.0
- Difficoltà che cresce a ogni ondata: più golosi, più veloci e robusti, gruppi da più lati, più boss.
- Nonna e Cagnolino colpiscono al massimo 3 e 2 golosi per volta; i premi hanno un massimo.
- Modalità Infinita con record (ondate respinte, per numero di giocatori), salvato sul dispositivo.
- Valori da tarare in `LEVELS` (src/game.js).

## Novità 2.2.1

- Collegamento tra dispositivi: i ripetitori TURN di PeerJS non esistono più. Se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (src/**/relay.js: HiveMQ, di riserva EMQX).
- Per provare il ripetitore: aprire con ?ripetitore=1 chi entra.
