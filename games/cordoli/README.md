# Cordoli Roventi (1.3.0)

Gare viste dall'alto, da 1 a 4 giocatori, ognuno sul suo telefono o PC. Percorso: `/cordoli/`.

- 5 piste: Autodromo (asfalto, curve larghe), Sterrato (tutta terra, tornanti stretti), Il Ponte (metà asfalto e metà terra, curve strette, con un cavalcavia dove si passa sopra e sotto).
- Monaco (bandiera): stretta, tra mare, palazzi e tunnel, senza vie di fuga, guard-rail a filo strada. Suzuka (bandiera): veloce, con la forma a otto e il ponte sull'incrocio. Sono versioni semplificate, non in scala.
- 7 mezzi, ogni gara di uno solo: monoposto, turismo, stock car, rally, turismo con roulotte, trattore, bilico (trattore e semirimorchio).
- Sulla terra c'è meno presa: le auto derapano. La rally è quella che va meglio; la monoposto pattina.
- Roulotte e semirimorchio seguono il gancio: in curva tagliano all'interno. Troppo sterzo a tutta velocità su asfalto: ci si ribalta; troppo veloci sulla terra: testacoda. Dopo qualche secondo si riparte dritti.
- Chi crea la gara sceglie pista, mezzo, giri (3, 5, 10), soste ai box sì/no, auto del computer sì/no e bravura.
- Con le auto del computer in pista ci sono almeno 3 mezzi; senza, solo i giocatori.
- In gara si vede il distacco dall’auto davanti (▲) e da quella dietro (▼); in classifica il distacco dal primo.
- A «Difficile» le auto del computer hanno un assetto da corsa (circa 12% in più) e stringono le curve.
- Soste ai box: gomme che si consumano e benzina che cala. La corsia è a sinistra sul rettilineo di partenza.
- Comandi: telefono ◀ ▶ e FRENO (acceleratore automatico o a mano); PC frecce o WASD, spazio per frenare.
- Grafica, suoni e musica fatti dal codice.

    npm ci
    npm test
    npm run build   # pubblicare dist/

Collegamento: PeerJS diretto, con ripetitore di riserva via MQTT cifrato (come gli altri giochi).
