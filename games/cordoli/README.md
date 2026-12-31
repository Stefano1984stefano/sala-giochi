# Cordoli Roventi (1.17.0)

Gare viste dall'alto, da 1 a 5 giocatori, ognuno sul suo telefono o PC. Percorso: `/cordoli/`.

- 13 piste: Autodromo (asfalto, curve larghe), Sterrato (tutta terra, tornanti stretti), Il Ponte (metà asfalto e metà terra, curve strette, con un cavalcavia dove si passa sopra e sotto).
- Monaco (bandiera): stretta, tra mare, palazzi e tunnel, senza vie di fuga, guard-rail a filo strada. Suzuka (bandiera): veloce, con la forma a otto e il ponte sull'incrocio. Zandvoort (bandiera): stretta tra le dune, con Hugenholtz e Luyendyk sopraelevate (più presa). Spa (bandiera): la più lunga, nel bosco, con La Source, Raidillon e Kemmel. Monza (bandiera): rettilinei lunghissimi, chicane, Lesmo, Ascari e Parabolica. Interlagos (bandiera): si gira verso sinistra, S di Senna e tornanti. Ovale: solo curve a sinistra, sopraelevate. Passo Gelato: montagna innevata, tornanti e lastre di ghiaccio. Città di notte: strade strette, neon e lampioni, sempre al buio. A sorpresa: una pista inventata a ogni gara, uguale per tutti (niente record né fantasma). Sono versioni semplificate, non in scala.
- 9 mezzi, ogni gara di uno solo: F1 (la più veloce), F2, turismo, stock car, rally, turismo con roulotte, trattore, bilico (trattore e semirimorchio) e kart (a marcia unica).
- Tachimetro con lancetta e marcia. Cambio automatico o a mano (▲ ▼, oppure i tasti E e Q): ognuno sceglie il suo.
- Partenza lampo: chi dà gas all'ultimo momento del semaforo scatta, chi lo dà troppo presto pattina.
- DRS (sì/no, separato da scia e turbo): a meno di un secondo dall'auto davanti si va più veloci.
- Con le soste ai box, gomme come in F1: soft (rosse), medie (gialle), hard (bianche), intermedie (verdi) e full wet (blu). Si sceglie in gara quali montare al prossimo pit stop. Meteo anche «variabile»: la pioggia va e viene durante la gara.
- **Kart Pazzi**: gara di kart con casse a sorpresa (razzo, peperoncino, scudo, olio) e turbo in derapata (tieni la curva a lungo, poi raddrizza).
- Sulla terra c'è meno presa: le auto derapano. La rally è quella che va meglio; F1 e F2 pattinano.
- Roulotte e semirimorchio seguono il gancio: in curva tagliano all'interno. Troppo sterzo a tutta velocità su asfalto: ci si ribalta; troppo veloci sulla terra: testacoda. Dopo qualche secondo si riparte dritti.
- Chi crea la gara sceglie pista, mezzo, giri (1, 3, 5, 10), soste ai box sì/no, quante auto del computer e bravura.
- In pista fino a 5 mezzi. Chi crea la gara sceglie quante auto del computer aggiungere (da nessuna fino a riempire i 5 posti), da solo o con gli amici. Se entra un amico, prende il posto di un’auto del computer.
- A gara in corso chi l'ha creata ha il pulsante «Gara»: ricomincia da capo oppure torna alla scelta di pista e mezzo, senza scollegare gli altri. Le stesse due scelte sono anche dopo la classifica.
- Campionato (3, 5 o 7 gare): a ogni gara pista e mezzo a caso, uguali per tutti e senza ripetizioni; di partenza 1 giro per gara. Punti 10, 7, 5, 3, 1; a pari punti vince chi ha la somma più bassa dei distacchi dal primo (al massimo 60 s a gara; per chi non è ancora arrivato il distacco è stimato). Alla fine podio con la coppa.
- Eliminazione: a ogni giro l'ultimo è fuori, vince chi resta (con 5 auto, 4 giri). Chi è fuori guarda il primo.
- Qualifica (a scelta): prima un giro contro il tempo, tutti insieme ma trasparenti e senza urti; il tempo decide la griglia. Nel campionato si fa prima di ogni gara.
- Scia (a scelta, di solito attiva): dietro a un'altra auto si va più forte.
- Turbo (a scelta, di solito attivo): una spinta una volta a giro.
- Fantasma: nel giro si vede in trasparenza il proprio giro record su quella pista e con quel mezzo (si può spegnere).
- Squadre: 2 contro 2 (chi crea la gara sceglie il compagno), si sommano i punti. In cinque contano i due migliori di ogni squadra.
- Gara di notte (a scelta): si vede bene solo dove arrivano i fari.
- Danni (a scelta): i primi colpi non pesano, poi l'auto rallenta finché non si ferma ai box.
- Safety car (a scelta): dopo un incidente grosso tutti in fila finché il gruppo è compatto. Non esce in qualifica, in eliminazione e a fine gara.
- Meteo: sole, pioggia (meno presa, frenate più lunghe) o a caso a ogni gara.
- Il nome scritto resta salvato. La bacheca raccoglie coppe, vittorie, podi, record e sfide con gli amici: è salvata sul telefono, una per ogni nome.
- Garage: correndo si vincono monete (5 a gara più i premi) per vernici, adesivi e caschi, visibili a tutti. È salvato sul telefono, sotto il nome del pilota. Non cambia la velocità.
- In gara si vede il distacco dall’auto davanti (▲) e da quella dietro (▼); in classifica il distacco dal primo.
- A «Difficile» le auto del computer sono più veloci in curva (molta più tenuta) e un po' meno spinte in rettilineo (8% in più invece di 12%), e stringono le curve.
- Soste ai box: gomme che si consumano e benzina che cala. La corsia è a sinistra sul rettilineo di partenza.
- Comandi: telefono ◀ ▶ e FRENO (acceleratore automatico o a mano); PC frecce o WASD, spazio per frenare, T o Maiusc per il turbo.
- Grafica, suoni e musica fatti dal codice.

    npm ci
    npm test
    npm run build   # pubblicare dist/

Collegamento: PeerJS diretto, con ripetitore di riserva via MQTT cifrato (come gli altri giochi).
