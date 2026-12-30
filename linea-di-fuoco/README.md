# Linea di Fuoco

Sparatutto in prima persona nel browser. Deathmatch a squadre 6 contro 6 contro avversari controllati dal computer.

## Comandi

- PC: WASD per muoverti, mouse per mirare, clic sinistro per sparare, clic destro per mirare, R ricarica, C o Z per abbassarti, Spazio salto, Maiusc corsa, G granata, F granata speciale, Q cambio arma, 4 serie di uccisioni, Tab tabellone, Esc pausa.
- Telefono: joystick a sinistra, trascina la metà destra per mirare, pulsanti per fuoco, mira, ricarica, abbassati, salto, granata e cambio arma.

## Avvio

```bash
npm install
npm run dev
```

Partita: limite 7500 punti, 10 minuti, 100 punti per uccisione.

Il collegamento tra dispositivi usa PeerJS; se la via diretta non va, i messaggi passano cifrati da un broker MQTT pubblico (HiveMQ, di riserva EMQX).
